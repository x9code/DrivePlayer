const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createOwnerAccess, allowedOrigins } = require('../ownerAccess');

const OWNER = 'fixture-owner';
const SECRET = 'fixture-only-' + 'a'.repeat(48);
const PASS = 'fake-password';
let server, base, token, mediaCookie, queries = 0;
const db = { query: async (_sql, params) => {
    queries++;
    assert.deepEqual(params, [OWNER]);
    return { rows: [{ username: OWNER, password: 'fake-hash', avatar_path: null }] };
}};
const bcrypt = { compare: async (password, hash) => password === PASS && hash === 'fake-hash' };
const access = createOwnerAccess({ ownerUsername: OWNER, secret: SECRET, secure: true, db, bcrypt });

before(async () => {
    const app = express();
    app.use(express.json());
    app.get('/', (_req, res) => res.send('DrivePlayer Server Running'));
    app.post('/api/auth/login', access.limit, access.login);
    app.post('/api/auth/register', (_req, res) => res.sendStatus(403));
    app.use(access.protect);
    app.post('/api/auth/logout', access.logout);
    app.get('/api/auth/me', (req, res) => {
        access.refreshMedia(req, res);
        res.json({ username: req.user.username });
    });
    // No actual Drive, music, database or user's files are accessed.
    app.all('*', (_req, res) => res.status(200).send('synthetic protected route'));
    await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
    base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server?.close());

const request = (path, init = {}) => fetch(base + path, init);
const login = (username, password) => request('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
});
const bearer = value => ({ Authorization: 'Bearer ' + value });

test('configuration fails closed without owner or fresh signing secret', () => {
    assert.throws(() => createOwnerAccess({ ownerUsername: '', secret: SECRET, db, bcrypt }));
    assert.throws(() => createOwnerAccess({ ownerUsername: OWNER, secret: 'short', db, bcrypt }));
    assert.deepEqual([...allowedOrigins('http://localhost:5173')], ['https://www.driveplayer.online', 'https://driveplayer.online', 'http://localhost:5173']);
});

test('all library, stream, direct-URL, download, cover, upload and mutation routes reject anonymous access', async () => {
    const paths = [
        '/api/files', '/api/files/recursive', '/api/songs', '/api/search?q=test', '/api/metadata/fake',
        '/api/metadata/status/progress', '/api/sync/status', '/api/stream/fake', '/api/stream-url/fake',
        '/api/thumbnail/fake', '/api/download/fake', '/api/download/folder/fake', '/api/download/album?name=fake',
        '/api/folder/cover/fake', '/api/folder/covers/status', '/api/artist/image?name=fake',
        '/uploads/avatars/fake.png', '/api/favorites', '/api/playlists', '/api/auth/me'
    ];
    for (const path of paths) assert.equal((await request(path)).status, 401, path);
    for (const path of ['/api/sync/trigger', '/api/metadata/rescan', '/api/folder/cover', '/api/user/avatar']) {
        assert.equal((await request(path, { method: 'POST' })).status, 401, path);
    }
    assert.equal((await request('/api/auth/register', { method: 'POST' })).status, 403);
    assert.equal((await request('/')).status, 200);
});
test('non-owner credentials never reach DB and wrong owner password is denied', async () => {
    const before = queries;
    assert.equal((await login('other-user', PASS)).status, 401);
    assert.equal(queries, before);
    assert.equal((await login(OWNER, 'incorrect')).status, 401);
});
test('existing owner signs in, bearer grants API access, secure HttpOnly cookie grants media only', async () => {
    const response = await login(OWNER, PASS);
    assert.equal(response.status, 200);
    token = (await response.json()).token;
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /__Host-dp_media=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.match(cookie, /Path=\//);
    mediaCookie = cookie.split(';')[0];
    assert.equal((await request('/api/files', { headers: bearer(token) })).status, 200);
    assert.equal((await request('/api/auth/me', { headers: bearer(token) })).status, 200);
    for (const path of ['/api/stream/fake', '/api/thumbnail/fake', '/api/download/fake', '/api/download/folder/fake', '/api/download/album?name=fake', '/api/folder/cover/fake', '/uploads/avatars/fake.png']) {
        assert.equal((await request(path, { headers: { Cookie: mediaCookie } })).status, 200, path);
    }
    for (const path of ['/api/files', '/api/stream-url/fake', '/api/auth/me', '/api/playlists', '/api/folder/covers/status']) {
        assert.equal((await request(path, { headers: { Cookie: mediaCookie } })).status, 401, path);
    }
    assert.equal((await request('/api/folder/cover/fake', { method: 'DELETE', headers: { Cookie: mediaCookie } })).status, 401);
    assert.equal((await request('/api/auth/logout', { method: 'POST', headers: bearer(token) })).status, 204);
});
test('legacy, wrong owner, expired, forged and query tokens never authorize', async () => {
    const opts = { algorithm: 'HS256', issuer: 'driveplayer-owner-v1', audience: 'driveplayer-api' };
    const values = [
        jwt.sign({ username: OWNER }, SECRET, { expiresIn: '1h' }),
        jwt.sign({ username: 'another-user' }, SECRET, { ...opts, expiresIn: '1h' }),
        jwt.sign({ username: OWNER }, SECRET, { ...opts, expiresIn: -1 }),
        jwt.sign({ username: OWNER }, 'different-secret', { ...opts, expiresIn: '1h' }),
        mediaCookie.split('=')[1]
    ];
    for (const value of values) assert.equal((await request('/api/files', { headers: bearer(value) })).status, 401);
    assert.equal((await request('/api/stream/fake?token=' + encodeURIComponent(token))).status, 401);
});
test('global owner guard precedes static files and all existing private routes', () => {
    const source = require('node:fs').readFileSync(require.resolve('../index'), 'utf8');
    const guard = source.indexOf('app.use(ownerAccess.protect)');
    assert.ok(guard > 0);
    assert.ok(source.indexOf("app.use('/uploads'") > guard);
    for (const match of source.matchAll(/app\.(get|post|put|delete)\('([^']+)'/g)) {
        if (['/', '/api/auth/login', '/api/auth/register'].includes(match[2])) continue;
        assert.ok(match.index > guard, match[2]);
    }
    assert.doesNotMatch(source, /getAccessToken\(|access_token=|super-secret-key-change-this/);
});
