import { useEffect, useState } from 'react';
import { LISTENING_HISTORY_UPDATED, readListeningHistory } from '../utils/listeningHistory';

export function useListeningHistory(account) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (!account) return;
        let request = 0;
        const refresh = async () => {
            const latest = ++request;
            try {
                const records = await readListeningHistory(account);
                if (latest === request) setResult({ account, records, unavailable: false });
            } catch {
                if (latest === request) setResult({ account, records: null, unavailable: true });
            }
        };

        refresh();
        window.addEventListener(LISTENING_HISTORY_UPDATED, refresh);
        window.addEventListener('focus', refresh);
        return () => {
            request += 1;
            window.removeEventListener(LISTENING_HISTORY_UPDATED, refresh);
            window.removeEventListener('focus', refresh);
        };
    }, [account]);

    return result?.account === account ? result : null;
}
