# SKYTRACE — Global Aircraft Tracking & Aviation Intelligence

Professional dark-mode real-time aircraft monitoring platform built with **React + Vite + TypeScript + Tailwind CSS + MapLibre GL JS** and **Python + FastAPI + WebSockets**.

## Features

- **Full-bleed Dark Tactical Map (MapLibre GL JS)** with rotated heading-aware airplane & helicopter icons, selection halo, hover popups, style switcher (`Dark Tactical`, `Voyager`, `Positron Light`, `Minimal Vector`), and smooth region jumps (`India`, `Europe`, `N. America`, `Asia`, `Africa`, `Oceania`, `S. America`, `Global`).
- **Centralized FastAPI Backend**:
  - Polls **OpenSky Network REST API** (supports OAuth2 Client Credentials and anonymous rate-limited fallback, with clearly labeled Simulation mode when offline/rate-limited).
  - Broadcasts normalized state vectors over **WebSocket (`/ws/aircraft`)** to all connected browsers.
  - Maintains rolling flight trail history (`GET /api/aircraft/{icao24}/track`) and uses OpenSky `/tracks/all` when OAuth2 is active.
  - Exposes live airspace analytics (`GET /api/analytics`), bounding-box/filter queries (`GET /api/aircraft`), rate limiting (`slowapi`), and feed mode switching (`POST /api/config/mode`).
- **Honest Aircraft Classification**: Distinguishes `VERIFIED` metadata-backed classifications (`commercial`, `cargo`, `private`, `military`, `helicopter`) from `UNKNOWN · UNVERIFIED` aircraft — never guesses military status from callsign alone.
- **Tactical HUD Dashboard**:
  - Floating top search & live counter bar
  - Left Aircraft Intelligence drawer with route progress arc, monospace telemetry grid, SVG aircraft card, and `Trail` / `Follow` / `Save` / `Center` actions
  - Right Flights & Region jump drawer with category filter pills, breakdown bars, and live list
  - Bottom highlighted / saved flights strip
  - Analytics & System Settings modals

## Quick Start

### 1. Backend (FastAPI)

```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- API docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health`

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm run dev
```

- App: `http://127.0.0.1:5173`

## OpenSky OAuth2 Configuration

OpenSky Network deprecated Basic username/password auth and requires **OAuth2 Client Credentials**.

1. Sign in to your OpenSky account → **API Client** → create a client.
2. Add your credentials to `backend/.env` (never put them in `frontend/`):

```env
OPENSKY_CLIENT_ID=your_client_id
OPENSKY_CLIENT_SECRET=your_client_secret
```

3. Restart the FastAPI backend. The top-right status badge will switch to `LIVE OPENSKY`.

> **Important:** OpenSky's terms require prior written permission for operational live/automated REST API usage. Review OpenSky's license terms before public deployment.

## Supabase PostgreSQL (Optional)

Run `backend/supabase_schema.sql` in your Supabase SQL Editor (Mumbai / South Asia region recommended), then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`. Never expose the service-role key to the browser.
