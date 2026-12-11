# Security Policy — LazyNuki

## Reporting a Vulnerability
If you discover a security issue in LazyNuki, please do **not** open a public GitHub issue with exploit details. Instead, use GitHub's **Private Vulnerability Reporting** (Security Advisories) or contact the maintainer privately so it can be patched before disclosure.

## Implemented Security Controls
- **Strict Input Validation & Sanitization (`@lazynuki/shared`):** All Socket.IO and room payloads are validated at runtime with Zod, stripping C0/C1 control characters and Unicode Bidi spoofing overrides.
- **Raster Image Whitelist (Anti-SVG XSS):** Custom avatars and pasted chat screenshots strictly allow only base64-encoded `image/png`, `image/jpeg`, and `image/webp` within tight size limits — blocking `image/svg+xml` script payloads and external IP-grabber URLs.
- **Safe URL Rendering:** Chat links are parsed via `new URL()` and restricted strictly to `http:` and `https:` with `rel="noopener noreferrer nofollow"`.
- **Password Protection & Anti-Brute-Force:** Optional room passwords are salted and hashed using `crypto.scryptSync` with constant-time `crypto.timingSafeEqual` verification, high-entropy 6-character room codes (`NUKI-XXXXXX`), private room name hiding prior to authentication, and automatic 30-second IP lockouts after 5 failed password attempts.
- **Rate Limiting & DoS Protection:** Per-IP socket connection caps, global active room caps with automatic TTL pruning, and per-IP/per-socket sliding-window rate limits across room creation, joining, messaging, image uploads, WebRTC signaling, and `/api/ice-servers`.
- **Identity Integrity:** Server-side `userId` locking per socket prevents reaction/profile spoofing.
- **HTTP Hardening & Least Privilege:** Restrictive `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy`, safe CORS defaults, and non-root `USER node` Docker execution.

## WebRTC P2P Threat Model Notice
LazyNuki's default media transport (`P2PMeshTransport`) establishes encrypted **DTLS-SRTP** peer-to-peer WebRTC connections directly between participants in the same voice channel. As with any direct P2P WebRTC app, participants in the same voice channel can observe each other's public IP address during ICE connectivity.
- Only share room links with people you trust.
- If you want to mask participant IPs, configure a **TURN** server (e.g., Cloudflare Realtime TURN in `.env`) and enforce relay-only ICE transport when needed.
