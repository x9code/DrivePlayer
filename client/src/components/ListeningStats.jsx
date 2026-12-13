import { useState } from 'react';
import { IoMusicalNote, IoPeopleOutline, IoPersonOutline, IoTimeOutline } from 'react-icons/io5';
import { summarizeListening } from '../utils/listeningHistory';
import { useListeningHistory } from '../hooks/useListeningHistory';

const API_BASE = import.meta.env.VITE_API_URL || '';
const PERIODS = [
    { label: '7 days', days: 7 },
    { label: '30 days', days: 30 },
    { label: 'All time', days: 0 },
];
const NUMBER = new Intl.NumberFormat(undefined);
const MINUTES = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function formatTime(seconds) {
    if (seconds < 60) return `${Math.max(1, Math.floor(seconds))} sec`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

function RankedList({ title, entries, artistList = false }) {
    const FallbackIcon = artistList ? IoPersonOutline : IoMusicalNote;

    return (
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.045] p-4 md:p-5">
            <h3 className="mb-2 text-lg font-semibold tracking-tight text-white">{title}</h3>
            {entries.length ? (
                <ol className="divide-y divide-white/[0.08]">
                    {entries.map((entry, index) => (
                        <li key={entry.id} className="grid min-w-0 grid-cols-[1.15rem_2.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2.5 sm:gap-3">
                            <span className="text-right text-xs tabular-nums text-zinc-400" aria-hidden="true">{index + 1}</span>
                            <div className={`relative grid h-10 w-10 place-items-center overflow-hidden bg-white/10 text-zinc-400 ${artistList ? 'rounded-full' : 'rounded-lg'}`}>
                                <FallbackIcon size={16} aria-hidden="true" />
                                <img
                                    src={`${API_BASE}/api/thumbnail/${encodeURIComponent(artistList ? entry.trackId : entry.id)}`}
                                    alt=""
                                    loading="lazy"
                                    className="absolute inset-0 h-full w-full object-cover"
                                    onError={event => { event.currentTarget.hidden = true; }}
                                />
                            </div>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white" title={artistList ? entry.name : entry.title}>
                                    {artistList ? entry.name : entry.title || 'Unknown title'}
                                </p>
                                {!artistList && entry.artist && <p className="truncate text-xs text-zinc-400">{entry.artist}</p>}
                            </div>
                            <span className="text-xs tabular-nums text-zinc-300">{formatTime(entry.seconds)}</span>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="py-4 text-sm text-zinc-400">
                    {artistList ? 'Artist rankings appear once you play tracks with artist credits.' : 'Play a track to start building your rankings.'}
                </p>
            )}
        </section>
    );
}

export default function ListeningStats({ account }) {
    const [period, setPeriod] = useState(30);
    const { records: history, unavailable } = useListeningHistory(account) || {};

    const stats = history && summarizeListening(history, period);
    const metrics = stats ? [
        { label: 'Minutes listened', value: stats.seconds > 0 && stats.seconds < 3 ? `<${MINUTES.format(0.1)}` : MINUTES.format(stats.seconds / 60), Icon: IoTimeOutline },
        { label: 'Tracks played', value: NUMBER.format(stats.trackCount), Icon: IoMusicalNote },
        { label: 'Artists heard', value: NUMBER.format(stats.artistCount), Icon: IoPeopleOutline },
    ] : [];

    return (
        <section aria-labelledby="listening-stats-title" className="w-full">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 id="listening-stats-title" className="text-2xl font-bold tracking-tight text-white md:text-3xl">Listening stats</h2>
                    <p className="mt-1 text-sm text-zinc-400">Based on playback in this browser</p>
                </div>
                <div role="group" aria-label="Listening period" className="inline-flex flex-wrap gap-1 rounded-full border border-white/10 bg-white/[0.06] p-1">
                    {PERIODS.map(({ label, days }) => (
                        <button
                            key={days}
                            type="button"
                            aria-pressed={days === period}
                            onClick={() => setPeriod(days)}
                            className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400 ${days === period ? 'bg-[#fa243c]/20 text-[#ff95a4]' : 'text-zinc-400 hover:text-white'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {unavailable ? (
                <p role="status" className="rounded-2xl border border-white/10 px-4 py-5 text-sm text-zinc-300">Listening history is unavailable in this browser.</p>
            ) : stats ? (
                <>
                    <dl className="mb-4 grid grid-cols-3 gap-2.5 md:gap-4">
                        {metrics.map(metric => {
                            const { label, value, Icon } = metric;
                            return (
                                <div key={label} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.055] p-3 md:p-4">
                                    <Icon className="mb-2 text-[#ff8495]" size={19} aria-hidden="true" />
                                    <dt className="text-xs leading-tight text-zinc-400 md:text-sm">{label}</dt>
                                    <dd className="mt-1 break-words text-xl font-bold leading-none tracking-tight tabular-nums text-white md:text-4xl">{value}</dd>
                                </div>
                            );
                        })}
                    </dl>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <RankedList title="Top songs" entries={stats.topTracks} />
                        <RankedList title="Top artists" entries={stats.topArtists} artistList />
                    </div>
                </>
            ) : (
                <p role="status" className="py-6 text-sm text-zinc-400">Loading listening history…</p>
            )}
        </section>
    );
}
