const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
const DURATION_TOLERANCE_SECONDS = 2;

function normalizeTag(value) {
    return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

function trackKey(file) {
    const title = normalizeTag(file.title);
    const artist = normalizeTag(file.artist);
    if (!title || title === 'unknown title' || !artist || artist === 'unknown artist') return null;
    return JSON.stringify([title, artist]);
}

function groupExactCopies(files, preferredId) {
    const results = [];
    const copies = new Map();

    for (const file of files) {
        const checksum = file.md5Checksum;
        const isFolder = file.mimeType === FOLDER_MIME_TYPE;
        const metadata = isFolder ? null : trackKey(file);
        const duration = Number(file.duration) || 0;
        if (isFolder || typeof checksum !== 'string' || !/^[0-9a-f]{32}$/i.test(checksum)) {
            results.push({ file, metadata, duration });
            continue;
        }

        const key = `${checksum.toLowerCase()}:${file.size ?? ''}`;
        const group = copies.get(key);
        if (!group) {
            const entry = { file, metadata, duration };
            copies.set(key, entry);
            results.push(entry);
            continue;
        }

        if (!group.metadata && metadata) {
            group.metadata = metadata;
            group.duration = duration;
            if (group.file.id !== preferredId) group.file = file;
        }
        if (file.id === preferredId) group.file = file;
    }

    return results;
}

export function groupDuplicateFiles(files, preferredId) {
    const results = [];
    const tracks = new Map();

    for (const { file, metadata, duration } of groupExactCopies(files, preferredId)) {
        if (!metadata) {
            results.push(file);
            continue;
        }

        if (!tracks.has(metadata)) tracks.set(metadata, []);

        const versions = tracks.get(metadata);
        const match = versions.find(version =>
            !version.duration || !duration || Math.abs(version.duration - duration) <= DURATION_TOLERANCE_SECONDS);

        if (!match) {
            versions.push({ index: results.length, duration });
            results.push(file);
        } else {
            if (!match.duration) match.duration = duration;
            if (file.id === preferredId) results[match.index] = file;
        }
    }

    return results;
}
