# PingMe

PingMe is a one-to-one chat application for the web. Users can find each other by name, see who is online, and exchange text and photos. Conversations are saved in MongoDB so users can pick up where they left off.

[Getting started](#getting-started) · [Configuration](#environment-variables) · [Architecture](#architecture) · [API reference](#api-reference) · [Development](#development) · [Contributing](#contributing) · [MIT license](LICENSE)

## Features

- **Direct messages.** Send text or images, receive new messages while connected, and browse photos shared in a conversation.
- **People and presence.** Search registered users, see online status, and find unread messages by sender in the sidebar.
- **Accounts and profiles.** Sign up with an email and password, stay signed in with a session cookie, and update your display name, bio, or profile picture.

## Getting started

Clone the repository and run the setup commands from its root. Choose Docker Compose to run the whole stack, or use the native workflow for live edits.

```sh
git clone https://github.com/SenithVijayantha/PingMe.git
cd PingMe
```

### Docker Compose

1. Start Docker Desktop or Docker Engine with the Compose plugin. Compose uses a locally installed `mongo:latest` image. If you need the image, run `docker pull mongo:latest` once.
2. For a new checkout, copy [server/.env.example](server/.env.example) to `server/.env`. Set `JWT_SECRET` to a randomly generated secret. Add Cloudinary credentials if you want image messages and profile photos. Compose sets the database URI, server mode, and browser API URL.
3. Build and start all three services.

   ```sh
   docker compose up -d --build
   ```

| Service | Local address | Purpose |
| --- | --- | --- |
| `client` | [Open PingMe](http://localhost:5173) | Next.js development server |
| `server` | [Check API status](http://localhost:5000/api/status) | Express API and Socket.IO |
| `mongo` | `mongo:27017` inside Compose | MongoDB, accessible on the container network |

The API waits for the database health check. MongoDB stores data in the named volume `mongo-data`, mounted at `/data/db`. Use `docker compose logs -f client server` to follow application logs and `docker compose down` to stop the stack while retaining chat history. After editing source files, rerun the build-and-start command to update the containers.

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

All variables belong in `server/.env` except `NEXT_PUBLIC_BACKEND_URL`, which belongs in `client/.env` for native development. Only the backend URL is intended for the browser.

| Variable | Required | Purpose | Example or default |
| --- | --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string, supplied by Compose when containerized | Native: `mongodb://localhost:27017/pingme` |
| `JWT_SECRET` | Yes | Private signing key for session tokens | Generate a unique random value |
| `NODE_ENV` | Recommended | Use `dev` for local development and `production` for secure cross-site cookies | `dev` locally and in Compose |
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
    server.ts        HTTP startup, router mounts, and socket session handling
    modules/user/    Account and profile routes, controller, and Mongoose model
    modules/message/ Conversation routes, controller, and Mongoose model
    config/          Environment, allowed origins, MongoDB, and Cloudinary
    constants/       Shared image size limit
    lib/             HTTP helpers, session tokens, and Socket.IO instance
    middleware/      Authentication, rate limits, and request validation
  test/            Socket session and private delivery integration test
  Dockerfile       Compiles TypeScript and packages the production server
Dockerfile         Node image recipe used by the client
compose.yaml       Local services, ports, health check, and database volume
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

Set `NODE_ENV=production` for secure cross-site session cookies. Run `npm start` to bind the configured port, or import the default HTTP server from `dist/server.js` in a managed runtime. Production requires the compiled files, package manifest, and runtime dependencies (`npm ci --omit=dev`). The deployment needs HTTPS, a frontend origin in the Express CORS allowlist, and support for the Socket.IO connection. The repository supplies a local development stack. Production hosting and release steps are unspecified. [Server entry point](server/src/server.ts) · [Compose configuration](compose.yaml)

## Contributing

1. Fork the repository, clone your fork, and enter the checkout.
2. Create a branch for one change, for example `git switch -c fix/chat-unread-count`.
3. Make the change and run the relevant checks under [Testing](#testing).
4. Review your diff, commit it, and push the branch to your fork.
5. Open a pull request describing the change and how you verified it. Include screenshots for visible UI changes.

## License

PingMe is distributed under the [MIT License](LICENSE). Copyright © 2025 M.W.S.S. Vijayantha.
