import { useEffect, useMemo, useState } from 'react';
import axios from '../utils/apiClient';
import DesktopHome from './DesktopHome';
import MobileHome from './MobileHome';
import { isAudioTrack } from '../utils/format';
import StartupStatus from './StartupStatus';
import { selectHomeAlbums, shuffleNamedAlbums } from '../utils/albums';
import { selectHomeTracks, selectSpeedDial } from '../utils/homeTracks';
import { shuffled } from '../utils/shuffle';

const API_BASE = import.meta.env.VITE_API_URL || '';
const ALBUM_BATCH = 24;
const emptyLibrary = { folderId: null, albums: [], songs: [] };

export default function Home({ mobile, rootFolderId, listeningRecords, playCounts, recentTracks, loading, ...props }) {
    const [{ folderId, albums, songs }, setLibrary] = useState(emptyLibrary);
    const dial = useMemo(() => selectSpeedDial(songs, recentTracks, playCounts), [songs, recentTracks, playCounts]);
    const { picks, personalized } = useMemo(() => selectHomeAlbums(albums, listeningRecords), [albums, listeningRecords]);
    // Add another batch before the end, without mounting hundreds of covers on first load.
    const [albumLimit, setAlbumLimit] = useState(ALBUM_BATCH);
    const onAlbumScroll = ({ currentTarget }) => {
        const { scrollLeft, clientWidth, scrollWidth } = currentTarget;
        if (albumLimit < picks.length && scrollLeft + 2 * clientWidth >= scrollWidth) {
            setAlbumLimit(albumLimit + ALBUM_BATCH);
        }
    };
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
    return <Layout {...props} dial={dial} recentTracks={recentTracks.slice(0, 16)} mixes={mixes} trending={trending}
        picks={picks.slice(0, albumLimit)} onAlbumScroll={onAlbumScroll} personalized={personalized} />;
}
