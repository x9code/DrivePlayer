const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '');

function durationInSeconds(value) {
    if (typeof value === 'string' && value.includes(':')) {
        return value.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
    }
    return Number(value);
}

function matchesTrack(track, candidate) {
    const title = normalize(candidate.title ?? candidate.trackName ?? candidate.track_name);
    const artist = normalize(candidate.artist ?? candidate.artistName ?? candidate.artist_name);
    const candidateDuration = durationInSeconds(candidate.duration ?? candidate.totalDuration);

    return title === normalize(track.title) && artist === normalize(track.artist)
        && (!track.duration || !candidateDuration || Math.abs(track.duration - candidateDuration) <= 5);
}

async function fetchLyricsFile(url, signal) {
    const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
    });
    return response.ok ? response : null;
}

async function fetchJson(url, signal) {
    const response = await fetchLyricsFile(url, signal);
    return response?.json();
}

async function fromLrcRed(renderer, track, signal) {
    const params = new URLSearchParams({ track: track.title, artist: track.artist });
    if (track.album) params.set('album', track.album);
    if (track.duration) params.set('duration', Math.round(track.duration));
    const result = await fetchJson(`https://lrc.red/match.json?${params}`, signal);
    const hit = result?.hits?.find(candidate => candidate.isrc && matchesTrack(track, candidate));
    if (!hit) return;

    const song = await fetchJson(`https://lrc.red/s/${encodeURIComponent(hit.isrc)}.song.json`, signal);
    if (!song || !matchesTrack(track, song)) return;

    const parsed = typeof song.source === 'string' ? renderer.parseTTML(song.source) : null;
    return {
        source: 'lrc.red',
        lines: parsed?.lines?.length ? parsed.lines : renderer.parseLrcRedJson(song),
        byModel: song.byModel === true,
    };
}

async function fromBiniLyrics(renderer, track, signal) {
    const params = new URLSearchParams({ track: track.title, artist: track.artist });
    if (track.album) params.set('album', track.album);
    if (track.duration) params.set('duration', Math.round(track.duration));
    const result = await fetchJson(`https://lyrics-api.binimum.org/?${params}`, signal);
    const match = result?.results?.find(candidate => candidate.lyricsUrl && matchesTrack(track, candidate));
    if (!match) return;

    const url = new URL(match.lyricsUrl);
    if (url.protocol !== 'https:' || (url.hostname !== 'lrc.red' && !url.hostname.endsWith('.binimum.org'))) return;

    const ttml = await fetchLyricsFile(url, signal);
    if (ttml) return { source: 'BiniLyrics', lines: renderer.parseTTML(await ttml.text())?.lines };
}

async function fromLyricsPlus(renderer, track, signal) {
    const params = new URLSearchParams({ title: track.title, artist: track.artist });
    if (track.album) params.set('album', track.album);
    if (track.duration) params.set('duration', Math.round(track.duration));
    const result = await fetchJson(`https://lyricsplus.binimum.org/v2/lyrics/get?${params}`, signal);
    if (result?.metadata && matchesTrack(track, result.metadata)) {
        return { source: 'Lyrics+', lines: renderer.convertKPoeLyrics(result) };
    }
}

async function fromLrclib(renderer, track, signal) {
    const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    const songs = await fetchJson(`https://lrclib.net/api/search?${params}`, signal);
    if (!Array.isArray(songs)) return;

    const matches = songs.filter(candidate => matchesTrack(track, candidate));
    const isAlbum = song => track.album && normalize(song.albumName) === normalize(track.album);
    const match = matches.find(song => song.syncedLyrics && isAlbum(song))
        ?? matches.find(song => song.syncedLyrics)
        ?? matches.find(song => song.plainLyrics && isAlbum(song))
        ?? matches.find(song => song.plainLyrics);
    if (!match) return;

    const synced = renderer.parseLrcSubtitles(match.syncedLyrics);
    const lines = synced.length ? synced : renderer.convertKPoeLyrics({
        type: 'Line',
        lyrics: match.plainLyrics?.split('\n').filter(line => line.trim()).map(text => ({ text, time: 0 })),
    });
    return { source: 'LRCLIB', lines };
}

export function lookupLyricsSources(renderer, track, signal, onResult) {
    if (!normalize(track.title) || !normalize(track.artist)) return Promise.resolve();

    return Promise.allSettled([fromLrcRed, fromBiniLyrics, fromLyricsPlus, fromLrclib].map(async provider => {
        const result = await provider(renderer, track, signal);
        if (!signal.aborted && result?.lines?.length) await onResult(result);
    }));
}
