import type { PreferredCodec, ScreenQualityPreset } from '@lazynuki/shared';

export type StreamKind = 'camera' | 'screen';

export interface PeerTelemetry {
  socketId: string;
  connectionState: RTCPeerConnectionState;
  route: 'direct' | 'relay' | 'unknown';
  rttMs: number | null;
  packetLossPct: number | null;
  outboundVideoKbps: number | null;
  outboundVideoFps: number | null;
  outboundVideoWidth: number | null;
  outboundVideoHeight: number | null;
  outboundVideoCodec: string | null;
  inboundVideoKbps: number | null;
  inboundVideoFps: number | null;
  inboundVideoWidth: number | null;
  inboundVideoHeight: number | null;
  inboundVideoCodec: string | null;
  audioKbps: number | null;
}

export interface TransportCallbacks {
  onRemoteStream: (socketId: string, kind: StreamKind, stream: MediaStream) => void;
  onRemoteStreamRemoved: (socketId: string, kind: StreamKind) => void;
  onTelemetry: (telemetry: Record<string, PeerTelemetry>) => void;
  onScreenEndedExternally: () => void;
  transformScreenAudioTrack?: (track: MediaStreamTrack) => MediaStreamTrack;
}

/**
 * Decoupled media transport contract.
 * Phase 1 uses P2PMeshTransport (zero media-server cost, ideal for 2-6 peers).
 * Phase 2 can plug in a LiveKitSfuTransport behind this exact interface without rewriting UI.
 */
export interface MediaTransportAdapter {
  syncPeers(remoteSocketIds: string[]): void;
  removePeer(remoteSocketId: string): void;
  reconnectAllPeers(): void;
  setLocalAudioTrack(track: MediaStreamTrack | null): Promise<void>;
  setLocalCameraTrack(track: MediaStreamTrack | null): Promise<void>;
  startScreenShare(
    preset: ScreenQualityPreset,
    codec: PreferredCodec,
    includeSystemAudio: boolean,
    restrictOwnAudio?: boolean,
    antiEchoDucking?: boolean,
  ): Promise<MediaStream>;
  updateScreenQuality(preset: ScreenQualityPreset, codec: PreferredCodec): Promise<void>;
  stopScreenShare(): Promise<void>;
  getLocalScreenStream(): MediaStream | null;
  destroy(): void;
}
