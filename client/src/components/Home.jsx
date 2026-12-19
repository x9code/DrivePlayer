import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import DesktopHome from './DesktopHome';
import MobileHome from './MobileHome';
import { isAudioTrack } from '../utils/format';
import StartupStatus from './StartupStatus';
import { selectHomeAlbums, shuffleNamedAlbums } from '../utils/albums';
import { selectHomeTracks } from '../utils/homeTracks';
import { shuffled } from '../utils/shuffle';

const API_BASE = import.meta.env.VITE_API_URL || '';
const emptyLibrary = { folderId: null, albums: [], songs: [] };

export default function Home({ mobile, rootFolderId, listeningRecords, playCounts, loading, ...props }) {
    const [{ folderId, albums, songs }, setLibrary] = useState(emptyLibrary);
    const { picks, personalized } = useMemo(() => selectHomeAlbums(albums, listeningRecords), [albums, listeningRecords]);
    const { mixes, trending } = useMemo(() => selectHomeTracks(songs, listeningRecords ?? [], playCounts),
        [songs, listeningRecords, playCounts]);

    useEffect(() => {
        if (!rootFolderId) return;

        const request = new AbortController();
        axios.get(`${API_BASE}/api/files/recursive`, { params: { folderId: rootFolderId }, signal: request.signal, timeout: 10000 })
            .then(({ data }) => {
                if (request.signal.aborted) return;
                const tracks = data.files.filter(isAudioTrack);
                setLibrary({ folderId: rootFolderId, albums: shuffleNamedAlbums(tracks), songs: shuffled(tracks) });
            })
            .catch(error => {
                if (request.signal.aborted) return;
                setLibrary({ ...emptyLibrary, folderId: rootFolderId });
                console.error('Could not load Home recommendations:', error);
            });

        return () => request.abort();
    }, [rootFolderId]);

    if (loading || (rootFolderId && folderId !== rootFolderId)) return <StartupStatus />;

    const Layout = mobile ? MobileHome : DesktopHome;
    return <Layout {...props} songs={songs} playCounts={playCounts} mixes={mixes} trending={trending}
        picks={picks} personalized={personalized} />;
}
