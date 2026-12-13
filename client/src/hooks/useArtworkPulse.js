import { useEffect, useRef, useState } from 'react';
import { getTrackTempo, readBpm } from '../utils/trackTempo';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const tempoCache = new Map();

export function useArtworkPulse({ audio, songId, streamUrl, proxyUrl, bpm, enabled, playing }) {
    const artwork = useRef(null);
    const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(REDUCED_MOTION).matches);
    const [estimate, setEstimate] = useState(null);
    const taggedBpm = readBpm(bpm);
    const metadataPending = bpm === undefined;
    const detected = estimate?.songId === songId ? estimate : null;
    const hasSample = Boolean(detected?.tempo) || detected?.streamUrl === streamUrl;
    const tempoBpm = taggedBpm ?? detected?.tempo?.bpm;
    const beatOffset = taggedBpm ? 0 : detected?.tempo?.offset ?? 0;

    useEffect(() => {
        const query = window.matchMedia(REDUCED_MOTION);
        const update = event => setReducedMotion(event.matches);
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (!enabled || reducedMotion || metadataPending || !playing || !songId || !streamUrl || taggedBpm || hasSample) return;

        const request = new AbortController();
        (async () => {
            const tempo = tempoCache.get(songId) ?? await getTrackTempo([streamUrl, proxyUrl], request.signal);
            if (request.signal.aborted) return;

            if (tempo) {
                tempoCache.set(songId, tempo);
                if (tempoCache.size > 32) tempoCache.delete(tempoCache.keys().next().value);
            }
            setEstimate({ songId, streamUrl, tempo });
        })();
        return () => request.abort();
    }, [enabled, reducedMotion, metadataPending, playing, songId, streamUrl, proxyUrl, taggedBpm, hasSample]);

    useEffect(() => {
        if (!enabled || reducedMotion || !audio || !tempoBpm || !artwork.current?.animate) return;

        const period = 60000 / tempoBpm;
        const animation = artwork.current.animate([
            { scale: '1.035', easing: 'ease-out' },
            { scale: '1', offset: 0.45 },
            { scale: '1', offset: 0.68, easing: 'ease-in-out' },
            { scale: '1.035' },
        ], { duration: period, iterations: Infinity });
        animation.pause();

        const phaseAt = time => ((time % period) + period) % period;
        const align = (force = false) => {
            const phase = phaseAt((audio.currentTime - beatOffset) * 1000);
            const drift = Math.abs(phase - phaseAt(animation.currentTime ?? 0));
            if (force || Math.min(drift, period - drift) > 70) animation.currentTime = phase;
        };
        const stop = () => {
            animation.pause();
            align(true);
        };
        const synchronize = () => {
            if (audio.paused || audio.ended || audio.seeking || audio.readyState < 3 || audio.playbackRate <= 0) {
                stop();
                return;
            }
            animation.playbackRate = audio.playbackRate;
            align(true);
            animation.play();
        };
        const correctDrift = () => align();
        const listeners = {
            playing: synchronize,
            pause: stop,
            ended: stop,
            waiting: stop,
            seeking: stop,
            seeked: synchronize,
            ratechange: synchronize,
            timeupdate: correctDrift,
        };
        for (const [name, handler] of Object.entries(listeners)) audio.addEventListener(name, handler);
        synchronize();

        return () => {
            animation.cancel();
            for (const [name, handler] of Object.entries(listeners)) audio.removeEventListener(name, handler);
        };
    }, [audio, enabled, songId, reducedMotion, tempoBpm, beatOffset]);

    return artwork;
}
