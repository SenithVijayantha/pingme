# PingMe

PingMe is a one-to-one chat application for the web. Users can find each other by name, see who is online, and exchange text and photos. Conversations are saved in MongoDB so users can pick up where they left off.

[Getting started](#getting-started) · [Configuration](#environment-variables) · [Architecture](#architecture) · [API reference](#api-reference) · [Development](#development) · [Contributing](#contributing) · [MIT license](LICENSE)

## Features

- **Direct messages.** Send text or images, receive new messages while connected, and browse photos shared in a conversation.
- **People and presence.** Search registered users, see online status, and find unread messages by sender in the sidebar.
- **Accounts and profiles.** Sign up with an email and password, stay signed in with a session cookie, and update your display name, bio, or profile picture.

## Getting started

Clone the repository and run the setup commands from its root. Choose Docker Compose to run the whole stack, or use the native workflow to run Node directly.

```sh
git clone https://github.com/SenithVijayantha/PingMe.git
cd PingMe
```

### Docker Compose

Use Docker Desktop in Linux-container mode or Docker Engine with the Compose v2 plugin and BuildKit. From the repository root, copy `server/.env.example` to `server/.env`. Set `JWT_SECRET` to a long random value (generate one with `node -p "require('crypto').randomBytes(32).toString('hex')"`). Add Cloudinary credentials for photo uploads. The optional root `.env` uses [.env.example](.env.example) for Compose settings.

**Development** starts Next.js Fast Refresh and nodemon on the host ports below.

```sh
docker compose -f compose.yaml -f compose.dev.yaml up -d --build
```

**Production** builds the Next.js standalone server and the compiled Express API. Both run directly under Node as the unprivileged `node` user. Set the public API origin in the root `.env` before building and the exact frontend origin in `CORS_ORIGINS` in the server env file. For deployment, terminate HTTPS at your ingress and forward HTTP and Socket.IO upgrades to the API. Production session cookies require a secure context.

```sh
docker compose up -d --build
```

| Service | Default address | Purpose |
| --- | --- | --- |
| Client | [Open PingMe](http://localhost:5173) | Login and chat |
| Server | [API status](http://localhost:5000/api/status) | REST and Socket.IO |
| MongoDB | `mongo:27017` inside Compose | Persistent storage in the existing `mongo-data` volume |

The API starts after MongoDB answers a ping. The client starts after the API responds. Both published ports bind to host loopback. The browser resolves `NEXT_PUBLIC_BACKEND_URL` itself. Use a browser-reachable hostname for that URL and keep the Docker service name `mongo` in the API's database URI. The bundled MongoDB uses network isolation and has authentication disabled. Only the API shares its internal network. For a separately secured database, set `DOCKER_MONGO_URI` in the root environment. When reusing an existing volume, set `MONGO_IMAGE` to the version compatible with its data before starting.

**Everyday commands.** Use the same project name and file options throughout the lifetime of a stack. These examples target development. Omit both `-f` options for production.

```sh
docker compose -f compose.yaml -f compose.dev.yaml ps
docker compose -f compose.yaml -f compose.dev.yaml logs -f client server
docker compose -f compose.yaml -f compose.dev.yaml up -d --build --no-deps client
docker compose -f compose.yaml -f compose.dev.yaml down
```

Use `server` in the rebuild command for an API change. Plain `down` preserves database contents. To run both environments simultaneously, use `-p pingme-dev` and `-p pingme-prod` with every command. Give each project its own `--env-file` with distinct `CLIENT_PORT`, `SERVER_PORT`, `NEXT_PUBLIC_BACKEND_URL` and `SERVER_ENV_FILE`. Set each server file's `CORS_ORIGINS` to match its client. Compose scopes networks and database volumes by project name. Use separate browser profiles when testing independent sessions on localhost because cookies are shared across ports.

**Live editing and dependencies.** Compose mounts `client/src`, `client/public` and `server/src` read-only into the development containers. Next.js sends component updates to the browser and nodemon restarts the API on TypeScript edits. Polling is enabled for Docker Desktop bind mounts. Set `DOCKER_WATCH_POLLING=false` on Linux to use filesystem events. Dependencies and build outputs live inside each container. To change a dependency, run e.g. `npm --prefix server install <package>` (or `update <package>`) on the host, keep both manifest and lockfile changes, and rebuild that service. The new image installs the lockfile with `npm ci`.

| Change | Development | Production |
| --- | --- | --- |
| Client source or public asset, server source | Neither rebuild nor recreation. Refresh the browser for a cached static asset. | Rebuild and recreate the affected service |
| Package manifest, lockfile, Dockerfile, or application build configuration | Rebuild and recreate the affected service | Same |
| API credentials, CORS settings, host ports | Recreate affected containers with `up -d` | Same |
| Public API URL | Recreate the client | Rebuild and recreate the client |
| Watch polling | Recreate the development containers | No action |

**Troubleshooting.** If edits appear stale, confirm both Compose files are active and polling is enabled, then check the watcher logs. Turbopack polling can report missing nested package directories under `node_modules` while Fast Refresh still works. Verify an actual component edit before diagnosing a reload failure. For a failed sign-in or reconnect, check the API health endpoint, browser cookie settings, the browser-visible API URL and the exact allowed origin (scheme, host and port). If the API stays unhealthy, check `mongo` and `server` logs for database connection errors or missing variables. If a port is busy, change the host port and its corresponding browser or CORS URL. Use `docker compose config -q` with the same file options to validate settings without printing secrets.


### Native development

1. Install Node.js 22 and npm (the Docker build also uses Node 22). Start a local MongoDB instance or prepare a MongoDB Atlas connection URI.
2. Install each package's locked dependencies.

   ```sh
   npm --prefix server ci
   npm --prefix client ci
   ```

3. Use the [server template](server/.env.example) and [client template](client/.env.example) to configure `server/.env` and `client/.env`. Set `MONGO_URI` and `JWT_SECRET`, keep `NODE_ENV=dev` and `PORT=5000`, and point the client at `http://localhost:5000`. A fresh database needs no migration or seed step. Create the first user through sign-up.
4. Start the API and client in separate terminals, both from the repository root.

   ```sh
   npm --prefix server run server
   ```

   ```sh
   npm --prefix client run dev
   ```

5. Open [PingMe](http://localhost:5173). To try a conversation, sign up a second user in a separate browser profile.

## Environment variables

The API reads `server/.env`. Native Next.js reads `client/.env`. Compose reads the browser URL and host port settings from the root `.env`. Only the backend URL is intended for the browser.

| Variable | Required | Purpose | Example or default |
| --- | --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string, supplied by Compose when containerized | Native: `mongodb://localhost:27017/pingme` |
| `CORS_ORIGINS` | Yes | Comma-separated allowed frontend origins for Express and Socket.IO | `http://localhost:5173` |
| `JWT_SECRET` | Yes | Private signing key for session tokens | Generate a unique random value |
| `NODE_ENV` | Recommended | Use `dev` for local development and `production` for secure cross-site cookies | `dev` natively, `development` or `production` in Compose |
| `TRUSTED_PROXIES` | Optional behind a reverse proxy | Comma-separated trusted proxy IP addresses or CIDRs used to identify clients for rate limiting | Leave unset for direct connections |
| `PORT` | Optional | API listener port | Template and Compose: `5000`; server fallback: `5001` |
| `CLOUDINARY_CLOUD_NAME` | For uploads | Cloudinary account cloud name | `your-cloud-name` |
| `CLOUDINARY_API_KEY` | For uploads | Server-side Cloudinary API key | `your-api-key` |
| `CLOUDINARY_API_SECRET` | For uploads | Server-side Cloudinary API secret | `your-api-secret` |
| `NEXT_PUBLIC_BACKEND_URL` | Yes for separate client and API origins | Browser-accessible origin for HTTP requests and Socket.IO | `http://localhost:5000` |

## Architecture

The browser sends messages over HTTP. Express saves each message before emitting a `newMessage` event to the connected recipient. Socket.IO also broadcasts the online user list. Presence lives in server memory, while account profiles, message history, image URLs, and seen flags live in MongoDB.

```mermaid
flowchart LR
    browser["Browser · Next.js / React"] -->|HTTP with session cookie| api["Node.js · Express"]
    api -->|Socket.IO events| browser
    api -->|Mongoose| db[(MongoDB)]
    api -->|Image uploads| media[Cloudinary]
    browser -->|Load saved image URLs| media
```

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, Axios, Socket.IO client |
| Backend and storage | TypeScript, Node.js, Express, Socket.IO, MongoDB, Mongoose, Cloudinary |
| Authentication | bcryptjs password hashes and seven-day JWTs in HTTP-only cookies |
| Development and infrastructure | npm lockfiles, ESLint, nodemon, Docker Compose |

### Project structure

```text
client/
  src/app/         Next.js routes for login, chat, and profile settings
  src/components/  Chat interface, sidebars, and shared UI components
  src/contexts/    Browser session, socket connection, and chat state
  public/          Static images and icons
server/
  src/
    app.ts           Express middleware and API routes
    server.ts        HTTP, Socket.IO and database startup and shutdown
    modules/socket/  Socket transport, session admission, events and online presence
    modules/user/    Account and profile routes, controller, and Mongoose model
    modules/message/ Conversation routes, controller, and Mongoose model
    config/          Environment, allowed origins, MongoDB, and Cloudinary
    constants/       Shared image size limit
    lib/             HTTP helpers and session tokens
    middleware/      Authentication, rate limits, and request validation
  test/            Socket session and private delivery integration test

Dockerfile         Development and production targets for both Node applications
compose.yaml       Production services, health checks, ports, and database volume
compose.dev.yaml   Development targets, source mounts, and watcher settings
```

## API reference

Login permits 20 attempts and registration permits 5 per client IP per 15-minute window. Both return HTTP 429 with a `Retry-After` header when exhausted. Configure trusted proxy addresses when terminating connections at a reverse proxy.

The local base URL is `http://localhost:5000/api`. Paths below are relative to that URL. Sign-up and login set the `token` cookie. Send that cookie with subsequent session requests. The browser client enables Axios `withCredentials` for this purpose.

| Method | Path | Session required | Action |
| --- | --- | --- | --- |
| GET | `/status` | No | Return the plain-text response `Server is listening` |
| POST | `/auth/signup` | No | Create an account with `fullName`, `email`, `password`, and `bio` |
| POST | `/auth/login` | No | Sign in with `email` and `password` |
| POST | `/auth/logout` | No | Clear the session cookie |
| GET | `/auth/check` | Yes | Return the signed-in user |
| PUT | `/auth/update-profile` | Yes | Update `fullName`, `bio`, and optionally `profilePic` |
| GET | `/messages/users` | Yes | List other users and unread counts by sender |
| GET | `/messages/:id` | Yes | Load up to 50 messages and mark incoming messages on that page as seen. Pass the returned `nextCursor` as `before` for older messages |
| PUT | `/messages/mark/:id` | Yes | Mark a received message as seen |
| POST | `/messages/send/:id` | Yes | Send `text` or an `image` data URL to the recipient. Chat and profile images support up to 3 MiB |

For example, send this JSON body to `POST /api/messages/send/:id` with a signed-in session and a recipient ID from `GET /api/messages/users`.

```json
{ "text": "Are you free to chat?" }
```

## Development

Run these package scripts from the directory in the first column.

| Directory | Command | Purpose |
| --- | --- | --- |
| `client/` | `npm run dev` | Start Next.js in development mode on port 5173 |
| `client/` | `npm run lint` | Run ESLint |
| `client/` | `npm run build` | Build the production client |
| `client/` | `npm start` | Serve the built client on port 5173 |
| `server/` | `npm run server` | Run the API with nodemon and restart on edits |
| `server/` | `npm run typecheck` | Check application and test types |
| `server/` | `npm run lint` | Lint the TypeScript server and tests |
| `server/` | `npm test` | Run the socket session and delivery integration test |
| `server/` | `npm run build` | Compile the application to `dist/` |
| `server/` | `npm start` | Start the compiled API with Node.js |

### Testing

After installing the server dependencies, run `npm --prefix server test` from the repository root to check socket authentication and private delivery. The test opens local Socket.IO connections and substitutes in-memory database operations.

For a browser check, lint and build the client, then open two browser profiles with different accounts. Send a message, verify that it arrives without a refresh, and reload to check the saved conversation. With Cloudinary configured, send a photo and check that it appears in the conversation's media panel.

### Deployment

Set `NEXT_PUBLIC_BACKEND_URL` to the public API origin **before** building the client. Run `npm run build` followed by `npm start` from `client/`.

From `server/`, run `npm ci` and `npm run build`. The compiler uses strict checking, ES2022, and NodeNext module resolution. Relative imports in TypeScript use the emitted `.js` extension so Node can load the compiled ES modules. The type check includes the integration test, and the production build emits only application code. ESLint loads its configuration directly from `eslint.config.mjs` before compilation.

Set `NODE_ENV=production` for secure cross-site session cookies. Run `npm start` to bind the configured port, or import the default HTTP server from `dist/server.js` in a managed runtime. Production requires the compiled files, package manifest, and runtime dependencies (`npm ci --omit=dev`). The deployment needs HTTPS, a frontend origin in the Express CORS allowlist, and support for the Socket.IO connection. The base Compose file packages both production applications for deployment behind your HTTPS ingress. [Server entry point](server/src/server.ts) · [Compose configuration](compose.yaml)

## Contributing

1. Fork the repository, clone your fork, and enter the checkout.
2. Create a branch for one change, for example `git switch -c fix/chat-unread-count`.
3. Make the change and run the relevant checks under [Testing](#testing).
4. Review your diff, commit it, and push the branch to your fork.
5. Open a pull request describing the change and how you verified it. Include screenshots for visible UI changes.

## License

PingMe is distributed under the [MIT License](LICENSE). Copyright © 2025 M.W.S.S. Vijayantha.
