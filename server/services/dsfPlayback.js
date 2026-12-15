const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const ffmpegPath = require('ffmpeg-static');

const DSF_HEADER_BYTES = 92;
const PCM_SAMPLE_BYTES = 3;
const CHANNEL_LAYOUTS = [
    null,
    { channels: 1, mask: 0x4 },  // Mono
    { channels: 2, mask: 0x3 },  // Stereo
    { channels: 3, mask: 0x7 },  // L, R, C
    { channels: 4, mask: 0x33 }, // Quad
    { channels: 4, mask: 0x107 }, // L, R, C, rear center
    { channels: 5, mask: 0x37 },
    { channels: 6, mask: 0x3f },
];

function isDsfTrack(name, mimeType) {
    return /\.dsf$/i.test(name || '') || /^audio\/(?:x-)?dsf$/i.test(mimeType || '');
}

async function readDsfBytes(openRange, start, end, signal) {
    const source = await openRange(start, end, signal);
    const bytes = Buffer.alloc(end - start + 1);
    let offset = 0;
    for await (const chunk of source) {
        if (offset + chunk.length > bytes.length) throw new Error('Unexpected DSF byte range');
        chunk.copy(bytes, offset);
        offset += chunk.length;
    }
    if (offset !== bytes.length) throw new Error('Incomplete DSF byte range');
    return bytes;
}

async function readDsfHeader(openRange, signal) {
    const header = await readDsfBytes(openRange, 0, DSF_HEADER_BYTES - 1, signal);
    if (header.toString('ascii', 0, 4) !== 'DSD '
        || header.readBigUInt64LE(4) !== 28n || header.toString('ascii', 28, 32) !== 'fmt '
        || header.readBigUInt64LE(32) !== 52n || header.readUInt32LE(40) !== 1
        || header.readUInt32LE(44) !== 0 || header.toString('ascii', 80, 84) !== 'data') {
        throw new Error('Invalid DSF header');
    }

    const layout = CHANNEL_LAYOUTS[header.readUInt32LE(48)];
    const dsdRate = header.readUInt32LE(56);
    const sampleBitOrder = header.readUInt32LE(60);
    const sampleCount = Number(header.readBigUInt64LE(64));
    const blockBytes = header.readUInt32LE(72);
    const pcmRate = dsdRate % 88200 === 0 ? 88200 : 96000;
    const dsdPerFrame = dsdRate / pcmRate;
    const dataSize = header.readBigUInt64LE(84) - 12n;
    if (layout?.channels !== header.readUInt32LE(52) || (sampleBitOrder !== 1 && sampleBitOrder !== 8)
        || !Number.isSafeInteger(sampleCount) || sampleCount === 0 || blockBytes !== 4096
        || ![32, 64, 128, 256, 512].includes(dsdPerFrame)) {
        throw new Error('Unsupported DSF format');
    }

    const numBlocks = Math.ceil(sampleCount / (blockBytes * 8));
    const groupBytes = blockBytes * layout.channels;
    if (dataSize < BigInt(numBlocks * groupBytes)
        || header.readBigUInt64LE(12) < BigInt(DSF_HEADER_BYTES) + dataSize) {
        throw new Error('Truncated DSF data');
    }
    return {
        header, layout, sampleCount, dsdRate, dsdPerFrame, pcmRate, numBlocks, groupBytes,
        metadataOffset: Number(header.readBigUInt64LE(20)),
        audioEnd: DSF_HEADER_BYTES + Number(dataSize),
        framesPerBlock: blockBytes * 8 / dsdPerFrame,
        frameBytes: PCM_SAMPLE_BYTES * layout.channels,
        frames: Math.floor(sampleCount / dsdPerFrame),
    };
}

function makeWaveHeader(dsf) {
    const { layout, pcmRate, frameBytes, frames } = dsf;
    const dataBytes = frames * frameBytes;
    const extended = layout.channels > 2;
    const fmtBytes = extended ? 40 : 16;
    const riffBytes = 20 + fmtBytes;
    const padding = dataBytes % 2;
    const rf64 = dataBytes + riffBytes + padding > 0xffffffff;
    const header = Buffer.alloc(8 + riffBytes + (rf64 ? 36 : 0));
    header.write(rf64 ? 'RF64' : 'RIFF', 0);
    header.writeUInt32LE(rf64 ? 0xffffffff : header.length - 8 + dataBytes + padding, 4);
    header.write('WAVE', 8);

    const fmtStart = rf64 ? 48 : 12;
    if (rf64) {
        header.write('ds64', 12);
        header.writeUInt32LE(28, 16);
        header.writeBigUInt64LE(BigInt(header.length - 8 + dataBytes + padding), 20);
        header.writeBigUInt64LE(BigInt(dataBytes), 28);
        header.writeBigUInt64LE(BigInt(frames), 36);
    }

    header.write('fmt ', fmtStart);
    header.writeUInt32LE(fmtBytes, fmtStart + 4);
    header.writeUInt16LE(extended ? 0xfffe : 1, fmtStart + 8);
    header.writeUInt16LE(layout.channels, fmtStart + 10);
    header.writeUInt32LE(pcmRate, fmtStart + 12);
    header.writeUInt32LE(pcmRate * frameBytes, fmtStart + 16);
    header.writeUInt16LE(frameBytes, fmtStart + 20);
    header.writeUInt16LE(PCM_SAMPLE_BYTES * 8, fmtStart + 22);
    if (extended) {
        header.writeUInt16LE(22, fmtStart + 24);
        header.writeUInt16LE(PCM_SAMPLE_BYTES * 8, fmtStart + 26);
        header.writeUInt32LE(layout.mask, fmtStart + 28);
        // KSDATAFORMAT_SUBTYPE_PCM
        Buffer.from('0100000000001000800000aa00389b71', 'hex').copy(header, fmtStart + 32);
    }
    header.write('data', header.length - 8);
    header.writeUInt32LE(rf64 ? 0xffffffff : dataBytes, header.length - 4);
    return { header, dataBytes, totalBytes: header.length + dataBytes + padding };
}

