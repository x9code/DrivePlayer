const SAMPLE_BYTES = 3 * 1024 * 1024;
const FRAME_SECONDS = 0.01;

export function readBpm(value) {
    const bpm = Number(value);
    return bpm >= 35 && bpm <= 300 ? bpm : null;
}

async function readSample(url, signal) {
    const response = await fetch(url, {
        headers: { Range: `bytes=0-${SAMPLE_BYTES - 1}` },
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    const length = Number(response.headers.get('content-length'));
    if (!response.body || !response.ok || length > SAMPLE_BYTES || (response.status !== 206 && !length)) {
        await response.body?.cancel();
        return null;
    }

    const reader = response.body.getReader();
    const sample = new Uint8Array(SAMPLE_BYTES);
    let size = 0;
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done) return sample.buffer.slice(0, size);
            if (size + value.length > sample.length) {
                await reader.cancel();
                return null;
            }
            sample.set(value, size);
            size += value.length;
        }
    } finally {
        reader.releaseLock();
    }
}

function buildOnsets(samples, frameSize, sampleRate) {
    const frameCount = Math.floor(Math.min(samples.length, 20 * sampleRate) / frameSize);
    const onsets = new Float32Array(frameCount);
    const lowPass = 1 - Math.exp(-2 * Math.PI * 180 / sampleRate);
    let bass = 0;
    let previousBass = 0;
    let previousFull = 0;

    for (let frame = 0; frame < frameCount; frame++) {
        let bassPower = 0;
        let fullPower = 0;
        const end = (frame + 1) * frameSize;
        for (let index = end - frameSize; index < end; index++) {
            const sample = samples[index];
            bass += lowPass * (sample - bass);
            bassPower += bass * bass;
            fullPower += sample * sample;
        }
        const bassLevel = Math.log1p(30 * Math.sqrt(bassPower / frameSize));
        const fullLevel = Math.log1p(15 * Math.sqrt(fullPower / frameSize));
        onsets[frame] = Math.max(0, bassLevel - previousBass) + 0.5 * Math.max(0, fullLevel - previousFull);
        previousBass = bassLevel;
        previousFull = fullLevel;
    }
    return onsets;
}

function correlate(onsets, lag, mean) {
    let overlap = 0;
    let firstPower = 0;
    let secondPower = 0;
    for (let index = lag; index < onsets.length; index++) {
        const first = onsets[index - lag] - mean;
        const second = onsets[index] - mean;
        overlap += first * second;
        firstPower += first * first;
        secondPower += second * second;
    }
    const power = Math.sqrt(firstPower * secondPower);
    return power > 0 ? overlap / power : 0;
}

function harmonicScore(correlations, lag, radius) {
    let strongest = -1;
    for (let index = lag - radius; index <= lag + radius; index++) {
        strongest = Math.max(strongest, correlations[index]);
    }
    return strongest;
}

export function estimateTrackTempo(buffer) {
    if (buffer.duration < 6) return null;

    const frameSize = Math.round(buffer.sampleRate * FRAME_SECONDS);
    const frameSeconds = frameSize / buffer.sampleRate;
    const onsets = buildOnsets(buffer.getChannelData(0), frameSize, buffer.sampleRate);
    const mean = onsets.reduce((sum, onset) => sum + onset, 0) / onsets.length;
    if (mean < 0.001) return null;

    const shortestLag = Math.round(60 / (190 * frameSeconds));
    const longestLag = Math.round(60 / (55 * frameSeconds));
    const correlations = new Float32Array((longestLag + 1) * 8 + 5);
    for (let lag = shortestLag - 1; lag < correlations.length; lag++) {
        correlations[lag] = correlate(onsets, lag, mean);
    }
    const scores = new Float32Array(longestLag + 2);
    for (let lag = shortestLag - 1; lag <= longestLag + 1; lag++) {
        // Look for a pattern that repeats over several beats, including syncopated tracks.
        scores[lag] = 0.42 * correlations[lag]
            + 0.24 * harmonicScore(correlations, lag * 2, 1)
            + 0.15 * harmonicScore(correlations, lag * 3, 1)
            + 0.12 * harmonicScore(correlations, lag * 4, 2)
            + 0.07 * harmonicScore(correlations, lag * 8, 4);
    }

    const peaks = [];
    for (let lag = shortestLag; lag <= longestLag; lag++) {
        if (scores[lag] >= scores[lag - 1] && scores[lag] >= scores[lag + 1]) peaks.push(lag);
    }
    const strongest = peaks.reduce((best, lag) => scores[lag] > scores[best] ? lag : best, 0);
    if (scores[strongest] < 0.2) return null;

    // A comparable peak at half the interval can distinguish the beat from its two-beat repeat.
    const peak = peaks.find(lag => Math.abs(lag * 2 - strongest) <= 2 && scores[lag] >= scores[strongest] * 0.88) ?? strongest;
    const before = scores[peak - 1];
    const after = scores[peak + 1];
    const curve = before - 2 * scores[peak] + after;
    const period = (peak + (curve ? (before - after) / (2 * curve) : 0)) * frameSeconds;

    let phaseX = 0;
    let phaseY = 0;
    for (let index = 0; index < onsets.length; index++) {
        const phase = (index * frameSeconds / period) * 2 * Math.PI;
        phaseX += Math.cos(phase) * onsets[index];
        phaseY += Math.sin(phase) * onsets[index];
    }
    const offset = Math.atan2(phaseY, phaseX) / (2 * Math.PI) * period;
    return { bpm: 60 / period, offset };
}

export async function getTrackTempo(urls, signal) {
    const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineContext) return null;

    for (const url of new Set(urls)) {
        if (!url || signal.aborted) continue;
        try {
            const sample = await readSample(url, signal);
            if (!sample?.byteLength || signal.aborted) continue;
            const buffer = await new OfflineContext(1, 1, 11025).decodeAudioData(sample);
            return signal.aborted ? null : estimateTrackTempo(buffer);
        } catch {
            // The signed URL or audio container may not expose a decodable byte range.
        }
    }
    return null;
}
