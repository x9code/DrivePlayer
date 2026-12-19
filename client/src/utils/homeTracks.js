import { groupDuplicateFiles } from './duplicateFiles.js';
import { artistKey, listeningDay } from './listeningHistory.js';

const SHELF_SIZE = 24;

export function selectHomeTracks(songs, history = [], playCounts = {}, today = new Date()) {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    const firstDay = listeningDay(start);
    const lastDay = listeningDay(today);
    const artistsByTrack = new Map(songs.map(song => [song.id, artistKey(song.artist)]));
    const timeByArtist = new Map();
    const recentTimeByTrack = new Map();

    for (const { trackId, artist, seconds, day } of history) {
        if (!(seconds > 0) || day > lastDay) continue;
        const key = artistsByTrack.get(trackId) || artistKey(artist);
        if (key) timeByArtist.set(key, (timeByArtist.get(key) || 0) + seconds);
        if (day >= firstDay) recentTimeByTrack.set(trackId, (recentTimeByTrack.get(trackId) || 0) + seconds);
    }

    const ranked = songs.map(song => ({
        song,
        recentTime: recentTimeByTrack.get(song.id) || 0,
        artistTime: timeByArtist.get(artistsByTrack.get(song.id)) || 0,
        plays: playCounts[song.id] || 0,
        added: Date.parse(song.createdTime) || 0,
    }));

    const mixes = [...ranked]
        .sort((a, b) => Number(a.recentTime > 0) - Number(b.recentTime > 0) || b.artistTime - a.artistTime)
        .slice(0, SHELF_SIZE)
        .map(({ song }) => song);

    const trending = ranked
        .sort((a, b) => b.recentTime - a.recentTime || b.plays - a.plays || b.artistTime - a.artistTime || b.added - a.added)
        .slice(0, SHELF_SIZE)
        .map(({ song }) => song);

    return { mixes, trending };
}

export function selectSpeedDial(songs, recent, playCounts) {
    // Recent metadata can be newer than the recursive Drive listing, especially for DSF.
    const catalog = new Map(songs.map(song => [song.id, song]));
    const recency = new Map();
    recent.forEach((track, index) => {
        recency.set(track.id, recent.length - index);
        catalog.set(track.id, { ...catalog.get(track.id), ...track });
    });

    const ranked = [...catalog.values()]
        .filter(track => playCounts[track.id] > 0 || recency.has(track.id))
        .sort((a, b) => (playCounts[b.id] || 0) - (playCounts[a.id] || 0)
            || (recency.get(b.id) || 0) - (recency.get(a.id) || 0)
            || a.id.localeCompare(b.id));
    const played = groupDuplicateFiles(ranked).slice(0, 27);
    if (played.length >= 9) return played;

    // Draw from the other end of the shuffled library so the first mix stays distinct.
    const unplayed = songs.filter(track => !playCounts[track.id] && !recency.has(track.id)).reverse();
    return groupDuplicateFiles([...played, ...unplayed]).slice(0, 9);
}
