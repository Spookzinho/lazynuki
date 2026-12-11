import { describe, expect, it } from 'vitest';
import { LIMITS, type UserProfile } from '@lazynuki/shared';
import { RoomManager } from './RoomManager.js';

const alice: UserProfile = {
  userId: 'u-alice',
  nickname: 'Alice',
  avatarType: 'preset',
  avatarPreset: 'nuki-wizard',
  accentColor: '#C4B5FD',
};

const bob: UserProfile = {
  userId: 'u-bob',
  nickname: 'Bob',
  avatarType: 'preset',
  avatarPreset: 'lilac-cat',
  accentColor: '#F9A8D4',
};

describe('RoomManager', () => {
  it('creates 6-char rooms, hides private names in getRoomInfo, enforces password, and transfers host', () => {
    const manager = new RoomManager({ emptyRoomTtlMs: 1000 });
    const created = manager.createRoom('sock-1', 'Toca Secreta', alice, 'cafezinho');
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const room = created.snapshot;
    expect(room.code).toMatch(/^NUKI-[A-Z0-9]{6}$/);
    expect(room.hasPassword).toBe(true);
    expect(room.channels).toHaveLength(1);
    expect(room.participants[0]?.isHost).toBe(true);

    // Private room name must NOT leak before password verification
    const info = manager.getRoomInfo(room.code);
    expect(info.exists).toBe(true);
    expect(info.hasPassword).toBe(true);
    expect(info.name).toBeUndefined();

    const wrong = manager.joinRoom('sock-2', room.code, bob, 'errada');
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.code).toBe('INVALID_PASSWORD');

    const ok = manager.joinRoom('sock-2', room.code.toLowerCase(), bob, 'cafezinho');
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.snapshot.participants).toHaveLength(2);
      expect(manager.arePeersInSameVoiceChannel('sock-1', 'sock-2')).toBe(true);
    }

    const left = manager.leaveCurrentRoom('sock-1');
    expect(left?.snapshot?.participants).toHaveLength(1);
    expect(left?.snapshot?.participants[0]?.isHost).toBe(true);
    expect(left?.snapshot?.participants[0]?.socketId).toBe('sock-2');
  });

  it('isolates text vs voice chat, locks userId against spoofing, caps reactions, and prunes TTL', () => {
    const manager = new RoomManager({ emptyRoomTtlMs: 500 });
    const created = manager.createRoom('sock-1', 'Call de Jogos', alice);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const room = created.snapshot;
    manager.joinRoom('sock-2', room.code, bob);

    // Attempt to spoof Alice's userId via profile:update
    const spoofed = manager.updateProfile('sock-2', { ...bob, userId: 'u-alice', nickname: 'Bob2' });
    const updatedBob = spoofed?.snapshot.participants.find((p) => p.socketId === 'sock-2');
    expect(updatedBob?.profile.nickname).toBe('Bob2');
    expect(updatedBob?.profile.userId).toBe('u-bob');

    const addedGeneral = manager.addMessage('sock-1', 'text-geral', 'Bora assistir um filme?');
    expect(addedGeneral?.message.text).toBe('Bora assistir um filme?');
    expect(addedGeneral?.message.channelId).toBe('text-geral');

    const addedVoice = manager.addMessage('sock-1', 'main', 'Link da stream na call!');
    expect(addedVoice?.message.channelId).toBe('main');

    const reacted = manager.toggleReaction('sock-2', addedGeneral!.message.id, '❤️‍🔥');
    expect(reacted?.reactions['❤️‍🔥']).toEqual(['u-bob']);

    const toggledOff = manager.toggleReaction('sock-2', addedGeneral!.message.id, '❤️‍🔥');
    expect(toggledOff?.reactions['❤️‍🔥']).toBeUndefined();

    // Reaction distinct cap enforcement
    for (let i = 0; i < LIMITS.MAX_REACTIONS_PER_MESSAGE; i++) {
      expect(manager.toggleReaction('sock-1', addedGeneral!.message.id, `e${i}`)).not.toBeNull();
    }
    expect(manager.toggleReaction('sock-1', addedGeneral!.message.id, 'overflow')).toBeNull();

    const textCh = manager.createChannel('sock-1', 'filmes e series', 'text');
    expect('snapshot' in textCh).toBe(true);
    if ('snapshot' in textCh) {
      expect(textCh.snapshot.textChannels).toHaveLength(2);
      expect(textCh.snapshot.textChannels[1]?.name).toBe('filmes-e-series');
    }

    const ch = manager.createChannel('sock-1', 'Jogos');
    expect('snapshot' in ch).toBe(true);
    if ('snapshot' in ch) {
      const gamesChannel = ch.snapshot.channels[1]!;
      manager.joinChannel('sock-2', gamesChannel.id);
      expect(manager.arePeersInSameVoiceChannel('sock-1', 'sock-2')).toBe(false);
    }

    manager.leaveCurrentRoom('sock-1');
    manager.leaveCurrentRoom('sock-2');
    expect(manager.pruneExpiredRooms(Date.now() + 1000)).toBe(1);
    expect(manager.getRoomInfo(room.code).exists).toBe(false);
  });
});
