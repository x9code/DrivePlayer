import { useEffect, useRef, useState } from 'react';
import { IoPlayBack, IoPlayForward, IoPlay, IoPause, IoVolumeLow, IoVolumeHigh, IoVolumeMute,
    IoStar, IoStarOutline, IoEllipsisHorizontal, IoChevronForward, IoMusicalNotes, IoClose } from 'react-icons/io5';
import { Headphones, MessageSquareQuote, ListMusic, Share, Info, ListPlus, Shuffle, Repeat } from 'lucide-react';
import { cleanTitle } from '../utils/format';
import Lyrics from './Lyrics';
import './mobile-player.css';

function previewLine(lines, progress) {
    const line = lines.findLast(item => !item.background && item.timestamp <= progress * 1000);
    if (!line || (line.endtime && line.endtime + 1800 < progress * 1000)) return '';
    return Array.isArray(line.text) ? line.text.map(word => word.text).join('') : line.text;
}

function Slider({ label, max, value, onChange }) {
    return <label className="mp-slider">
        <input type="range" aria-label={label} min="0" max={max} step="any"
            value={value} onChange={onChange} />
        <span><i style={{ width: max ? Math.min(100, value / max * 100) + '%' : '0%' }} /></span>
    </label>;
}

export default function MobilePlayer({
    song, cover, onArtError, artworkRef, displayMeta, meta, sampleRate, badge,
    audio, lyricsTrack, duration, showLyrics, setShowLyrics, showInfo, setShowInfo, songInfo,
    minimize, isLiked, like, add, progress, seek, formatTime, volume, setVolume, toggleMute,
    isPlaying, togglePlay, next, prev, queue, pick, shuffle, toggleShuffle, repeat, toggleRepeat, count, setCount,
}) {
    const [panel, setPanel] = useState('');
    const [toolbar, setToolbar] = useState(null);
    const [lines, setLines] = useState([]);
    const [quiet, setQuiet] = useState(false);
    const [device, setDevice] = useState(null);
    const [interaction, setInteraction] = useState(0);
    const dragStart = useRef(0);
    const wake = () => {
        setQuiet(false);
        setInteraction(n => n + 1);
    };
    const reading = showLyrics && isPlaying && !panel && !showInfo;
    useEffect(() => {
        if (!reading) return;
        const timer = setTimeout(() => {
            if (!toolbar?.querySelector('[aria-expanded="true"]')) setQuiet(true);
        }, 5500);
        return () => clearTimeout(timer);
    }, [reading, interaction, toolbar, song.id]);

    const chooseOutput = async () => {
        if (!navigator.mediaDevices?.selectAudioOutput || !audio?.setSinkId) {
            setPanel('Audio output');
            return;
        }
        try {
            const device = await navigator.mediaDevices.selectAudioOutput();
            await audio.setSinkId(device.deviceId);
            setDevice({ audio, label: device.label || 'Selected output' });
        } catch (error) {
            if (error.name !== 'AbortError') setPanel('Audio output');
        }
    };
    const share = async () => {
        const text = [displayMeta.title, displayMeta.artist].join(' — ');
        try {
            if (navigator.share) await navigator.share({ text });
            else await navigator.clipboard.writeText(text);
            setPanel(navigator.share ? '' : 'Copied song details');
        } catch (error) {
            if (error.name !== 'AbortError') setPanel('Sharing unavailable');
        }
    };
    const details = [meta.codec, sampleRate, meta.bitrate && Math.round(meta.bitrate / 1000) + ' kbps',
        meta.bitsPerSample && meta.bitsPerSample + '-bit'].filter(Boolean).join(' · ');
    const close = () => { setPanel(''); setShowInfo(false); };
    const info = () => { setPanel(''); setShowInfo(true); };
    const artwork = cover ? <img alt="" src={cover} onError={onArtError} /> : <IoMusicalNotes />;
    const hidden = quiet && reading;

    return <section className="mp" aria-label="Now Playing" data-reading={showLyrics} data-quiet={hidden}
        onPointerDown={wake} onPointerUp={wake} onKeyDown={wake}>
        {cover && <img className="mp-wash" src={cover} alt="" />}
        <div className="mp-cover" aria-hidden="true"><div ref={artworkRef} className="redesign-now-art-motion">{artwork}</div></div>
        <button className="mp-handle" aria-label="Minimize player" onClick={minimize}
            onTouchStart={e => { dragStart.current = e.touches[0].clientY; }}
            onTouchEnd={e => { if (e.changedTouches[0].clientY - dragStart.current > 45) minimize(); }} />
        <button className="mp-format" onClick={info} aria-label="Song Info">{details || badge || 'Song info'}</button>
        <header className="mp-track">
            {showLyrics && <button className="mp-thumb" aria-label="Close lyrics" onClick={() => setShowLyrics(false)}>{artwork}</button>}
            <button className="mp-name" onClick={info}>
                <strong>{displayMeta.title}</strong><span>{displayMeta.artist}</span>
            </button>
            <button className="mp-circle" aria-label="Favorite" aria-pressed={isLiked} onClick={like}>
                {isLiked ? <IoStar /> : <IoStarOutline />}
            </button>
            <button className="mp-circle" aria-label="More options" onClick={() => setPanel('Options')}><IoEllipsisHorizontal /></button>
        </header>
        <div className="mp-lyrics" inert={!showLyrics}>
            <Lyrics key={song.id} audio={audio} {...lyricsTrack} duration={duration}
                preload active={showLyrics} toolbar={toolbar} onLines={setLines} />
        </div>
        {hidden && <button className="absolute inset-x-0 bottom-0 h-14" aria-label="Show controls" onClick={wake} />}
        <footer inert={hidden}>
            {showLyrics ? <div className="mp-source" ref={setToolbar} /> :
                <button className="mp-preview" aria-label="Open lyrics" onClick={() => setShowLyrics(true)}>
                    <span>{previewLine(lines, progress) || 'Lyrics'}</span><IoChevronForward />
                </button>}
            <div className="mp-seek">
                <Slider label="Seek" max={duration} value={progress} onChange={seek} />
                <div><span>{formatTime(progress)}</span>{badge && <button onClick={info}>{badge}</button>}
                    <span>-{formatTime(Math.max(0, duration - progress))}</span></div>
            </div>
            <div className="mp-transport">
                <button aria-label="Previous track" onClick={prev}><IoPlayBack /></button>
                <button aria-label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay}>{isPlaying ? <IoPause /> : <IoPlay />}</button>
                <button aria-label="Next track" onClick={() => next(false)}><IoPlayForward /></button>
            </div>
            <div className="mp-volume">
                <button aria-label={volume ? 'Mute' : 'Unmute'} onClick={toggleMute}>{volume ? <IoVolumeLow /> : <IoVolumeMute />}</button>
                <Slider label="Volume" max={1} value={volume} onChange={e => setVolume(e.target.valueAsNumber)} />
                <button aria-label="Full volume" onClick={() => setVolume(1)}><IoVolumeHigh /></button>
            </div>
            <div className="mp-tools">
                <button aria-label="Lyrics" aria-pressed={showLyrics} onClick={() => setShowLyrics(!showLyrics)}><MessageSquareQuote /></button>
                <button aria-label="Audio output" onClick={chooseOutput}><Headphones /></button>
                <button aria-label="Queue" onClick={() => setPanel('Queue')}><ListMusic /></button>
            </div>
            <button className="mp-output" onClick={chooseOutput}>{device?.audio === audio ? device.label : 'Device audio'}</button>
        </footer>
        {(panel || showInfo) && <div className="mp-overlay" onClick={close}>
            <section role="dialog" aria-label={showInfo ? 'Track details' : panel} onClick={e => e.stopPropagation()}>
                {showInfo ? songInfo : <>
                    <header>{panel}<button aria-label="Close" onClick={close}><IoClose /></button></header>
                    {panel === 'Audio output' && <p>Use your device’s audio settings to switch speakers or headphones.</p>}
                    {panel === 'Queue' && queue.map((track, index) =>
                        <button key={index} aria-current={track.id === song.id} onClick={() => { pick(track); close(); }}>
                            {track.id === song.id ? displayMeta.title : cleanTitle(track.title || track.name || '')}
                        </button>)}
                    {panel === 'Options' && <>
                        <button onClick={info}><Info /> Song info</button>
                        <button onClick={() => { close(); add(); }}><ListPlus /> Add to playlist</button>
                        <button onClick={share}><Share /> {navigator.share ? 'Share song details' : 'Copy song details'}</button>
                        <button onClick={toggleShuffle}><Shuffle /> Shuffle · {shuffle ? 'On' : 'Off'}</button>
                        <button onClick={toggleRepeat}><Repeat /> Repeat · {repeat === 'count' ? count + ' plays' : repeat}</button>
                        {repeat === 'count' && <input aria-label="Repeat count" type="range" min="2" max="10" value={count} onChange={e => setCount(e.target.valueAsNumber)} />}
                    </>}
                </>}
            </section>
        </div>}
    </section>;
}
