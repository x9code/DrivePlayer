import { useState, useEffect, useMemo } from 'react';
import axios from '../utils/apiClient';
import { cleanTitle, isDsfSong } from '../utils/format';

const API_BASE = import.meta.env.VITE_API_URL || '';
const EMPTY_METADATA = { title: null, artist: null, album: null };
const knownTag = value => typeof value === 'string' && value.trim()
    && !/^(unknown(?: artist| album| title)?|loading\.\.\.)$/i.test(value.trim());

export function useMetadata(song) {
    const [result, setResult] = useState(null);
    const songId = song?.id;
    const meta = result?.songId === songId && result?.data ? result.data : EMPTY_METADATA;

    useEffect(() => {
        if (!songId) return;
        const request = new AbortController();

        axios.get(`${API_BASE}/api/metadata/${songId}`, { signal: request.signal })
            .then(({ data }) => {
                if (!request.signal.aborted) setResult({ songId, data });
            })
            .catch(err => {
                if (!request.signal.aborted) {
                    console.error('Metadata fetch error:', err);
                    setResult({ songId, data: null });
                }
            });
        return () => request.abort();
    }, [songId]);

    const displayMeta = useMemo(() => {
        if (!song) return { title: '', artist: '' };

        const cleaned = cleanTitle(song.name);

        if (isDsfSong(song)) {
            // Prefer the refreshed tags over legacy filename-derived library entries.
            const title = [meta.title, song.title].find(value => knownTag(value) && !/\.dsf$/i.test(value.trim()));
            return {
                title: title || cleaned,
                artist: [meta.artist, song.artist].find(knownTag) || 'Unknown Artist',
                album: [meta.album, song.album].find(knownTag) || 'Unknown Album',
            };
        }

        // Priority: 1. song.title (from App/List), 2. meta.title (fetched), 3. cleaned filename
        const title = song.title || meta.title || cleaned;
        const artist = song.artist || meta.artist || 'Unknown Artist';
        const album = song.album || meta.album || 'Unknown Album';

        return { title, artist, album };
    }, [song, meta]);

    return { meta, displayMeta, metadataLoading: Boolean(songId && result?.songId !== songId) };
}
