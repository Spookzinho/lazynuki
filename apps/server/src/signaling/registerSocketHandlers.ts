import type { Server, Socket } from 'socket.io';
import {
  CreateChannelPayloadSchema,
  CreateRoomPayloadSchema,
  JoinChannelPayloadSchema,
  JoinRoomPayloadSchema,
  LIMITS,
  ReactChatPayloadSchema,
  RtcSignalPayloadSchema,
  SendChatPayloadSchema,
  UpdateMediaStatePayloadSchema,
  UpdateProfilePayloadSchema,
  type ActionAck,
  type RoomSnapshot,
} from '@lazynuki/shared';
import type { RoomManager } from '../rooms/RoomManager.js';
import {
  extractIpFromHeaders,
  PasswordLockoutTracker,
  type SlidingWindowLimiter,
} from '../security/rateLimiter.js';

export function registerSocketHandlers(
  io: Server,
  rooms: RoomManager,
  limiter: SlidingWindowLimiter,
  passwordLockout: PasswordLockoutTracker,
): void {
  const socketsPerIp = new Map<string, number>();

  io.on('connection', (socket: Socket) => {
    const clientIp = extractIpFromHeaders(
      socket.handshake.headers as Record<string, string | string[] | undefined>,
      socket.handshake.address,
    );

    const activeFromIp = socketsPerIp.get(clientIp) ?? 0;
    if (activeFromIp >= LIMITS.MAX_SOCKETS_PER_IP) {
      socket.disconnect(true);
      return;
    }
    socketsPerIp.set(clientIp, activeFromIp + 1);

    socket.on(
      'room:info',
      (
        code: unknown,
        ack?: (res: { exists: boolean; name?: string; hasPassword?: boolean; participantCount?: number }) => void,
      ) => {
        if (!limiter.allow(`ip:${clientIp}:room:info`, 20, 60_000)) {
          ack?.({ exists: false });
          return;
        }
        if (typeof code !== 'string' || code.length > 24) {
          ack?.({ exists: false });
          return;
        }
        ack?.(rooms.getRoomInfo(code));
      },
    );

    socket.on('room:create', (rawPayload: unknown, ack?: (res: ActionAck<RoomSnapshot>) => void) => {
      if (!limiter.allow(`ip:${clientIp}:room:create`, 5, 60_000)) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Muitas salas criadas em sequência. Aguarde um minuto.',
        });
        return;
      }

      const parsed = CreateRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', error: 'Dados inválidos para criar o servidorzinho.' });
        return;
      }

      const prevCode = rooms.getRoomCodeForSocket(socket.id);
      if (prevCode) {
        socket.leave(prevCode);
      }

      const created = rooms.createRoom(
        socket.id,
        parsed.data.roomName,
        parsed.data.profile,
        parsed.data.password,
      );
      if (!created.ok) {
        ack?.({ ok: false, code: created.code, error: created.error });
        return;
      }

      socket.join(created.snapshot.code);
      ack?.({ ok: true, data: created.snapshot });
    });

    socket.on('room:join', (rawPayload: unknown, ack?: (res: ActionAck<RoomSnapshot>) => void) => {
      if (!limiter.allow(`ip:${clientIp}:room:join`, 20, 60_000)) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Muitas tentativas em sequência. Aguarde um momento.',
        });
        return;
      }

      const parsed = JoinRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', error: 'Código ou perfil inválido.' });
        return;
      }

      const normalizedCode = rooms.normalizeCode(parsed.data.code);
      const lockoutKey = `${clientIp}:${normalizedCode}`;
      const lockedSeconds = passwordLockout.getRemainingLockSeconds(lockoutKey);
      if (lockedSeconds > 0) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          error: `Muitas senhas incorretas. Tente novamente em ${lockedSeconds}s.`,
        });
        return;
      }

      const prevCode = rooms.getRoomCodeForSocket(socket.id);
      const result = rooms.joinRoom(
        socket.id,
        normalizedCode,
        parsed.data.profile,
        parsed.data.password,
      );

      if (!result.ok) {
        if (result.code === 'INVALID_PASSWORD') {
          const lockSecs = passwordLockout.recordFailure(lockoutKey);
          if (lockSecs > 0) {
            ack?.({
              ok: false,
              code: 'RATE_LIMITED',
              error: `Muitas senhas incorretas. Bloqueado temporariamente por ${lockSecs}s.`,
            });
            return;
          }
        }
        ack?.({ ok: false, code: result.code, error: result.error });
        return;
      }

      passwordLockout.reset(lockoutKey);

      if (prevCode && prevCode !== result.snapshot.code) {
        socket.leave(prevCode);
        const prevSnapshot = rooms.getRoomSnapshot(prevCode);
        if (prevSnapshot) {
          io.to(prevCode).emit('room:state', prevSnapshot);
          io.to(prevCode).emit('peer:left', { socketId: socket.id });
        }
      }

      socket.join(result.snapshot.code);
      ack?.({ ok: true, data: result.snapshot });
      socket.to(result.snapshot.code).emit('room:state', result.snapshot);
    });

    socket.on('room:leave', (ack?: (res: ActionAck) => void) => {
      const left = rooms.leaveCurrentRoom(socket.id);
      if (left) {
        socket.leave(left.roomCode);
        if (left.snapshot) {
          io.to(left.roomCode).emit('room:state', left.snapshot);
          io.to(left.roomCode).emit('peer:left', { socketId: socket.id });
        }
      }
      ack?.({ ok: true });
    });

    socket.on('channel:create', (rawPayload: unknown, ack?: (res: ActionAck<RoomSnapshot>) => void) => {
      if (!limiter.allow(`sock:${socket.id}:channel:create`, 8, 60_000)) {
        ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Aguarde antes de criar outro canal.' });
        return;
      }
      const parsed = CreateChannelPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', error: 'Nome de canal inválido.' });
        return;
      }
      const res = rooms.createChannel(socket.id, parsed.data.name, parsed.data.kind);
      if ('error' in res) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      io.to(res.roomCode).emit('room:state', res.snapshot);
      ack?.({ ok: true, data: res.snapshot });
    });

    socket.on('channel:join', (rawPayload: unknown, ack?: (res: ActionAck<RoomSnapshot>) => void) => {
      if (!limiter.allow(`sock:${socket.id}:channel:join`, 20, 10_000)) {
        ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Trocas de sala muito rápidas.' });
        return;
      }
      const parsed = JoinChannelPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', error: 'Canal inválido.' });
        return;
      }
      const res = rooms.joinChannel(socket.id, parsed.data.channelId);
      if (!res) {
        ack?.({ ok: false, error: 'Não foi possível trocar de sala.' });
        return;
      }
      io.to(res.roomCode).emit('room:state', res.snapshot);
      if (res.previousChannelId !== parsed.data.channelId) {
        socket.to(res.roomCode).emit('peer:left', { socketId: socket.id });
      }
      ack?.({ ok: true, data: res.snapshot });
    });

    socket.on('profile:update', (rawPayload: unknown) => {
      if (!limiter.allow(`sock:${socket.id}:profile:update`, 10, 60_000)) return;
      const parsed = UpdateProfilePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const res = rooms.updateProfile(socket.id, parsed.data.profile);
      if (res) {
        io.to(res.roomCode).emit('room:state', res.snapshot);
      }
    });

    socket.on('media:state', (rawPayload: unknown) => {
      if (!limiter.allow(`sock:${socket.id}:media:state`, 60, 10_000)) return;
      const parsed = UpdateMediaStatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const res = rooms.updateMediaState(socket.id, parsed.data);
      if (res) {
        socket.to(res.roomCode).emit('participant:media', {
          socketId: socket.id,
          media: res.media,
        });
      }
    });

    socket.on('rtc:signal', (rawPayload: unknown) => {
      if (!limiter.allow(`sock:${socket.id}:rtc:signal`, 180, 10_000)) return;
      const parsed = RtcSignalPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      if (!rooms.arePeersInSameVoiceChannel(socket.id, parsed.data.targetSocketId)) return;

      io.to(parsed.data.targetSocketId).emit('rtc:signal', {
        fromSocketId: socket.id,
        description: parsed.data.description,
        candidate: parsed.data.candidate,
        trackMeta: parsed.data.trackMeta,
        streamMap: parsed.data.streamMap,
        trackKinds: parsed.data.trackKinds,
      });
    });

    socket.on('chat:send', (rawPayload: unknown, ack?: (res: ActionAck) => void) => {
      if (!limiter.allow(`sock:${socket.id}:chat:send`, 15, 10_000)) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Calma aí! Aguarde alguns segundos antes de enviar mais mensagens.',
        });
        return;
      }

      const parsed = SendChatPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'VALIDATION_ERROR', error: 'Mensagem ou imagem inválida.' });
        return;
      }

      if (parsed.data.imageDataUrl && !limiter.allow(`sock:${socket.id}:chat:img`, 4, 30_000)) {
        ack?.({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Muitas imagens enviadas em sequência. Aguarde alguns segundos.',
        });
        return;
      }

      const res = rooms.addMessage(
        socket.id,
        parsed.data.channelId,
        parsed.data.text,
        parsed.data.imageDataUrl,
      );
      if (!res) {
        ack?.({ ok: false, error: 'Você não está em uma sala.' });
        return;
      }
      io.to(res.roomCode).emit('chat:message', res.message);
      ack?.({ ok: true });
    });

    socket.on('chat:react', (rawPayload: unknown) => {
      if (!limiter.allow(`sock:${socket.id}:chat:react`, 30, 10_000)) return;
      const parsed = ReactChatPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const res = rooms.toggleReaction(socket.id, parsed.data.messageId, parsed.data.emoji);
      if (res) {
        io.to(res.roomCode).emit('chat:reaction', {
          messageId: res.messageId,
          reactions: res.reactions,
        });
      }
    });

    socket.on('disconnect', () => {
      const count = socketsPerIp.get(clientIp) ?? 1;
      if (count <= 1) {
        socketsPerIp.delete(clientIp);
      } else {
        socketsPerIp.set(clientIp, count - 1);
      }

      const left = rooms.leaveCurrentRoom(socket.id);
      if (left && left.snapshot) {
        io.to(left.roomCode).emit('room:state', left.snapshot);
        io.to(left.roomCode).emit('peer:left', { socketId: socket.id });
      }
    });
  });
}
