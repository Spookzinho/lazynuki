import crypto from 'node:crypto';
import {
  LIMITS,
  ROOM_CODE_PREFIX,
  type ChatMessage,
  type MediaState,
  type Participant,
  type RoomSnapshot,
  type TextChannel,
  type UserProfile,
  type VoiceChannel,
} from '@lazynuki/shared';

interface InternalRoom {
  code: string;
  name: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: number;
  emptySince: number | null;
  textChannels: TextChannel[];
  channels: VoiceChannel[];
  participants: Map<string, Participant>;
  messages: ChatMessage[];
}

const DEFAULT_MEDIA_STATE: MediaState = {
  micMuted: false,
  deafened: false,
  camEnabled: false,
  screenSharing: false,
  speaking: false,
};

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToRoom = new Map<string, string>();
  private readonly emptyRoomTtlMs: number;

  constructor(options?: { emptyRoomTtlMs?: number }) {
    this.emptyRoomTtlMs = options?.emptyRoomTtlMs ?? 10 * 60 * 1000;
  }

  normalizeCode(raw: string): string {
    return raw.trim().toUpperCase();
  }

  private generateCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let suffix = '';
      const bytes = crypto.randomBytes(6);
      for (const byte of bytes) {
        suffix += alphabet[byte % alphabet.length];
      }
      const code = `${ROOM_CODE_PREFIX}-${suffix}`;
      if (!this.rooms.has(code)) return code;
    }
    return `${ROOM_CODE_PREFIX}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }

  createRoom(
    socketId: string,
    roomName: string,
    profile: UserProfile,
    password?: string,
  ):
    | { ok: true; snapshot: RoomSnapshot }
    | { ok: false; code: 'SERVER_BUSY'; error: string } {
    this.leaveCurrentRoom(socketId);

    if (this.rooms.size >= LIMITS.MAX_ACTIVE_ROOMS) {
      this.pruneExpiredRooms();
      if (this.rooms.size >= LIMITS.MAX_ACTIVE_ROOMS) {
        return {
          ok: false,
          code: 'SERVER_BUSY',
          error: 'Limite temporário de salas ativas atingido. Tente novamente em instantes.',
        };
      }
    }

    const code = this.generateCode();
    const defaultTextChannel: TextChannel = { id: 'text-geral', name: 'geral' };
    const defaultChannel: VoiceChannel = { id: 'main', name: 'Sala Principal' };
    const cleanPassword = password?.trim();

    const room: InternalRoom = {
      code,
      name: roomName.trim(),
      createdAt: Date.now(),
      emptySince: null,
      textChannels: [defaultTextChannel],
      channels: [defaultChannel],
      participants: new Map(),
      messages: [],
    };

    if (cleanPassword) {
      const salt = crypto.randomBytes(16).toString('hex');
      room.passwordSalt = salt;
      room.passwordHash = hashPassword(cleanPassword, salt);
    }

    const host: Participant = {
      socketId,
      profile,
      channelId: defaultChannel.id,
      media: { ...DEFAULT_MEDIA_STATE },
      isHost: true,
      joinedAt: Date.now(),
    };

    room.participants.set(socketId, host);
    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, code);

    return { ok: true, snapshot: this.toSnapshot(room) };
  }

  getRoomInfo(rawCode: string): { exists: boolean; name?: string; hasPassword?: boolean; participantCount?: number } {
    const room = this.rooms.get(this.normalizeCode(rawCode));
    if (!room) return { exists: false };
    const hasPassword = Boolean(room.passwordHash);
    return {
      exists: true,
      // Do not leak private room names before password verification
      name: hasPassword ? undefined : room.name,
      hasPassword,
      participantCount: room.participants.size,
    };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    profile: UserProfile,
    password?: string,
  ):
    | { ok: true; snapshot: RoomSnapshot }
    | { ok: false; code: 'ROOM_NOT_FOUND' | 'INVALID_PASSWORD' | 'ROOM_FULL'; error: string } {
    const code = this.normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Servidorzinho não encontrado. Confira o código ou link.' };
    }

    if (room.passwordHash && room.passwordSalt) {
      const candidate = password?.trim() ?? '';
      if (!candidate || !verifyPassword(candidate, room.passwordSalt, room.passwordHash)) {
        return { ok: false, code: 'INVALID_PASSWORD', error: 'Senha incorreta para este servidorzinho.' };
      }
    }

    if (!room.participants.has(socketId) && room.participants.size >= LIMITS.MAX_PARTICIPANTS_PER_ROOM) {
      return {
        ok: false,
        code: 'ROOM_FULL',
        error: `Sala cheia (limite de ${LIMITS.MAX_PARTICIPANTS_PER_ROOM} pessoas no modo P2P).`,
      };
    }

    const previousCode = this.socketToRoom.get(socketId);
    if (previousCode && previousCode !== code) {
      this.leaveCurrentRoom(socketId);
    }

    const defaultChannelId = room.channels[0]?.id ?? null;
    const isHost = room.participants.size === 0;
    room.participants.set(socketId, {
      socketId,
      profile,
      channelId: defaultChannelId,
      media: { ...DEFAULT_MEDIA_STATE },
      isHost,
      joinedAt: Date.now(),
    });
    room.emptySince = null;
    this.socketToRoom.set(socketId, code);

    return { ok: true, snapshot: this.toSnapshot(room) };
  }

  leaveCurrentRoom(socketId: string): { roomCode: string; snapshot: RoomSnapshot | null } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return null;

    const departing = room.participants.get(socketId);
    room.participants.delete(socketId);

    if (room.participants.size === 0) {
      room.emptySince = Date.now();
      return { roomCode: code, snapshot: null };
    }

    // Transfer host role to the earliest joined participant if host left
    if (departing?.isHost) {
      const nextHost = [...room.participants.values()].sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (nextHost) nextHost.isHost = true;
    }

    return { roomCode: code, snapshot: this.toSnapshot(room) };
  }

  getRoomCodeForSocket(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId);
  }

  getRoomSnapshot(code: string): RoomSnapshot | null {
    const room = this.rooms.get(this.normalizeCode(code));
    return room ? this.toSnapshot(room) : null;
  }

  createChannel(
    socketId: string,
    name: string,
    kind: 'voice' | 'text' = 'voice',
  ): { roomCode: string; snapshot: RoomSnapshot } | { error: string } {
    const code = this.socketToRoom.get(socketId);
    if (!code) return { error: 'Você não está em um servidorzinho.' };
    const room = this.rooms.get(code);
    if (!room) return { error: 'Sala não encontrada.' };

    if (kind === 'text') {
      if (room.textChannels.length >= LIMITS.MAX_CHANNELS_PER_ROOM) {
        return { error: `Limite máximo de ${LIMITS.MAX_CHANNELS_PER_ROOM} canais de texto atingido.` };
      }
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .slice(0, LIMITS.MAX_CHANNEL_NAME_LENGTH);
      const id = `text-${crypto.randomBytes(4).toString('hex')}`;
      room.textChannels.push({ id, name: slug || 'chat' });
      return { roomCode: code, snapshot: this.toSnapshot(room) };
    }

    if (room.channels.length >= LIMITS.MAX_CHANNELS_PER_ROOM) {
      return { error: `Limite máximo de ${LIMITS.MAX_CHANNELS_PER_ROOM} salas atingido.` };
    }

    const id = `ch-${crypto.randomBytes(4).toString('hex')}`;
    room.channels.push({ id, name: name.trim() });
    return { roomCode: code, snapshot: this.toSnapshot(room) };
  }

  joinChannel(
    socketId: string,
    channelId: string | null,
  ): { roomCode: string; previousChannelId: string | null; snapshot: RoomSnapshot } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const participant = room.participants.get(socketId);
    if (!participant) return null;

    if (channelId !== null && !room.channels.some((ch) => ch.id === channelId)) {
      return null;
    }

    const previousChannelId = participant.channelId;
    participant.channelId = channelId;
    if (channelId === null) {
      participant.media.camEnabled = false;
      participant.media.screenSharing = false;
      participant.media.screenQualityLabel = undefined;
      participant.media.speaking = false;
    }

    return { roomCode: code, previousChannelId, snapshot: this.toSnapshot(room) };
  }

  updateProfile(socketId: string, profile: UserProfile): { roomCode: string; snapshot: RoomSnapshot } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const participant = room.participants.get(socketId);
    if (!participant) return null;

    // Lock userId server-side so a client cannot spoof another participant's userId
    participant.profile = {
      ...profile,
      userId: participant.profile.userId,
    };
    return { roomCode: code, snapshot: this.toSnapshot(room) };
  }

  updateMediaState(
    socketId: string,
    patch: {
      micMuted?: boolean;
      deafened?: boolean;
      camEnabled?: boolean;
      screenSharing?: boolean;
      screenQualityLabel?: string | null;
      speaking?: boolean;
    },
  ): { roomCode: string; media: MediaState } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const participant = room.participants.get(socketId);
    if (!participant) return null;

    const { screenQualityLabel, ...rest } = patch;
    participant.media = {
      ...participant.media,
      ...rest,
      ...(screenQualityLabel === null
        ? { screenQualityLabel: undefined }
        : screenQualityLabel !== undefined
          ? { screenQualityLabel }
          : {}),
    };
    return { roomCode: code, media: { ...participant.media } };
  }

  arePeersInSameVoiceChannel(socketA: string, socketB: string): boolean {
    const codeA = this.socketToRoom.get(socketA);
    const codeB = this.socketToRoom.get(socketB);
    if (!codeA || codeA !== codeB) return false;
    const room = this.rooms.get(codeA);
    if (!room) return false;
    const peerA = room.participants.get(socketA);
    const peerB = room.participants.get(socketB);
    if (!peerA || !peerB) return false;
    return peerA.channelId !== null && peerA.channelId === peerB.channelId;
  }

  addMessage(
    socketId: string,
    channelId: string,
    text: string,
    imageDataUrl?: string,
  ): { roomCode: string; message: ChatMessage } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const sender = room.participants.get(socketId);
    if (!sender) return null;

    const validChannel =
      room.textChannels.some((c) => c.id === channelId) ||
      room.channels.some((c) => c.id === channelId);
    const targetChannelId = validChannel ? channelId : (room.textChannels[0]?.id ?? 'text-geral');

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      channelId: targetChannelId,
      senderSocketId: socketId,
      senderProfile: sender.profile,
      text: text.trim(),
      imageDataUrl,
      reactions: {},
      timestamp: Date.now(),
    };

    room.messages.push(message);
    // Keep up to MAX_CHAT_HISTORY messages per channel
    const channelIndices: number[] = [];
    for (let i = 0; i < room.messages.length; i++) {
      if (room.messages[i]?.channelId === targetChannelId) channelIndices.push(i);
    }
    if (channelIndices.length > LIMITS.MAX_CHAT_HISTORY) {
      const oldestIdx = channelIndices[0];
      if (oldestIdx !== undefined) room.messages.splice(oldestIdx, 1);
    }

    return { roomCode: code, message };
  }

  toggleReaction(
    socketId: string,
    messageId: string,
    emoji: string,
  ): { roomCode: string; messageId: string; reactions: Record<string, string[]> } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const participant = room.participants.get(socketId);
    if (!participant) return null;
    const message = room.messages.find((m) => m.id === messageId);
    if (!message) return null;

    const actorId = participant.profile.userId;
    const current = message.reactions[emoji] ?? [];
    if (current.includes(actorId)) {
      const next = current.filter((id) => id !== actorId);
      if (next.length === 0) {
        delete message.reactions[emoji];
      } else {
        message.reactions[emoji] = next;
      }
    } else {
      if (!message.reactions[emoji] && Object.keys(message.reactions).length >= LIMITS.MAX_REACTIONS_PER_MESSAGE) {
        return null;
      }
      message.reactions[emoji] = [...current, actorId];
    }

    return { roomCode: code, messageId: message.id, reactions: { ...message.reactions } };
  }

  pruneExpiredRooms(now = Date.now()): number {
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (room.emptySince !== null && now - room.emptySince >= this.emptyRoomTtlMs) {
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }

  getStats(): { activeRooms: number; activeParticipants: number } {
    let activeParticipants = 0;
    for (const room of this.rooms.values()) {
      activeParticipants += room.participants.size;
    }
    return { activeRooms: this.rooms.size, activeParticipants };
  }

  private toSnapshot(room: InternalRoom): RoomSnapshot {
    return {
      code: room.code,
      name: room.name,
      hasPassword: Boolean(room.passwordHash),
      createdAt: room.createdAt,
      textChannels: room.textChannels.map((ch) => ({ ...ch })),
      channels: room.channels.map((ch) => ({ ...ch })),
      participants: [...room.participants.values()].map((p) => ({
        ...p,
        profile: { ...p.profile },
        media: { ...p.media },
      })),
      messages: room.messages.map((m) => ({
        ...m,
        reactions: { ...m.reactions },
      })),
    };
  }
}
