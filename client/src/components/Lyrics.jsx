import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IoCheckmark, IoChevronDown } from 'react-icons/io5';
import { lookupLyricsSources } from '../utils/lyricsSources';

const rendererTag = 'driveplayer-lyrics';
const sourceEvent = 'lyrics-sources-change';
const emptySources = { choices: [], current: null, selected: '', searching: true };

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

function createLyricsRenderer() {
    if (!customElements.get(rendererTag)) {
        const AmLyrics = customElements.get('am-lyrics');

        // Rank verified provider results through the same renderer that animates them.
        customElements.define(rendererTag, class extends AmLyrics {
            async fetchLyrics() {
                await Promise.resolve();
                if (!this.isConnected) return;

                const track = {
                    title: this.songTitle?.trim(),
                    artist: this.songArtist?.trim(),
                    album: this.songAlbum?.trim(),
                    duration: this.songDurationMs > 0 ? this.songDurationMs / 1000 : 0,
                };
                const lookupKey = JSON.stringify(track);
                if (lookupKey === this.lookupKey && !this.fetchAbortController?.signal.aborted) return;

                this.lookupKey = lookupKey;
                this.fetchAbortController?.abort();
                const controller = new AbortController();
                this.fetchAbortController = controller;
                this.isLoading = true;
                this.isFetchingAlternatives = true;
                this.lyrics = undefined;
                this.lyricsSource = null;
                this.availableSources = [];
                this.currentSourceIndex = 0;

                const results = [];
                await lookupLyricsSources(AmLyrics, track, controller.signal, result => {
                    results.push(result);
                    return this.publishAvailableSources(results, controller.signal);
                });
                if (controller.signal.aborted) return;

                if (!this.availableSources.some(({ source }) => AmLyrics.getSourceKey(source) === this.selectedSourceKey)) {
                    this.selectedSourceKey = null;
                }
                this.isLoading = false;
                this.isFetchingAlternatives = false;
            }

            updated(changes) {
                super.updated(changes);
                if (['availableSources', 'lyricsSource', 'isLoading', 'isFetchingAlternatives'].some(key => changes.has(key))) {
                    this.publishSources();
                }
            }

            publishSources() {
                const choices = this.availableSources.map(({ source, lines }) => ({
                    id: AmLyrics.getSourceKey(source),
                    label: source,
                    timing: ['Word sync', 'Line sync', 'Plain text'][AmLyrics.getTimingRank(lines)],
                }));
                this.dispatchEvent(new CustomEvent(sourceEvent, { detail: {
                    choices,
                    current: choices[this.currentSourceIndex]?.label ?? null,
                    selected: this.selectedSourceKey ?? '',
                    searching: this.isLoading || this.isFetchingAlternatives,
                } }));
            }

            chooseSource(id) {
                const index = id ? this.availableSources.findIndex(({ source }) => AmLyrics.getSourceKey(source) === id) : 0;
                if (!this.availableSources[index]) return;

                this.selectedSourceKey = id || null;
                if (this.currentSourceIndex !== index) this.applySourceAtIndex(index);
                this.publishSources();
            }
        });
    }
    return document.createElement(rendererTag);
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

function LyricsSourcePicker({ sources, rendererRef }) {
    const [open, setOpen] = useState(false);
    const pickerRef = useRef(null);
    const triggerRef = useRef(null);
    const panelId = useId();

    useEffect(() => {
        if (!open) return;
        const handleOutsidePointer = event => {
            if (!pickerRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('pointerdown', handleOutsidePointer);
        return () => document.removeEventListener('pointerdown', handleOutsidePointer);
    }, [open]);

    const close = () => {
        triggerRef.current.focus();
        setOpen(false);
    };

    const select = id => {
        rendererRef.current?.chooseSource(id);
        close();
    };

    return (
        <div
            className="lyrics-source-picker"
            ref={pickerRef}
            onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
            onKeyDown={event => {
                if (open && event.key === 'Escape') {
                    event.stopPropagation();
                    close();
                }
            }}
        >
            <button
                type="button"
                className="lyrics-source-trigger glass-button"
                aria-label={sources.current ? `Lyrics source, ${sources.current}` : 'Lyrics source'}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                ref={triggerRef}
                onClick={() => setOpen(!open)}
            >
                <span className="lyrics-source-name">{sources.current ?? 'Source'}</span>
                <span className="lyrics-source-short">Source</span>
                <IoChevronDown size={14} aria-hidden="true" />
            </button>
            {open && (
                <div role="group" aria-label="Choose lyrics source" id={panelId} className="lyrics-source-options">
                    <button type="button" aria-pressed={!sources.selected} onClick={() => select('')}>
                        <span>Best available</span>
                        {!sources.selected && <IoCheckmark size={18} aria-hidden="true" />}
                    </button>
                    {sources.choices.map(({ id, label, timing }) => (
                        <button type="button" key={id} aria-pressed={sources.selected === id} onClick={() => select(id)}>
                            <span>{label}</span>
                            <small>{timing}</small>
                            {sources.selected === id && <IoCheckmark size={18} aria-hidden="true" />}
                        </button>
                    ))}
                    {sources.searching && <p role="status">Checking providers…</p>}
                    {!sources.searching && !sources.choices.length && <p role="status">No lyrics found for this track.</p>}
                </div>
            )}
        </div>
    );
}

function LyricsRenderer({ audio, title, artist, album, duration, active, toolbar, onLines }) {
    const hostRef = useRef(null);
    const elementRef = useRef(null);
    const [loadState, setLoadState] = useState(() => customElements.get('am-lyrics') ? 'ready' : 'loading');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [sources, setSources] = useState(emptySources);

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

        const element = createLyricsRenderer();
        element.setAttribute('song-title', title);
        if (artist) element.setAttribute('song-artist', artist);
        if (album) element.setAttribute('song-album', album);
        element.setAttribute('query', [title, artist].filter(Boolean).join(' '));
        element.setAttribute('highlight-color', '#fff');
        element.setAttribute('autoscroll', '');
        element.setAttribute('interpolate', '');

        const handleSources = ({ detail }) => {
            setSources(detail);
            onLines?.(element.availableSources[element.currentSourceIndex]?.lines ?? []);
        };
        element.addEventListener(sourceEvent, handleSources);
        hostRef.current.appendChild(element);
        elementRef.current = element;
        if (element.shadowRoot) {
            const style = document.createElement('style');
            style.textContent = rendererStyles;
            element.shadowRoot.prepend(style);
        }

        return () => {
            element.removeEventListener(sourceEvent, handleSources);
            onLines?.([]);
            element.remove();
            elementRef.current = null;
        };
    }, [loadState, title, artist, album, onLines]);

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

    return (
        <div className="lyrics-view">
            {active && toolbar && loadState === 'ready' && createPortal(
                <LyricsSourcePicker sources={sources} rendererRef={elementRef} />,
                toolbar,
            )}
            <div ref={hostRef} className="lyrics-renderer">
                {loadState === 'loading' && <div className="lyrics-message" role="status">Loading lyrics…</div>}
            </div>
        </div>
    );
}

export default function Lyrics({ active, title, pending, preload, ...props }) {
    const [hasOpened, setHasOpened] = useState(active);
    if (active && !hasOpened) setHasOpened(true);

    if (!active && !preload && !hasOpened) return null;
    if (pending) return <div className="lyrics-message" role="status">Loading track details…</div>;
    if (!title) return <div className="lyrics-message" role="status">No lyrics found for this track.</div>;
    return <LyricsRenderer key={JSON.stringify([title, props.artist, props.album])} {...props} title={title} active={active} />;
}
