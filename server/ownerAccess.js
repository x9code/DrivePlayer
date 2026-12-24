const jwt = require('jsonwebtoken');
const { timingSafeEqual } = require('node:crypto');

const ISSUER = 'driveplayer-owner-v1';
const API_AUDIENCE = 'driveplayer-api';
const MEDIA_AUDIENCE = 'driveplayer-media';
const MEDIA_TTL = 8 * 60 * 60;

function createOwnerAccess({ ownerUsername, secret, secure = true, db, bcrypt }) {
    const owner = typeof ownerUsername === 'string' ? ownerUsername.trim() : '';
    if (!owner || typeof secret !== 'string' || secret.length < 32 ||
        /^(your_secret_key_here|super-secret-key-change-this|REPLACE_WITH_A_RANDOM_SECRET)$/i.test(secret)) {
        throw new Error('Set OWNER_USERNAME and a fresh, randomly generated JWT_SECRET (at least 32 characters).');
    }

    const cookieName = secure ? '__Host-dp_media' : 'dp_media';
    const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/' };
    const sameOwner = username => {
        if (typeof username !== 'string') return false;
        const left = Buffer.from(username);
        const right = Buffer.from(owner);
        return left.length === right.length && timingSafeEqual(left, right);
    };

    function sign(username, audience, expiresIn) {
        return jwt.sign({ username }, secret, {
            algorithm: 'HS256', issuer: ISSUER, audience, expiresIn
        });
    }

    function verify(token, audience) {
        try {
            const claims = jwt.verify(token, secret, {
                algorithms: ['HS256'], issuer: ISSUER, audience
            });
            if (typeof claims !== 'object' || !sameOwner(claims.username) || !Number.isFinite(claims.exp)) return null;
            return claims;
        } catch {
            return null;
        }
    }

    function setMediaCookie(res, claims) {
        const ttl = Math.min(MEDIA_TTL, claims.exp - Math.floor(Date.now() / 1000));
        if (ttl <= 0) return;
        res.cookie(cookieName, sign(owner, MEDIA_AUDIENCE, ttl), { ...cookieOptions, maxAge: ttl * 1000 });
    }

    function mediaCookie(req) {
        const raw = req.headers.cookie || '';
        const pair = raw.split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='));
        return pair?.slice(cookieName.length + 1);
    }

    function isMediaRead(req) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return false;
        // Cookie credentials are only for browser resources unable to attach a Bearer header.
        return /^(?:\/api\/(?:thumbnail|stream|folder\/cover|download)\/[A-Za-z0-9_-]+\/?|\/api\/download\/folder\/[A-Za-z0-9_-]+\/?|\/uploads\/avatars\/[A-Za-z0-9_.-]+)$/i.test(req.path);
    }

    function protect(req, res, next) {
        res.set('Cache-Control', 'private, no-store');
        res.set('Referrer-Policy', 'no-referrer');
        const header = req.headers.authorization;
        const match = typeof header === 'string' && /^Bearer ([^\s]+)$/i.exec(header);
        if (header) {
            const user = match && verify(match[1], API_AUDIENCE);
            if (!user) return res.status(401).json({ error: 'Sign in required' });
            req.user = user;
            return next();
        }
        const cookie = isMediaRead(req) && mediaCookie(req);
        const user = cookie && verify(cookie, MEDIA_AUDIENCE);
        if (!user) return res.status(401).json({ error: 'Sign in required' });
        req.user = user;
        return next();
    }

    // Bounded in-memory per-address and global login attempt budgets. The reverse proxy
    // must be trusted only when it replaces X-Forwarded-For; set TRUST_PROXY_HOPS accordingly.
    let windowStart = Date.now();
    let total = 0;
    const attempts = new Map();
    const WINDOW_MS = 5 * 60 * 1000;
    function limit(req, res, next) {
        if (Date.now() - windowStart >= WINDOW_MS) {
            windowStart = Date.now();
            total = 0;
            attempts.clear();
        }
        const key = req.ip || req.socket.remoteAddress || 'unknown';
        const count = attempts.get(key) || 0;
        if (total >= 80 || count >= 12) {
            res.set('Retry-After', String(Math.ceil((windowStart + WINDOW_MS - Date.now()) / 1000)));
            return res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
        }
        total++;
        attempts.set(key, count + 1);
        return next();
    }

    async function login(req, res) {
        res.set('Cache-Control', 'no-store');
        const { username, password } = req.body || {};
        if (typeof username !== 'string' || typeof password !== 'string' ||
            !sameOwner(username.trim()) || !password || Buffer.byteLength(password) > 72) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        try {
            const { rows } = await db.query('SELECT * FROM users WHERE username = $1', [owner]);
            const user = rows[0];
            if (!user || !await bcrypt.compare(password, user.password)) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            const token = sign(owner, API_AUDIENCE, '30d');
            setMediaCookie(res, verify(token, API_AUDIENCE));
            return res.json({ token, user: { username: owner, avatar_path: user.avatar_path } });
        } catch (err) {
            console.error('[Auth] Login failed on server:', err.code || err.name);
            return res.status(500).json({ error: 'Server error' });
        }
    }

    function refreshMedia(req, res) {
        setMediaCookie(res, req.user);
    }

    function logout(req, res) {
        res.clearCookie(cookieName, cookieOptions);
        res.status(204).end();
    }

    return { protect, login, limit, refreshMedia, logout };
}

function allowedOrigins(value = '') {
    const defaults = ['https://www.driveplayer.online', 'https://driveplayer.online'];
    const extra = value.split(',').map(s => s.trim()).filter(Boolean);
    return new Set([...defaults, ...extra]);
}

module.exports = { createOwnerAccess, allowedOrigins };
