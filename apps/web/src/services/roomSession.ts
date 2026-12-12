import { io, type Socket } from 'socket.io-client';
import {
  SCREEN_QUALITY_PRESETS,
  type ActionAck,
  type ChatMessage,
  type IceServersResponse,
  type MediaState,
  type PreferredCodec,
  type RoomSnapshot,
  type ScreenQualityId,
  type UserProfile,
} from '@lazynuki/shared';
import { AudioMixer } from '../media/AudioMixer';
import type { MediaTransportAdapter } from '../media/MediaTransportAdapter';
import { P2PMeshTransport, type IncomingSignal } from '../media/P2PMeshTransport';
import { useProfileStore } from '../store/profileStore';
import { useRoomStore } from '../store/roomStore';

class RoomSessionController {
  private socket: Socket | null = null;
  private transport: MediaTransportAdapter | null = null;
  private bufferedSignals: IncomingSignal[] = [];
  private readonly mixer = new AudioMixer();
  private micTrack: MediaStreamTrack | null = null;
  private camTrack: MediaStreamTrack | null = null;
  private localMediaState: MediaState = {
    micMuted: false,
    deafened: false,
    camEnabled: false,
    screenSharing: false,
    speaking: false,
  };
  private pttHeld = false;
  private pttListenersAttached = false;
  private activePresetId: ScreenQualityId = '1080p60';

