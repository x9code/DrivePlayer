<div align="center">
  <img src="docs/driveplayer-logo.svg" width="104" height="104" alt="DrivePlayer logo">
  <h1>DrivePlayer</h1>
  <p>A browser-based music player for a Google Drive library.</p>
  <p>
    <a href="https://www.driveplayer.online/">Open the live player</a>
    · <a href="https://www.driveplayer.online/?folder=profile">Open Listening Stats</a>
    · <a href="#local-development">Run locally</a>
  </p>
</div>

## Preview

### Desktop Home

![DrivePlayer desktop Home showing Recently Played, Song mixes, and the floating mini-player](docs/previews/desktop.png)

### Now Playing and synchronized lyrics

![DrivePlayer Now Playing showing album artwork, synchronized lyrics, the lyrics source picker, and the DSD badge](docs/previews/desktop-lyrics.png)

<details>
<summary>Mobile library, Now Playing, and synchronized lyrics</summary>
<br>
<img src="docs/previews/mobile.png" alt="Three DrivePlayer mobile screens showing the library, Now Playing, and synchronized lyrics">
</details>

<details>
<summary>Desktop Listening Stats</summary>
<br>
<img src="docs/previews/listening-stats.png" alt="DrivePlayer Profile showing listening minutes, top songs, and top artists">
</details>

The desktop screenshots show the local development build. The live player opens the library connected to its server and uses a DrivePlayer account for sign-in. Follow the local setup below to connect a different Drive library.

## Features

- Browse Drive folders, search tracks, and explore songs, albums, and artists. Desktop Home includes artwork shelves and Recently Played. Mobile has its own library layout and compact mini-player.
- Stream audio with shuffle, repeat, and seek controls. The player displays **Lossless** and **Hi-Res Lossless** badges when the track metadata qualifies. Format support depends on the browser.
- Open synchronized lyrics from the player. Word highlighting depends on the timing data available for each track.
- Save favorites, create playlists, change folder covers, and download available tracks or folders.
- See listening minutes, tracks played, artists heard, and top songs and artists in **Profile → Listening stats**. Listening history starts with playback recorded in that browser and powers the 7-day, 30-day, and all-time views. Accounts, favorites, and playlists are stored in PostgreSQL.

## Local development

Use [Node.js](https://nodejs.org/) **22.12 or newer** and npm. Running your own backend also requires PostgreSQL and access to a Google Cloud project with the Drive API enabled.

```sh
git clone https://github.com/x9code/DrivePlayer-main.git
cd DrivePlayer-main
npm ci --prefix client
```

### Run the frontend with the hosted API

Create `client/.env` with the hosted API URL.

```dotenv
VITE_API_URL=https://api.driveplayer.online
```

From the repository root, start Vite.

```sh
npm --prefix client run dev -- --host 127.0.0.1
```

Open [localhost:5173](http://localhost:5173/) or the URL printed by Vite if that port is taken. The owner-only deployment uses a same-site HTTPS API domain. The old Render URL is not compatible with the private browser-media cookie; see the [Oracle migration guide](deploy/oracle/README.md).

### Run your own API and Drive library

1. Enable the Google Drive API in your Google Cloud project. Create a service account and obtain its JSON key, or reuse an existing key for the account that already has access. [Google Cloud service account key guide](https://cloud.google.com/iam/docs/keys-create-delete)
2. Put your audio in a Google Drive folder named **`music`**. Share it with the service account’s email as **Viewer**. The API looks for the first visible folder with that exact name, so give the account access to only one `music` folder. [Google Drive sharing guide](https://developers.google.com/workspace/drive/api/guides/manage-sharing)
3. Create a PostgreSQL database called `driveplayer`, or use an existing database you own. The API initializes its tables on startup.
4. Run `npm ci --prefix server`. Copy [`server/.env.example`](server/.env.example) to `server/.env` and set your values. Keep the service account JSON and environment file out of Git.

```dotenv
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/driveplayer?sslmode=disable
OWNER_USERNAME=YOUR_EXISTING_ACCOUNT_USERNAME
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
```

The example disables SSL for PostgreSQL on your own machine. Use the connection string from your provider, including its SSL settings, for a hosted database. The credential path above is relative to `server/`. Generate a signing secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.

Start the API from the repository root.

```sh
npm --prefix server run dev
```

In a second terminal, clear `VITE_API_URL` in `client/.env` if you set it earlier, then start the frontend.

```sh
npm --prefix client run dev -- --host 127.0.0.1
```

Vite forwards `/api` and `/uploads` to port `5000` during development. If the API uses a different port, set `VITE_API_URL` to its full origin and restart Vite. Open the frontend, sign in with the privately provisioned owner account, and allow the initial Drive scan to finish. Public registration is disabled. On a new local database, provision an owner offline with a bcrypt password hash; never put the password or hash in Git. On desktop, **Rescan Library** is in the sidebar footer.

## Production build

Run the Express API from `server/` with `npm ci` and `npm start`. Configure `DATABASE_URL`, `JWT_SECRET`, and the path to a mounted service account key on the server. Use a persistent volume for `server/custom_covers/` and `server/uploads/` if your host uses an ephemeral filesystem.

Set `VITE_API_URL` to the deployed API origin before building the frontend.

```sh
npm --prefix client run build
npm --prefix client run preview -- --host 127.0.0.1
```

The static site builds to `client/dist/`. Vite serves a local build preview at [localhost:4173](http://localhost:4173/) by default.

The owner-only API requires OWNER_USERNAME and a randomly generated JWT_SECRET, and rejects all other accounts, registration, anonymous library access, anonymous streaming and uploads. Browser media uses a Secure, HttpOnly, SameSite=Strict cookie, so deploy the API on api.driveplayer.online and the frontend on www.driveplayer.online. Follow the [Oracle migration and verification guide](deploy/oracle/README.md) before changing production. Run node --test server/test/ownerAccess.test.js to exercise synthetic access-control cases.

## Desktop shortcuts

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right arrow | Seek back or forward 5 seconds |
| N / P | Next or previous track |
| B | Expand or minimize the player |
| L | Open lyrics or toggle them in the expanded player |
| I | Open song info or toggle it in the expanded player |
| F | Toggle fullscreen |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Drive credentials are missing | Confirm `GOOGLE_APPLICATION_CREDENTIALS` points to the key file and start the API from `server/` or through `npm --prefix server run dev`. |
| Music folder was not found | Confirm the folder is named `music` and visible to the service account. |
| Sign-in or the library fails locally | Open [localhost:5000](http://localhost:5000/) to check the API is running. Check the API logs for Drive or database errors, and confirm the frontend is using the intended API origin. |
| The library is empty on first launch | Let the initial scan finish. If needed, use **Rescan Library** in the desktop sidebar. |
| Lyrics display without word highlighting | The source may supply line timing or plain text only. Word-by-word highlighting requires word-level timestamps. |

## Project layout

| Folder | Contents |
| --- | --- |
| [`client/`](client/) | React, Vite, Tailwind CSS, and the web player |
| [`server/`](server/) | Express API, Drive access, metadata sync, streaming, and PostgreSQL |
| [`docs/previews/`](docs/previews/) | README screenshots |

Lyrics rendering uses [am-lyrics](https://github.com/binimum/am-lyrics).

## License

MIT License. Copyright © 2026 [Deepak Kumar Rana](https://github.com/x9code).
