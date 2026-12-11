# ARCHITECTURE.md — LazyNuki

## Overview
LazyNuki is a TypeScript monorepo structured into three workspaces:

- `packages/shared` (`@lazynuki/shared`): Zod-validated signaling payloads, room/channel models, quality presets, and centralized brand metadata (`APP_NAME`).
- `apps/server` (`@lazynuki/server`): Fastify HTTP server + Socket.IO signaling & room state manager + `/api/ice-servers` (STUN + static TURN or ephemeral Cloudflare Realtime TURN tokens) + production SPA static serving.
- `apps/web` (`@lazynuki/web`): React + Vite + Tailwind CSS v4 + Zustand frontend, Web Audio API mixer/VAD/SFX synth, and modular WebRTC transport layer.

## Modular Media Transport (`MediaTransportAdapter`)
The UI interacts exclusively with the `MediaTransportAdapter` interface (`apps/web/src/media/MediaTransportAdapter.ts`).

- **Phase 1 (Current):** `P2PMeshTransport` implements W3C Perfect Negotiation (`polite`/`impolite` determined deterministically by peer socket ID), separate camera & screen video tracks (`streamKind` mapping), explicit `RTCRtpSender.setParameters()` bitrate/degradation tuning, codec preferences (`VP9`/`H264`/`AV1`), Opus stereo SDP tuning for screen audio, and 1Hz `getStats()` telemetry collection.
- **Phase 2 (Planned):** A `LiveKitSfuTransport` adapter can be plugged in behind `MediaTransportAdapter` for 10–30+ viewer rooms without changing UI components.

## Single-Service Production Deployment
In production (`NODE_ENV=production` or after `npm run build`), `@lazynuki/server` serves the compiled static bundle from `apps/web/dist` alongside Socket.IO on the same origin and port, enabling 1-container Docker deployment, Render/Fly.io deploys, or instant HTTPS sharing via Cloudflare Tunnel.
