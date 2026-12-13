import { IoMusicalNotes, IoPlay, IoTimeOutline } from 'react-icons/io5';
import DesktopRail from './DesktopRail';
import HorizontalFolderNavigation from './HorizontalFolderNavigation';
import PlaylistCover from './PlaylistCover';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function DesktopHome({
    folders, playlists, recentTracks, currentSong, onPlayRecent, onNavigate, loading,
    onFolderClick, onFolderPlay, onCoverUpload, uploadingFolderId, refreshTrigger, children,
}) {
    return (
        <div className="desktop-home">
            <h1>Home</h1>
            {recentTracks.length > 0 ? (
                <DesktopRail title="Recently played" labelId="desktop-recent-title" className="desktop-recent-grid"
                    action={<button type="button" className="desktop-text-button" onClick={() => onNavigate('recents')}>View history</button>}>
                    {recentTracks.map(track => (
                        <button key={track.id} type="button" className="desktop-recent-track"
                            data-current={currentSong?.id === track.id} onClick={() => onPlayRecent(track)}>
                            <span className="desktop-recent-art">
                                <IoMusicalNotes aria-hidden="true" />
                                <img src={`${API_BASE}/api/thumbnail/${encodeURIComponent(track.id)}`} alt="" loading="lazy"
                                    onError={event => { event.currentTarget.hidden = true; }} />
                                <span className="desktop-recent-play"><IoPlay size={16} aria-hidden="true" /></span>
                            </span>
                            <span className="desktop-track-copy">
                                <strong>{track.title || track.name}</strong>
                                {track.artist && <span>{track.artist}</span>}
                            </span>
                        </button>
                    ))}
                </DesktopRail>
            ) : (
                <section className="desktop-section" aria-labelledby="desktop-recent-title">
                    <div className="desktop-section-header"><h2 id="desktop-recent-title">Recently played</h2></div>
                    <div className="desktop-recent-empty">
                        <IoTimeOutline size={22} aria-hidden="true" />
                        <p>Tracks you play in this browser will appear here.</p>
                    </div>
                </section>
            )}

            {folders.length > 0 && <HorizontalFolderNavigation
                folders={folders} onFolderClick={onFolderClick} onFolderPlay={onFolderPlay} onCoverUpload={onCoverUpload}
                uploadingFolderId={uploadingFolderId} refreshTrigger={refreshTrigger} />}

            {playlists.length > 0 && (
                <DesktopRail title="Your playlists" labelId="desktop-playlists-title" className="desktop-cover-grid">
                    {playlists.map(playlist => (
                        <button key={playlist.id} type="button" className="desktop-cover-card" onClick={() => onNavigate(playlist.id)}>
                            <PlaylistCover playlist={playlist} className="desktop-cover-art" refreshTrigger={refreshTrigger} />
                            <strong>{playlist.name}</strong>
                            <span>{playlist.songs?.length || 0} {playlist.songs?.length === 1 ? 'track' : 'tracks'}</span>
                        </button>
                    ))}
                </DesktopRail>
            )}

            {children}
            {loading && <p role="status" className="desktop-dimmed">Loading your Drive library…</p>}
        </div>
    );
}
