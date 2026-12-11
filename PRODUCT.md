# PRODUCT.md — LazyNuki

## Vision
**LazyNuki** is an open-source, zero-bureaucracy voice, video, text chat, and high-quality screen-sharing web app built for late-night hangouts, gaming, studying, and watching together — without account walls, sprawling role hierarchies, or paywalled 1080p@60fps streams.

## Target Users & Core Jobs
- **Couples & Small Friend Groups (2–6 people):** Spin up a cozy private room in one click, share an invite link, hop on voice/cam, and stream a game, movie, or editor at 1080p 60fps with full system audio.
- **Self-Hosters & Developers:** Clone, run `docker compose up` (or deploy as a single Node.js container), and own their real-time communication stack with full WebRTC observability ("Stats for Nerds").

## Core Experience Principles
1. **Zero Friction:** Pick a nickname, avatar (custom photo or built-in pixel avatar), and accent color — saved locally in `localStorage`. Create or join a room via short code or link in seconds.
2. **Quality First:** Explicit 720p60, 1080p60, 1440p60, and Text/Code 1080p30 profiles with `RTCRtpSender.setParameters()`, Opus stereo system audio, and per-user volume mixing up to 200%.
3. **Cozy Pixel Identity:** Operate-mode UI clarity (clean dark surfaces, crisp typography) accented by our sleepy pastel-lilac wizard raccoon mascot, pixel badges, and optional 8-bit Web Audio chimes.