function parseRange(header, totalBytes) {
    if (header === undefined) return { start: 0, end: totalBytes - 1 };
    const range = /^bytes=(\d*)-(\d*)$/.exec(header);
    if (!range || !(range[1] || range[2])) return null;

    if (!range[1]) {
        const suffix = Number(range[2]);
        return suffix > 0 ? { start: Math.max(0, totalBytes - suffix), end: totalBytes - 1 } : null;
    }
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), totalBytes - 1) : totalBytes - 1;
    return start <= end ? { start, end } : null;
}

async function* decodeRange(dsf, start, end, openRange, signal) {
    const { groupBytes, framesPerBlock, frameBytes, pcmRate, dsdPerFrame } = dsf;
    // Warm the filters on either side of the requested PCM bytes so seeks match sequential playback.
    const marginFrames = Math.ceil(pcmRate / 50);
    const firstFrame = Math.floor(start / frameBytes);
    const lastFrame = Math.floor(end / frameBytes);
    const firstBlock = Math.max(0, Math.floor((firstFrame - marginFrames) / framesPerBlock));
    const endBlock = Math.min(dsf.numBlocks, Math.ceil((lastFrame + 1 + marginFrames) / framesPerBlock));
    const rangeStart = DSF_HEADER_BYTES + firstBlock * groupBytes;
    const rangeEnd = DSF_HEADER_BYTES + endBlock * groupBytes;
    const sliceBytes = rangeEnd - rangeStart;
    const firstBlockFrame = firstBlock * framesPerBlock;
    const sliceSamples = Math.min(dsf.sampleCount, endBlock * framesPerBlock * dsdPerFrame)
        - firstBlockFrame * dsdPerFrame;
    const sliceHeader = Buffer.from(dsf.header);
    sliceHeader.writeBigUInt64LE(BigInt(DSF_HEADER_BYTES + sliceBytes), 12);
    sliceHeader.writeBigUInt64LE(0n, 20); // The ID3 tag is outside the audio slice.
    sliceHeader.writeBigUInt64LE(BigInt(sliceSamples), 64);
    sliceHeader.writeBigUInt64LE(BigInt(sliceBytes + 12), 84);

    const source = await openRange(rangeStart, rangeEnd - 1, signal);
    const child = spawn(ffmpegPath || 'ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-xerror', '-protocol_whitelist', 'pipe',
        '-f', 'dsf', '-i', 'pipe:0', '-map', '0:a:0', '-ar', String(pcmRate),
        '-c:a', 'pcm_s24le', '-f', 's24le', 'pipe:1',
    ], { signal, windowsHide: true });
    let diagnostic = '';
    child.stderr.on('data', chunk => { diagnostic = (diagnostic + chunk.toString()).slice(-2048); });
    const exited = new Promise(resolve => {
        child.once('error', resolve);
        child.once('close', code => resolve(code === 0 ? null : new Error(diagnostic.trim() || 'DSF decoding failed')));
    });

    const inputStream = Readable.from((async function* () {
        yield sliceHeader;
        for await (const chunk of source) yield chunk;
    })());
    const input = pipeline(inputStream, child.stdin, { signal }).catch(error => error);
    let skip = start - firstBlockFrame * frameBytes;
    let remaining = end - start + 1;

    try {
        for await (const chunk of child.stdout) {
            const begin = Math.min(skip, chunk.length);
            skip -= begin;
            const bytes = Math.min(chunk.length - begin, remaining);
            if (bytes > 0) {
                remaining -= bytes;
                yield chunk.subarray(begin, begin + bytes);
            }
        }
        const error = await exited || await input;
        if (error) throw error;
        if (remaining > 0) throw new Error('Incomplete DSF audio');
    } finally {
        source.destroy();
        child.kill();
    }
}

async function streamDsf(req, res, openRange) {
    const controller = new AbortController();
    const { signal } = controller;
    const cancel = () => controller.abort();
    res.once('close', cancel);
    try {
        const dsf = await readDsfHeader(openRange, signal);
        if (!dsf.frames) throw new Error('Empty DSF audio');
        const { header, totalBytes, dataBytes } = makeWaveHeader(dsf);
        const range = parseRange(req.headers.range, totalBytes);
        res.set('Accept-Ranges', 'bytes').set('Cache-Control', 'private, no-store');
        if (!range) return res.status(416).set('Content-Range', 'bytes */' + totalBytes).end();

        const { start, end } = range;
        res.status(req.headers.range === undefined ? 200 : 206)
            .type('audio/wav').set('Content-Length', String(end - start + 1));
        if (req.headers.range !== undefined) res.set('Content-Range', 'bytes ' + start + '-' + end + '/' + totalBytes);
        if (req.method === 'HEAD') return res.end();

        const wave = Readable.from((async function* () {
            if (start < header.length) yield header.subarray(start, end + 1);
            const dataStart = Math.max(0, start - header.length);
            const dataEnd = Math.min(end - header.length, dataBytes - 1);
            if (dataStart <= dataEnd) yield* decodeRange(dsf, dataStart, dataEnd, openRange, signal);
            if (end === header.length + dataBytes) yield Buffer.alloc(1); // RIFF word alignment.
        })());
        await pipeline(wave, res, { signal });
    } catch (error) {
        if (signal.aborted && error.name === 'AbortError') return;
        throw error;
    } finally {
        res.off('close', cancel);
    }
}

module.exports = { isDsfTrack, readDsfBytes, readDsfHeader, streamDsf };
