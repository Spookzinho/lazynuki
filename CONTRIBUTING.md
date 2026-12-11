# Contributing to LazyNuki

Thanks for helping make LazyNuki cozier and better for everyone!

## Local Development
```bash
npm install
npm run dev
```
- Web app: `http://localhost:5173`
- Signaling server: `http://localhost:3000`

## Verification Before Opening a PR
```bash
npm run typecheck
npm test
npm run build
```

## Guidelines
- Keep shared client/server events strictly typed and Zod-validated in `packages/shared`.
- Preserve the `MediaTransportAdapter` abstraction so future SFU backends remain pluggable.
- Keep pixel-art accents crisp (`image-rendering: pixelated` / `crispEdges`) while maintaining clean Operate-mode readability.
