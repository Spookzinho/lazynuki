import type { FC } from 'react';
import {
  HeadphoneOff,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Settings,
  Video,
  VideoOff,
} from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { useRoomStore } from '../../store/roomStore';

interface ControlDockProps {
  onOpenScreenShare: () => void;
  onOpenSettings: () => void;
}

export const ControlDock: FC<ControlDockProps> = ({ onOpenScreenShare, onOpenSettings }) => {
  const {
    room,
    socketId,
    activeView,
    chatOpen,
    unreadByChannel,
    setChatOpen,
    openVoiceView,
    showToast,
  } = useRoomStore();
  const pushToTalk = useProfileStore((s) => s.prefs.pushToTalk);

  const me = room?.participants.find((p) => p.socketId === socketId);
  const micMuted = me?.media.micMuted ?? false;
  const deafened = me?.media.deafened ?? false;
  const camEnabled = me?.media.camEnabled ?? false;
  const screenSharing = me?.media.screenSharing ?? false;
  const callChatUnread = me?.channelId ? (unreadByChannel[me.channelId] ?? 0) : 0;

  const canShareScreen =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const handleScreenClick = () => {
    if (!canShareScreen && !screenSharing) {
      showToast(
        'Este navegador mobile/tablet não libera transmitir a própria tela, mas você assiste normalmente!',
      );
      return;
    }
    onOpenScreenShare();
  };

  return (
    <div className="flex items-center justify-center border-t-2 border-[#3E3166] bg-[#1B152F] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
        {/* Mic */}
        <button
          type="button"
          onClick={() => void roomSession.toggleMute()}
          title={
            pushToTalk
              ? 'Push-to-Talk ativo (segure Espaço para falar)'
              : micMuted
                ? 'Ativar microfone'
                : 'Mutar microfone'
          }
          className={`flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-sm font-semibold ${
            micMuted || deafened
              ? 'pixel-btn-danger'
              : 'pixel-btn bg-[#2B224A] text-[#F7F3FF] hover:bg-[#382C5E]'
          }`}
        >
          {micMuted || deafened ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4 text-[#C8B6FF]" />
          )}
          <span className="hidden sm:inline">
            {micMuted ? 'Mutado' : pushToTalk ? 'PTT (Espaço)' : 'Microfone'}
          </span>
        </button>

        {/* Deafen */}
        <button
          type="button"
          onClick={() => roomSession.toggleDeafen()}
          title={deafened ? 'Reativar áudio da sala' : 'Ensurdecer (silenciar tudo)'}
          aria-label={deafened ? 'Reativar áudio da sala' : 'Ensurdecer'}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center px-3 py-2 text-sm font-semibold ${
            deafened
              ? 'pixel-btn-danger'
              : 'pixel-btn bg-[#2B224A] text-[#DDD1FF] hover:bg-[#382C5E]'
          }`}
        >
          {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
        </button>

        {/* Camera */}
        <button
          type="button"
          onClick={() => void roomSession.toggleCamera()}
          title={camEnabled ? 'Desligar câmera' : 'Ligar câmera'}
          className={`pixel-btn flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-sm font-semibold ${
            camEnabled
              ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
              : 'bg-[#2B224A] text-[#DDD1FF] hover:bg-[#382C5E]'
          }`}
        >
          {camEnabled ? (
            <Video className="h-4 w-4 text-[#DDD1FF]" />
          ) : (
            <VideoOff className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">{camEnabled ? 'Câmera ON' : 'Câmera'}</span>
        </button>

        {/* Screen Share (Chunky Flat Pastel Lilac Primary Button) */}
        <button
          type="button"
          onClick={handleScreenClick}
          title={
            screenSharing
              ? 'Ajustar ou encerrar transmissão de tela'
              : 'Transmitir tela em alta qualidade'
          }
          className={`flex min-h-[44px] items-center gap-2 px-4 py-2 text-sm font-bold ${
            screenSharing ? 'pixel-btn-danger' : 'pixel-btn-primary'
          }`}
        >
          <MonitorUp className="h-4 w-4" />
          <span>
            {screenSharing ? `LIVE · ${me?.media.screenQualityLabel ?? 'Tela'}` : 'Transmitir tela'}
          </span>
        </button>

        {/* Call Chat toggle */}
        <button
          type="button"
          onClick={() => {
            if (activeView.kind === 'text') {
              openVoiceView();
              setChatOpen(true);
            } else {
              setChatOpen(!chatOpen);
            }
          }}
          title={chatOpen && activeView.kind === 'voice' ? 'Ocultar chat da call' : 'Abrir chat da call'}
          aria-label="Chat da call"
          className={`pixel-btn relative flex min-h-[44px] min-w-[44px] items-center justify-center px-3 py-2 text-sm font-semibold ${
            chatOpen && activeView.kind === 'voice'
              ? 'border-[#C8B6FF] bg-[#3E3169] text-[#F7F3FF]'
              : 'bg-[#2B224A] text-[#DDD1FF] hover:bg-[#382C5E]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          {callChatUnread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-[3px] border border-[#141022] bg-[#F7B2D9] px-1 font-mono text-[10px] font-bold text-[#141022]">
              {callChatUnread}
            </span>
          )}
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Configurações de áudio, vídeo e perfil"
          aria-label="Configurações"
          className="pixel-btn flex min-h-[44px] min-w-[44px] items-center justify-center bg-[#2B224A] text-[#DDD1FF] hover:bg-[#382C5E]"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Leave Room */}
        <button
          type="button"
          onClick={() => void roomSession.leaveRoom()}
          title="Sair do servidorzinho"
          className="pixel-btn-danger flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-sm font-bold"
        >
          <PhoneOff className="h-4 w-4" />
          <span className="hidden md:inline">Sair</span>
        </button>
      </div>
    </div>
  );
};
