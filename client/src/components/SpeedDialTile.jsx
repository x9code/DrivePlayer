import { IoMusicalNotes, IoPlay, IoVolumeHigh } from 'react-icons/io5';
import './home-covers.css';
import { cleanTitle } from '../utils/format';

const API_BASE = import.meta.env.VITE_API_URL || '';

export function Cover({ id }) {
    return (
        <span className="home-cover">
            <IoMusicalNotes aria-hidden="true" />
            <img key={id} alt="" loading="lazy" src={`${API_BASE}/api/thumbnail/${encodeURIComponent(id)}`}
                onError={event => { event.currentTarget.hidden = true; }} />
        </span>
    );
}

export default function SpeedDialTile({ track, currentSong, onPlay }) {
    const title = track.title || cleanTitle(track.name);
    const current = currentSong?.id === track.id;
    return (
        <button type="button" className="speed-tile" aria-current={current} onClick={onPlay}
            title={[title, track.artist].filter(Boolean).join(' — ')}>
            <Cover id={track.id} />
            <strong>{title}</strong>
            {current ? <IoVolumeHigh aria-hidden="true" /> : <IoPlay className="speed-play" aria-hidden="true" />}
        </button>
    );
}
