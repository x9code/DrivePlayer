import { useEffect, useRef, useState } from 'react';
import { IoFolderOutline, IoPencil, IoPlay, IoTrashOutline } from 'react-icons/io5';
import axios from 'axios';
import DesktopRail from './DesktopRail';

const API_BASE = import.meta.env.VITE_API_URL || '';
const discoveredCovers = new Map();

function FolderArt({ covers, coverUrl }) {
    const [failedCover, setFailedCover] = useState(null);
    const tiles = covers.length >= 4 ? covers.slice(0, 4) : covers.slice(0, 1);
    return (
        <span className="desktop-cover-art desktop-folder-art">
            <IoFolderOutline size={35} aria-hidden="true" />
            {tiles.length > 0 && (
                <span className="desktop-art-tiles" data-collage={tiles.length === 4}>
                    {tiles.map(id => <img key={id} src={`${API_BASE}/api/thumbnail/${encodeURIComponent(id)}`} loading="lazy" alt=""
                        onError={event => { event.currentTarget.hidden = true; }} />)}
                </span>
            )}
            {coverUrl && failedCover !== coverUrl && (
                <img className="desktop-custom-art" src={coverUrl} loading="lazy" alt="" onError={() => setFailedCover(coverUrl)} />
            )}
        </span>
    );
}

function FolderCard({ folder, customCover, onFolderClick, onFolderPlay, onCoverUpload, onRemoveCover, uploading, refreshTrigger }) {
    const card = useRef(null);
    const [discovered, setDiscovered] = useState(() => discoveredCovers.get(folder.id));
    const [removing, setRemoving] = useState(false);
    const hasKnownArt = Boolean(folder.coverSongIds?.length || customCover);
    const encodedId = encodeURIComponent(folder.id);

    useEffect(() => {
        if (hasKnownArt || discovered !== undefined) return;
        const request = new AbortController();
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            axios.get(`${API_BASE}/api/files/recursive`, { params: { folderId: folder.id }, signal: request.signal })
                .then(({ data }) => {
                    const albums = new Set();
                    const identities = [];
                    for (const file of data.files || []) {
                        if (file.mimeType === 'application/vnd.google-apps.folder') continue;
                        const album = file.artist && file.album && file.album !== 'Unknown Album' ? `${file.artist}:${file.album}` : file.id;
                        if (albums.has(album)) continue;
                        albums.add(album);
                        identities.push(file.id);
                        if (identities.length === 4) break;
                    }
                    if (!request.signal.aborted) {
                        discoveredCovers.set(folder.id, identities);
                        setDiscovered(identities);
                    }
                })
                .catch(error => { if (!request.signal.aborted) console.warn('Could not load folder artwork', error); });
        });
        observer.observe(card.current);
        return () => {
            observer.disconnect();
            request.abort();
        };
    }, [discovered, folder.id, hasKnownArt]);

    const removeCover = async () => {
        setRemoving(true);
        try {
            await axios.delete(`${API_BASE}/api/folder/cover/${encodedId}`);
            onRemoveCover(folder.id);
        } catch {
            window.alert('Could not remove the folder cover.');
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div className="desktop-folder-card" ref={card}>
            <button type="button" className="desktop-cover-card" onClick={() => onFolderClick(folder.id)}>
                <FolderArt covers={folder.coverSongIds?.length ? folder.coverSongIds : discovered || []}
                    coverUrl={customCover ? `${API_BASE}/api/folder/cover/${encodedId}?t=${refreshTrigger || 0}` : null} />
                <strong>{folder.name}</strong>
                <span>Drive folder</span>
            </button>
            <div className="desktop-folder-actions">
                <label className="desktop-icon-button desktop-cover-upload" title={`Change cover for ${folder.name}`}>
                    <IoPencil size={15} aria-hidden="true" />
                    <input className="sr-only" type="file" accept="image/*" disabled={uploading || removing}
                        aria-label={`Change cover for ${folder.name}`}
                        onChange={event => {
                            onCoverUpload(folder.id, event.target.files[0]);
                            event.target.value = '';
                        }} />
                </label>
                {customCover && <button type="button" className="desktop-icon-button" onClick={removeCover} disabled={uploading || removing}
                    aria-label={`Remove cover for ${folder.name}`}><IoTrashOutline size={15} /></button>}
                <button type="button" className="desktop-icon-button" onClick={() => onFolderPlay(folder.id)}
                    aria-label={`Shuffle ${folder.name}`}><IoPlay size={15} /></button>
            </div>
        </div>
    );
}

export default function HorizontalFolderNavigation({ folders, onFolderClick, onFolderPlay, onCoverUpload, uploadingFolderId, refreshTrigger }) {
    const [customCovers, setCustomCovers] = useState({});
    const ids = folders.map(folder => folder.id).sort().join(',');

    useEffect(() => {
        if (!ids) return;
        const request = new AbortController();
        axios.get(`${API_BASE}/api/folder/covers/status`, { params: { ids }, signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setCustomCovers(data || {}); })
            .catch(error => { if (!request.signal.aborted) console.warn('Could not load folder cover status', error); });
        return () => request.abort();
    }, [ids, refreshTrigger]);

    return (
        <DesktopRail title="Drive folders" labelId="desktop-folders-title" className="desktop-cover-grid">
            {folders.map(folder => <FolderCard key={folder.id} folder={folder} customCover={Boolean(customCovers[folder.id])}
                onFolderClick={onFolderClick} onFolderPlay={onFolderPlay} onCoverUpload={onCoverUpload}
                onRemoveCover={id => setCustomCovers(previous => ({ ...previous, [id]: false }))}
                uploading={uploadingFolderId === folder.id} refreshTrigger={refreshTrigger} />)}
        </DesktopRail>
    );
}
