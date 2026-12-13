import { IoHomeOutline, IoHeartOutline, IoMusicalNote, IoAdd, IoTrashOutline, IoDiscOutline, IoPeopleOutline, IoSyncOutline, IoStatsChart, IoPersonCircleOutline, IoSearchOutline, IoTimeOutline } from 'react-icons/io5';
import PlaylistCover from './PlaylistCover';
import axios from 'axios';
import { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';

const API_BASE = import.meta.env.VITE_API_URL || '';

// --- Scan Progress Component ---
const ScanProgress = () => {
    const [status, setStatus] = useState({ active: false, current: 0, total: 0 });

    useEffect(() => {
        let interval;
        const checkStatus = async () => {
            try {
                const res = await axios.get(`${API_BASE}/api/metadata/status/progress`);
                setStatus(res.data);

                if (res.data.active) {
                    interval = setTimeout(checkStatus, 2000);
                } else {
                    interval = setTimeout(checkStatus, 10000);
                }
            } catch (e) {
                interval = setTimeout(checkStatus, 15000);
            }
        };

        checkStatus();
        return () => clearTimeout(interval);
    }, []);

    const cachedCount = status.cached || 0;
    const pending = Math.max(0, status.total - cachedCount);
    const percent = status.total > 0 ? (status.current / status.total) * 100 : 0;
    const isComplete = !status.active && pending === 0 && status.total > 0;
    const isIdle = !status.active;

    const startScan = async () => {
        try {
            setStatus(prev => ({ ...prev, active: true })); // Optimistic update
            await axios.post(`${API_BASE}/api/metadata/rescan`);
        } catch (e) {
            console.error("Scan start failed", e);
            setStatus(prev => ({ ...prev, active: false }));
        }
    };

    // Minimal View when complete/idle
    if (isComplete || isIdle) {
        return (
            <div className="px-4 py-3 border-t border-white/5 bg-black/20 backdrop-blur-md flex items-center justify-between group">
                <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <IoSyncOutline className={status.active ? "animate-spin text-primary" : "text-zinc-600"} />
                    <span>{cachedCount} files cached</span>
                </div>

                <button
                    onClick={startScan}
                    className="text-[10px] text-zinc-600 hover:text-primary transition-colors opacity-0 group-hover:opacity-100"
                    title="Rescan Library"
                >
                    Rescan
                </button>
            </div>
        );
    }

    // Active Scan View (Progress Bar)
    return (
        <div className="px-6 py-4 border-t border-white/5 bg-black/20 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
                <span className="flex items-center gap-2">
                    <IoSyncOutline className="animate-spin text-primary" />
                    <span>Scanning Library...</span>
                </span>
                <span>{Math.round(percent)}%</span>
            </div>

            <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                <div
                    className="h-full bg-primary transition-all duration-300 ease-out"
                    style={{ width: `${percent}%` }}
                />
            </div>

            <div className="mt-2 text-[10px] text-zinc-600 truncate flex justify-between items-center">
                <span>{status.current} / {status.total}</span>
            </div>
        </div>
    );
};

const Sidebar = ({
    playlists,
    currentFolderId,
    homeActive,
    recentActive,
    onNavigate,
    onSearch,
    onCreatePlaylist,
    onDeletePlaylist,
    user
}) => {
    const [isCreating, setIsCreating] = useState(false);
    const [newPlaylistName, setNewPlaylistName] = useState('');
    const playlistScrollRef = useRef(null);
    const savedScrollPosition = useRef(0);

    const handleCreateSubmit = (e) => {
        e.preventDefault();
        if (newPlaylistName.trim()) {
            onCreatePlaylist(newPlaylistName);
            setNewPlaylistName('');
            setIsCreating(false);
        }
    };

    // Restore scroll position when playlists change  
    useEffect(() => {
        if (playlistScrollRef.current && savedScrollPosition.current > 0) {
            setTimeout(() => {
                if (playlistScrollRef.current) {
                    playlistScrollRef.current.scrollTop = savedScrollPosition.current;
                }
            }, 50);
        }
    }, [playlists]);

    return (
        <aside className="desktop-sidebar border-r border-white/5 flex flex-col h-full">
            {/* Logo area */}
            <div className="desktop-sidebar-heading">
                <button type="button" className="desktop-brand" aria-label="DrivePlayer home" onClick={() => onNavigate(null)}>
                    <span><IoDiscOutline size={21} aria-hidden="true" /></span>
                    <strong className="desktop-sidebar-label">DrivePlayer</strong>
                </button>
            </div>

            {/* Main Nav */}
            <nav aria-label="Browse" className="flex flex-col gap-1 px-3">
                <NavItem icon={<IoSearchOutline size={20} />} label="Search" onClick={onSearch} />
                <NavItem
                    icon={<IoHomeOutline size={20} />}
                    label="Home"
                    active={homeActive}
                    onClick={() => onNavigate(null)}
                />
                <NavItem
                    icon={<IoHeartOutline size={20} />}
                    label="Favorites"
                    active={currentFolderId === 'favorites'}
                    onClick={() => onNavigate('favorites')}
                />
                <NavItem
                    icon={<IoStatsChart size={20} />}
                    label="Charts"
                    active={currentFolderId === 'charts'}
                    onClick={() => onNavigate('charts')}
                />
            </nav>

            <div className="mx-6 my-4 border-b border-white/5"></div>

            {/* Library Nav */}
            <div className="desktop-sidebar-label px-6 mb-2">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Library</span>
            </div>
            <nav aria-label="Library" className="flex flex-col gap-1 px-3">
                <NavItem icon={<IoTimeOutline size={20} />} label="Recently played" active={recentActive}
                    onClick={() => onNavigate('recents')} />
                <NavItem
                    icon={<IoMusicalNote size={20} />}
                    label="Songs"
                    active={currentFolderId === 'lib:songs'}
                    onClick={() => onNavigate('lib:songs')}
                />
                <NavItem
                    icon={<IoDiscOutline size={20} />}
                    label="Albums"
                    active={currentFolderId === 'lib:albums'}
                    onClick={() => onNavigate('lib:albums')}
                />
                <NavItem
                    icon={<IoPeopleOutline size={20} />}
                    label="Artists"
                    active={currentFolderId === 'lib:artists'}
                    onClick={() => onNavigate('lib:artists')}
                />
            </nav>

            <div className="mx-6 my-4 border-b border-white/5"></div>

            {/* Playlists Header */}
            <div className="relative">
                <div className="desktop-playlists-heading px-6 flex items-center justify-between mb-2">
                    <span className="desktop-sidebar-label text-xs font-bold text-zinc-500 uppercase tracking-wider">Playlists</span>
                    <button
                        onClick={() => setIsCreating(true)}
                        className="text-zinc-400 hover:text-white transition-colors"
                        title="Create Playlist"
                    >
                        <IoAdd size={18} />
                    </button>
                </div>
                {isCreating && (
                    <form onSubmit={handleCreateSubmit} className="desktop-playlist-form px-3 mb-2 animate-in fade-in slide-in-from-top-2">
                        <input
                            autoFocus
                            type="text"
                            placeholder="Playlist Name"
                            className="w-full bg-white/5 border border-white/10 rounded-lg py-2 px-3 text-sm text-white focus:outline-none focus:border-primary/50"
                            value={newPlaylistName}
                            onChange={(e) => setNewPlaylistName(e.target.value)}
                            onBlur={() => !newPlaylistName && setIsCreating(false)}
                            onKeyDown={(e) => e.key === 'Escape' && setIsCreating(false)}
                        />
                    </form>
                )}
            </div>

            {/* Playlists List */}
            <div
                ref={playlistScrollRef}
                className="desktop-sidebar-playlists flex-1 overflow-y-auto custom-scrollbar pb-6 space-y-1 px-3"
                onScroll={(e) => {
                    // Save scroll position as user scrolls
                    savedScrollPosition.current = e.target.scrollTop;
                }}
            >
                {playlists.map(playlist => (
                    <PlaylistItem
                        key={playlist.id}
                        playlist={playlist}
                        active={currentFolderId === playlist.id}
                        onClick={() => onNavigate(playlist.id)}
                        onDelete={(e) => onDeletePlaylist(e, playlist.id)}
                    />
                ))}
            </div>

            {/* Profile Nav (Bottom) */}
            <div className="mt-auto px-3 mb-2 border-t border-white/5 pt-2">
                <NavItem
                    icon={user?.avatar_path ? (
                        <div className="w-5 h-5 rounded-full overflow-hidden border border-white/20">
                            <img src={`${API_BASE}${user.avatar_path}`} alt="Avatar" className="w-full h-full object-cover" />
                        </div>
                    ) : (
                        <IoPersonCircleOutline size={20} />
                    )}
                    label="Profile"
                    active={currentFolderId === 'profile'}
                    onClick={() => onNavigate('profile')}
                />
            </div>

            {/* Scan Progress */}
            <div className="desktop-sidebar-label"><ScanProgress /></div>
        </aside>
    );
};

const NavItem = ({ icon, label, active, onClick }) => (
    <motion.button
        layout="position"
        onClick={onClick}
        type="button"
        aria-label={label}
        title={label}
        aria-current={active ? 'page' : undefined}
        className="desktop-nav-item flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-200"
    >
        {icon}
        <span className="desktop-sidebar-label">{label}</span>
    </motion.button>
);



const PlaylistItem = ({ playlist, active, onClick, onDelete }) => (
    <motion.div
        layout="position"
        className={`desktop-playlist-item group flex items-center justify-between px-3 py-2 w-full rounded-lg text-sm transition-colors duration-200
            ${active
                ? 'bg-white/10 text-white'
                : 'text-zinc-300 hover:text-white hover:bg-white/5'
            }
        `}
    >
        <button type="button" onClick={onClick} aria-label={playlist.name} title={playlist.name} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <div className="rounded overflow-hidden shrink-0 w-8 h-8">
                <PlaylistCover playlist={playlist} className="w-full h-full object-cover" />
            </div>
            <span className="desktop-sidebar-label truncate">{playlist.name}</span>
        </button>

        <button
            onClick={(e) => { e.stopPropagation(); onDelete(e); }}
            className="desktop-playlist-delete shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
            title="Delete"
        >
            <IoTrashOutline size={14} />
        </button>
    </motion.div>
);

export default Sidebar;
