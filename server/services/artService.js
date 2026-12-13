const axios = require('axios');
const { setTimeout: delay } = require('node:timers/promises');

const USER_AGENT = 'DrivePlayer/2.0 (https://github.com/x9code/DrivePlayer-main)';
const REQUEST_INTERVAL_MS = 1100;
const MAX_QUEUE_WAIT_MS = 3500;
const MAX_CACHE_ENTRIES = 64;
const MAX_IMAGE_BYTES = 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function normalizeTag(value) {
    return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

function knownTag(value) {
    const tag = normalizeTag(value);
    return !tag || /^(unknown(?: artist| album| title| track)?|untitled)$/.test(tag) ? '' : value.trim().slice(0, 250);
}

function matchesArtist(entry, artist) {
    const credits = entry['artist-credit'] || [];
    return credits.some(credit => normalizeTag(credit.name) === artist || normalizeTag(credit.artist?.name) === artist)
        || normalizeTag(credits.map(credit => credit.name + (credit.joinphrase || '')).join('')) === artist
        || normalizeTag(credits.map(credit => credit.name).join(', ')) === artist;
}

function quotedTag(tag) {
    return `"${tag.replace(/[\\"]/g, '\\$&')}"`;
}

class ArtService {
    constructor() {
        this.cache = new Map();
        this.pending = new Map();
        this.nextSearchAt = 0;
    }

    async fetchAlbumArt(metadata = {}, indexedFile = {}) {
        const artist = knownTag(metadata?.artist) || knownTag(indexedFile?.artist);
        const album = knownTag(metadata?.album) || knownTag(indexedFile?.album);
        const title = knownTag(metadata?.title) || knownTag(indexedFile?.title);
        if (!artist || (!album && !title)) return null;

        const key = JSON.stringify([normalizeTag(artist), album ? 'album' : 'track', normalizeTag(album || title)]);
        const cached = this.cache.get(key);
        if (cached && Date.now() < cached.expires) return cached.artwork;
        if (this.pending.has(key)) return this.pending.get(key);

        if (this.nextSearchAt - Date.now() > MAX_QUEUE_WAIT_MS) return null;

        const request = (async () => {
            try {
                const artwork = await this.lookupArtwork(artist, album, title);
                this.cacheResult(key, artwork, artwork ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000);
                return artwork;
            } catch (error) {
                this.cacheResult(key, null, 30 * 1000);
                console.warn('[ArtService] Online cover lookup failed:', error.response?.status || error.code || error.message);
                return null;
            } finally {
                this.pending.delete(key);
            }
        })();

        this.pending.set(key, request);
        return request;
    }

    cacheResult(key, artwork, ttl) {
        this.cache.delete(key);
        this.cache.set(key, { artwork, expires: Date.now() + ttl });
        if (this.cache.size > MAX_CACHE_ENTRIES) this.cache.delete(this.cache.keys().next().value);
    }

    async lookupArtwork(artist, album, title) {
        const entity = album ? 'release-group' : 'recording';
        const field = album ? 'releasegroup' : 'recording';
        const query = `${field}:${quotedTag(album || title)} AND artist:${quotedTag(artist)}`;
        const url = new URL(`https://musicbrainz.org/ws/2/${entity}`);
        url.search = new URLSearchParams({ fmt: 'json', query, limit: 10 });
        const data = await this.searchCatalog(url);
        const artistKey = normalizeTag(artist);
        const albumKey = normalizeTag(album);
        const titleKey = normalizeTag(title);

        const candidates = album
            ? (data['release-groups'] || []).filter(entry => normalizeTag(entry.title) === albumKey && matchesArtist(entry, artistKey))
            : (data.recordings || []).filter(entry => normalizeTag(entry.title) === titleKey && matchesArtist(entry, artistKey))
                .flatMap(recording => recording.releases || []).filter(release => release.status === 'Official');

        const ids = [...new Set(candidates.map(entry => entry.id))];
        for (const id of ids.slice(0, 3)) {
            if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) continue;
            const artwork = await this.downloadCover(album ? 'release-group' : 'release', id);
            if (artwork) return artwork;
        }
        return null;
    }

    async searchCatalog(url, retry = true) {
        const now = Date.now();
        const start = Math.max(now, this.nextSearchAt);
        if (start - now > MAX_QUEUE_WAIT_MS) throw new Error('MusicBrainz lookup queue is full');
        this.nextSearchAt = start + REQUEST_INTERVAL_MS;
        if (start > now) await delay(start - now);

        const response = await fetch(url, {
            headers: { 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(5000),
            redirect: 'error',
        });
        if (response.ok) return response.json();

        await response.body?.cancel();
        const retryAfter = Number(response.headers.get('retry-after')) || 1;
        if (retry && [429, 503].includes(response.status) && retryAfter <= 3) {
            await delay(Math.max(retryAfter * 1000, REQUEST_INTERVAL_MS));
            return this.searchCatalog(url, false);
        }
        throw new Error(`MusicBrainz returned ${response.status}`);
    }

    async downloadCover(entity, id) {
        const response = await axios.get(`https://coverartarchive.org/${entity}/${id}/front-500`, {
            responseType: 'arraybuffer',
            timeout: 5000,
            maxContentLength: MAX_IMAGE_BYTES,
            maxRedirects: 4,
            beforeRedirect: ({ protocol, hostname }) => {
                if (protocol !== 'https:' || (hostname !== 'coverartarchive.org'
                    && hostname !== 'archive.org' && !hostname.endsWith('.archive.org'))) {
                    throw new Error('Unexpected Cover Art Archive redirect');
                }
            },
            validateStatus: status => status === 200 || status === 404,
        });
        const contentType = response.headers['content-type']?.split(';')[0];
        if (response.status === 404 || !IMAGE_TYPES.has(contentType) || !response.data?.length) return null;
        return { data: response.data, contentType };
    }
}

module.exports = new ArtService();
