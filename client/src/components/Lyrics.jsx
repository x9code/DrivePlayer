import { useEffect, useRef, useState } from 'react';

let lyricsScript;
let scriptFailures = 0;

function loadLyricsRenderer() {
    if (customElements.get('am-lyrics')) return Promise.resolve();
    if (lyricsScript) return lyricsScript;

    lyricsScript = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.type = 'module';
        const source = 'https://cdn.jsdelivr.net/npm/@uimaxbai/am-lyrics@1.11.0/dist/src/am-lyrics.min.js';
        script.src = scriptFailures ? `${source}?retry=${scriptFailures}` : source;
        const fail = () => {
            script.remove();
            reject(new Error('Failed to load am-lyrics'));
        };
        script.onload = () => customElements.get('am-lyrics') ? resolve() : fail();
        script.onerror = fail;
        document.head.appendChild(script);
    }).catch(error => {
        scriptFailures += 1;
        lyricsScript = undefined;
        throw error;
    });
    return lyricsScript;
}

const rendererStyles = `
    :host {
        --lyplus-lyrics-palette: #fff !important;
        --lyplus-text-primary: #fff !important;
        --lyplus-text-secondary: rgba(255, 255, 255, .70) !important;
        --am-lyrics-highlight-surface: transparent !important;
        --am-lyrics-line-width-padding: 0% !important;
        --am-lyrics-blur-future-1: .35px !important;
        --am-lyrics-blur-future-2: .65px !important;
        --am-lyrics-blur-future-3: 1px !important;
        --am-lyrics-blur-past: .6px !important;
    }
    .lyrics-header { display: none !important; }
    /* The renderer includes the footer in its scroll-range calculation. */
    .lyrics-footer { visibility: hidden !important; pointer-events: none !important; }
    .no-lyrics { color: #ffffffbd !important; }
`;

function LyricsRenderer({ audio, title, artist, album, duration, active }) {
    const hostRef = useRef(null);
    const elementRef = useRef(null);
    const [loadState, setLoadState] = useState(() => customElements.get('am-lyrics') ? 'ready' : 'loading');
    const [loadAttempt, setLoadAttempt] = useState(0);

    useEffect(() => {
        let current = true;
        loadLyricsRenderer().then(
            () => { if (current) setLoadState('ready'); },
            () => { if (current) setLoadState('error'); },
        );
        return () => { current = false; };
    }, [loadAttempt]);

    useEffect(() => {
        if (loadState !== 'ready') return;

        const element = document.createElement('am-lyrics');
        element.setAttribute('song-title', title);
        if (artist) element.setAttribute('song-artist', artist);
        if (album) element.setAttribute('song-album', album);
        element.setAttribute('query', [title, artist].filter(Boolean).join(' '));
        element.setAttribute('highlight-color', '#fff');
        element.setAttribute('autoscroll', '');
        element.setAttribute('interpolate', '');

        hostRef.current.appendChild(element);
        elementRef.current = element;
        if (element.shadowRoot) {
            const style = document.createElement('style');
            style.textContent = rendererStyles;
            element.shadowRoot.prepend(style);
        }

        return () => {
            element.remove();
            elementRef.current = null;
        };
    }, [loadState, title, artist, album]);

    useEffect(() => {
        if (duration > 0) elementRef.current?.setAttribute('song-duration', String(Math.round(duration * 1000)));
    }, [loadState, title, artist, album, duration]);

    useEffect(() => {
        const element = elementRef.current;
        if (!audio || !active || !element) return;

        let frame;
        const syncTime = () => { element.currentTime = audio.currentTime * 1000; };
        const step = () => {
            syncTime();
            if (!audio.paused && !audio.ended) frame = requestAnimationFrame(step);
        };
        const start = () => {
            cancelAnimationFrame(frame);
            element.paused = audio.paused;
            step();
        };
        const stop = () => {
            cancelAnimationFrame(frame);
            element.paused = true;
            syncTime();
        };
        const seekToLine = ({ detail }) => {
            if (Number.isFinite(detail?.timestamp)) {
                audio.currentTime = detail.timestamp / 1000;
                audio.play().catch(() => {});
            }
        };

        start();
        audio.addEventListener('play', start);
        audio.addEventListener('pause', stop);
        audio.addEventListener('ended', stop);
        audio.addEventListener('seeked', syncTime);
        element.addEventListener('line-click', seekToLine);
        return () => {
            cancelAnimationFrame(frame);
            element.paused = true;
            audio.removeEventListener('play', start);
            audio.removeEventListener('pause', stop);
            audio.removeEventListener('ended', stop);
            audio.removeEventListener('seeked', syncTime);
            element.removeEventListener('line-click', seekToLine);
        };
    }, [audio, active, loadState, title, artist, album]);

    if (loadState === 'error') {
        return <div className="lyrics-message" role="status">
            <span>Couldn’t load lyrics.</span>
            <button type="button" onClick={() => {
                setLoadState('loading');
                setLoadAttempt(attempt => attempt + 1);
            }}>Try again</button>
        </div>;
    }

    return <div ref={hostRef} className="lyrics-renderer">
        {loadState === 'loading' && <div className="lyrics-message" role="status">Loading lyrics…</div>}
    </div>;
}

export default function Lyrics({ active, title, ...props }) {
    const [hasOpened, setHasOpened] = useState(active);
    useEffect(() => {
        if (active) setHasOpened(true);
    }, [active]);

    if (!active && !hasOpened) return null;
    if (!title) return <div className="lyrics-message" role="status">No lyrics found for this track.</div>;
    return <LyricsRenderer {...props} title={title} active={active} />;
}
