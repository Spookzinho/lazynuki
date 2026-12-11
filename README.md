<div align="center">
  <img src="./apps/web/public/mascot/icon.png" alt="LazyNuki Mascot" width="96" height="96" />

  <h1>LazyNuki</h1>

  <p>
    <strong>Cozy, open-source WebRTC voice, video, text chat &amp; 1080p@60fps screen-sharing rooms — zero accounts, zero bloat.</strong>
  </p>

  <p>
    <a href="https://github.com/Spookzinho/lazynuki/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Spookzinho/lazynuki/ci.yml?branch=main&style=flat-square&label=CI&color=c4b5fd" alt="CI Status" />
    </a>
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=141020" alt="React 19" />
    <img src="https://img.shields.io/badge/Fastify-5-241b35?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5" />
    <img src="https://img.shields.io/badge/WebRTC-1080p%2060fps-a78bfa?style=flat-square" alt="WebRTC 1080p 60fps" />
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-f4b8e4?style=flat-square" alt="MIT License" />
    </a>
  </p>

  <br />

  <img src="./docs/screenshots/home-forest.png" alt="LazyNuki Home Screen — Pixel Art Forest & Campfire" width="100%" />
</div>

---

## Why LazyNuki?

LazyNuki is a lightweight, self-hostable alternative to bloated chat apps — built for small friend groups, couples, gaming nights, and study sessions (2–6 people). Pick a nickname and pixel avatar, spin up a private room in one click, share the invite link, and stream your screen with crisp **720p / 1080p / 1440p @ 60fps** video and **stereo system audio**.

No sign-ups, no paywalls for HD streaming, and no heavy desktop installers — runs right in the browser on **desktop and tablet**.

---

## Screenshots

| Voice Room, Moonlit Pixel Lake & Call Audio Mixer | Hybrid Tablet Layout (`1024×768`) |
| :---: | :---: |
| ![Voice Room and Call Audio Mixer](./docs/screenshots/room-mixer.png) | ![Tablet Hybrid Layout](./docs/screenshots/tablet-layout.png) |

---

## Key Features

### High-Quality Screen Sharing & Streaming Controls
- **4 Live Quality Presets:** `720p60` (4.5 Mbps), `1080p60` (9 Mbps), `1440p60` (14 Mbps), and `Code / Text 1080p30` (`contentHint: "detail"`, `maintain-resolution`) — switchable live without restarting the stream.
- **Stereo System Audio & Codec Tuning:** SDP tuning for **Opus Stereo (192 kbps)** and selectable codecs (`Auto`, `VP9`, `H.264`, `AV1`).
- **Discord+ Viewer & Streamer HUD:** Minimize/expand stream (avoid mirror effect while streaming or listen in background), Fullscreen with auto-hiding floating HUD, Fit (`contain`/`cover`), Zoom (`100%/125%/150%`), Picture-in-Picture, and Theater Mode.
- **Stats for Nerds:** Live WebRTC telemetry (`RTCPeerConnection.getStats()`) showing real resolution, FPS, video bitrate (Mbps), active codec, RTT latency, packet loss, and connection route (`Direct P2P` vs `TURN Relay`).

### Web Audio API Call Mixer & Voice Suite
- **Unified Call Mixer (`0%–200%`):** Master room volume + independent per-participant voice volume and per-stream audio volume, with 1-click local mute (preserving slider memory) and `50% / 100% / 150% / 200%` quick presets.
- **Voice Polish:** Noise suppression / echo cancellation toggles, audio/video device switcher, Push-to-Talk (`Space`), live Voice Activity Detection (speaking ring), and optional synthesized 8-bit chimes.

### Discord-Inspired Minimalist Rooms & Tablet Support
- **Separate Text & Voice Channels:** Persistent `# geral` (plus custom text channels) runs independently from each voice channel's dedicated `Chat da call`.
- **Rich Chat:** Consecutive message grouping, `Ctrl+V` screenshot paste, full searchable 210+ Emoji Picker (with custom Unicode support), and reactions.
- **Desktop & Tablet Ready:** Hybrid 2-pane tablet layout (`100dvh`), `≥44px` touch targets, touch-unlocked `AudioContext`, and graceful fallbacks on iPad Safari.

