import { useMemo, useRef, useState } from 'react';
import { IoMusicalNotes, IoPlay, IoVolumeHigh } from 'react-icons/io5';
import { SongRow } from './SongList';
import { cleanTitle } from '../utils/format';
import { selectSpeedDial } from '../utils/homeTracks';
import { groupDuplicateFiles } from '../utils/duplicateFiles';
import './mobile-home.css';

const API_BASE = import.meta.env.VITE_API_URL || '';

function Cover({ id }) {
    return (
        <span className="home-cover">
            <IoMusicalNotes aria-hidden="true" />
            <img key={id} alt="" loading="lazy" src={`${API_BASE}/api/thumbnail/${encodeURIComponent(id)}`}
                onError={event => { event.currentTarget.hidden = true; }} />
        </span>
    );
}

function SpeedDial({ tracks, currentSong, onPlayTrack }) {
    const rail = useRef(null);
    const [page, setPage] = useState(0);
    const pages = Array.from({ length: Math.ceil(tracks.length / 9) }, (_, i) => tracks.slice(i * 9, i * 9 + 9));
    if (!pages.length) return null;

    return (
        <section className="speed-dial" aria-labelledby="speed-title">
            <h2 id="speed-title">Speed dial</h2>
            <div ref={rail} className="speed-pages" onScroll={({ currentTarget }) => {
                setPage(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth));
            }}>
                {pages.map((songs, index) => (
                    <div key={index} className="speed-grid">
                        {songs.map(track => (
                            <button key={track.id} type="button" aria-current={currentSong?.id === track.id}
                                onClick={() => onPlayTrack(track, tracks)}>
                                <Cover id={track.id} />
                                <strong>{track.title || cleanTitle(track.name)}</strong>
                                {currentSong?.id === track.id && <IoVolumeHigh aria-hidden="true" />}
                            </button>
                        ))}
                    </div>
                ))}
            </div>
            {pages.length > 1 && <div className="speed-dots">
                {pages.map((_, index) => (
                    <button key={index} type="button" aria-label={`Speed dial page ${index + 1}`}
                        aria-current={page === index} onClick={() => rail.current.scrollTo({ left: index * rail.current.clientWidth })} />
                ))}
            </div>}
        </section>
    );
}

function TrackShelf({ title, tracks, action, currentSong, onPlayTrack, likedSongs, toggleLike, onAddPlaylist, empty }) {
    if (!tracks.length && !empty) return null;
    return (
        <section aria-label={title}>
            <div className="home-heading"><h2>{title}</h2>{action}</div>
            {tracks.length ? (
                <div className="home-rail home-songs" style={{ '--rows': Math.min(4, tracks.length) }}>
                    {tracks.map(track => (
                        <SongRow key={track.id} file={track} showArtwork cleanTitle={cleanTitle}
                            isCurrent={currentSong?.id === track.id} onPlay={song => onPlayTrack(song, tracks)}
                            isLiked={likedSongs.some(liked => liked.id === track.id)}
                            toggleLike={toggleLike} onAddPlaylist={onAddPlaylist} />
                    ))}
                </div>
            ) : <p>{empty}</p>}
        </section>
    );
}

export default function MobileHome({
    songs, playCounts, recentTracks, recentEmptyMessage, mixes, trending, picks, personalized,
    onNavigate, onAlbumPlay, onFolderClick, currentSong, onPlayTrack, likedSongs, toggleLike, onAddPlaylist,
}) {
    const dial = useMemo(() => selectSpeedDial(songs, recentTracks, playCounts), [songs, recentTracks, playCounts]);
    const actions = { currentSong, onPlayTrack, likedSongs, toggleLike, onAddPlaylist };
    return (
        <div className="mobile-home">
            <h1 className="sr-only">Home</h1>
            <SpeedDial tracks={dial} currentSong={currentSong} onPlayTrack={onPlayTrack} />
            <TrackShelf title="Song mixes" tracks={groupDuplicateFiles(mixes)} {...actions} />
            <TrackShelf title="Recently played" tracks={recentTracks.slice(0, 16)} empty={recentEmptyMessage} {...actions}
                action={<button onClick={() => onNavigate('recents')}>View history</button>} />
            <TrackShelf title="Trending songs for you" tracks={groupDuplicateFiles(trending)} {...actions} />
            {picks.length > 0 && (
                <section>
                    <div className="home-heading">
                        <h2>{personalized ? 'Albums for you' : 'Random albums'}</h2>
                        <button onClick={() => onNavigate('lib:albums')}>All albums</button>
                    </div>
                    <div className="home-rail home-albums">
                        {picks.map(album => (
                            <div key={album.name}>
                                <button onClick={() => onFolderClick('lib:album:' + encodeURIComponent(album.name))}>
                                    <Cover id={album.firstSongId} />
                                    <strong>{album.name}</strong>
                                    <span>{album.songs[0].artist || album.count + ' tracks'}</span>
                                </button>
                                <button className="home-album-play" aria-label={'Play album ' + album.name}
                                    onClick={() => onAlbumPlay(album.songs)}><IoPlay /></button>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