  ensureSocket(): Socket {
    if (this.socket) return this.socket;

    const socket = io({
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    socket.on('connect', () => {
      useRoomStore.getState().setConnection(true, socket.id ?? null);
    });

    socket.on('disconnect', () => {
      useRoomStore.getState().setConnection(false, null);
    });

    socket.on('room:state', (snapshot: RoomSnapshot) => {
      const prevParticipants = useRoomStore.getState().room?.participants ?? [];
      const prevCount = prevParticipants.length;
      useRoomStore.getState().setRoom(snapshot);
      if (snapshot.participants.length > prevCount) {
        this.mixer.playChime('join');
      } else if (snapshot.participants.length < prevCount) {
        this.mixer.playChime('leave');
      }
      this.syncTransportPeers(snapshot);
    });

    socket.on('participant:media', (payload: { socketId: string; media: MediaState }) => {
      const store = useRoomStore.getState();
      const wasSharing =
        store.room?.participants.find((p) => p.socketId === payload.socketId)?.media.screenSharing ??
        false;
      store.updateParticipantMedia(payload.socketId, payload.media);
      // Only clear remote screen on an explicit true -> false stop transition (avoids VAD race)
      if (wasSharing && !payload.media.screenSharing && store.remoteStreams[payload.socketId]?.screen) {
        store.removeRemoteStream(payload.socketId, 'screen');
        this.mixer.detachRemoteStream(`${payload.socketId}:screen`);
      }
    });

    // Buffer early WebRTC signals that arrive while ICE servers are still loading
    socket.on('rtc:signal', (signal: IncomingSignal) => {
      if (!this.transport) {
        if (this.bufferedSignals.length < 120) {
          this.bufferedSignals.push(signal);
        }
      }
    });

    socket.on('peer:left', ({ socketId }: { socketId: string }) => {
      this.transport?.removePeer(socketId);
      this.mixer.detachRemoteStream(`${socketId}:voice`);
      this.mixer.detachRemoteStream(`${socketId}:screen`);
    });

    socket.on('chat:message', (message: ChatMessage) => {
      useRoomStore.getState().appendMessage(message);
      if (message.senderSocketId !== socket.id) {
        this.mixer.playChime('message');
      }
    });

    socket.on(
      'chat:reaction',
      (payload: { messageId: string; reactions: Record<string, string[]> }) => {
        useRoomStore.getState().updateMessageReactions(payload.messageId, payload.reactions);
      },
    );

    this.socket = socket;
    return socket;
  }

  private async waitForSocketId(): Promise<Socket> {
    const socket = this.ensureSocket();
    if (socket.connected && socket.id) return socket;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Tempo limite ao conectar ao servidor.'));
      }, 8000);
      socket.once('connect', () => {
        window.clearTimeout(timeout);
        resolve();
      });
    });

    return socket;
  }

  async getRoomInfo(code: string): Promise<{
    exists: boolean;
    name?: string;
    hasPassword?: boolean;
    participantCount?: number;
  }> {
    const socket = await this.waitForSocketId();
    return new Promise((resolve) => {
      socket.emit('room:info', code, (res: { exists: boolean; name?: string; hasPassword?: boolean; participantCount?: number }) => {
        resolve(res);
      });
    });
  }

  async createRoom(roomName: string, password?: string): Promise<ActionAck<RoomSnapshot>> {
    const socket = await this.waitForSocketId();
    const profile = useProfileStore.getState().profile;

    const ack = await new Promise<ActionAck<RoomSnapshot>>((resolve) => {
      socket.emit('room:create', { roomName, password, profile }, (res: ActionAck<RoomSnapshot>) => {
        resolve(res);
      });
    });

    if (ack.ok && ack.data) {
      await this.enterRoomSession(socket, ack.data);
    }
    return ack;
  }

  async joinRoom(code: string, password?: string): Promise<ActionAck<RoomSnapshot>> {
    const socket = await this.waitForSocketId();
    const profile = useProfileStore.getState().profile;

    const ack = await new Promise<ActionAck<RoomSnapshot>>((resolve) => {
      socket.emit('room:join', { code, password, profile }, (res: ActionAck<RoomSnapshot>) => {
        resolve(res);
      });
    });

    if (ack.ok && ack.data) {
      await this.enterRoomSession(socket, ack.data);
    }
    return ack;
  }

  private async enterRoomSession(socket: Socket, snapshot: RoomSnapshot): Promise<void> {
    const prefs = useProfileStore.getState().prefs;
    this.mixer.onAudioBlockedChange((blocked) => {
      useRoomStore.getState().setAudioBlocked(blocked);
    });
    this.mixer.bindTabletAudioUnlock();
    this.mixer.setSfxEnabled(prefs.sfxEnabled);
    this.activePresetId = prefs.defaultScreenPreset;

    useRoomStore.getState().setRoom(snapshot);
    window.history.replaceState(null, '', `/room/${encodeURIComponent(snapshot.code)}`);

    // Fetch ICE servers (STUN + optional TURN / Cloudflare Realtime TURN)
    let iceServers: IceServersResponse = {
      iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
      hasTurn: false,
    };
    try {
      const res = await fetch('/api/ice-servers');
      if (res.ok) {
        iceServers = (await res.json()) as IceServersResponse;
      }
    } catch {
      // Keep default STUN fallback
    }
    useRoomStore.getState().setHasTurn(iceServers.hasTurn);

    this.transport?.destroy();
    const mesh = new P2PMeshTransport({
      socket,
      mySocketId: socket.id!,
      iceServers: iceServers.iceServers,
      callbacks: {
        onRemoteStream: (remoteSocketId, kind, stream) => {
          useRoomStore.getState().setRemoteStream(remoteSocketId, kind, stream);
          const audioKey = kind === 'screen' ? `${remoteSocketId}:screen` : `${remoteSocketId}:voice`;
          this.mixer.attachRemoteStream(audioKey, stream);
        },
        onRemoteStreamRemoved: (remoteSocketId, kind) => {
          useRoomStore.getState().removeRemoteStream(remoteSocketId, kind);
          const audioKey = kind === 'screen' ? `${remoteSocketId}:screen` : `${remoteSocketId}:voice`;
          this.mixer.detachRemoteStream(audioKey);
        },
        onTelemetry: (telemetry) => {
          useRoomStore.getState().setTelemetry(telemetry);
        },
        onScreenEndedExternally: () => {
          this.mixer.stopScreenAudioAntiEcho();
          useRoomStore.getState().setLocalScreenStream(null);
          useRoomStore.getState().setTheaterMode(false);
          useRoomStore.getState().setScreenMinimized(false);
          this.patchLocalMedia({ screenSharing: false, screenQualityLabel: undefined }, { screenQualityLabel: null });
          useRoomStore.getState().showToast('Transmissão de tela encerrada.');
        },
        transformScreenAudioTrack: (rawTrack) => this.mixer.processScreenAudioTrack(rawTrack),
      },
    });
    this.transport = mesh;

    this.attachPushToTalkListeners();

    // Try acquiring microphone automatically BEFORE syncing & replaying signals so the initial offer includes mic
    await this.initMicrophone();
    this.syncTransportPeers(snapshot);

    if (this.bufferedSignals.length > 0) {
      const queued = [...this.bufferedSignals];
      this.bufferedSignals = [];
      for (const sig of queued) {
        mesh.handleSignal(sig);
      }
    }
    this.mixer.playChime('join');
  }

  private syncTransportPeers(snapshot: RoomSnapshot): void {
    const myId = this.socket?.id;
    if (!myId || !this.transport) return;

    const me = snapshot.participants.find((p) => p.socketId === myId);
    if (!me || !me.channelId) {
      this.transport.syncPeers([]);
      return;
    }

    const peerIds = snapshot.participants
      .filter((p) => p.socketId !== myId && p.channelId === me.channelId)
      .map((p) => p.socketId);

    this.transport.syncPeers(peerIds);
  }

  async initMicrophone(): Promise<boolean> {
    const prefs = useProfileStore.getState().prefs;
    if (this.micTrack) {
      this.micTrack.stop();
      this.micTrack = null;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: prefs.echoCancellation,
        noiseSuppression: prefs.noiseSuppression,
        autoGainControl: prefs.autoGainControl,
        ...(prefs.micDeviceId && prefs.micDeviceId !== 'default'
          ? { deviceId: { exact: prefs.micDeviceId } }
          : {}),
      };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      const track = stream.getAudioTracks()[0] ?? null;
      this.micTrack = track;

      if (track) {
        const shouldEnable = !this.localMediaState.micMuted && !this.localMediaState.deafened && (!prefs.pushToTalk || this.pttHeld);
        track.enabled = shouldEnable;
        await this.transport?.setLocalAudioTrack(track);
        this.mixer.startLocalVad(track, (speaking) => {
          if (this.localMediaState.speaking !== speaking) {
            this.patchLocalMedia({ speaking });
          }
        });
      }
      return Boolean(track);
    } catch {
      this.patchLocalMedia({ micMuted: true, speaking: false });
      useRoomStore
        .getState()
        .showToast('Microfone não liberado — você pode ouvir e usar o chat normalmente.');
      return false;
    }
  }

  async toggleMute(): Promise<void> {
    const nextMuted = !this.localMediaState.micMuted;
    if (!nextMuted && !this.micTrack) {
      const acquired = await this.initMicrophone();
      if (!acquired) return;
    }

    const prefs = useProfileStore.getState().prefs;
    const nextDeafened = nextMuted ? this.localMediaState.deafened : false;
    if (!nextDeafened && this.localMediaState.deafened) {
      this.mixer.setDeafened(false);
    }

    if (this.micTrack) {
      this.micTrack.enabled = !nextMuted && !nextDeafened && (!prefs.pushToTalk || this.pttHeld);
    }

    this.patchLocalMedia({
      micMuted: nextMuted,
      deafened: nextDeafened,
      speaking: nextMuted ? false : this.localMediaState.speaking,
    });
    this.mixer.playChime(nextMuted ? 'mute' : 'unmute');
  }

  toggleDeafen(): void {
    const nextDeafened = !this.localMediaState.deafened;
    this.mixer.setDeafened(nextDeafened);
    if (this.micTrack) {
      const prefs = useProfileStore.getState().prefs;
      this.micTrack.enabled =
        !nextDeafened && !this.localMediaState.micMuted && (!prefs.pushToTalk || this.pttHeld);
    }
    this.patchLocalMedia({
      deafened: nextDeafened,
      speaking: nextDeafened ? false : this.localMediaState.speaking,
    });
    this.mixer.playChime(nextDeafened ? 'mute' : 'unmute');
  }

  async toggleCamera(): Promise<void> {
    if (this.localMediaState.camEnabled) {
      if (this.camTrack) {
        this.camTrack.stop();
        this.camTrack = null;
      }
      await this.transport?.setLocalCameraTrack(null);
      useRoomStore.getState().setLocalCameraStream(null);
      this.patchLocalMedia({ camEnabled: false });
      return;
    }

    try {
      const prefs = useProfileStore.getState().prefs;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
          ...(prefs.camDeviceId && prefs.camDeviceId !== 'default'
            ? { deviceId: { exact: prefs.camDeviceId } }
            : {}),
        },
      });
      const track = stream.getVideoTracks()[0] ?? null;
      if (!track) return;

      this.camTrack = track;
      track.onended = () => {
        this.camTrack = null;
        void this.transport?.setLocalCameraTrack(null);
        useRoomStore.getState().setLocalCameraStream(null);
        this.patchLocalMedia({ camEnabled: false });
      };

      await this.transport?.setLocalCameraTrack(track);
      useRoomStore.getState().setLocalCameraStream(new MediaStream([track]));
      this.patchLocalMedia({ camEnabled: true });
    } catch {
      useRoomStore.getState().showToast('Não foi possível acessar a câmera.');
    }
  }

  async startScreenShare(
    presetId: ScreenQualityId,
    codec: PreferredCodec,
    includeSystemAudio: boolean,
    restrictOwnAudio = true,
    antiEchoDucking = true,
  ): Promise<boolean> {
    if (!this.transport) return false;
    const preset = SCREEN_QUALITY_PRESETS[presetId];
    try {
      const stream = await this.transport.startScreenShare(
        preset,
        codec,
        includeSystemAudio,
        restrictOwnAudio,
        antiEchoDucking,
      );
      this.activePresetId = presetId;
      useProfileStore.getState().updatePrefs({
        defaultScreenPreset: presetId,
        preferredCodec: codec,
        includeSystemAudio,
        restrictOwnAudio,
        antiEchoDucking,
      });
      useRoomStore.getState().setLocalScreenStream(stream);
      useRoomStore.getState().setFocusedScreenSocketId(this.socket?.id ?? null);
      this.patchLocalMedia({
        screenSharing: true,
        screenQualityLabel: preset.shortLabel,
      });
      this.mixer.playChime('live');
      const audioTrack = stream.getAudioTracks()[0];
      const hasAudio = Boolean(audioTrack);
      const trackSettings = audioTrack?.getSettings?.() as
        | (MediaTrackSettings & { restrictOwnAudio?: boolean })
        | undefined;
      const antiEchoActive = Boolean(trackSettings?.restrictOwnAudio) || antiEchoDucking;
      useRoomStore
        .getState()
        .showToast(
          hasAudio
            ? antiEchoActive
              ? `Transmitindo em ${preset.shortLabel} com som (anti-retorno ativo!)`
              : `Transmitindo em ${preset.shortLabel} com som!`
            : `Transmitindo em ${preset.shortLabel} (sem áudio do sistema selecionado).`,
        );
      return true;
    } catch (err) {
      if ((err as Error)?.name !== 'NotAllowedError') {
        useRoomStore.getState().showToast('Não foi possível iniciar a transmissão de tela.');
      }
      return false;
    }
  }

  async updateScreenQuality(presetId: ScreenQualityId, codec: PreferredCodec): Promise<void> {
    if (!this.transport || !this.localMediaState.screenSharing) return;
    const preset = SCREEN_QUALITY_PRESETS[presetId];
    this.activePresetId = presetId;
    await this.transport.updateScreenQuality(preset, codec);
    useProfileStore.getState().updatePrefs({
      defaultScreenPreset: presetId,
      preferredCodec: codec,
    });
    this.patchLocalMedia({ screenQualityLabel: preset.shortLabel });
    useRoomStore.getState().showToast(`Qualidade ajustada para ${preset.shortLabel}`);
  }

  getActivePresetId(): ScreenQualityId {
    return this.activePresetId;
  }

  async stopScreenShare(): Promise<void> {
    this.mixer.stopScreenAudioAntiEcho();
    await this.transport?.stopScreenShare();
    const store = useRoomStore.getState();
    store.setLocalScreenStream(null);
    store.setTheaterMode(false);
    store.setScreenMinimized(false);
    if (store.focusedScreenSocketId === this.socket?.id) {
      store.setFocusedScreenSocketId(null);
    }
    this.patchLocalMedia({ screenSharing: false, screenQualityLabel: undefined }, { screenQualityLabel: null });
  }

  async createChannel(
    name: string,
    kind: 'voice' | 'text' = 'voice',
  ): Promise<ActionAck<RoomSnapshot>> {
    const socket = this.ensureSocket();
    return new Promise((resolve) => {
      socket.emit('channel:create', { name, kind }, (res: ActionAck<RoomSnapshot>) => resolve(res));
    });
  }

  async joinChannel(channelId: string | null): Promise<void> {
    const socket = this.ensureSocket();
    if (channelId === null && this.localMediaState.screenSharing) {
      await this.stopScreenShare();
    }
    if (channelId === null && this.localMediaState.camEnabled) {
      await this.toggleCamera();
    }

    await new Promise<void>((resolve) => {
      socket.emit('channel:join', { channelId }, (res: ActionAck<RoomSnapshot>) => {
        if (res.ok && res.data) {
          useRoomStore.getState().setRoom(res.data);
          this.syncTransportPeers(res.data);
          this.mixer.playChime(channelId ? 'join' : 'leave');
        }
        resolve();
      });
    });
  }

  updateProfileLive(profile: UserProfile): void {
    if (!this.socket?.connected || !useRoomStore.getState().room) return;
    this.socket.emit('profile:update', { profile });
  }

  async applyAudioPrefs(): Promise<void> {
    const prefs = useProfileStore.getState().prefs;
    this.mixer.setSfxEnabled(prefs.sfxEnabled);
    if (this.micTrack) {
      await this.initMicrophone();
    }
    if (this.camTrack && this.localMediaState.camEnabled) {
      await this.toggleCamera();
      await this.toggleCamera();
    }
  }

  setPeerVolume(key: string, volume0To2: number): void {
    this.mixer.setVolume(key, volume0To2);
    useRoomStore.getState().setVolume(key, volume0To2);
  }

  toggleAudioKeyMuted(key: string): void {
    const store = useRoomStore.getState();
    const nextMuted = !store.mutedAudioKeys[key];
    this.mixer.setChannelMuted(key, nextMuted);
    store.setAudioKeyMuted(key, nextMuted);
  }

  setMasterVolume(volume0To2: number): void {
    this.mixer.setMasterVolume(volume0To2);
    useRoomStore.getState().setMasterVolume(volume0To2);
  }

  async unlockAudio(): Promise<void> {
    await this.mixer.unlockAudio();
  }

  reconnectWebRtc(): void {
    this.transport?.reconnectAllPeers();
    useRoomStore.getState().showToast('Reconectando áudio e vídeo WebRTC...');
  }

  async sendChat(channelId: string, text: string, imageDataUrl?: string): Promise<ActionAck> {
    const socket = this.ensureSocket();
    return new Promise((resolve) => {
      socket.emit('chat:send', { channelId, text, imageDataUrl }, (res: ActionAck) => resolve(res));
    });
  }

  toggleReaction(messageId: string, emoji: string): void {
    this.socket?.emit('chat:react', { messageId, emoji });
  }

  async leaveRoom(): Promise<void> {
    this.mixer.playChime('leave');
    this.socket?.emit('room:leave');

    this.mixer.stopScreenAudioAntiEcho();
    this.mixer.stopLocalVad();
    this.bufferedSignals = [];
    this.transport?.destroy();
    this.transport = null;

    if (this.micTrack) {
      this.micTrack.stop();
      this.micTrack = null;
    }
    if (this.camTrack) {
      this.camTrack.stop();
      this.camTrack = null;
    }

    this.localMediaState = {
      micMuted: false,
      deafened: false,
      camEnabled: false,
      screenSharing: false,
      speaking: false,
    };

    useRoomStore.getState().resetRoomState();
    window.history.replaceState(null, '', '/');
  }

  private patchLocalMedia(
    patch: Partial<MediaState>,
    wireOverrides?: Record<string, unknown>,
  ): void {
    this.localMediaState = { ...this.localMediaState, ...patch };
    const myId = this.socket?.id;
    if (myId) {
      useRoomStore.getState().updateParticipantMedia(myId, { ...this.localMediaState });
      this.socket?.emit('media:state', wireOverrides ? { ...patch, ...wireOverrides } : patch);
    }
  }

  private attachPushToTalkListeners(): void {
    if (this.pttListenersAttached) return;
    this.pttListenersAttached = true;

    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || e.repeat || isTypingTarget(e.target)) return;
      const prefs = useProfileStore.getState().prefs;
      if (!prefs.pushToTalk || !this.micTrack || this.localMediaState.micMuted || this.localMediaState.deafened) {
        return;
      }
      e.preventDefault();
      this.pttHeld = true;
      this.micTrack.enabled = true;
    });

    window.addEventListener('keyup', (e) => {
      if (e.code !== 'Space') return;
      const prefs = useProfileStore.getState().prefs;
      if (!prefs.pushToTalk || !this.micTrack) return;
      this.pttHeld = false;
      this.micTrack.enabled = false;
    });
  }
}

export const roomSession = new RoomSessionController();