### Security & Hardening
- **Strict Protocol Validation:** End-to-end **Zod v4** schemas enforcing raster-only base64 images (`png`/`jpeg`/`webp`, blocking SVG XSS and external URL tracking), Unicode Bidi/control-char sanitization, and SDP/ICE payload caps.
- **Abuse & Brute-Force Protection:** Server-side `userId` locking, `scrypt` + `timingSafeEqual` optional room passwords, sliding-window rate limiting + 30s lockout after 5 wrong passwords, and hidden private room names.
- **Hardened Delivery:** Strict HTTP security headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`) and non-root `USER node` Docker container. See [SECURITY.md](./SECURITY.md).

---

## Architecture Overview

LazyNuki is a TypeScript monorepo (`npm workspaces`) built around a decoupled **`MediaTransportAdapter`** interface so the transport layer can evolve from zero-cost P2P Mesh (2–6 users) to an SFU (e.g., LiveKit) without rewriting UI or room state.

```text
lazynuki/
├── packages/shared/   # Brand constants, quality presets & Zod v4 protocol contracts
├── apps/server/       # Fastify 5 + Socket.IO signaling, RoomManager, rate limiter & TURN API
├── apps/web/          # React 19 + Vite + Tailwind v4 + Zustand + WebRTC Mesh + Web Audio Mixer
└── docs/screenshots/  # Portfolio & documentation visuals
```

For deep dives, see [ARCHITECTURE.md](./ARCHITECTURE.md), [DESIGN.md](./DESIGN.md), and [PRODUCT.md](./PRODUCT.md).

---

## Quick Start (Local Development)

Requires **Node.js 20+**.

```bash
git clone https://github.com/Spookzinho/lazynuki.git
cd lazynuki
npm install
npm run dev
```

Open `http://localhost:5173`.

### Run Typecheck, Tests & Build

```bash
npm run typecheck
npm test
npm run build
```

---

## Production & Sharing Over HTTPS

Browsers require **HTTPS** for screen sharing, microphone, and camera access outside `localhost`.

```bash
npm run build
npm start
```

LazyNuki now runs as a **single unified service** on `http://localhost:3000`.

### Option A — Instant Free HTTPS Tunnel (Cloudflare Quick Tunnel, no account needed)
```bash
cloudflared tunnel --url http://localhost:3000
```
Open the generated `https://*.trycloudflare.com` URL, create a room, and share the invite link with friends or a tablet!

### Option B — Docker Compose
```bash
cp .env.example .env
docker compose up --build
```

### Option C — Cloud Deploy (Render / Fly.io / Railway)
Deploy directly from GitHub using the included [`Dockerfile`](./Dockerfile). Set `PORT=3000` (or let the platform inject `PORT`).

### Optional TURN Relay (Strict CGNAT / Mobile Networks)
Peer-to-peer WebRTC connects directly on most home networks using built-in STUN servers. For participants behind strict symmetric NAT / CGNAT, configure free **Cloudflare Realtime TURN** (1 TB/month free) or static TURN credentials in `.env` (see [`.env.example`](./.env.example)).

---

## Tech Stack

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Zustand, WebRTC (`RTCPeerConnection` Perfect Negotiation + `getStats()`), Web Audio API
- **Backend:** Node.js, Fastify 5, Socket.IO, Zod v4, Node `crypto` (`scrypt`)
- **Testing & DevOps:** Vitest, TypeScript strict mode, Docker (`USER node`), GitHub Actions CI

---

## Roadmap

- [ ] Optional SQLite + Drizzle persistence for long-lived servers & chat history
- [ ] Pluggable `LiveKitSfuTransport` for 10–30+ viewer rooms
- [ ] Community pixel-art avatar packs & custom ambient scenes

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md).
Licensed under the **MIT License** — see [LICENSE](./LICENSE).
