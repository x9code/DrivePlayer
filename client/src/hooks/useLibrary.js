import { useState, useRef, useCallback, useEffect } from 'react';
import axios from '../utils/apiClient';

const API_BASE = import.meta.env.VITE_API_URL || '';
const CACHE_TTL = 2 * 60 * 1000;

function folderFromLocation(folderId = new URLSearchParams(window.location.search).get('folder')?.replace(
    /^(lib:(?:album|artist):)(.*)$/s,
    (_, prefix, name) => prefix + encodeURIComponent(name),
) ?? null) {
    if (folderId === 'charts') {
        const url = new URL(window.location.href);
        url.searchParams.set('folder', 'drive');
        window.history.replaceState({ ...window.history.state, folderId: 'drive' }, '', url);
        return 'drive';
    }
    return folderId;
}

export function useLibrary(token) {
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [currentFolderName, setCurrentFolderName] = useState('Library');
    const [likedSongs, setLikedSongs] = useState([]);
    const [playlists, setPlaylists] = useState([]);
    const [playlistsReady, setPlaylistsReady] = useState(false);
    const [playCounts, setPlayCounts] = useState({});
    const [recent, setRecent] = useState({ tracks: [], loading: true, unavailable: false });

    const rootFolderId = useRef(null);
    const fileCache = useRef({});
    const scrollPositions = useRef({});
    const accountRequests = useRef(new Map());
    const pendingFavorites = useRef(new Set());
    const openedInitialFolder = useRef(false);
    const folderRequest = useRef(null);

    const refreshAccountData = useCallback(async (resource, apply, onFailure) => {
        if (!token) return;
        const requests = accountRequests.current;
        requests.get(resource)?.abort();
        const request = new AbortController();
        requests.set(resource, request);
        try {
            const { data } = await axios.get(`${API_BASE}/api/${resource}`, {
                signal: request.signal,
                timeout: resource === 'recents' ? 10000 : undefined,
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!request.signal.aborted) apply(data);
        } catch (error) {
            if (!request.signal.aborted) {
                onFailure?.();
                console.error(`Could not refresh ${resource}:`, error);
            }
        } finally {
            if (requests.get(resource) === request) requests.delete(resource);
        }
    }, [token]);

    const refreshFavorites = useCallback(() => {
        if (!pendingFavorites.current.size) return refreshAccountData('favorites', setLikedSongs);
    }, [refreshAccountData]);

    const refreshPlaylists = useCallback(() => refreshAccountData('playlists', data => {
        setPlaylists(data);
        setPlaylistsReady(true);
    }, () => setPlaylistsReady(true)), [refreshAccountData]);

    const refreshRecents = useCallback(() => refreshAccountData('recents',
        tracks => setRecent({ tracks, loading: false, unavailable: false }),
        () => setRecent(previous => ({ ...previous, loading: false, unavailable: true })),
    ), [refreshAccountData]);

    const refreshPlayCounts = useCallback(() => refreshAccountData('playcounts', setPlayCounts), [refreshAccountData]);

    const toggleLike = async song => {
        if (!token || !song || pendingFavorites.current.has(song.id)) return;
        const wasLiked = likedSongs.some(track => track.id === song.id);
        pendingFavorites.current.add(song.id);
        accountRequests.current.get('favorites')?.abort();
        setLikedSongs(previous => wasLiked ? previous.filter(track => track.id !== song.id) : [...previous, song]);
        try {
            await axios[wasLiked ? 'delete' : 'post'](`${API_BASE}/api/favorites/${encodeURIComponent(song.id)}`);
        } catch (error) {
            setLikedSongs(previous => wasLiked ? [...previous, song] : previous.filter(track => track.id !== song.id));
            console.error('Could not update favorites:', error);
        } finally {
            pendingFavorites.current.delete(song.id);
            refreshFavorites();
        }
    };

    const renamePlaylist = async (id, name) => {
        const { data } = await axios.put(`${API_BASE}/api/playlists/${encodeURIComponent(id)}`, { name });
        setPlaylists(previous => previous.map(playlist => playlist.id === id ? { ...playlist, name: data.name } : playlist));
        refreshPlaylists();
    };

    const incrementPlayCount = useCallback(async (fileId) => {
        if (!token) return;
        try {
            await axios.post(`${API_BASE}/api/playcounts/${encodeURIComponent(fileId)}`);
            refreshPlayCounts();
            refreshRecents();
        } catch (e) { console.error("Failed to increment play count on server", e); }
    }, [token, refreshPlayCounts, refreshRecents]);

    useEffect(() => {
        if (!token) return;
        const requests = accountRequests.current;
        const refreshAccount = () => {
            refreshFavorites();
            refreshPlaylists();
            refreshPlayCounts();
            refreshRecents();
        };
        const refreshVisible = () => {
            if (document.visibilityState === 'visible') refreshAccount();
        };

        refreshAccount();
        window.addEventListener('focus', refreshVisible);
        window.addEventListener('online', refreshVisible);
        document.addEventListener('visibilitychange', refreshVisible);
        const timer = setInterval(refreshVisible, 30000);
        return () => {
            window.removeEventListener('focus', refreshVisible);
            window.removeEventListener('online', refreshVisible);
            document.removeEventListener('visibilitychange', refreshVisible);
            clearInterval(timer);
            requests.forEach(request => request.abort());
            requests.clear();
        };
    }, [token, refreshFavorites, refreshPlaylists, refreshPlayCounts, refreshRecents]);

    const fetchFiles = useCallback(async (folderId = null) => {
        folderRequest.current?.abort();
        const request = new AbortController();
        folderRequest.current = request;
        const isDriveView = folderId === 'drive';
        const isRoot = !folderId || isDriveView;
        const cacheKey = isRoot ? 'root' : folderId;

        const cached = fileCache.current[cacheKey];
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
            setFiles(cached.files);
            setCurrentFolderName(isDriveView ? 'Drive folders' : cached.folderName);
            setLoading(false);
            return;
        }

        if (folderId === 'favorites') {
            setFiles(likedSongs);
            setCurrentFolderName('Favorites');
            setLoading(false);
            return;
        }

        if (folderId === 'profile' || folderId === 'recents') {
            setFiles([]);
            setCurrentFolderName(folderId === 'profile' ? 'Profile' : 'Recently played');
            setLoading(false);
            return;
        }

        // Special Case: Playlists [NEW]
        const playlist = playlists.find(p => p.id === String(folderId));
        if (playlist) {
            setFiles([]);
            setCurrentFolderName(playlist.name);
            setLoading(false);
            return;
        }

        // Special Case: Library Views [NEW]
        if (folderId && folderId.startsWith('lib:')) {
            setLoading(true);
            try {
                let root = rootFolderId.current;
                if (!root) {
                    const rootRes = await axios.get(`${API_BASE}/api/files`, { signal: request.signal });
                    if (request.signal.aborted) return;
                    root = rootRes.data.folderId;
                    rootFolderId.current = root;
                }
                const res = await axios.get(`${API_BASE}/api/files/recursive`, { params: { folderId: root }, signal: request.signal });
                if (request.signal.aborted) return;
                const allFiles = res.data.files;

                if (folderId === 'lib:songs') {
                    setCurrentFolderName('All Songs');
                    setFiles(allFiles.filter(f => f.mimeType !== 'application/vnd.google-apps.folder'));
                } else if (folderId === 'lib:albums') {
                    setCurrentFolderName('Albums');
                    setFiles(allFiles);
                } else if (folderId === 'lib:artists') {
                    setCurrentFolderName('Artists');
                    setFiles(allFiles);
                } else if (folderId.startsWith('lib:artist:')) {
                    const artistName = decodeURIComponent(folderId.substring('lib:artist:'.length));
                    setCurrentFolderName(artistName);
                    setFiles(allFiles.filter(f => {
                        if (!f.artist) return false;
                        if (f.artist === artistName) return true;
                        const artists = f.artist.split(/[,/]|\s+feat\.?\s+|\s+ft\.?\s+|\s+&\s+/i).map(a => a.trim());
                        return artists.includes(artistName);
                    }));
                } else if (folderId.startsWith('lib:album:')) {
                    const albumData = folderId.split(':');
                    const album = decodeURIComponent(albumData[2]);
                    setCurrentFolderName(album);
                    setFiles(allFiles.filter(f => (f.album || "Unknown Album") === album));
                }
            } catch (error) {
                if (!request.signal.aborted) console.error("Library fetch error:", error);
            } finally {
                if (!request.signal.aborted) setLoading(false);
            }
            return;
        }

        setLoading(true);
        if (isDriveView) setCurrentFolderName('Drive folders');
        try {
            const res = await axios.get(`${API_BASE}/api/files`, {
                params: isRoot ? undefined : { folderId },
                signal: request.signal,
                timeout: isRoot ? 10000 : undefined,
            });
            if (request.signal.aborted) return;
            const fetchedFiles = res.data.files || [];
            const folderName = res.data.folderName || 'Library';
            setFiles(fetchedFiles);
            setCurrentFolderName(isDriveView ? 'Drive folders' : folderName);

            if (isRoot && res.data.folderId) {
                rootFolderId.current = res.data.folderId;
                if (!isDriveView) setCurrentFolderId(res.data.folderId);
            }
            fileCache.current[cacheKey] = { 
                files: fetchedFiles, 
                folderName,
                timestamp: Date.now() 
            };
        } catch (error) {
            if (!request.signal.aborted) console.error(error);
        } finally {
            if (!request.signal.aborted) setLoading(false);
        }
    }, [likedSongs, playlists]);

    useEffect(() => {
        // Handle PopState (Back Button)
        const handlePopState = (event) => {
            const folderId = folderFromLocation(event.state?.folderId);
            setFiles([]);
            setCurrentFolderId(folderId);
            fetchFiles(folderId);
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [fetchFiles]);

    useEffect(() => {
        // Initial Fetch
        if (openedInitialFolder.current) return;
        const folderId = folderFromLocation();
        if (folderId && folderId !== 'drive' && token && !playlistsReady) return;
        openedInitialFolder.current = true;
        if (folderId) {
            setCurrentFolderId(folderId);
            fetchFiles(folderId);
        } else {
            fetchFiles();
        }
    }, [fetchFiles, playlistsReady, token]);

    const searchFiles = useCallback(async (query, signal) => {
        if (!query.trim()) {
            fetchFiles(currentFolderId);
            return;
        }
        folderRequest.current?.abort();
        setLoading(true);
        try {
            const res = await axios.get(`${API_BASE}/api/search?q=${encodeURIComponent(query)}`, { signal });
            if (!signal?.aborted) setFiles(res.data || []);
        } catch (e) {
            if (!signal?.aborted) console.error(e);
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [currentFolderId, fetchFiles]);

    return {
        files, setFiles, loading, setLoading, currentFolderId, setCurrentFolderId, currentFolderName, setCurrentFolderName,
        likedSongs, playlists, playCounts, recent,
        fetchFiles, searchFiles, refreshPlaylists, refreshRecents, toggleLike, renamePlaylist, incrementPlayCount,
        rootFolderId, scrollPositions // Adding these for completeness
    };
}
