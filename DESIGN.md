# DESIGN.md — LazyNuki Design System

## Surface Mode
- **Primary Mode:** `Operate` — Users spend hours in voice calls, reading chat, and watching 60fps screen shares. Scanability, low eye fatigue, and crisp visual hierarchy come first; brand personality lives in intentional pixel-art accents.

## Color System (Twilight Plum + Pastel Lilac)
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#13111C` | Deep twilight-plum app canvas |
| `--bg-surface` | `#1A1726` | Sidebar, top bar, floating dock |
| `--bg-card` | `#221E33` | Cards, participant tiles, chat composer |
| `--bg-elevated` | `#2B2640` | Popovers, modals, hover states |
| `--border-subtle` | `#362F50` | Crisp 1px structural dividers |
| `--border-pixel` | `#4E4473` | Pixel-accent highlights & focus frames |
| `--accent-lilac` | `#C4B5FD` | Primary pastel lilac accent |
| `--accent-purple` | `#A78BFA` | Interactive hover / active state |
| `--accent-star` | `#FDE68A` | Starlight cream highlight (hat star / active call glow) |
| `--accent-blush` | `#F9A8D4` | Cozy blush highlight & soft notifications |
| `--status-live` | `#FB7185` | LIVE streaming indicator |
| `--status-speaking` | `#D8B4FE` | Voice activity ring |
| `--text-primary` | `#F4F1FA` | Primary legible text |
| `--text-secondary` | `#B7AECB` | Secondary labels & timestamps |
| `--text-muted` | `#7E7494` | Subtle metadata & hints |

## Typography
- **UI & Chat (`--font-sans`):** `Plus Jakarta Sans`, system-ui, sans-serif.
- **Telemetry & Codes (`--font-mono`):** `JetBrains Mono`, monospace (`font-variant-numeric: tabular-nums` on FPS, Mbps, RTT).
- **Pixel Accent (`--font-pixel`):** `Silkscreen`, monospace — strictly reserved for brand wordmark, compact badges (`LIVE`, `60FPS`, `1080P`), and short retro headings. Never used for paragraphs or chat body text.

## Pixel Art & Motion Rules
- All mascot artwork and pixel avatars use `image-rendering: pixelated` (or `shape-rendering="crispEdges"` for SVG avatars).
- Motion is quiet and functional: speaking ring pulse, subtle 150ms button press feedback, smooth theater-mode transition. Respect `prefers-reduced-motion`.
