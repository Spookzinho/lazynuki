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

interface IncomingSignal {
  fromSocketId: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit | null;
  trackMeta?: {
    streamId: string;
    kind: StreamKind;
  };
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
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  cameraAudioSender: RTCRtpSender | null;
  cameraVideoSender: RTCRtpSender | null;
  screenVideoSender: RTCRtpSender | null;
  screenAudioSender: RTCRtpSender | null;
  remoteStreamKinds: Map<string, StreamKind>;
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

  removePeer(remoteSocketId: string): void {
    const slot = this.peers.get(remoteSocketId);
    if (!slot) return;

    this.peers.delete(remoteSocketId);
    try {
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
  ): Promise<MediaStream> {
    await this.stopScreenShare();

    const displayOptions: DisplayMediaStreamOptions & {
      systemAudio?: 'include' | 'exclude';
      selfBrowserSurface?: 'include' | 'exclude';
      surfaceSwitching?: 'include' | 'exclude';
    } = {
      video: {
        width: { ideal: preset.width, max: Math.max(preset.width, 3840) },
        height: { ideal: preset.height, max: Math.max(preset.height, 2160) },
        frameRate: { ideal: preset.frameRate, max: preset.frameRate },
      },
      audio: includeSystemAudio
        ? {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 2,
            sampleRate: 48000,
          }
        : false,
      systemAudio: includeSystemAudio ? 'include' : 'exclude',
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
        const transceiver = slot.pc
          .getTransceivers()
          .find((t) => t.sender === slot.screenVideoSender);
        if (transceiver) {
          applyTransceiverCodecPreference(transceiver, codec);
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
    }

    for (const track of oldStream.getTracks()) {
      track.onended = null;
      track.stop();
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

  private createPeerSlot(remoteSocketId: string): PeerSlot {
    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });

    const slot: PeerSlot = {
      socketId: remoteSocketId,
      pc,
      polite: this.mySocketId < remoteSocketId,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      cameraAudioSender: null,
      cameraVideoSender: null,
      screenVideoSender: null,
      screenAudioSender: null,
      remoteStreamKinds: new Map(),
      remoteStreams: new Map(),
    };

    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      this.socket.emit('rtc:signal', {
        targetSocketId: remoteSocketId,
        candidate: candidate.toJSON(),
      });
    };

    pc.onnegotiationneeded = async () => {
      try {
        slot.makingOffer = true;
        this.announceLocalStreamMeta(remoteSocketId);
        const offer = await pc.createOffer();
        const enhancedSdp = offer.sdp ? enhanceOpusStereoSdp(offer.sdp) : offer.sdp;
        await pc.setLocalDescription({ type: offer.type, sdp: enhancedSdp });
        this.socket.emit('rtc:signal', {
          targetSocketId: remoteSocketId,
          description: pc.localDescription?.toJSON(),
        });
      } catch (err) {
        console.warn('[LazyNuki] Negotiation error with', remoteSocketId, err);
      } finally {
        slot.makingOffer = false;
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' && typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
    };

    pc.ontrack = (event) => {
      const incomingStream = event.streams[0];
      const streamId = incomingStream?.id ?? `fallback-${event.track.id}`;
      let kind: StreamKind = slot.remoteStreamKinds.get(streamId) ?? 'camera';

      // Fallback heuristic if track arrives slightly before trackMeta
      if (!slot.remoteStreamKinds.has(streamId) && event.track.kind === 'video') {
        const existingCam = slot.remoteStreams.get('camera');
        if (existingCam && existingCam.getVideoTracks().some((t) => t.readyState === 'live' && t.id !== event.track.id)) {
          kind = 'screen';
        }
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

      event.track.onended = () => {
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

      event.track.onmute = () => {
        if (kind === 'screen' && event.track.kind === 'video') {
          window.setTimeout(() => {
            if (event.track.readyState === 'ended') {
              slot.remoteStreams.delete('screen');
              this.callbacks.onRemoteStreamRemoved(remoteSocketId, 'screen');
            }
          }, 400);
        }
      };
    };

    this.peers.set(remoteSocketId, slot);

    void this.attachCameraTracksToSlot(slot).then(() => this.attachScreenTracksToSlot(slot));
    return slot;
  }

  private announceLocalStreamMeta(targetSocketId: string): void {
    this.socket.emit('rtc:signal', {
      targetSocketId,
      trackMeta: { streamId: this.cameraStream.id, kind: 'camera' },
    });
    if (this.localScreenStream) {
      this.socket.emit('rtc:signal', {
        targetSocketId,
        trackMeta: { streamId: this.localScreenStream.id, kind: 'screen' },
      });
    }
  }

  private async attachCameraTracksToSlot(slot: PeerSlot): Promise<void> {
    this.announceLocalStreamMeta(slot.socketId);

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
  }

  private async attachScreenTracksToSlot(slot: PeerSlot): Promise<void> {
    if (!this.localScreenStream) return;
    this.announceLocalStreamMeta(slot.socketId);

    const videoTrack = this.localScreenStream.getVideoTracks()[0];
    if (videoTrack) {
      if (slot.screenVideoSender) {
        await slot.screenVideoSender.replaceTrack(videoTrack);
      } else {
        slot.screenVideoSender = slot.pc.addTrack(videoTrack, this.localScreenStream);
      }
      if (this.activeScreenPreset) {
        await applyScreenEncodingParameters(slot.screenVideoSender, this.activeScreenPreset);
      }
      const transceiver = slot.pc
        .getTransceivers()
        .find((t) => t.sender === slot.screenVideoSender);
      if (transceiver) {
        applyTransceiverCodecPreference(transceiver, this.activePreferredCodec);
      }
    }

    const audioTrack = this.localScreenStream.getAudioTracks()[0];
    if (audioTrack) {
      if (slot.screenAudioSender) {
        await slot.screenAudioSender.replaceTrack(audioTrack);
      } else {
        slot.screenAudioSender = slot.pc.addTrack(audioTrack, this.localScreenStream);
      }
    }
  }

  private readonly handleIncomingSignal = async (signal: IncomingSignal): Promise<void> => {
    const { fromSocketId, description, candidate, trackMeta } = signal;
    let slot = this.peers.get(fromSocketId);
    if (!slot) {
      slot = this.createPeerSlot(fromSocketId);
    }

    if (trackMeta) {
      slot.remoteStreamKinds.set(trackMeta.streamId, trackMeta.kind);
    }

    const { pc } = slot;

    try {
      if (description) {
        const readyForOffer =
          !slot.makingOffer &&
          (pc.signalingState === 'stable' || slot.isSettingRemoteAnswerPending);
        const offerCollision = description.type === 'offer' && !readyForOffer;

        slot.ignoreOffer = !slot.polite && offerCollision;
        if (slot.ignoreOffer) return;

        slot.isSettingRemoteAnswerPending = description.type === 'answer';
        await pc.setRemoteDescription(description);
        slot.isSettingRemoteAnswerPending = false;

        if (description.type === 'offer') {
          this.announceLocalStreamMeta(fromSocketId);
          const answer = await pc.createAnswer();
          const enhancedSdp = answer.sdp ? enhanceOpusStereoSdp(answer.sdp) : answer.sdp;
          await pc.setLocalDescription({ type: answer.type, sdp: enhancedSdp });
          this.socket.emit('rtc:signal', {
            targetSocketId: fromSocketId,
            description: pc.localDescription?.toJSON(),
          });
        }
      } else if (candidate) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (err) {
          if (!slot.ignoreOffer) throw err;
        }
      }
    } catch (err) {
      console.warn('[LazyNuki] Signal handling error from', fromSocketId, err);
    }
  };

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
