export type ScreenQualityId = '720p60' | '1080p60' | '1440p60' | 'text1080p30';
export type PreferredCodec = 'auto' | 'VP9' | 'H264' | 'AV1';

export interface ScreenQualityPreset {
  id: ScreenQualityId;
  label: string;
  shortLabel: string;
  description: string;
  width: number;
  height: number;
  frameRate: number;
  maxBitrateBps: number;
  contentHint: 'motion' | 'detail';
  degradationPreference: 'maintain-framerate' | 'maintain-resolution';
}

export const SCREEN_QUALITY_PRESETS: Record<ScreenQualityId, ScreenQualityPreset> = {
  '720p60': {
    id: '720p60',
    label: '720p · 60 FPS (Leve)',
    shortLabel: '720P 60',
    description: 'Ótimo para conexões moderadas mantendo 60fps suaves.',
    width: 1280,
    height: 720,
    frameRate: 60,
    maxBitrateBps: 4_500_000,
    contentHint: 'motion',
    degradationPreference: 'maintain-framerate',
  },
  '1080p60': {
    id: '1080p60',
    label: '1080p · 60 FPS (Recomendado)',
    shortLabel: '1080P 60',
    description: 'Jogos, filmes e vídeos em Full HD a 60fps com alto bitrate.',
    width: 1920,
    height: 1080,
    frameRate: 60,
    maxBitrateBps: 9_000_000,
    contentHint: 'motion',
    degradationPreference: 'maintain-framerate',
  },
  '1440p60': {
    id: '1440p60',
    label: '1440p · 60 FPS (Ultra)',
    shortLabel: '1440P 60',
    description: 'Máxima fidelidade para monitores QHD/4K e bom upload.',
    width: 2560,
    height: 1440,
    frameRate: 60,
    maxBitrateBps: 14_000_000,
    contentHint: 'motion',
    degradationPreference: 'maintain-framerate',
  },
  text1080p30: {
    id: 'text1080p30',
    label: '1080p · 30 FPS (Texto / Código)',
    shortLabel: 'TEXTO HD',
    description: 'Prioriza nitidez máxima de texto, código e slides.',
    width: 1920,
    height: 1080,
    frameRate: 30,
    maxBitrateBps: 6_000_000,
    contentHint: 'detail',
    degradationPreference: 'maintain-resolution',
  },
};

export const PIXEL_AVATAR_IDS = [
  'nuki-wizard',
  'nuki-headphones',
  'lilac-cat',
  'star-owl',
  'sleepy-ghost',
  'pixel-fox',
  'cozy-frog',
  'crt-buddy',
] as const;

export type PixelAvatarId = (typeof PIXEL_AVATAR_IDS)[number];

export const ACCENT_COLORS = [
  '#C4B5FD', // Pastel Lilac
  '#F9A8D4', // Cozy Blush
  '#FDE68A', // Starlight Cream
  '#A5F3FC', // Moon Cyan
  '#DDD6FE', // Soft Lavender
  '#FDA4AF', // Pastel Coral
] as const;

export const QUICK_REACTIONS = ['✨', '☕', '💜', '😴', '🔥', '😂'] as const;

export const LIMITS = {
  MAX_NICKNAME_LENGTH: 24,
  MAX_ROOM_NAME_LENGTH: 36,
  MAX_CHANNEL_NAME_LENGTH: 28,
  MAX_CHANNELS_PER_ROOM: 6,
  MAX_PARTICIPANTS_PER_ROOM: 8,
  MAX_ACTIVE_ROOMS: 200,
  MAX_SOCKETS_PER_IP: 10,
  MAX_CHAT_TEXT_LENGTH: 1500,
  MAX_CHAT_HISTORY: 100,
  MAX_REACTIONS_PER_MESSAGE: 24,
  MAX_AVATAR_DATA_URL_LENGTH: 140_000,
  MAX_CHAT_IMAGE_DATA_URL_LENGTH: 1_800_000,
  MAX_SDP_LENGTH: 65_536,
  MAX_ICE_CANDIDATE_LENGTH: 2_048,
} as const;
