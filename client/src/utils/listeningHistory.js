const DATABASE = 'driveplayer-listening-history';
const TRACKS = 'daily-tracks';
let openingDatabase;

export const LISTENING_HISTORY_UPDATED = 'driveplayer-listening-history-updated';

function openDatabase() {
    if (openingDatabase) return openingDatabase;

    openingDatabase = new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore(TRACKS, { keyPath: ['account', 'day', 'trackId'] });
            store.createIndex('account', 'account');
        };
        request.onsuccess = () => {
            const database = request.result;
            database.onversionchange = () => {
                database.close();
                openingDatabase = undefined;
            };
            resolve(database);
        };
        request.onerror = () => reject(request.error);
    }).catch(error => {
        openingDatabase = undefined;
        throw error;
    });
    return openingDatabase;
}

export function listeningDay(date = new Date()) {
    return date.getFullYear() * 10_000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function artistKey(artist) {
    const key = artist?.trim().toLowerCase();
    return key === 'unknown artist' ? '' : key;
}

export async function addListeningTime(account, track, secondsByDay) {
    const database = await openDatabase();
    const lastPlayed = Date.now();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction(TRACKS, 'readwrite');
        const store = transaction.objectStore(TRACKS);
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);

        for (const [day, seconds] of secondsByDay) {
            const request = store.get([account, day, track.id]);
            request.onsuccess = () => {
                const previous = request.result;
                store.put({
                    account,
                    day,
                    trackId: track.id,
                    title: track.title || previous?.title,
                    artist: track.artist || previous?.artist,
                    seconds: (previous?.seconds || 0) + seconds,
                    lastPlayed: Math.max(previous?.lastPlayed || 0, lastPlayed),
                });
            };
        }
    });
    window.dispatchEvent(new Event(LISTENING_HISTORY_UPDATED));
}

export async function readListeningHistory(account) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
        const request = database.transaction(TRACKS).objectStore(TRACKS).index('account').getAll(account);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export function recentlyPlayed(history, limit = 8) {
    const tracks = new Map();
    for (const entry of history) {
        const previous = tracks.get(entry.trackId);
        if (previous && previous.lastPlayed >= entry.lastPlayed) continue;
        tracks.set(entry.trackId, {
            id: entry.trackId,
            name: entry.title || previous?.name || 'Unknown title',
            title: entry.title || previous?.title,
            artist: entry.artist || previous?.artist,
            lastPlayed: entry.lastPlayed,
        });
    }
    return Array.from(tracks.values()).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, limit);
}

export function summarizeListening(history, days, now = new Date()) {
    const cutoff = new Date(now);
    if (days) cutoff.setDate(cutoff.getDate() - days + 1);
    const firstDay = days ? listeningDay(cutoff) : 0;
    const lastDay = listeningDay(now);
    const tracks = new Map();
    let seconds = 0;

    for (const entry of history) {
        if (entry.day < firstDay || entry.day > lastDay) continue;
        const previous = tracks.get(entry.trackId);
        tracks.set(entry.trackId, {
            id: entry.trackId,
            title: entry.title || previous?.title,
            artist: entry.artist || previous?.artist,
            seconds: (previous?.seconds || 0) + entry.seconds,
        });
        seconds += entry.seconds;
    }

    const rankedTracks = Array.from(tracks.values()).sort((a, b) => b.seconds - a.seconds);
    const artists = new Map();
    for (const track of rankedTracks) {
        if (!track.artist) continue;
        const key = track.artist.toLowerCase();
        const previous = artists.get(key);
        artists.set(key, {
            id: key,
            name: previous?.name || track.artist,
            trackId: previous?.trackId || track.id,
            seconds: (previous?.seconds || 0) + track.seconds,
        });
    }

    return {
        seconds,
        trackCount: tracks.size,
        artistCount: artists.size,
        topTracks: rankedTracks.slice(0, 5),
        topArtists: Array.from(artists.values()).sort((a, b) => b.seconds - a.seconds).slice(0, 5),
    };
}
