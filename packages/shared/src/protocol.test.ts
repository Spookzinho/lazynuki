import { describe, expect, it } from 'vitest';
import {
  APP_NAME,
  CreateRoomPayloadSchema,
  LIMITS,
  RtcSignalPayloadSchema,
  SCREEN_QUALITY_PRESETS,
  SendChatPayloadSchema,
  UpdateMediaStatePayloadSchema,
  UserProfileSchema,
} from './index.js';

describe('@lazynuki/shared', () => {
  it('exposes centralized brand name and 60fps screen presets', () => {
    expect(APP_NAME).toBe('LazyNuki');
    expect(SCREEN_QUALITY_PRESETS['1080p60'].frameRate).toBe(60);
    expect(SCREEN_QUALITY_PRESETS['1080p60'].maxBitrateBps).toBeGreaterThanOrEqual(8_000_000);
    expect(SCREEN_QUALITY_PRESETS.text1080p30.contentHint).toBe('detail');
  });

  it('validates user profiles, strips bidi/control spoofing chars, and blocks SVG/external avatar URLs', () => {
    const ok = UserProfileSchema.safeParse({
      userId: 'user-1234',
      nickname: 'Breno\u202E\u0007',
      avatarType: 'preset',
      avatarPreset: 'nuki-wizard',
      accentColor: '#C4B5FD',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.nickname).toBe('Breno');
    }

    const badEmpty = UserProfileSchema.safeParse({
      userId: 'user-1234',
      nickname: '   ',
      avatarType: 'preset',
    });
    expect(badEmpty.success).toBe(false);

    const svgAvatar = UserProfileSchema.safeParse({
      userId: 'user-1234',
      nickname: 'Attacker',
      avatarType: 'custom',
      avatarDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
    });
    expect(svgAvatar.success).toBe(false);

    const externalAvatar = UserProfileSchema.safeParse({
      userId: 'user-1234',
      nickname: 'Tracker',
      avatarType: 'custom',
      avatarDataUrl: 'https://evil.example/ip-grabber.png',
    });
    expect(externalAvatar.success).toBe(false);
  });

  it('validates room creation, chat raster whitelist, and rejects SVG XSS / oversized SDP', () => {
    const room = CreateRoomPayloadSchema.safeParse({
      roomName: 'Toca da Madrugada',
      profile: {
        userId: 'user-abc1',
        nickname: 'Nuki',
        avatarType: 'preset',
        avatarPreset: 'nuki-wizard',
        accentColor: '#C4B5FD',
      },
    });
    expect(room.success).toBe(true);

    const emptyMsg = SendChatPayloadSchema.safeParse({ text: '   ' });
    expect(emptyMsg.success).toBe(false);

    const safeImg = SendChatPayloadSchema.safeParse({
      channelId: 'text-geral',
      text: '',
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(safeImg.success).toBe(true);

    const svgChatImg = SendChatPayloadSchema.safeParse({
      channelId: 'text-geral',
      text: '',
      imageDataUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
    });
    expect(svgChatImg.success).toBe(false);

    const hugeSdp = RtcSignalPayloadSchema.safeParse({
      targetSocketId: 'sock-2',
      description: {
        type: 'offer',
        sdp: 'a'.repeat(LIMITS.MAX_SDP_LENGTH + 1),
      },
    });
    expect(hugeSdp.success).toBe(false);
  });

  it('keeps omitted fields undefined in UpdateMediaStatePayloadSchema so VAD does not clobber screenSharing', () => {
    const patch = UpdateMediaStatePayloadSchema.parse({ speaking: true });
    expect(patch).toEqual({ speaking: true });
    expect(patch.screenSharing).toBeUndefined();
    expect(patch.micMuted).toBeUndefined();
  });
});
