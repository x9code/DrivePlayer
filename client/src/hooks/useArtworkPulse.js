import { useEffect, useRef } from 'react';

export function useArtworkPulse(audio, visible) {
    const artwork = useRef(null);

    useEffect(() => {
        const element = artwork.current;
        if (!audio || !visible || !element) return;

        const pause = () => { element.dataset.pulse = 'paused'; };
        const synchronize = () => {
            const playing = !audio.paused && !audio.ended && !audio.seeking
                && audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
            element.dataset.pulse = playing ? 'playing' : 'paused';
        };
        const listeners = {
            playing: synchronize,
            seeked: synchronize,
            pause,
            waiting: pause,
            seeking: pause,
            ended: pause,
            emptied: pause,
        };
        for (const [event, handler] of Object.entries(listeners)) audio.addEventListener(event, handler);
        synchronize();

        return () => {
            delete element.dataset.pulse;
            for (const [event, handler] of Object.entries(listeners)) audio.removeEventListener(event, handler);
        };
    }, [audio, visible]);

    return artwork;
}
