import { IoDiscOutline, IoMusicalNotes, IoPlay, IoTimeOutline } from 'react-icons/io5';
import SpeedDialTile from './SpeedDialTile';
import DesktopRail from './DesktopRail';
import { cleanTitle } from '../utils/format';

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
    dial, recentTracks, recentEmptyMessage, currentSong, onPlayTrack, onNavigate,
    onManagePlaylists, onAlbumPlay, onAlbumScroll, onFolderClick, mixes, trending, picks, personalized,
}) {
    return (
        <div className="desktop-home">
            <div className="desktop-home-header">
                <h1>Home</h1>
                <button type="button" className="desktop-text-button" onClick={onManagePlaylists}>Playlists</button>
            </div>
            {dial.length > 0 && (
                <DesktopRail title="Speed dial" labelId="desktop-dial-title" className="desktop-speed-grid">
                    {dial.map(track => (
                        <SpeedDialTile key={track.id} track={track} currentSong={currentSong}
                            onPlay={() => onPlayTrack(track, dial)} />
                    ))}
                </DesktopRail>
            )}
            {recentTracks.length > 0 ? (
                <DesktopTrackRail title="Recently played" labelId="desktop-recent-title" tracks={recentTracks}
                    currentSongId={currentSong?.id} onPlay={onPlayTrack}
                    action={<button type="button" className="desktop-text-button" onClick={() => onNavigate('recents')}>View history</button>} />
            ) : (
                <section className="desktop-section" aria-labelledby="desktop-recent-title">
                    <div className="desktop-section-header"><h2 id="desktop-recent-title">Recently played</h2></div>
                    <div className="desktop-recent-empty">
                        <IoTimeOutline size={22} aria-hidden="true" />
                        <p>{recentEmptyMessage}</p>
                    </div>
                </section>
            )}

            {mixes.length > 0 && (
                <DesktopTrackRail title="Song mixes" labelId="desktop-mixes-title" className="desktop-song-grid"
                    tracks={mixes} currentSongId={currentSong?.id} onPlay={onPlayTrack} />
            )}

            {trending.length > 0 && (
                <DesktopTrackRail title="Trending songs for you" labelId="desktop-trending-title" className="desktop-song-grid"
                    tracks={trending} currentSongId={currentSong?.id} onPlay={onPlayTrack} />
            )}

            {picks.length > 0 && (
                <DesktopRail title={personalized ? 'Albums for you' : 'Random albums'}
                    labelId="desktop-albums-title" className="desktop-cover-grid" onScroll={onAlbumScroll}
                    action={<button type="button" className="desktop-text-button" onClick={() => onNavigate('lib:albums')}>All albums</button>}>
                    {picks.map(album => (
                        <div key={album.name} className="desktop-collection-card">
                            <button type="button" className="desktop-cover-card"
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
                            <button type="button" className="desktop-icon-button desktop-collection-play"
                                aria-label={`Play album ${album.name}`} onClick={() => onAlbumPlay(album.songs)}>
                                <IoPlay size={16} aria-hidden="true" />
                            </button>
                        </div>
                    ))}
                </DesktopRail>
            )}
        </div>
    );
}
