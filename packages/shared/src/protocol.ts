import { z } from 'zod';
import { LIMITS, PIXEL_AVATAR_IDS } from './presets.js';

const RASTER_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Strips C0/C1 control characters and Unicode Bidi override characters
 * that could be abused for visual spoofing or terminal/log injection.
 */
export function sanitizeSingleLineText(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
}

export function sanitizeMultilineText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
}

export const SafeAvatarDataUrlSchema = z
  .string()
  .max(LIMITS.MAX_AVATAR_DATA_URL_LENGTH)
  .regex(RASTER_DATA_URL_REGEX, 'Formato de avatar inválido (use PNG, JPEG ou WebP)');

export const SafeChatImageDataUrlSchema = z
  .string()
  .max(LIMITS.MAX_CHAT_IMAGE_DATA_URL_LENGTH)
  .regex(RASTER_DATA_URL_REGEX, 'Formato de imagem inválido (use PNG, JPEG ou WebP)');

export const PixelAvatarIdSchema = z.enum(PIXEL_AVATAR_IDS);

export const UserProfileSchema = z.object({
  userId: z
    .string()
    .min(4)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'ID de usuário inválido'),
  nickname: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(LIMITS.MAX_NICKNAME_LENGTH)),
  avatarType: z.enum(['preset', 'custom']),
  avatarPreset: PixelAvatarIdSchema.default('nuki-wizard'),
  avatarDataUrl: SafeAvatarDataUrlSchema.optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#C4B5FD'),
  statusText: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().max(48))
    .optional(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

export const MediaStateSchema = z.object({
  micMuted: z.boolean().default(false),
  deafened: z.boolean().default(false),
  camEnabled: z.boolean().default(false),
  screenSharing: z.boolean().default(false),
  screenQualityLabel: z.string().max(24).optional(),
  speaking: z.boolean().default(false),
});

export type MediaState = z.infer<typeof MediaStateSchema>;

export const ParticipantSchema = z.object({
  socketId: z.string(),
  profile: UserProfileSchema,
  channelId: z.string().nullable(),
  media: MediaStateSchema,
  isHost: z.boolean(),
  joinedAt: z.number(),
});

export type Participant = z.infer<typeof ParticipantSchema>;

export const VoiceChannelSchema = z.object({
  id: z.string(),
  name: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(LIMITS.MAX_CHANNEL_NAME_LENGTH)),
});

export type VoiceChannel = z.infer<typeof VoiceChannelSchema>;

export const TextChannelSchema = z.object({
  id: z.string(),
  name: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(LIMITS.MAX_CHANNEL_NAME_LENGTH)),
});

export type TextChannel = z.infer<typeof TextChannelSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  channelId: z.string().default('text-geral'),
  senderSocketId: z.string(),
  senderProfile: UserProfileSchema,
  text: z.string().max(LIMITS.MAX_CHAT_TEXT_LENGTH),
  imageDataUrl: SafeChatImageDataUrlSchema.optional(),
  reactions: z.record(z.string(), z.array(z.string())).default({}),
  timestamp: z.number(),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const RoomSnapshotSchema = z.object({
  code: z.string(),
  name: z.string(),
  hasPassword: z.boolean(),
  createdAt: z.number(),
  textChannels: z.array(TextChannelSchema),
  channels: z.array(VoiceChannelSchema),
  participants: z.array(ParticipantSchema),
  messages: z.array(ChatMessageSchema),
});

export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

// Client -> Server payloads
export const CreateRoomPayloadSchema = z.object({
  roomName: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(LIMITS.MAX_ROOM_NAME_LENGTH)),
  password: z.string().trim().max(64).optional(),
  profile: UserProfileSchema,
});

export const JoinRoomPayloadSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, 'Código de sala inválido'),
  password: z.string().trim().max(64).optional(),
  profile: UserProfileSchema,
});

export const JoinChannelPayloadSchema = z.object({
  channelId: z.string().max(64).nullable(),
});

export const CreateChannelPayloadSchema = z.object({
  name: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(LIMITS.MAX_CHANNEL_NAME_LENGTH)),
  kind: z.enum(['voice', 'text']).default('voice'),
});

export const UpdateProfilePayloadSchema = z.object({
  profile: UserProfileSchema,
});

// IMPORTANT: Do NOT use MediaStateSchema.partial() because Zod .default(false) fills omitted fields with false!
export const UpdateMediaStatePayloadSchema = z.object({
  micMuted: z.boolean().optional(),
  deafened: z.boolean().optional(),
  camEnabled: z.boolean().optional(),
  screenSharing: z.boolean().optional(),
  screenQualityLabel: z.string().max(24).nullable().optional(),
  speaking: z.boolean().optional(),
});

export const SendChatPayloadSchema = z
  .object({
    channelId: z.string().min(1).max(64).default('text-geral'),
    text: z
      .string()
      .transform(sanitizeMultilineText)
      .pipe(z.string().max(LIMITS.MAX_CHAT_TEXT_LENGTH))
      .default(''),
    imageDataUrl: SafeChatImageDataUrlSchema.optional(),
  })
  .refine((d) => d.text.length > 0 || Boolean(d.imageDataUrl), {
    message: 'Mensagem vazia',
  });

export const ReactChatPayloadSchema = z.object({
  messageId: z.string().min(1).max(64),
  emoji: z
    .string()
    .transform(sanitizeSingleLineText)
    .pipe(z.string().min(1).max(24)),
});

export const RtcSignalPayloadSchema = z.object({
  targetSocketId: z.string().min(1).max(64),
  description: z
    .object({
      type: z.enum(['offer', 'answer', 'pranswer', 'rollback']),
      sdp: z.string().max(LIMITS.MAX_SDP_LENGTH).optional(),
    })
    .optional(),
  candidate: z
    .object({
      candidate: z.string().max(LIMITS.MAX_ICE_CANDIDATE_LENGTH).optional(),
      sdpMid: z.string().max(64).nullable().optional(),
      sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
      usernameFragment: z.string().max(128).nullable().optional(),
    })
    .nullable()
    .optional(),
  trackMeta: z
    .object({
      streamId: z.string().min(1).max(128),
      kind: z.enum(['camera', 'screen']),
    })
    .optional(),
  streamMap: z
    .object({
      camera: z.string().min(1).max(128).optional(),
      screen: z.string().min(1).max(128).optional(),
    })
    .optional(),
  trackKinds: z
    .record(z.string().min(1).max(128), z.enum(['camera', 'screen']))
    .refine((map) => Object.keys(map).length <= 16, 'Too many track kinds')
    .optional(),
});

export type CreateRoomPayload = z.infer<typeof CreateRoomPayloadSchema>;
export type JoinRoomPayload = z.infer<typeof JoinRoomPayloadSchema>;
export type SendChatPayload = z.infer<typeof SendChatPayloadSchema>;
export type ReactChatPayload = z.infer<typeof ReactChatPayloadSchema>;
export type RtcSignalPayload = z.infer<typeof RtcSignalPayloadSchema>;

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceServersResponse {
  iceServers: IceServerEntry[];
  hasTurn: boolean;
}

export interface ActionAck<T = undefined> {
  ok: boolean;
  error?: string;
  code?:
    | 'ROOM_NOT_FOUND'
    | 'INVALID_PASSWORD'
    | 'ROOM_FULL'
    | 'RATE_LIMITED'
    | 'SERVER_BUSY'
    | 'VALIDATION_ERROR';
  data?: T;
}
