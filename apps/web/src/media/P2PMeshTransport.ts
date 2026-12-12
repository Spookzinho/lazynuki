import type { Socket } from 'socket.io-client';
import type { IceServerEntry, PreferredCodec, ScreenQualityPreset } from '@lazynuki/shared';
import type {
  MediaTransportAdapter,
  PeerTelemetry,
  StreamKind,
  TransportCallbacks,
} from './MediaTransportAdapter';
import {
  applyScreenEncodingParameters,
  applyTransceiverCodecPreference,
  enhanceOpusStereoSdp,
} from './sdpHelpers';

export interface IncomingSignal {
  fromSocketId: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit | null;
  trackMeta?: {
    streamId: string;
    kind: StreamKind;
  };
  streamMap?: {
    camera?: string;
    screen?: string;
  };
  trackKinds?: Record<string, StreamKind>;
}

interface PreviousBytesSample {
  timestamp: number;
  outVideoBytes: number;
  inVideoBytes: number;
  audioBytes: number;
}

interface PeerSlot {
  socketId: string;
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  needsNegotiation: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  signalQueue: Promise<void>;
  pendingCandidates: RTCIceCandidateInit[];
  cameraAudioSender: RTCRtpSender | null;
  cameraVideoSender: RTCRtpSender | null;
  screenVideoSender: RTCRtpSender | null;
  screenAudioSender: RTCRtpSender | null;
  remoteCameraStreamId: string | null;
  remoteStreamKinds: Map<string, StreamKind>;
  remoteTrackKinds: Map<string, StreamKind>;
  remoteStreams: Map<StreamKind, MediaStream>;
  prevSample?: PreviousBytesSample;
}

export class P2PMeshTransport implements MediaTransportAdapter {
  private readonly socket: Socket;
  private readonly mySocketId: string;
  private readonly iceServers: RTCIceServer[];
  private readonly callbacks: TransportCallbacks;

  private readonly peers = new Map<string, PeerSlot>();
  private readonly cameraStream = new MediaStream();
  private localAudioTrack: MediaStreamTrack | null = null;
  private localCameraTrack: MediaStreamTrack | null = null;
  private localScreenStream: MediaStream | null = null;
  private rawScreenAudioTrack: MediaStreamTrack | null = null;
  private activeScreenPreset: ScreenQualityPreset | null = null;
  private activePreferredCodec: PreferredCodec = 'auto';
  private statsTimer: number | null = null;

  constructor(options: {
    socket: Socket;
    mySocketId: string;
    iceServers: IceServerEntry[];
    callbacks: TransportCallbacks;
  }) {
    this.socket = options.socket;
    this.mySocketId = options.mySocketId;
    this.iceServers = options.iceServers as RTCIceServer[];
    this.callbacks = options.callbacks;

    this.socket.on('rtc:signal', this.handleIncomingSignal);
    this.statsTimer = window.setInterval(() => {
      void this.collectTelemetry();
    }, 1000);
  }

  /**
   * Allows replaying buffered early signals that arrived while ICE config was loading.
   */
  handleSignal(signal: IncomingSignal): void {
    this.handleIncomingSignal(signal);
  }

  syncPeers(remoteSocketIds: string[]): void {
    const desired = new Set(remoteSocketIds.filter((id) => id !== this.mySocketId));

    for (const existingId of [...this.peers.keys()]) {
      if (!desired.has(existingId)) {
        this.removePeer(existingId);
      }
    }

    for (const remoteId of desired) {
      if (!this.peers.has(remoteId)) {
        this.createPeerSlot(remoteId);
      }
    }
  }

  reconnectAllPeers(): void {
    const activeIds = [...this.peers.keys()];
    for (const id of activeIds) {
      this.removePeer(id);
    }
    for (const id of activeIds) {
      this.createPeerSlot(id);
    }
    void this.collectTelemetry();
  }

  removePeer(remoteSocketId: string): void {
    const slot = this.peers.get(remoteSocketId);
    if (!slot) return;

    this.peers.delete(remoteSocketId);
    try {
      slot.pc.onnegotiationneeded = null;
      slot.pc.onicecandidate = null;
      slot.pc.onconnectionstatechange = null;
      slot.pc.oniceconnectionstatechange = null;
      slot.pc.ontrack = null;
      slot.pc.close();
    } catch {
      // Ignore already closed connections
    }
    this.callbacks.onRemoteStreamRemoved(remoteSocketId, 'camera');
    this.callbacks.onRemoteStreamRemoved(remoteSocketId, 'screen');
  }

