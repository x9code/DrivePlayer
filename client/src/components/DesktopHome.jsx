import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { IoDiscOutline, IoMusicalNotes, IoPlay, IoTimeOutline } from 'react-icons/io5';
import DesktopRail from './DesktopRail';
import HorizontalFolderNavigation from './HorizontalFolderNavigation';
import PlaylistCover from './PlaylistCover';
import { selectHomeAlbums, shuffleNamedAlbums } from '../utils/albums';
import { cleanTitle } from '../utils/format';
import { selectHomeTracks } from '../utils/homeTracks';
import { shuffled } from '../utils/shuffle';

const API_BASE = import.meta.env.VITE_API_URL || '';

function DesktopTrackRail({ title, labelId, tracks, currentSongId, onPlay, action, className = '' }) {
    return (
        <DesktopRail title={title} labelId={labelId} className={`desktop-recent-grid ${className}`} action={action}>
            {tracks.map(track => (
                <button key={track.id} type="button" className="desktop-recent-track"
                    data-current={currentSongId === track.id} onClick={() => onPlay(track, tracks)}>
                    <span className="desktop-recent-art">
                        <IoMusicalNotes aria-hidden="true" />
                        <img src={`${API_BASE}/api/thumbnail/${encodeURIComponent(track.id)}`} alt="" loading="lazy"
                            onError={event => { event.currentTarget.hidden = true; }} />
                        <span className="desktop-recent-play"><IoPlay size={16} aria-hidden="true" /></span>
                    </span>
                    <span className="desktop-track-copy">
                        <strong>{track.title || cleanTitle(track.name)}</strong>
                        {track.artist && <span>{track.artist}</span>}
                    </span>
                </button>
            ))}
        </DesktopRail>
    );
}

export default function DesktopHome({
    rootFolderId, folders, playlists, recentTracks, listeningRecords, playCounts, currentSong, onPlayTrack, onNavigate, loading,
    onManagePlaylists, onFolderClick, onFolderPlay, onCoverUpload, uploadingFolderId, refreshTrigger, children,
}) {
    const [{ albums, songs }, setLibrary] = useState({ albums: [], songs: [] });
    const { picks, personalized } = useMemo(() => selectHomeAlbums(albums, listeningRecords), [albums, listeningRecords]);
    const { mixes, trending } = useMemo(() => selectHomeTracks(songs, listeningRecords ?? [], playCounts),
        [songs, listeningRecords, playCounts]);

    useEffect(() => {
        if (!rootFolderId) return;

        const request = new AbortController();
        axios.get(`${API_BASE}/api/files/recursive`, { params: { folderId: rootFolderId }, signal: request.signal })
            .then(({ data }) => {
                if (request.signal.aborted) return;
                const tracks = data.files.filter(file => file.id && file.mimeType !== 'application/vnd.google-apps.folder');
                setLibrary({ albums: shuffleNamedAlbums(tracks), songs: shuffled(tracks) });
            })
            .catch(error => {
                if (!request.signal.aborted) console.error('Could not load Home recommendations:', error);
            });

        return () => request.abort();
    }, [rootFolderId]);

    return (
        <div className="desktop-home">
            <h1>Home</h1>
            {recentTracks.length > 0 ? (
                <DesktopTrackRail title="Recently played" labelId="desktop-recent-title" tracks={recentTracks}
                    currentSongId={currentSong?.id} onPlay={onPlayTrack}
                    action={<button type="button" className="desktop-text-button" onClick={() => onNavigate('recents')}>View history</button>} />
            ) : (
                <section className="desktop-section" aria-labelledby="desktop-recent-title">
                    <div className="desktop-section-header"><h2 id="desktop-recent-title">Recently played</h2></div>
                    <div className="desktop-recent-empty">
                        <IoTimeOutline size={22} aria-hidden="true" />
                        <p>Tracks you play in this browser will appear here.</p>
                    </div>
                </section>
            )}

            {picks.length > 0 && (
                <DesktopRail title={personalized ? 'Albums for you' : 'Random albums'}
                    labelId="desktop-albums-title" className="desktop-cover-grid">
                    {picks.map(album => (
                        <button key={album.name} type="button" className="desktop-cover-card"
                            onClick={() => onFolderClick(`lib:album:${encodeURIComponent(album.name)}`)}>
                            <span className="desktop-cover-art desktop-album-art">
                                <IoDiscOutline size={36} aria-hidden="true" />
                                {album.firstSongId && <img className="desktop-custom-art"
                                    src={`${API_BASE}/api/thumbnail/${encodeURIComponent(album.firstSongId)}`} alt="" loading="lazy"
                                    onError={event => { event.currentTarget.hidden = true; }} />}
                            </span>
                            <strong>{album.name}</strong>
                            <span>{album.songs[0].artist || `${album.count} ${album.count === 1 ? 'track' : 'tracks'}`}</span>
                        </button>
                    ))}
                </DesktopRail>
            )}

            <DesktopRail title="Your playlists" labelId="desktop-playlists-title" className="desktop-cover-grid"
                action={<button type="button" className="desktop-text-button" onClick={onManagePlaylists}>Manage playlists</button>}>
                {playlists.map(playlist => (
                    <button key={playlist.id} type="button" className="desktop-cover-card" onClick={() => onNavigate(playlist.id)}>
                        <PlaylistCover playlist={playlist} className="desktop-cover-art" refreshTrigger={refreshTrigger} />
                        <strong>{playlist.name}</strong>
                        <span>{playlist.songs?.length || 0} {playlist.songs?.length === 1 ? 'track' : 'tracks'}</span>
                    </button>
                ))}
            </DesktopRail>

            {mixes.length > 0 && (
                <DesktopTrackRail title="Song mixes" labelId="desktop-mixes-title" className="desktop-song-grid"
                    tracks={mixes} currentSongId={currentSong?.id} onPlay={onPlayTrack} />
            )}

            {trending.length > 0 && (
                <DesktopTrackRail title="Trending songs for you" labelId="desktop-trending-title" className="desktop-song-grid"
                    tracks={trending} currentSongId={currentSong?.id} onPlay={onPlayTrack} />
            )}

            {children}
            {loading && <p role="status" className="desktop-dimmed">Loading your Drive library…</p>}

            {folders.length > 0 && <HorizontalFolderNavigation
                folders={folders} onFolderClick={onFolderClick} onFolderPlay={onFolderPlay} onCoverUpload={onCoverUpload}
                uploadingFolderId={uploadingFolderId} refreshTrigger={refreshTrigger} />}
        </div>
    );
}
