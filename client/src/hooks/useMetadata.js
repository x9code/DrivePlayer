import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { cleanTitle } from '../utils/format';

const API_BASE = import.meta.env.VITE_API_URL || '';
const EMPTY_METADATA = { title: null, artist: null, album: null };

export function useMetadata(song) {
    const [result, setResult] = useState(null);
    const songId = song?.id;
    const metadataReady = Boolean(result && result.songId === songId);
    const meta = metadataReady ? result.data ?? EMPTY_METADATA : EMPTY_METADATA;

    useEffect(() => {
        if (!songId) return;
        const request = new AbortController();

        axios.get(`${API_BASE}/api/metadata/${songId}`, { params: { tempo: 1 }, signal: request.signal })
            .then(({ data }) => {
                if (!request.signal.aborted) setResult({ songId, data });
            })
            .catch(err => {
                if (!request.signal.aborted) {
                    setResult({ songId, data: null });
                    console.error('Metadata fetch error:', err);
                }
            });
        return () => request.abort();
    }, [songId]);

    const displayMeta = useMemo(() => {
        if (!song) return { title: '', artist: '' };

        const cleaned = cleanTitle(song.name);

        // Priority: 1. song.title (from App/List), 2. meta.title (fetched), 3. cleaned filename
        const title = song.title || meta.title || cleaned;
        const artist = song.artist || meta.artist || 'Unknown Artist';
        const album = song.album || meta.album || 'Unknown Album';

        return { title, artist, album };
    }, [song, meta]);

    return { meta, displayMeta, metadataReady };
}
