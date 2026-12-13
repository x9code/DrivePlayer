import { useState } from 'react';
import { motion } from 'framer-motion';
import { IoClose, IoAdd, IoMusicalNote, IoTrashOutline, IoArrowBack, IoPlay, IoPencil } from 'react-icons/io5';
import PlaylistCover from './PlaylistCover';
import SongList from './SongList';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '';
const AnimatedPanel = motion.div;

const LibraryModal = ({
    onClose, onPlay, currentSong, cleanTitle, likedSongs, toggleLike, playlists = [], onPlaylistUpdate, onDeletePlaylist,
    onCoverUpload, uploadingFolderId, refreshTrigger,
}) => {
    const [selectedPlaylist, setSelectedPlaylist] = useState(null);
    const [isCreating, setIsCreating] = useState(false);
    const [newPlaylistName, setNewPlaylistName] = useState('');

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!newPlaylistName.trim()) return;

        try {
            await axios.post(`${API_BASE}/api/playlists`, {
                id: Date.now().toString(),
                name: newPlaylistName
            });
            onPlaylistUpdate();
            setNewPlaylistName('');
            setIsCreating(false);
        } catch (error) {
            console.error("Create failed", error);
            alert("Failed to create playlist");
        }
    };

    const handlePlaylistClick = (playlist) => {
        setSelectedPlaylist(playlist);
    };

    const handleBack = () => {
        setSelectedPlaylist(null);
    };

    return (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xl flex flex-col"
            role="dialog" aria-labelledby="playlist-manager-title">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/5 bg-black/20">
                <div className="flex items-center gap-4">
                    {selectedPlaylist ? (
                        <button type="button" onClick={handleBack} aria-label="Back to playlists" className="text-zinc-400 hover:text-white transition-colors">
                            <IoArrowBack size={24} />
                        </button>
                    ) : (
                        <div className="w-10 h-10 bg-primary/20 rounded-xl flex items-center justify-center text-primary">
                            <IoMusicalNote size={24} />
                        </div>
                    )}

                    <div>
                        <h2 id="playlist-manager-title" className="text-2xl font-bold text-white">
                            {selectedPlaylist ? selectedPlaylist.name : 'Manage playlists'}
                        </h2>
                        <p className="text-xs text-zinc-400">
                            {selectedPlaylist
                                ? `${selectedPlaylist.songs.length} songs`
                                : `${playlists.length} playlists`
                            }
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    aria-label="Close playlist manager"
                    onClick={onClose}
                    className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
                >
                    <IoClose size={24} />
                </button>
            </div>

            {/* Content */}
            <AnimatedPanel
                className="flex-1 overflow-y-auto custom-scrollbar p-6"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            >

                {/* Playlist View (Details) */}
                {selectedPlaylist ? (
                    <div>
                        {/* Play Button for Playlist */}
                        {selectedPlaylist.songs.length > 0 && (
                            <div className="mb-6 flex gap-4">
                                <button
                                    onClick={() => onPlay(selectedPlaylist.songs[0], selectedPlaylist.songs)}
                                    className="bg-primary text-black px-6 py-3 rounded-full font-bold flex items-center gap-2 hover:scale-105 transition-transform"
                                >
                                    <IoPlay size={20} /> Play All
                                </button>
                            </div>
                        )}

                        <SongList
                            files={selectedPlaylist.songs}
                            currentSong={currentSong}
                            onPlay={song => onPlay(song, selectedPlaylist.songs)}
                            // Disable folder clicks inside playlist (shouldn't have folders anyway)
                            onFolderClick={() => { }}
                            onFolderPlay={() => { }}
                            loading={false}
                            cleanTitle={cleanTitle}
                            likedSongs={likedSongs}
                            toggleLike={toggleLike}
                        />
                    </div>
                ) : (
                    /* Playlist Grid */
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">

                        {/* Create New Card */}
                        <button
                            type="button"
                            onClick={() => setIsCreating(true)}
                            className="aspect-square bg-white/5 border border-white/5 border-dashed rounded-2xl hover:bg-white/10 hover:border-white/20 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 group"
                        >
                            <div className="w-12 h-12 rounded-full bg-zinc-800 group-hover:bg-primary group-hover:text-black flex items-center justify-center transition-colors">
                                <IoAdd size={24} />
                            </div>
                            <span className="font-medium text-zinc-400 group-hover:text-white">New Playlist</span>
                        </button>

                        {/* Playlist Cards */}
                        {playlists.map(playlist => (
                            <PlaylistCard
                                key={playlist.id}
                                playlist={playlist}
                                onClick={handlePlaylistClick}
                                onDelete={onDeletePlaylist}
                                onUpload={onCoverUpload}
                                uploading={uploadingFolderId === playlist.id}
                                refreshTrigger={refreshTrigger}
                            />
                        ))}
                    </div>
                )}
            </AnimatedPanel>

            {/* Create Modal Overlay */}
            {isCreating && (
                <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4">
                    <AnimatedPanel
                        className="bg-zinc-900 border border-white/10 p-6 rounded-2xl w-full max-w-sm shadow-2xl"
                        initial={{ opacity: 0, scale: 0.9, y: 16 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 16 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                    >
                        <h3 className="text-lg font-bold mb-4">Create Playlist</h3>
                        <form onSubmit={handleCreate} className="flex flex-col gap-4">
                            <input
                                autoFocus
                                type="text"
                                placeholder="My Awesome Mix"
                                value={newPlaylistName}
                                onChange={e => setNewPlaylistName(e.target.value)}
                                className="bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-primary outline-none"
                            />
                            <div className="flex gap-2 justify-end">
                                <button
                                    type="button"
                                    onClick={() => setIsCreating(false)}
                                    className="px-4 py-2 text-zinc-400 hover:text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="bg-primary text-black font-bold px-6 py-2 rounded-xl"
                                >
                                    Create
                                </button>
                            </div>
                        </form>
                    </AnimatedPanel>
                </div>
            )}
        </div>
    );
};

// Sub-component for performance and cleaner logic
const PlaylistCard = ({ playlist, onClick, onDelete, onUpload, uploading, refreshTrigger }) => {
    return (
        <div className="group relative aspect-square bg-zinc-900 border border-white/5 rounded-2xl overflow-hidden hover:scale-[1.02] transition-all shadow-lg">
            <PlaylistCover playlist={playlist} refreshTrigger={refreshTrigger}
                className={`h-full w-full transition-transform duration-500 group-hover:scale-110 ${uploading ? 'opacity-50 blur-sm' : ''}`} />
            {uploading && (
                <div className="absolute inset-0 flex items-center justify-center z-10">
                    <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                </div>
            )}

            {/* Edit Cover Button */}
            <label
                className="absolute top-2 left-2 p-2 bg-black/50 hover:bg-black/80 rounded-full opacity-0 group-hover:opacity-100 transition-all cursor-pointer z-20"
                title="Change Cover"
            >
                <IoPencil size={14} className="text-white" />
                <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => onUpload(playlist.id, e.target.files[0])}
                />
            </label>

            {/* Info */}
            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
                <h3 className="font-bold text-white truncate shadow-sm">{playlist.name}</h3>
                <p className="text-xs text-zinc-300 shadow-sm">{playlist.songs.length} songs</p>
            </div>

            <button type="button" aria-label={`Open ${playlist.name}`} onClick={() => onClick(playlist)}
                className="absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" />

            {/* Delete Button */}
            <button
            type="button"
                onClick={() => onDelete(playlist.id)}
            aria-label={`Delete ${playlist.name}`}
            className="absolute top-2 right-2 p-2 bg-black/50 hover:bg-red-500/80 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all z-20"
                title="Delete Playlist"
            >
                <IoTrashOutline size={16} className="text-white" />
            </button>
        </div>
    );
};

export default LibraryModal;
