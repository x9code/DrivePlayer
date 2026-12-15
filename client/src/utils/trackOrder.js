const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function positiveNumber(value) {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : undefined;
}

export function orderAlbumTracks(songs) {
    return songs.map(song => ({
        song,
        disc: positiveNumber(song.disc) ?? 1,
        track: positiveNumber(song.track) ?? positiveNumber(song.name?.match(/^\s*(\d+)[\s._-]+.+\.[^.]+$/)?.[1]) ?? Infinity,
    })).sort((a, b) => a.disc - b.disc || a.track - b.track || byName.compare(a.song.name, b.song.name))
        .map(({ song }) => song);
}

export function orderFolderTracks(files) {
    const folders = new Map(files.filter(file => file.mimeType === FOLDER_TYPE).map(folder => [folder.id, folder]));
    const paths = new Map();
    const pathTo = parent => {
        if (paths.has(parent)) return paths.get(parent);
        const names = [];
        const visited = new Set();
        for (let folder = folders.get(parent); folder && !visited.has(folder.id); folder = folders.get(folder.parent)) {
            visited.add(folder.id);
            names.push(folder.name);
        }
        const path = names.reverse().join('/');
        paths.set(parent, path);
        return path;
    };

    return files.filter(file => file.mimeType !== FOLDER_TYPE)
        .sort((a, b) => byName.compare(pathTo(a.parent), pathTo(b.parent))
            || byName.compare(a.parent ?? '', b.parent ?? '')
            || byName.compare(a.name, b.name));
}
