import type { FastifyInstance } from 'fastify';
import type { IceServerEntry, IceServersResponse } from '@lazynuki/shared';
import { extractIpFromHeaders, type SlidingWindowLimiter } from '../security/rateLimiter.js';

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
];

function parseList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

async function fetchCloudflareTurnServers(): Promise<IceServerEntry[]> {
  const tokenId = process.env.CLOUDFLARE_TURN_TOKEN_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!tokenId || !apiToken) return [];

  const ttl = Number(process.env.CLOUDFLARE_TURN_TTL_SECONDS ?? 86400);
  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(tokenId)}/credentials/generate-ice-servers`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ttl }),
  });

  if (!response.ok) {
    throw new Error(`Cloudflare TURN responded with HTTP ${response.status}`);
  }

  const data = (await response.json()) as { iceServers?: IceServerEntry | IceServerEntry[] };
  if (!data.iceServers) return [];
  return Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers];
}

export async function registerIceServersRoute(
  app: FastifyInstance,
  limiter: SlidingWindowLimiter,
): Promise<void> {
  app.get('/api/ice-servers', async (request, reply): Promise<IceServersResponse | { error: string }> => {
    const clientIp = extractIpFromHeaders(
      request.headers as Record<string, string | string[] | undefined>,
      request.ip,
    );
    if (!limiter.allow(`ip:${clientIp}:http:ice`, 25, 60_000)) {
      reply.code(429);
      return { error: 'Too many ICE server requests' };
    }

    const stunUrls = parseList(process.env.ICE_STUN_URLS);
    const iceServers: IceServerEntry[] = [
      { urls: stunUrls.length > 0 ? stunUrls : DEFAULT_STUN_URLS },
    ];
    let hasTurn = false;

    const staticTurnUrls = parseList(process.env.TURN_URLS);
    if (staticTurnUrls.length > 0) {
      iceServers.push({
        urls: staticTurnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
      hasTurn = true;
    }

    try {
      const cfServers = await fetchCloudflareTurnServers();
      if (cfServers.length > 0) {
        iceServers.push(...cfServers);
        hasTurn = true;
      }
    } catch (error) {
      app.log.warn(
        { err: error },
        'Failed to fetch Cloudflare Realtime TURN credentials; falling back to STUN/static TURN',
      );
    }

    reply.header('Cache-Control', 'no-store');
    return { iceServers, hasTurn };
  });
}
