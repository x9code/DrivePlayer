import { useEffect, useRef } from 'react';
import { addListeningTime, listeningDay } from '../utils/listeningHistory';

const SAVE_INTERVAL_SECONDS = 5;

export function useListeningTime(audio, account, trackId, title, artist) {
    const trackDetails = useRef({ title, artist });
    useEffect(() => {
        trackDetails.current = { title, artist };
    }, [title, artist]);

    useEffect(() => {
        if (!audio || !account || !trackId) return;

        let position;
        let sampledAt;
        let pending = new Map();
        let pendingSeconds = 0;
        let retryAfter = 0;
        let disposed = false;

        const resetSample = () => { position = undefined; };
        const startSample = () => {
            position = audio.currentTime;
            sampledAt = performance.now();
        };
        const save = () => {
            if (pendingSeconds <= 0 || performance.now() < retryAfter) return;
            const batch = pending;
            const batchSeconds = pendingSeconds;
            pending = new Map();
            pendingSeconds = 0;

            addListeningTime(account, { id: trackId, ...trackDetails.current }, batch).catch(error => {
                if (disposed) return;
                retryAfter = performance.now() + 30_000;
                pendingSeconds += batchSeconds;
                for (const [day, seconds] of batch) pending.set(day, (pending.get(day) || 0) + seconds);
                console.warn('Could not save listening history:', error);
            });
        };
        const sample = () => {
            if (audio.seeking || audio.muted || audio.volume === 0 || audio.playbackRate <= 0) {
                resetSample();
                return;
            }

            const now = performance.now();
            const current = audio.currentTime;
            const progress = current - (position ?? current);
            const elapsed = (now - sampledAt) / 1000;
            // Bound progress by elapsed playback time so a seek cannot add listening minutes.
            if (progress > 0 && progress <= elapsed * audio.playbackRate + 0.25) {
                const seconds = Math.min(progress / audio.playbackRate, elapsed);
                const day = listeningDay();
                pending.set(day, (pending.get(day) || 0) + seconds);
                pendingSeconds += seconds;
            }
            position = current;
            sampledAt = now;
        };
        const whilePlaying = () => {
            if (!audio.paused && !audio.ended) sample();
            if (pendingSeconds >= SAVE_INTERVAL_SECONDS) save();
        };
        const stop = () => {
            sample();
            resetSample();
            save();
        };
        const resetTracking = () => {
            resetSample();
            if (!audio.paused && !audio.ended && !audio.seeking) startSample();
        };
        const saveOnHide = () => {
            if (document.visibilityState === 'hidden') save();
        };

        const events = {
            playing: startSample,
            timeupdate: whilePlaying,
            seeking: resetSample,
            seeked: resetTracking,
            ratechange: resetTracking,
            volumechange: resetTracking,
            waiting: stop,
            pause: stop,
            ended: stop,
            emptied: stop,
        };
        for (const [event, handler] of Object.entries(events)) audio.addEventListener(event, handler);
        document.addEventListener('visibilitychange', saveOnHide);
        if (!audio.paused) startSample();

        return () => {
            for (const [event, handler] of Object.entries(events)) audio.removeEventListener(event, handler);
            document.removeEventListener('visibilitychange', saveOnHide);
            stop();
            disposed = true;
        };
    }, [audio, account, trackId]);
}
