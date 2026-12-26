# Krikbuzz Live

A real-time, mobile-first cricket match centre with live WebSocket ball-by-ball updates, sequence-based catch-up replay, over predictions with a live leaderboard, AI-moderated fan chat, grounded "Ask the Match" Q&A, and AI ball commentary / innings summaries.

## Features

- **Authentication & Role Enforcement**: JWT-based signup/login (`fan` and `admin` roles enforced server-side).
- **Live Scoreboard & Ball-by-Ball Feed**: Every delivery is stored with a monotonically increasing `seq` number; scoreboard tracks runs, wickets, legal-ball overs, and run rate accurately to the ball.
- **Resilient WebSocket Streaming (`/ws`)**: Native `ws` hub fans out live balls immediately and replays missed deliveries in order when a reconnecting client sends `?matchId=<id>&since=<seq>`.
- **Always-Live Demo Simulator**: Automatically ensures a `demo` match exists and bowls deliveries continuously every ~2.8s across innings. Admins can also trigger deliveries via `POST /api/matches/:id/simulate`.
- **Over Predictions & Live Leaderboard**: Fans predict the next unstarted over's runs bucket (`0-5`, `6-10`, `11+`). Predictions lock as soon as the over begins, allow one prediction per fan per over, and score `10` points for an exact bucket or `3` for an adjacent bucket.
- **Fan Chat**: Real-time match chat with a `5 messages / 10 seconds` rate limit (`HTTP 429`) and AI + pattern abuse moderation (`HTTP 422`).
- **AI Commentary, Ask the Match & Innings Summary**:
  - Non-blocking one-line AI commentary generated from ball data only (with deterministic fallback).
  - Grounded `POST /api/matches/:id/ask` Q&A computed strictly from stored match and ball data, refusing questions the data cannot answer.
  - AI innings summary with 3 highlights when an innings concludes.

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Lucide Icons (`client/`)
- **Backend**: Node.js, Express 5, native WebSockets (`ws`), Mongoose (`server/`)
- **Database**: MongoDB (Atlas or local)
- **AI**: Google Gemini via `@google/genai` (with grounded deterministic fallbacks)

## Project Structure

```text
Krikbuzz Live/
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── App.jsx         # Main match centre, WebSocket client & scoreboard
│   │   ├── Auth.jsx        # Login / Sign Up
│   │   ├── PredictionPanel.jsx
│   │   ├── ChatPanel.jsx
│   │   ├── AskMatchPanel.jsx
│   │   └── admin/AdminDashboard.jsx
│   └── package.json
├── server/                 # Express API, WebSocket hub & simulator
│   ├── src/
│   │   ├── config/db.js
│   │   ├── controllers/    # auth, match, prediction, chat, ask
│   │   ├── middleware/     # JWT protect & role authorize
│   │   ├── models/         # User, Match, Ball, Prediction, ChatMessage
│   │   ├── routes/         # /api/auth, /api/matches
│   │   ├── services/       # ai.service, matchSimulator, scoreEngine, prediction.service
│   │   ├── sockets/        # Native WebSocket server & replay
│   │   ├── utils/          # resolveMatch ("demo" or ObjectId)
│   │   └── server.js
│   └── package.json
└── render.yaml             # Render Blueprint (API Web Service + Static Site)
```

## API & WebSocket Contract

| Endpoint / Socket | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` |
| `POST /api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET /api/matches` | Public | List matches |
| `GET /api/matches/:id` | Public | Match details (`id` can be `demo` or ObjectId) |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly after `seq` |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls, then streams `{ type: "ball", seq, ball }` |
| `POST /api/matches/:id/predictions` | Fan | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Public | Match prediction leaderboard |
| `GET /api/matches/:id/chat` | Public | Recent match chat messages |
| `POST /api/matches/:id/chat` | Authenticated | `{ text }` — rate-limited (`429`) & moderated (`422`) |
| `POST /api/matches/:id/ask` | Public | `{ question }` → `{ answer }` grounded in stored data |
| `POST /api/matches/:id/simulate` | Admin | Simulate a delivery for the match |

## Local Development

### 1. Backend (`server/`)
Create `server/.env` (see `server/.env.example`):

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=your_gemini_api_key
ADMIN_NAME=Admin
ADMIN_EMAIL=admin@krikbuzz.live
ADMIN_PASSWORD=your_admin_password
```

Install dependencies and start:
```bash
cd server
npm install
npm start
```

### 2. Frontend (`client/`)
Create `client/.env`:
```env
VITE_API_URL=http://localhost:5000/api
VITE_WS_URL=ws://localhost:5000/ws
```

Install dependencies and start:
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Deploying on Render

This repository includes a [render.yaml](render.yaml) Blueprint defining:
- **`krikbuzz-live-api`** (Node Web Service, `rootDir: server`, health check `/api/health`)
- **`krikbuzz-live-web`** (Static Site, `rootDir: client`, publish `dist`, SPA rewrite `/*` → `/index.html`)

1. Push the repository to GitHub.
2. In Render Dashboard, choose **New + → Blueprint** and select the repo.
3. Fill in the prompted environment variables (`MONGODB_URI`, `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_URL`, `VITE_API_URL`, `VITE_WS_URL` using `wss://`).
4. Ensure `CLIENT_URL` on `krikbuzz-live-api` matches the exact `https://...onrender.com` URL of `krikbuzz-live-web` (no trailing slash).