  async setLocalAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    if (this.localAudioTrack && this.localAudioTrack !== track) {
      this.cameraStream.removeTrack(this.localAudioTrack);
    }
    this.localAudioTrack = track;
    if (track && !this.cameraStream.getTracks().includes(track)) {
      this.cameraStream.addTrack(track);
    }

    for (const slot of this.peers.values()) {
      await this.attachCameraTracksToSlot(slot);
    }
  }

  async setLocalCameraTrack(track: MediaStreamTrack | null): Promise<void> {
    if (this.localCameraTrack && this.localCameraTrack !== track) {
      this.cameraStream.removeTrack(this.localCameraTrack);
    }
    this.localCameraTrack = track;
    if (track && !this.cameraStream.getTracks().includes(track)) {
      this.cameraStream.addTrack(track);
    }

    for (const slot of this.peers.values()) {
      await this.attachCameraTracksToSlot(slot);
    }
  }

  async startScreenShare(
    preset: ScreenQualityPreset,
    codec: PreferredCodec,
    includeSystemAudio: boolean,
    restrictOwnAudio = true,
    antiEchoDucking = true,
  ): Promise<MediaStream> {
    await this.stopScreenShare();

    const supported =
      (navigator.mediaDevices?.getSupportedConstraints?.() as
        | (MediaTrackSupportedConstraints & { restrictOwnAudio?: boolean })
        | undefined) ?? undefined;
    const canRestrictOwn = Boolean(supported?.restrictOwnAudio && restrictOwnAudio);

    const displayOptions: DisplayMediaStreamOptions & {
      systemAudio?: 'include' | 'exclude';
      windowAudio?: 'system' | 'window' | 'exclude';
      selfBrowserSurface?: 'include' | 'exclude';
      surfaceSwitching?: 'include' | 'exclude';
    } = {
      video: {
        width: { ideal: preset.width, max: Math.max(preset.width, 3840) },
        height: { ideal: preset.height, max: Math.max(preset.height, 2160) },
        frameRate: { ideal: preset.frameRate, max: preset.frameRate },
      },
      audio: includeSystemAudio
        ? ({
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 2,
            sampleRate: 48000,
            ...(canRestrictOwn ? { restrictOwnAudio: true } : {}),
          } as MediaTrackConstraints & { restrictOwnAudio?: boolean })
        : false,
      systemAudio: includeSystemAudio ? 'include' : 'exclude',
      windowAudio: includeSystemAudio ? 'window' : 'exclude',
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'include',
    };

    const stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      if ('contentHint' in videoTrack) {
        try {
          videoTrack.contentHint = preset.contentHint;
        } catch {
          // Ignore unsupported browser
        }
      }
      videoTrack.onended = () => {
        void this.stopScreenShare().then(() => {
          this.callbacks.onScreenEndedExternally();
        });
      };
    }

    const rawAudioTrack = stream.getAudioTracks()[0] ?? null;
    if (rawAudioTrack) {
      const trackSettings = rawAudioTrack.getSettings?.() as
        | (MediaTrackSettings & { restrictOwnAudio?: boolean })
        | undefined;
      const shouldDuck = antiEchoDucking || !trackSettings?.restrictOwnAudio;
      if (shouldDuck && this.callbacks.transformScreenAudioTrack) {
        const processed = this.callbacks.transformScreenAudioTrack(rawAudioTrack);
        if (processed !== rawAudioTrack) {
          this.rawScreenAudioTrack = rawAudioTrack;
          stream.removeTrack(rawAudioTrack);
          stream.addTrack(processed);
        }
      }
    }

    this.localScreenStream = stream;
    this.activeScreenPreset = preset;
    this.activePreferredCodec = codec;

    for (const slot of this.peers.values()) {
      await this.attachScreenTracksToSlot(slot);
    }

    return stream;
  }

  async updateScreenQuality(preset: ScreenQualityPreset, codec: PreferredCodec): Promise<void> {
    this.activeScreenPreset = preset;
    this.activePreferredCodec = codec;

    const videoTrack = this.localScreenStream?.getVideoTracks()[0];
    if (videoTrack) {
      try {
        await videoTrack.applyConstraints({
          width: { ideal: preset.width },
          height: { ideal: preset.height },
          frameRate: { ideal: preset.frameRate, max: preset.frameRate },
        });
      } catch {
        // Some capture surfaces don't support dynamic constraint updates; sender bitrate still updates
      }
    }

    for (const slot of this.peers.values()) {
      if (slot.screenVideoSender) {
        await applyScreenEncodingParameters(slot.screenVideoSender, preset);
        if (codec !== 'auto') {
          const transceiver = slot.pc
            .getTransceivers()
            .find((t) => t.sender === slot.screenVideoSender);
          if (transceiver) {
            applyTransceiverCodecPreference(transceiver, codec);
          }
        }
      }
    }
  }

  async stopScreenShare(): Promise<void> {
    if (!this.localScreenStream) return;

    const oldStream = this.localScreenStream;
    this.localScreenStream = null;
    this.activeScreenPreset = null;

    for (const slot of this.peers.values()) {
      if (slot.screenVideoSender) {
        try {
          slot.pc.removeTrack(slot.screenVideoSender);
        } catch {
          // Ignore
        }
        slot.screenVideoSender = null;
      }
      if (slot.screenAudioSender) {
        try {
          slot.pc.removeTrack(slot.screenAudioSender);
        } catch {
          // Ignore
        }
        slot.screenAudioSender = null;
      }
      this.scheduleNegotiation(slot);
    }

    for (const track of oldStream.getTracks()) {
      track.onended = null;
      track.stop();
    }
    if (this.rawScreenAudioTrack) {
      try {
        this.rawScreenAudioTrack.stop();
      } catch {
        // Ignore
      }
      this.rawScreenAudioTrack = null;
    }
  }

  getLocalScreenStream(): MediaStream | null {
    return this.localScreenStream;
  }

  destroy(): void {
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.socket.off('rtc:signal', this.handleIncomingSignal);
    void this.stopScreenShare();
    for (const id of [...this.peers.keys()]) {
      this.removePeer(id);
    }
  }

  private getLocalStreamMapping(): {
    streamMap: { camera: string; screen?: string };
    trackKinds: Record<string, StreamKind>;
  } {
    const trackKinds: Record<string, StreamKind> = {};
    if (this.localAudioTrack) trackKinds[this.localAudioTrack.id] = 'camera';
    if (this.localCameraTrack) trackKinds[this.localCameraTrack.id] = 'camera';

    const streamMap: { camera: string; screen?: string } = {
      camera: this.cameraStream.id,
    };
    if (this.localScreenStream) {
      streamMap.screen = this.localScreenStream.id;
      for (const t of this.localScreenStream.getTracks()) {
        trackKinds[t.id] = 'screen';
      }
    }
    return { streamMap, trackKinds };
  }

  private applyIncomingStreamMapping(slot: PeerSlot, signal: IncomingSignal): void {
    if (signal.trackMeta) {
      slot.remoteStreamKinds.set(signal.trackMeta.streamId, signal.trackMeta.kind);
    }
    if (signal.streamMap?.camera) {
      slot.remoteCameraStreamId = signal.streamMap.camera;
      slot.remoteStreamKinds.set(signal.streamMap.camera, 'camera');
    }
    if (signal.streamMap?.screen) {
      slot.remoteStreamKinds.set(signal.streamMap.screen, 'screen');
    }
    if (signal.trackKinds) {
      for (const [trackId, kind] of Object.entries(signal.trackKinds)) {
        slot.remoteTrackKinds.set(trackId, kind);
      }
    }
  }

  private createPeerSlot(remoteSocketId: string): PeerSlot {
    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      bundlePolicy: 'balanced',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: 4,
    });

    const slot: PeerSlot = {
      socketId: remoteSocketId,
      pc,
      polite: this.mySocketId < remoteSocketId,
      makingOffer: false,
      needsNegotiation: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      signalQueue: Promise.resolve(),
      pendingCandidates: [],
      cameraAudioSender: null,
      cameraVideoSender: null,
      screenVideoSender: null,
      screenAudioSender: null,
      remoteCameraStreamId: null,
      remoteStreamKinds: new Map(),
      remoteTrackKinds: new Map(),
      remoteStreams: new Map(),
    };

    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      this.socket.emit('rtc:signal', {
        targetSocketId: remoteSocketId,
        candidate: candidate.toJSON(),
      });
    };

    pc.onnegotiationneeded = () => {
      this.scheduleNegotiation(slot);
    };

    pc.onconnectionstatechange = () => {
      void this.collectTelemetry();
      if (pc.connectionState === 'failed' && typeof pc.restartIce === 'function') {
        pc.restartIce();
        this.scheduleNegotiation(slot);
      }
    };

    pc.oniceconnectionstatechange = () => {
      void this.collectTelemetry();
      if (pc.iceConnectionState === 'failed' && typeof pc.restartIce === 'function') {
        pc.restartIce();
        this.scheduleNegotiation(slot);
      }
    };

    pc.ontrack = (event) => {
      const incomingStream = event.streams[0];
      const streamId = incomingStream?.id ?? '';
      let kind: StreamKind | undefined =
        slot.remoteTrackKinds.get(event.track.id) ??
        (streamId ? slot.remoteStreamKinds.get(streamId) : undefined);

      // Fallback heuristic if neither trackKinds nor streamMap matched
      if (!kind) {
        if (slot.remoteCameraStreamId && streamId && streamId !== slot.remoteCameraStreamId) {
          kind = 'screen';
        } else if (event.track.kind === 'video') {
          const existingCam = slot.remoteStreams.get('camera');
          if (
            existingCam &&
            existingCam.getVideoTracks().some((t) => t.readyState === 'live' && t.id !== event.track.id)
          ) {
            kind = 'screen';
          } else {
            kind = 'camera';
          }
        } else {
          kind = 'camera';
        }
      }
      if (kind === 'camera' && streamId && !slot.remoteCameraStreamId) {
        slot.remoteCameraStreamId = streamId;
      }

      let targetStream = slot.remoteStreams.get(kind);
      if (!targetStream) {
        targetStream = new MediaStream();
        slot.remoteStreams.set(kind, targetStream);
      }

      // Replace ended or stale track of same kind inside this logical stream
      for (const oldTrack of targetStream.getTracks()) {
        if (oldTrack.kind === event.track.kind && oldTrack.id !== event.track.id) {
          targetStream.removeTrack(oldTrack);
        }
      }
      if (!targetStream.getTracks().some((t) => t.id === event.track.id)) {
        targetStream.addTrack(event.track);
      }

      // Emit a fresh MediaStream clone reference so React video elements update reliably
      this.callbacks.onRemoteStream(remoteSocketId, kind, new MediaStream(targetStream.getTracks()));

      const handleTrackGone = () => {
        const current = slot.remoteStreams.get(kind);
        if (!current) return;
        current.removeTrack(event.track);
        if (current.getTracks().length === 0) {
          slot.remoteStreams.delete(kind);
          this.callbacks.onRemoteStreamRemoved(remoteSocketId, kind);
        } else {
          this.callbacks.onRemoteStream(remoteSocketId, kind, new MediaStream(current.getTracks()));
        }
      };

      event.track.onended = handleTrackGone;

      event.track.onmute = () => {
        if (kind === 'screen' && event.track.kind === 'video') {
          window.setTimeout(() => {
            if (event.track.readyState === 'ended') {
              handleTrackGone();
            }
          }, 400);
        }
      };
    };

    this.peers.set(remoteSocketId, slot);

    void this.attachInitialTracks(slot);
    return slot;
  }

  private async attachInitialTracks(slot: PeerSlot): Promise<void> {
    await this.attachCameraTracksToSlot(slot, false);
    await this.attachScreenTracksToSlot(slot, false);
    this.scheduleNegotiation(slot);
  }

  private scheduleNegotiation(slot: PeerSlot): void {
    slot.needsNegotiation = true;
    slot.signalQueue = slot.signalQueue
      .then(() => this.flushNegotiation(slot))
      .catch((err) => {
        console.warn('[LazyNuki] Scheduled negotiation error with', slot.socketId, err);
      });
  }

  private async flushNegotiation(slot: PeerSlot): Promise<void> {
    if (!this.peers.has(slot.socketId)) return;
    if (!slot.needsNegotiation || slot.makingOffer || slot.pc.signalingState !== 'stable') {
      return;
    }
    // Never emit an empty offer when neither side has any transceivers yet
    if (slot.pc.getTransceivers().length === 0) {
      slot.needsNegotiation = false;
      return;
    }

    slot.needsNegotiation = false;
    slot.makingOffer = true;
    try {
      const offer = await slot.pc.createOffer();
      // Guard if state changed while creating offer
      if (slot.pc.signalingState !== 'stable') {
        slot.needsNegotiation = true;
        return;
      }
      const enhancedSdp = offer.sdp ? enhanceOpusStereoSdp(offer.sdp) : offer.sdp;
      try {
        await slot.pc.setLocalDescription({ type: offer.type, sdp: enhancedSdp });
      } catch {
        // Fallback to unmodified SDP for picky WebKit/browser versions
        await slot.pc.setLocalDescription(offer);
      }

      const { streamMap, trackKinds } = this.getLocalStreamMapping();
      this.socket.emit('rtc:signal', {
        targetSocketId: slot.socketId,
        description: slot.pc.localDescription?.toJSON(),
        streamMap,
        trackKinds,
      });
    } catch (err) {
      console.warn('[LazyNuki] Negotiation error with', slot.socketId, err);
    } finally {
      slot.makingOffer = false;
      if (slot.needsNegotiation && slot.pc.signalingState === 'stable') {
        this.scheduleNegotiation(slot);
      }
    }
  }

  private async attachCameraTracksToSlot(slot: PeerSlot, triggerNegotiation = true): Promise<void> {
    if (this.localAudioTrack) {
      if (slot.cameraAudioSender) {
        await slot.cameraAudioSender.replaceTrack(this.localAudioTrack);
      } else {
        slot.cameraAudioSender = slot.pc.addTrack(this.localAudioTrack, this.cameraStream);
      }
    } else if (slot.cameraAudioSender) {
      await slot.cameraAudioSender.replaceTrack(null);
    }

    if (this.localCameraTrack) {
      if (slot.cameraVideoSender) {
        await slot.cameraVideoSender.replaceTrack(this.localCameraTrack);
      } else {
        slot.cameraVideoSender = slot.pc.addTrack(this.localCameraTrack, this.cameraStream);
      }
    } else if (slot.cameraVideoSender) {
      try {
        slot.pc.removeTrack(slot.cameraVideoSender);
      } catch {
        // Ignore
      }
      slot.cameraVideoSender = null;
    }

    if (triggerNegotiation) {
      this.scheduleNegotiation(slot);
    }
  }

  private async attachScreenTracksToSlot(slot: PeerSlot, triggerNegotiation = true): Promise<void> {
    if (!this.localScreenStream) return;

    const videoTrack = this.localScreenStream.getVideoTracks()[0];
    const audioTrack = this.localScreenStream.getAudioTracks()[0];

    // Add both screen tracks synchronously before awaiting encoding params so a single clean offer carries both
    if (videoTrack) {
      if (slot.screenVideoSender) {
        await slot.screenVideoSender.replaceTrack(videoTrack);
      } else {
        slot.screenVideoSender = slot.pc.addTrack(videoTrack, this.localScreenStream);
      }
    }

    if (audioTrack) {
      if (slot.screenAudioSender) {
        await slot.screenAudioSender.replaceTrack(audioTrack);
      } else {
        slot.screenAudioSender = slot.pc.addTrack(audioTrack, this.localScreenStream);
      }
    }

    if (slot.screenVideoSender && this.activeScreenPreset) {
      await applyScreenEncodingParameters(slot.screenVideoSender, this.activeScreenPreset);
      if (this.activePreferredCodec !== 'auto') {
        const transceiver = slot.pc
          .getTransceivers()
          .find((t) => t.sender === slot.screenVideoSender);
        if (transceiver) {
          applyTransceiverCodecPreference(transceiver, this.activePreferredCodec);
        }
      }
    }

    if (triggerNegotiation) {
      this.scheduleNegotiation(slot);
    }
  }

  private readonly handleIncomingSignal = (signal: IncomingSignal): void => {
    const { fromSocketId } = signal;
    let slot = this.peers.get(fromSocketId);
    if (!slot) {
      slot = this.createPeerSlot(fromSocketId);
    }

    const activeSlot = slot;
    activeSlot.signalQueue = activeSlot.signalQueue
      .then(() => this.processSignalForSlot(activeSlot, signal))
      .catch((err) => {
        console.warn('[LazyNuki] Signal queue error from', fromSocketId, err);
      });
  };

  private async processSignalForSlot(slot: PeerSlot, signal: IncomingSignal): Promise<void> {
    if (!this.peers.has(slot.socketId)) return;
    this.applyIncomingStreamMapping(slot, signal);

    const { description, candidate } = signal;
    const { pc } = slot;

    try {
      if (description) {
        const readyForOffer =
          !slot.makingOffer &&
          (pc.signalingState === 'stable' || slot.isSettingRemoteAnswerPending);
        const offerCollision = description.type === 'offer' && !readyForOffer;

        slot.ignoreOffer = !slot.polite && offerCollision;
        if (slot.ignoreOffer) {
          return;
        }

        slot.isSettingRemoteAnswerPending = description.type === 'answer';
        await pc.setRemoteDescription(description);
        slot.isSettingRemoteAnswerPending = false;

        // Flush any ICE candidates that arrived before remoteDescription was applied
        while (slot.pendingCandidates.length > 0) {
          const queued = slot.pendingCandidates.shift();
          if (queued) {
            try {
              await pc.addIceCandidate(queued);
            } catch {
              // Ignore stale queued candidates
            }
          }
        }

        if (description.type === 'offer') {
          const answer = await pc.createAnswer();
          const enhancedSdp = answer.sdp ? enhanceOpusStereoSdp(answer.sdp) : answer.sdp;
          try {
            await pc.setLocalDescription({ type: answer.type, sdp: enhancedSdp });
          } catch {
            await pc.setLocalDescription(answer);
          }

          // Clean up any screen stream whose transceivers became inactive on remote removeTrack()
          const currentScreen = slot.remoteStreams.get('screen');
          if (currentScreen) {
            const screenTracks = currentScreen.getTracks();
            const anyReceiving = screenTracks.some((track) => {
              const transceiver = pc.getTransceivers().find((t) => t.receiver.track === track);
              return (
                transceiver &&
                (transceiver.currentDirection === 'recvonly' ||
                  transceiver.currentDirection === 'sendrecv')
              );
            });
            if (!anyReceiving) {
              slot.remoteStreams.delete('screen');
              this.callbacks.onRemoteStreamRemoved(slot.socketId, 'screen');
            }
          }

          const { streamMap, trackKinds } = this.getLocalStreamMapping();
          this.socket.emit('rtc:signal', {
            targetSocketId: slot.socketId,
            description: pc.localDescription?.toJSON(),
            streamMap,
            trackKinds,
          });
        }

        if (slot.needsNegotiation && pc.signalingState === 'stable') {
          this.scheduleNegotiation(slot);
        }
      } else if (candidate) {
        if (!pc.remoteDescription) {
          if (slot.pendingCandidates.length < 128) {
            slot.pendingCandidates.push(candidate);
          }
          return;
        }
        try {
          await pc.addIceCandidate(candidate);
        } catch (err) {
          if (!slot.ignoreOffer) throw err;
        }
      }
    } catch (err) {
      slot.isSettingRemoteAnswerPending = false;
      console.warn('[LazyNuki] Signal handling error from', slot.socketId, err);
    }
  }

  private async collectTelemetry(): Promise<void> {
    if (this.peers.size === 0) {
      this.callbacks.onTelemetry({});
      return;
    }

    const result: Record<string, PeerTelemetry> = {};

    for (const [socketId, slot] of this.peers.entries()) {
      try {
        const stats = await slot.pc.getStats();
        const now = performance.now();

        let route: PeerTelemetry['route'] = 'unknown';
        let rttMs: number | null = null;
        let packetsLost = 0;
        let packetsReceived = 0;

        let outVideoBytes = 0;
        let outVideoFps: number | null = null;
        let outVideoWidth: number | null = null;
        let outVideoHeight: number | null = null;
        let outCodecId: string | null = null;

        let inVideoBytes = 0;
        let inVideoFps: number | null = null;
        let inVideoWidth: number | null = null;
        let inVideoHeight: number | null = null;
        let inCodecId: string | null = null;

        let audioBytes = 0;

        const codecs = new Map<string, string>();
        const localCandidates = new Map<string, string>();
        let selectedPairLocalId: string | null = null;

        stats.forEach((report) => {
          if (report.type === 'codec' && typeof report.mimeType === 'string') {
            codecs.set(report.id, report.mimeType.replace(/^(video|audio)\//i, '').toUpperCase());
          } else if (report.type === 'local-candidate' && typeof report.candidateType === 'string') {
            localCandidates.set(report.id, report.candidateType);
          } else if (
            report.type === 'candidate-pair' &&
            (report.nominated || report.state === 'succeeded')
          ) {
            if (typeof report.currentRoundTripTime === 'number') {
              rttMs = Math.round(report.currentRoundTripTime * 1000);
            }
            if (typeof report.localCandidateId === 'string') {
              selectedPairLocalId = report.localCandidateId;
            }
          } else if (report.type === 'outbound-rtp' && report.kind === 'video') {
            if (typeof report.bytesSent === 'number') outVideoBytes += report.bytesSent;
            if (typeof report.framesPerSecond === 'number') {
              outVideoFps = Math.max(outVideoFps ?? 0, Math.round(report.framesPerSecond));
            }
            if (typeof report.frameWidth === 'number' && report.frameWidth > (outVideoWidth ?? 0)) {
              outVideoWidth = report.frameWidth;
              outVideoHeight = typeof report.frameHeight === 'number' ? report.frameHeight : null;
              outCodecId = typeof report.codecId === 'string' ? report.codecId : outCodecId;
            }
          } else if (report.type === 'inbound-rtp' && report.kind === 'video') {
            if (typeof report.bytesReceived === 'number') inVideoBytes += report.bytesReceived;
            if (typeof report.framesPerSecond === 'number') {
              inVideoFps = Math.max(inVideoFps ?? 0, Math.round(report.framesPerSecond));
            }
            if (typeof report.frameWidth === 'number' && report.frameWidth > (inVideoWidth ?? 0)) {
              inVideoWidth = report.frameWidth;
              inVideoHeight = typeof report.frameHeight === 'number' ? report.frameHeight : null;
              inCodecId = typeof report.codecId === 'string' ? report.codecId : inCodecId;
            }
            if (typeof report.packetsLost === 'number') packetsLost += report.packetsLost;
            if (typeof report.packetsReceived === 'number') packetsReceived += report.packetsReceived;
          } else if (
            (report.type === 'inbound-rtp' || report.type === 'outbound-rtp') &&
            report.kind === 'audio'
          ) {
            if (typeof report.bytesReceived === 'number') audioBytes += report.bytesReceived;
            if (typeof report.bytesSent === 'number') audioBytes += report.bytesSent;
          }
        });

        if (selectedPairLocalId) {
          const candType = localCandidates.get(selectedPairLocalId);
          if (candType === 'relay') route = 'relay';
          else if (candType) route = 'direct';
        }

        let outboundVideoKbps: number | null = null;
        let inboundVideoKbps: number | null = null;
        let audioKbps: number | null = null;

        if (slot.prevSample) {
          const elapsedSec = (now - slot.prevSample.timestamp) / 1000;
          if (elapsedSec > 0.2) {
            const outDiff = Math.max(0, outVideoBytes - slot.prevSample.outVideoBytes);
            const inDiff = Math.max(0, inVideoBytes - slot.prevSample.inVideoBytes);
            const audioDiff = Math.max(0, audioBytes - slot.prevSample.audioBytes);
            outboundVideoKbps = Math.round((outDiff * 8) / elapsedSec / 1000);
            inboundVideoKbps = Math.round((inDiff * 8) / elapsedSec / 1000);
            audioKbps = Math.round((audioDiff * 8) / elapsedSec / 1000);
          }
        }

        slot.prevSample = {
          timestamp: now,
          outVideoBytes,
          inVideoBytes,
          audioBytes,
        };

        const totalPackets = packetsReceived + packetsLost;
        const packetLossPct =
          totalPackets > 0 ? Math.round((packetsLost / totalPackets) * 1000) / 10 : 0;

        result[socketId] = {
          socketId,
          connectionState: slot.pc.connectionState,
          route,
          rttMs,
          packetLossPct,
          outboundVideoKbps,
          outboundVideoFps: outVideoFps,
          outboundVideoWidth: outVideoWidth,
          outboundVideoHeight: outVideoHeight,
          outboundVideoCodec: outCodecId ? (codecs.get(outCodecId) ?? null) : null,
          inboundVideoKbps,
          inboundVideoFps: inVideoFps,
          inboundVideoWidth: inVideoWidth,
          inboundVideoHeight: inVideoHeight,
          inboundVideoCodec: inCodecId ? (codecs.get(inCodecId) ?? null) : null,
          audioKbps,
        };
      } catch {
        // Ignore transient stats read failure
      }
    }

    this.callbacks.onTelemetry(result);
  }
}
