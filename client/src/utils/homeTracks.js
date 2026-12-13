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
