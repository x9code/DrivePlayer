import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { IoHeart, IoMusicalNotes, IoLogOutOutline, IoCameraReverse } from 'react-icons/io5';
import ListeningStats from './ListeningStats';

const API_BASE = import.meta.env.VITE_API_URL || '';

const ProfileScreen = ({ likedSongsCount, playlistsCount }) => {
    const { user, logout, updateUser } = useAuth();
    const [isUploading, setIsUploading] = useState(false);
    const [isEditingUsername, setIsEditingUsername] = useState(false);
    const [newUsername, setNewUsername] = useState(user?.username || '');
    const fileInputRef = useRef(null);

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (file.size > 300 * 1024) {
            alert("Image must be smaller than 300KB");
            return;
        }

        setIsUploading(true);
        const formData = new FormData();
        formData.append('image', file);

        try {
            const res = await axios.post(`${API_BASE}/api/user/avatar`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data.success) {
                updateUser({ avatar_path: res.data.avatarPath });
            }
        } catch (error) {
            console.error("Upload failed", error);
            alert("Failed to upload image");
        } finally {
            setIsUploading(false);
        }
    };

    const handleUsernameUpdate = async () => {
        if (!newUsername.trim()) return;

        try {
            const res = await axios.put(`${API_BASE}/api/user/profile`, { username: newUsername });
            if (res.data.success) {
                updateUser({ username: res.data.username });
                setIsEditingUsername(false);
            }
        } catch (error) {
            console.error("Update failed", error);
            alert("Failed to update username");
        }
    };

    if (!user) return null;

    return (
        <div className="mobile-profile mx-auto flex min-h-full w-full max-w-6xl flex-col items-center px-5 py-7 text-white md:px-10 md:py-10">
            <div className="flex w-full flex-col items-center md:mb-9 md:flex-row md:justify-between md:gap-4">
                <div className="mobile-profile-actions order-first flex items-center gap-4 md:order-last">
                    <button
                        onClick={logout}
                        className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500 transition-all border border-white/5 hover:border-red-500/20 active:scale-95 group"
                        title="Sign Out"
                    >
                        <IoLogOutOutline size={18} />
                        <span className="text-sm font-medium">Sign Out</span>
                    </button>
                </div>

                {/* Profile Header */}
                <div className="mobile-profile-header flex min-w-0 flex-col items-center md:flex-row md:gap-5">
                    <div
                        className="mobile-profile-avatar relative h-[76px] w-[76px] shrink-0 cursor-pointer rounded-full bg-gradient-to-tr from-[#fa243c] to-[#ff8495] p-0.5 shadow-xl shadow-[#fa243c]/15 group"
                        onClick={() => fileInputRef.current.click()}
                    >
                        <div className="w-full h-full rounded-full bg-black flex items-center justify-center overflow-hidden relative">
                            {user.avatar_path ? (
                                <img
                                    src={`${API_BASE}${user.avatar_path}`}
                                    alt="Profile"
                                    className="w-full h-full object-cover"
                                    onError={(e) => e.target.style.display = 'none'}
                                />
                            ) : (
                                <span className="text-4xl font-bold text-white/90">
                                    {user.username[0].toUpperCase()}
                                </span>
                            )}

                            {/* Overlay */}
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <IoCameraReverse className="text-white text-2xl" />
                            </div>

                            {/* Loading */}
                            {isUploading && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10">
                                    <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                </div>
                            )}
                        </div>

                        {/* Hidden Input */}
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            accept="image/*"
                            className="hidden"
                        />
                    </div>
                    {isEditingUsername ? (
                        <div className="flex items-center gap-2 mb-2">
                            <input
                                value={newUsername}
                                onChange={(e) => setNewUsername(e.target.value)}
                                className="bg-white/10 border border-white/20 rounded px-2 py-1 text-white text-xl font-bold focus:outline-none focus:border-primary"
                                autoFocus
                            />
                            <button onClick={handleUsernameUpdate} className="text-green-500 hover:text-green-400 text-sm">Save</button>
                            <button onClick={() => setIsEditingUsername(false)} className="text-zinc-500 hover:text-zinc-400 text-sm">Cancel</button>
                        </div>
                    ) : (
                        <div className="group flex min-w-0 items-center gap-2">
                            <h1 className="mobile-profile-name truncate text-3xl font-bold tracking-tight text-white">
                                {user.username}
                            </h1>
                            <button onClick={() => setIsEditingUsername(true)} className="mobile-profile-edit shrink-0 px-2 py-1 text-sm text-zinc-400 transition-colors hover:text-white">
                                Edit
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <ListeningStats key={user.username} account={user.username} />

            <div className="mt-5 flex w-full flex-wrap gap-2.5" aria-label="Library stats">
                <div className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-zinc-300">
                    <div className="text-[#ff8495]">
                        <IoHeart size={16} />
                    </div>
                    <strong className="font-semibold text-white">{likedSongsCount}</strong> Liked songs
                </div>

                <div className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-zinc-300">
                    <div className="text-[#ff8495]">
                        <IoMusicalNotes size={16} />
                    </div>
                    <strong className="font-semibold text-white">{playlistsCount}</strong> Playlists
                </div>
            </div>
        </div>
    );
};

export default ProfileScreen;
