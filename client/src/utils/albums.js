import { artistKey } from './listeningHistory.js';
import { shuffled } from './shuffle.js';

export const UNKNOWN_ALBUM = 'Unknown Album';

export function groupAlbums(files) {
    const albums = new Map();

    for (const file of files) {
        if (file.mimeType === 'application/vnd.google-apps.folder') continue;

        const name = file.album || UNKNOWN_ALBUM;
        if (!albums.has(name)) {
            albums.set(name, { name, count: 0, firstSongId: null, songs: [] });
        }
        const album = albums.get(name);
        album.count++;
        album.songs.push(file);
        if (!album.firstSongId && file.id) album.firstSongId = file.id;
    }

    return [...albums.values()];
}

export function shuffleNamedAlbums(files) {
    return shuffled(groupAlbums(files).filter(album => album.name !== UNKNOWN_ALBUM));
}

export function selectHomeAlbums(albums, history) {
    if (!history?.length) return { picks: albums.slice(0, 5), personalized: false };

    const tracks = new Map();
    for (const album of albums) {
        for (const song of album.songs) {
            tracks.set(song.id, { album: album.name, artist: artistKey(song.artist) });
        }
    }

    const artistSeconds = new Map();
    const albumSeconds = new Map();
    for (const { trackId, artist, seconds } of history) {
        if (!(seconds > 0)) continue;

        const track = tracks.get(trackId);
        const key = track?.artist || artistKey(artist);
        if (key) artistSeconds.set(key, (artistSeconds.get(key) || 0) + seconds);
        if (track) albumSeconds.set(track.album, (albumSeconds.get(track.album) || 0) + seconds);
    }

    const ranked = albums.map(album => {
        const playedSeconds = albumSeconds.get(album.name) || 0;
        let affinity = playedSeconds;
        for (const song of album.songs) {
            affinity = Math.max(affinity, artistSeconds.get(artistKey(song.artist)) || 0);
        }
        return { album, affinity, playedSeconds };
    });
    // Keep equally relevant albums in the visit's shuffled order, with unplayed albums first.
    ranked.sort((a, b) => b.affinity - a.affinity || Number(a.playedSeconds > 0) - Number(b.playedSeconds > 0));

    return {
        picks: ranked.slice(0, 5).map(({ album }) => album),
        personalized: (ranked[0]?.affinity || 0) > 0,
    };
}
