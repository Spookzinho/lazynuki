import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import {
  Activity,
  AlertTriangle,
  Copy,
  Expand,
  HeadphoneOff,
  Maximize2,
  Menu,
  MessageSquare,
  MicOff,
  Minimize2,
  MonitorOff,
  PanelLeft,
  PictureInPicture2,
  RectangleHorizontal,
  RefreshCw,
  Scan,
  Settings2,
  SlidersHorizontal,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useRoomStore } from '../../store/roomStore';
import { PixelAvatar } from '../pixel/PixelAvatars';
import { PixelCampfire } from '../pixel/PixelCampfire';
import { PixelMascot } from '../pixel/PixelMascot';
import { CallMixerPopover } from './CallMixerPopover';
import { StatsOverlay } from './StatsOverlay';
import { VideoStream } from './VideoTile';

interface ActiveScreenItem {
  socketId: string;
  nickname: string;
  qualityLabel?: string;
  stream: MediaStream;
  isLocal: boolean;
}

interface StageAreaProps {
  onOpenMobileSidebar: () => void;
  onOpenScreenShareModal: () => void;
}

const ZOOM_STEPS = [1, 1.25, 1.5] as const;

export const StageArea: FC<StageAreaProps> = ({
  onOpenMobileSidebar,
  onOpenScreenShareModal,
}) => {
  const {
    room,
    socketId,
    hasTurn,
    localCameraStream,
    localScreenStream,
    remoteStreams,
    telemetry,
    volumes,
    mutedAudioKeys,
    chatOpen,
    unreadByChannel,
    theaterMode,
    screenMinimized,
    statsOpen,
    mixerOpen,
    audioBlocked,
    focusedScreenSocketId,
    setChatOpen,
    setTheaterMode,
    setScreenMinimized,
    setStatsOpen,
    setMixerOpen,
    setFocusedScreenSocketId,
    showToast,
  } = useRoomStore();

  const screenVideoElRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [zoomIndex, setZoomIndex] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [openCardAudioId, setOpenCardAudioId] = useState<string | null>(null);
  const [peerConnSlow, setPeerConnSlow] = useState(false);
  const hudHideTimerRef = useRef<number | null>(null);

  const me = room?.participants.find((p) => p.socketId === socketId);

  const channelParticipants = useMemo(() => {
    if (!room) return [];
    if (!me?.channelId) return room.participants;
    return room.participants.filter((p) => p.channelId === me.channelId);
  }, [room, me?.channelId]);

  const remoteVoicePeers = useMemo(
    () => (me?.channelId ? channelParticipants.filter((p) => p.socketId !== socketId) : []),
    [me?.channelId, channelParticipants, socketId],
  );

  const hasFailedPeer = remoteVoicePeers.some((p) => {
    const state = telemetry[p.socketId]?.connectionState;
    return state === 'failed' || state === 'disconnected';
  });
  const allRemotePeersConnected =
    remoteVoicePeers.length === 0 ||
    remoteVoicePeers.every((p) => telemetry[p.socketId]?.connectionState === 'connected');

  useEffect(() => {
    if (allRemotePeersConnected) {
      setPeerConnSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setPeerConnSlow(true);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [allRemotePeersConnected, remoteVoicePeers.length]);

  const activeScreens = useMemo<ActiveScreenItem[]>(() => {
    const items: ActiveScreenItem[] = [];
    if (localScreenStream && socketId && me) {
      items.push({
        socketId,
        nickname: `${me.profile.nickname} (você)`,
        qualityLabel: me.media.screenQualityLabel,
        stream: localScreenStream,
        isLocal: true,
      });
    }
    for (const p of channelParticipants) {
      if (p.socketId === socketId) continue;
      const remoteScreen = remoteStreams[p.socketId]?.screen;
      if (remoteScreen && remoteScreen.getVideoTracks().length > 0) {
        items.push({
          socketId: p.socketId,
          nickname: p.profile.nickname,
          qualityLabel: p.media.screenQualityLabel,
          stream: remoteScreen,
          isLocal: false,
        });
      }
    }
    return items;
  }, [localScreenStream, socketId, me, channelParticipants, remoteStreams]);

  const focusedScreen =
    activeScreens.find((s) => s.socketId === focusedScreenSocketId) ?? activeScreens[0] ?? null;
  const showExpandedScreen = Boolean(focusedScreen && !screenMinimized);

  // CRITICAL FIX: Automatically exit theaterMode & fullscreen when all screen shares stop
  // so the left sidebar NEVER gets stuck hidden!
  useEffect(() => {
    if (activeScreens.length === 0) {
      if (theaterMode) setTheaterMode(false);
      if (screenMinimized) setScreenMinimized(false);
      setZoomIndex(0);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    }
  }, [activeScreens.length, theaterMode, screenMinimized, setTheaterMode, setScreenMinimized]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setHudVisible(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const revealFullscreenHud = () => {
    setHudVisible(true);
    if (hudHideTimerRef.current !== null) {
      window.clearTimeout(hudHideTimerRef.current);
    }
    if (isFullscreen) {
      hudHideTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, 3200);
    }
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}/room/${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link de convite copiado!');
    } catch {
      showToast(`Código: ${room.code}`);
    }
  };

  const handlePip = async () => {
    const videoEl = screenVideoElRef.current;
    if (!videoEl || !document.pictureInPictureEnabled) {
      showToast('Picture-in-Picture não suportado neste navegador.');
      return;
    }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoEl.requestPictureInPicture();
      }
    } catch {
      showToast('Não foi possível ativar Picture-in-Picture.');
    }
  };

  const handleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      showToast('Tela cheia bloqueada pelo navegador.');
    }
  };

  if (!room) return null;

  const focusedScreenAudioKey = focusedScreen ? `${focusedScreen.socketId}:screen` : '';
  const focusedScreenMuted = Boolean(mutedAudioKeys[focusedScreenAudioKey]);
  const focusedScreenVolume = Math.round((volumes[focusedScreenAudioKey] ?? 1) * 100);
  const currentChannelName = me?.channelId
    ? room.channels.find((c) => c.id === me.channelId)?.name ?? 'Sala de Voz'
    : 'Fora da voz (só no chat)';
  const callChatUnread = me?.channelId ? (unreadByChannel[me.channelId] ?? 0) : 0;
  const zoomScale = ZOOM_STEPS[zoomIndex] ?? 1;

  return (
    <div
      ref={stageContainerRef}
      onMouseMove={isFullscreen ? revealFullscreenHud : undefined}
      onTouchStart={isFullscreen ? revealFullscreenHud : undefined}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#141022]"
    >
      {/* Atmospheric Moonlit Pixel-Art Lake Backdrop (shown during voice/cam or when stream is minimized) */}
      {!showExpandedScreen && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            src="/scenes/lake-night.jpg"
            alt=""
            draggable={false}
            className="h-full w-full object-cover object-bottom opacity-45 contrast-[1.05]"
          />
          <div className="absolute inset-0 bg-[#141022]/52" />
        </div>
      )}

      {/* Floating Stats & Call Mixer Popovers */}
      {statsOpen && (
        <div className="absolute right-4 top-16 z-40">
          <StatsOverlay onClose={() => setStatsOpen(false)} />
        </div>
      )}
      {mixerOpen && (
        <div className="absolute right-4 top-16 z-40">
          <CallMixerPopover onClose={() => setMixerOpen(false)} />
        </div>
      )}

      {/* Discord-Style Top Navigation Bar (hidden during fullscreen when idle) */}
      {!isFullscreen && (
        <header className="relative z-10 flex min-h-[56px] flex-wrap items-center justify-between gap-2 border-b-2 border-[#3E3166] bg-[#1E1736]/95 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile drawer button */}
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              aria-label="Abrir canais"
              className="pixel-btn flex min-h-[40px] min-w-[40px] items-center justify-center bg-[#2B224A] text-[#DDD1FF] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Quick button to bring back sidebar whenever in Theater Mode! */}
            {theaterMode && (
              <button
                type="button"
                onClick={() => setTheaterMode(false)}
                title="Mostrar barra lateral"
                className="pixel-btn hidden min-h-[38px] items-center gap-1.5 border-[#C8B6FF] bg-[#362A5E] px-2.5 py-1 text-xs font-semibold text-[#F7F3FF] md:inline-flex"
              >
                <PanelLeft className="h-3.5 w-3.5" />
                Canais
              </button>
            )}

            <Volume2 className="h-4 w-4 shrink-0 text-[#C8B6FF]" />
            <span className="truncate text-sm font-bold text-[#F7F3FF] sm:text-base">
              {currentChannelName}
            </span>

            <span className="hidden items-center gap-1 rounded-[3px] border border-[#493A78] bg-[#161126] px-2 py-0.5 text-xs font-medium text-[#CDC2E8] sm:inline-flex">
              <Users className="h-3.5 w-3.5 text-[#A78BFA]" />
              {channelParticipants.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="pixel-btn hidden min-h-[38px] items-center gap-1.5 bg-[#2A2147] px-3 py-1.5 text-xs font-semibold text-[#DDD1FF] hover:bg-[#382C5E] lg:inline-flex"
            >
              <Copy className="h-3.5 w-3.5" />
              Convidar
            </button>

            <button
              type="button"
              onClick={() => setMixerOpen(!mixerOpen)}
              title="Mixer de áudio da call (volume por pessoa e som da tela)"
              className={`pixel-btn inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                mixerOpen
                  ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                  : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#FDE68A]" />
              <span className="hidden sm:inline">Mixer</span>
            </button>

            <button
              type="button"
              onClick={() => setStatsOpen(!statsOpen)}
              title="Stats for Nerds (FPS, Bitrate, Ping, Codec)"
              className={`pixel-btn inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                statsOpen
                  ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                  : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
              }`}
            >
              <Activity className="h-3.5 w-3.5 text-[#C8B6FF]" />
              <span className="hidden sm:inline">Stats</span>
            </button>

            <button
              type="button"
              onClick={() => setChatOpen(!chatOpen)}
              title={chatOpen ? 'Fechar chat da call' : 'Abrir chat da call'}
              aria-label={chatOpen ? 'Fechar chat da call' : 'Abrir chat da call'}
              className={`pixel-btn relative inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                chatOpen
                  ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                  : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Chat da call</span>
              {callChatUnread > 0 && (
                <span className="rounded-[3px] bg-[#F7B2D9] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141022]">
                  {callChatUnread}
                </span>
              )}
            </button>
          </div>
        </header>
      )}

      {/* 1-Tap Audio Autoplay Unlock Strip (tablets / strict browser policies) */}
      {audioBlocked && (
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#6D59AA] bg-[#2D2152] px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-[#F7F3FF]">
            <Volume2 className="h-4 w-4 shrink-0 text-[#FDE68A]" />
            <span className="font-semibold">
              O navegador pausou o som automático. Toque para liberar a voz e o áudio da tela:
            </span>
          </div>
          <button
            type="button"
            onClick={() => void roomSession.unlockAudio()}
            className="pixel-btn-primary min-h-[36px] px-3 py-1 text-xs font-bold"
          >
            Ativar som agora
          </button>
        </div>
      )}

      {/* WebRTC Peer Connection Diagnostic Strip (only when connecting/blocked across networks) */}
      {!allRemotePeersConnected && (hasFailedPeer || peerConnSlow) && (
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#7C3F58] bg-[#2B172A] px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-[#FFE4E6]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#FDE68A]" />
            <span>
              {hasTurn
                ? 'Conexão WebRTC instável entre vocês — tente reconectar.'
                : 'A rede/operadora bloqueou a conexão P2P direta (sem TURN ativo). Configure TURN gratuito no servidor ou tente reconectar.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => roomSession.reconnectWebRtc()}
            className="pixel-btn inline-flex min-h-[36px] items-center gap-1.5 border-[#FCA5A5] bg-[#3D1F35] px-3 py-1 text-xs font-bold text-[#FFE4E6] hover:bg-[#522847]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reconectar WebRTC
          </button>
        </div>
      )}

      {/* Minimized Live Stream Banner (works for both Streamer avoiding mirror effect & Viewers!) */}
      {focusedScreen && screenMinimized && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#544387] bg-[#241C40] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-pixel inline-flex items-center gap-1.5 rounded-[3px] border border-[#FB7185] bg-[#3D1F35] px-2 py-0.5 text-[10px] text-[#FECDD3]">
              <span className="h-1.5 w-1.5 bg-[#FB7185]" />
              LIVE
            </span>
            <span className="text-sm font-bold text-[#F7F3FF]">
              {focusedScreen.isLocal
                ? 'Você está transmitindo (prévia minimizada)'
                : `${focusedScreen.nickname} está transmitindo`}
            </span>
            {focusedScreen.qualityLabel && (
              <span className="font-pixel rounded-[3px] border border-[#5A4891] bg-[#161126] px-2 py-0.5 text-[10px] text-[#DDD1FF]">
                {focusedScreen.qualityLabel}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!focusedScreen.isLocal && (
              <div className="flex items-center gap-1.5 rounded-[4px] border-2 border-[#483975] bg-[#141022] px-2 py-1">
                <button
                  type="button"
                  onClick={() => roomSession.toggleAudioKeyMuted(focusedScreenAudioKey)}
                  title={focusedScreenMuted ? 'Ativar som do vídeo' : 'Mutar som do vídeo'}
                  className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[#FDE68A] hover:bg-[#2B224A]"
                >
                  {focusedScreenMuted ? (
                    <VolumeX className="h-4 w-4 text-[#FCA5A5]" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={200}
                  aria-label="Volume do som da transmissão"
                  value={focusedScreenMuted ? 0 : focusedScreenVolume}
                  onChange={(e) =>
                    roomSession.setPeerVolume(focusedScreenAudioKey, Number(e.target.value) / 100)
                  }
                  className="h-2 w-20 cursor-pointer accent-[#FDE68A]"
                />
                <span className="font-mono text-[11px] tabular-nums text-[#DDD1FF]">
                  {focusedScreenMuted ? 'MUDO' : `${focusedScreenVolume}%`}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setScreenMinimized(false)}
              className="pixel-btn-primary inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
            >
              <Expand className="h-3.5 w-3.5" />
              Expandir tela
            </button>

            {focusedScreen.isLocal && (
              <>
                <button
                  type="button"
                  onClick={onOpenScreenShareModal}
                  className="pixel-btn inline-flex min-h-[38px] items-center gap-1.5 bg-[#2B224A] px-3 py-1.5 text-xs font-semibold text-[#DDD1FF]"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Qualidade
                </button>
                <button
                  type="button"
                  onClick={() => void roomSession.stopScreenShare()}
                  className="pixel-btn-danger inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
                >
                  <MonitorOff className="h-3.5 w-3.5" />
                  Parar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Expanded Active Screen Share Stage */}
      {showExpandedScreen && focusedScreen ? (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          {/* Stream Controls Bar (auto-hides gently in fullscreen, always visible otherwise) */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#352A57] bg-[#19132D]/95 px-3.5 py-2 transition-opacity duration-200 ${
              isFullscreen
                ? `absolute inset-x-0 top-0 z-30 ${hudVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`
                : ''
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-pixel inline-flex items-center gap-1.5 rounded-[3px] border border-[#FB7185] bg-[#3D1F35] px-2 py-0.5 text-[10px] text-[#FECDD3]">
                <span className="h-1.5 w-1.5 bg-[#FB7185]" />
                LIVE
              </span>
              <span className="text-sm font-bold text-[#F7F3FF]">{focusedScreen.nickname}</span>

              {focusedScreen.qualityLabel && (
                <button
                  type="button"
                  onClick={focusedScreen.isLocal ? onOpenScreenShareModal : undefined}
                  title={focusedScreen.isLocal ? 'Trocar qualidade / FPS / codec ao vivo' : undefined}
                  className={`font-pixel rounded-[3px] border border-[#5A4891] bg-[#2B224A] px-2 py-0.5 text-[10px] text-[#DDD1FF] ${
                    focusedScreen.isLocal ? 'cursor-pointer hover:border-[#C8B6FF] hover:bg-[#382C5E]' : ''
                  }`}
                >
                  {focusedScreen.qualityLabel}
                </button>
              )}

              {/* Switch between multiple screen shares */}
              {activeScreens.length > 1 && (
                <div className="ml-1 flex items-center gap-1.5">
                  {activeScreens.map((s) => (
                    <button
                      key={s.socketId}
                      type="button"
                      onClick={() => setFocusedScreenSocketId(s.socketId)}
                      className={`min-h-[34px] rounded-[4px] border-2 px-2.5 py-1 text-xs font-semibold ${
                        s.socketId === focusedScreen.socketId
                          ? 'border-[#DDD1FF] bg-[#C8B6FF] text-[#141022]'
                          : 'border-[#483975] bg-[#241C40] text-[#CDC2E8] hover:text-[#F7F3FF]'
                      }`}
                    >
                      {s.nickname}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Viewer 1-click Mute Stream Sound + 0-200% Slider */}
              {!focusedScreen.isLocal && (
                <div className="flex items-center gap-1.5 rounded-[4px] border-2 border-[#483975] bg-[#141022] px-2 py-1">
                  <button
                    type="button"
                    onClick={() => roomSession.toggleAudioKeyMuted(focusedScreenAudioKey)}
                    title={focusedScreenMuted ? 'Ativar som do vídeo' : 'Mutar som do vídeo'}
                    aria-label={focusedScreenMuted ? 'Ativar som do vídeo' : 'Mutar som do vídeo'}
                    className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[#FDE68A] hover:bg-[#2B224A]"
                  >
                    {focusedScreenMuted ? (
                      <VolumeX className="h-4 w-4 text-[#FCA5A5]" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    aria-label="Volume do áudio da tela"
                    value={focusedScreenMuted ? 0 : focusedScreenVolume}
                    onChange={(e) =>
                      roomSession.setPeerVolume(focusedScreenAudioKey, Number(e.target.value) / 100)
                    }
                    className="h-2 w-20 cursor-pointer accent-[#FDE68A]"
                  />
                  <span className="font-mono text-xs tabular-nums text-[#DDD1FF]">
                    {focusedScreenMuted ? 'MUDO' : `${focusedScreenVolume}%`}
                  </span>
                </div>
              )}

              {/* Streamer Quick Quality & Stop */}
              {focusedScreen.isLocal && (
                <>
                  <button
                    type="button"
                    onClick={onOpenScreenShareModal}
                    title="Alterar resolução, FPS ou codec ao vivo"
                    className="pixel-btn inline-flex min-h-[38px] items-center gap-1.5 bg-[#2A2147] px-2.5 py-1 text-xs font-semibold text-[#DDD1FF] hover:bg-[#382C5E]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Qualidade</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void roomSession.stopScreenShare()}
                    title="Encerrar transmissão"
                    className="pixel-btn-danger inline-flex min-h-[38px] items-center gap-1.5 px-2.5 py-1 text-xs font-bold"
                  >
                    <MonitorOff className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Parar</span>
                  </button>
                </>
              )}

              {/* Fit (Contain / Cover) */}
              <button
                type="button"
                onClick={() => setVideoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
                title={videoFit === 'contain' ? 'Preencher tela (sem bordas)' : 'Encaixar vídeo inteiro'}
                aria-label="Alternar encaixe do vídeo"
                className={`pixel-btn flex min-h-[38px] min-w-[38px] items-center justify-center ${
                  videoFit === 'cover'
                    ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                    : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
                }`}
              >
                <Scan className="h-4 w-4" />
              </button>

              {/* Zoom (100% / 125% / 150%) */}
              <button
                type="button"
                onClick={() => setZoomIndex((z) => (z + 1) % ZOOM_STEPS.length)}
                title={`Zoom do vídeo (${Math.round(zoomScale * 100)}%)`}
                aria-label="Zoom do vídeo"
                className={`pixel-btn inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-mono font-semibold ${
                  zoomScale > 1
                    ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                    : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
                }`}
              >
                <ZoomIn className="h-3.5 w-3.5" />
                {zoomScale > 1 && <span>{Math.round(zoomScale * 100)}%</span>}
              </button>

              {/* Minimize Stream (keeps stream live, shows participants/lake!) */}
              {!isFullscreen && (
                <button
                  type="button"
                  onClick={() => setScreenMinimized(true)}
                  title="Minimizar transmissão (continuar vendo a sala)"
                  aria-label="Minimizar transmissão"
                  className="pixel-btn flex min-h-[38px] min-w-[38px] items-center justify-center bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              )}

              {/* Picture-in-Picture */}
              <button
                type="button"
                onClick={() => void handlePip()}
                title="Picture-in-Picture (janela flutuante)"
                aria-label="Picture-in-Picture"
                className="pixel-btn flex min-h-[38px] min-w-[38px] items-center justify-center bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>

              {/* Theater Mode */}
              {!isFullscreen && (
                <button
                  type="button"
                  onClick={() => setTheaterMode(!theaterMode)}
                  title={theaterMode ? 'Sair do Modo Cinema' : 'Modo Cinema'}
                  aria-label="Modo Cinema"
                  className={`pixel-btn flex min-h-[38px] min-w-[38px] items-center justify-center ${
                    theaterMode
                      ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                      : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
                  }`}
                >
                  <RectangleHorizontal className="h-4 w-4" />
                </button>
              )}

              {/* Fullscreen Mixer shortcut when in Fullscreen */}
              {isFullscreen && (
                <button
                  type="button"
                  onClick={() => setMixerOpen(!mixerOpen)}
                  title="Mixer da call"
                  className={`pixel-btn inline-flex min-h-[38px] items-center gap-1 px-2.5 text-xs font-semibold ${
                    mixerOpen
                      ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                      : 'bg-[#2A2147] text-[#DDD1FF]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#FDE68A]" />
                  Mixer
                </button>
              )}

              {/* Fullscreen Toggle */}
              <button
                type="button"
                onClick={() => void handleFullscreen()}
                title={isFullscreen ? 'Sair da tela cheia (Esc)' : 'Tela cheia'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className={`pixel-btn flex min-h-[38px] min-w-[38px] items-center justify-center ${
                  isFullscreen
                    ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
                    : 'bg-[#2A2147] text-[#DDD1FF] hover:bg-[#382C5E]'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Primary Screen Video */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0B0814] p-2">
            <div
              style={{
                transform: zoomScale > 1 ? `scale(${zoomScale})` : undefined,
              }}
              className="h-full w-full transition-transform duration-150"
            >
              <VideoStream
                stream={focusedScreen.stream}
                muted={true}
                fit={videoFit}
                videoRefExternal={(el) => {
                  screenVideoElRef.current = el;
                }}
                className="h-full w-full rounded-[4px] bg-black"
              />
            </div>
          </div>

          {/* Compact Participant Strip beneath screen share */}
          {!theaterMode && !isFullscreen && (
            <div className="flex gap-2.5 overflow-x-auto border-t-2 border-[#352A57] bg-[#18122B] px-4 py-2.5">
              {channelParticipants.map((p) => {
                const isMe = p.socketId === socketId;
                const camStream = isMe ? localCameraStream : remoteStreams[p.socketId]?.camera;
                const hasVideo = Boolean(
                  camStream && camStream.getVideoTracks().length > 0 && p.media.camEnabled,
                );
                const voiceKey = `${p.socketId}:voice`;
                const voiceMuted = Boolean(mutedAudioKeys[voiceKey]);

                return (
                  <div
                    key={p.socketId}
                    style={{
                      borderColor: p.media.speaking ? '#FDE68A' : '#4E3E7E',
                    }}
                    className="relative flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-[4px] border-2 bg-[#231B3E]"
                  >
                    {hasVideo && camStream ? (
                      <VideoStream
                        stream={camStream}
                        muted={true}
                        mirrored={isMe}
                        fit="cover"
                        className="h-full w-full"
                      />
                    ) : (
                      <PixelAvatar profile={p.profile} size={48} speaking={p.media.speaking} />
                    )}

                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => roomSession.toggleAudioKeyMuted(voiceKey)}
                        title={voiceMuted ? 'Desmutar pessoa' : 'Mutar pessoa localmente'}
                        aria-label={voiceMuted ? `Desmutar ${p.profile.nickname}` : `Mutar ${p.profile.nickname}`}
                        className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-[3px] border ${
                          voiceMuted
                            ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                            : 'border-[#493A78] bg-[#141022]/85 text-[#DDD1FF] hover:bg-[#2B224A]'
                        }`}
                      >
                        {voiceMuted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}

                    <div className="absolute inset-x-1.5 bottom-1 flex items-center justify-between rounded-[3px] bg-[#141022]/90 px-2 py-0.5 text-xs">
                      <span className="truncate font-semibold text-[#F7F3FF]">
                        {p.profile.nickname}
                      </span>
                      {p.media.deafened ? (
                        <HeadphoneOff className="h-3 w-3 shrink-0 text-[#FCA5A5]" />
                      ) : p.media.micMuted ? (
                        <MicOff className="h-3 w-3 shrink-0 text-[#FCA5A5]" />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Normal Voice & Camera Grid Stage over the Moonlit Pixel Lake */
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <div
            className={`grid min-h-0 flex-1 place-content-center gap-4 sm:gap-5 ${
              channelParticipants.length <= 1
                ? 'mx-auto w-full max-w-lg grid-cols-1'
                : channelParticipants.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
            }`}
          >
            {channelParticipants.map((p) => {
              const isMe = p.socketId === socketId;
              const camStream = isMe ? localCameraStream : remoteStreams[p.socketId]?.camera;
              const hasVideo = Boolean(
                camStream && camStream.getVideoTracks().length > 0 && p.media.camEnabled,
              );
              const voiceKey = `${p.socketId}:voice`;
              const voiceMuted = Boolean(mutedAudioKeys[voiceKey]);
              const voiceVol = Math.round((volumes[voiceKey] ?? 1) * 100);
              const audioMenuOpen = openCardAudioId === p.socketId;

              return (
                <div
                  key={p.socketId}
                  style={{
                    borderColor: p.media.speaking ? '#FDE68A' : '#544387',
                  }}
                  className="pixel-box relative flex aspect-video min-h-[200px] w-full flex-col items-center justify-center overflow-hidden bg-[#211A3A]/92 transition"
                >
                  {hasVideo && camStream ? (
                    <VideoStream
                      stream={camStream}
                      muted={true}
                      mirrored={isMe}
                      fit="cover"
                      className="h-full w-full"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-3 p-5 text-center">
                      <PixelAvatar profile={p.profile} size={90} speaking={p.media.speaking} />
                      <div>
                        <p className="text-lg font-bold text-[#F7F3FF]">
                          {p.profile.nickname}
                          {isMe && (
                            <span className="ml-2 text-sm font-medium text-[#C8B6FF]">(você)</span>
                          )}
                        </p>
                        {p.profile.statusText && (
                          <p className="mt-0.5 text-sm text-[#CDC2E8]">{p.profile.statusText}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Quick Local Mute & Volume Controls right on each remote participant's card! */}
                  {!isMe && (
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => roomSession.toggleAudioKeyMuted(voiceKey)}
                        title={voiceMuted ? 'Desmutar pessoa' : 'Mutar pessoa só para você'}
                        aria-label={voiceMuted ? `Desmutar ${p.profile.nickname}` : `Mutar ${p.profile.nickname}`}
                        className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[4px] border-2 ${
                          voiceMuted
                            ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                            : 'border-[#493A78] bg-[#141022]/90 text-[#DDD1FF] hover:border-[#C8B6FF]'
                        }`}
                      >
                        {voiceMuted ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenCardAudioId(audioMenuOpen ? null : p.socketId)}
                        title="Ajustar volume desta pessoa"
                        aria-label={`Ajustar volume de ${p.profile.nickname}`}
                        className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[4px] border-2 ${
                          audioMenuOpen
                            ? 'border-[#C8B6FF] bg-[#362A5E] text-[#F7F3FF]'
                            : 'border-[#493A78] bg-[#141022]/90 text-[#DDD1FF] hover:border-[#C8B6FF]'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Inline Volume Slider Popover on Card */}
                  {!isMe && audioMenuOpen && (
                    <div className="pixel-box absolute right-2.5 top-13 z-20 w-52 bg-[#161126] p-3 text-xs">
                      <div className="mb-1.5 flex items-center justify-between text-[#DDD1FF]">
                        <span className="font-semibold">Volume ({p.profile.nickname})</span>
                        <span className="font-mono tabular-nums">
                          {voiceMuted ? 'MUDO' : `${voiceVol}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={voiceMuted ? 0 : voiceVol}
                        onChange={(e) =>
                          roomSession.setPeerVolume(voiceKey, Number(e.target.value) / 100)
                        }
                        className="h-2 w-full cursor-pointer accent-[#C8B6FF]"
                      />
                    </div>
                  )}

                  {(hasVideo ||
                    p.media.deafened ||
                    p.media.micMuted ||
                    p.media.speaking ||
                    (!isMe && voiceMuted)) && (
                    <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-[4px] border border-[#493A78] bg-[#141022]/92 px-2.5 py-1 text-xs">
                      {hasVideo && (
                        <span className="font-semibold text-[#F7F3FF]">{p.profile.nickname}</span>
                      )}
                      {!isMe && voiceMuted && (
                        <span className="font-pixel text-[9px] text-[#FCA5A5]">MUTADO POR VOCÊ</span>
                      )}
                      {p.media.deafened ? (
                        <HeadphoneOff className="h-3.5 w-3.5 text-[#FCA5A5]" />
                      ) : p.media.micMuted ? (
                        <MicOff className="h-3.5 w-3.5 text-[#FCA5A5]" />
                      ) : p.media.speaking ? (
                        <span className="font-pixel text-[9px] text-[#FDE68A]">FALANDO</span>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Cozy waiting-for-friends box (Campfire FIRST, then Raccoon!) */}
          {room.participants.length === 1 && (
            <div className="pixel-box mx-auto mt-5 flex w-full max-w-xl flex-wrap items-center justify-between gap-4 bg-[#211A3A]/95 px-4 py-3.5 sm:flex-nowrap">
              <div className="flex items-center gap-3">
                <div className="flex shrink-0 items-end">
                  <PixelCampfire size={58} className="mb-0.5" />
                  <PixelMascot state="in-call" size={74} groundedShadow className="-ml-2" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#F7F3FF]">Esperando companhia na toca</p>
                  <p className="mt-0.5 text-sm text-[#CDC2E8]">
                    Mande o link de convite — entrou, já cai direto na chamada.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="pixel-btn-primary inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 px-4 py-2 text-xs font-bold sm:w-auto"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar link
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
