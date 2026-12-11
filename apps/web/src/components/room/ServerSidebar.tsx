import { useState, type FC, type FormEvent } from 'react';
import { APP_NAME, LIMITS } from '@lazynuki/shared';
import {
  Check,
  Copy,
  Hash,
  HeadphoneOff,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  Plus,
  Settings,
  SlidersHorizontal,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { useRoomStore } from '../../store/roomStore';
import { PixelAvatar } from '../pixel/PixelAvatars';
import { PixelMascot } from '../pixel/PixelMascot';

interface ServerSidebarProps {
  onOpenSettings: () => void;
  onCloseDrawer?: () => void;
}

export const ServerSidebar: FC<ServerSidebarProps> = ({
  onOpenSettings,
  onCloseDrawer,
}) => {
  const {
    room,
    socketId,
    activeView,
    volumes,
    mutedAudioKeys,
    unreadByChannel,
    openTextChannel,
    openVoiceView,
    showToast,
  } = useRoomStore();
  const { profile } = useProfileStore();
  const [copied, setCopied] = useState(false);
  const [addingKind, setAddingKind] = useState<'voice' | 'text' | null>(null);
  const [newChannelName, setNewChannelName] = useState('');
  const [expandedPeerId, setExpandedPeerId] = useState<string | null>(null);

  if (!room) return null;

  const me = room.participants.find((p) => p.socketId === socketId);
  const activeVoiceChannel = room.channels.find((c) => c.id === me?.channelId) ?? null;
  const micMuted = me?.media.micMuted ?? false;
  const deafened = me?.media.deafened ?? false;
  const textChannels = room.textChannels ?? [{ id: 'text-geral', name: 'geral' }];

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/room/${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showToast('Link de convite copiado!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(`Código da sala: ${room.code}`);
    }
  };

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim() || !addingKind) return;
    const res = await roomSession.createChannel(newChannelName.trim(), addingKind);
    if (!res.ok) {
      showToast(res.error ?? 'Não foi possível criar o canal.');
      return;
    }
    setNewChannelName('');
    setAddingKind(null);
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r-2 border-[#3E3166] bg-[#1B152F]">
      {/* Server Header */}
      <div className="border-b-2 border-[#352A57] bg-[#211A3A] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <PixelMascot state="icon" size={24} className="rounded-[3px]" />
              <span className="font-pixel text-[11px] tracking-wider text-[#DDD1FF]">
                {APP_NAME}
              </span>
              {room.hasPassword && <Lock className="h-3.5 w-3.5 text-[#FDE68A]" />}
            </div>
            <h1 className="mt-1.5 truncate text-lg font-bold text-[#F7F3FF]" title={room.name}>
              {room.name}
            </h1>
          </div>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Fechar canais"
              className="pixel-btn flex min-h-[40px] min-w-[40px] items-center justify-center bg-[#2C234B] text-[#DDD1FF] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopyInvite}
          className="pixel-btn mt-3 flex min-h-[44px] w-full items-center justify-between bg-[#2B224A] px-3 py-2 text-sm font-semibold text-[#F7F3FF] hover:bg-[#372B5E]"
        >
          <span className="font-mono text-sm tracking-wide text-[#DDD1FF]">{room.code}</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#C8B6FF]">
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#FDE68A]" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Convidar
              </>
            )}
          </span>
        </button>
      </div>

      {/* Channels List (True Separate Discord Text + Voice Channels) */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {/* Text Channels Section */}
        <div className="mb-5">
          <div className="mb-1.5 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A694CF]">
              Canais de Texto
            </span>
            {textChannels.length < LIMITS.MAX_CHANNELS_PER_ROOM && (
              <button
                type="button"
                onClick={() => setAddingKind(addingKind === 'text' ? null : 'text')}
                title="Criar canal de texto"
                aria-label="Criar canal de texto"
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2D244F] hover:text-[#F7F3FF]"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>

          {addingKind === 'text' && (
            <form onSubmit={handleCreateChannel} className="mb-2.5 flex gap-1.5 px-1">
              <input
                type="text"
                autoFocus
                maxLength={LIMITS.MAX_CHANNEL_NAME_LENGTH}
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="ex: filmes, links..."
                className="pixel-input min-h-[40px] min-w-0 flex-1 px-2.5 py-1.5 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
              />
              <button
                type="submit"
                className="pixel-btn-primary min-h-[40px] px-3 text-xs font-bold"
              >
                OK
              </button>
            </form>
          )}

          <div className="space-y-1">
            {textChannels.map((ch) => {
              const isSelected = activeView.kind === 'text' && activeView.channelId === ch.id;
              const unread = unreadByChannel[ch.id] ?? 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    openTextChannel(ch.id);
                    onCloseDrawer?.();
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-[4px] border-2 px-3 py-2 text-left text-sm font-semibold transition ${
                    isSelected
                      ? 'border-[#7D68BA] bg-[#362A5E] text-[#F7F3FF]'
                      : 'border-transparent bg-transparent text-[#CDC2E8] hover:border-[#41336B] hover:bg-[#251D40] hover:text-[#F7F3FF]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Hash
                      className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[#DDD1FF]' : 'text-[#9C8CC4]'}`}
                    />
                    <span className="truncate">{ch.name}</span>
                  </span>
                  {unread > 0 && (
                    <span className="rounded-[3px] bg-[#F7B2D9] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#141022]">
                      {unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Channels Section */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A694CF]">
              Canais de Voz
            </span>
            {room.channels.length < LIMITS.MAX_CHANNELS_PER_ROOM && (
              <button
                type="button"
                onClick={() => setAddingKind(addingKind === 'voice' ? null : 'voice')}
                title="Criar canal de voz"
                aria-label="Criar canal de voz"
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2D244F] hover:text-[#F7F3FF]"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>

          {addingKind === 'voice' && (
            <form onSubmit={handleCreateChannel} className="mb-2.5 flex gap-1.5 px-1">
              <input
                type="text"
                autoFocus
                maxLength={LIMITS.MAX_CHANNEL_NAME_LENGTH}
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="Nome da sala..."
                className="pixel-input min-h-[40px] min-w-0 flex-1 px-2.5 py-1.5 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
              />
              <button
                type="submit"
                className="pixel-btn-primary min-h-[40px] px-3 text-xs font-bold"
              >
                OK
              </button>
            </form>
          )}

          <div className="space-y-2">
            {room.channels.map((ch) => {
              const members = room.participants.filter((p) => p.channelId === ch.id);
              const isJoined = me?.channelId === ch.id;
              const isSelected = activeView.kind === 'voice' && isJoined;
              const callUnread = unreadByChannel[ch.id] ?? 0;

              return (
                <div key={ch.id} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isJoined) {
                        void roomSession.joinChannel(ch.id);
                      }
                      openVoiceView();
                      onCloseDrawer?.();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-[4px] border-2 px-3 py-2 text-left text-sm font-semibold transition ${
                      isSelected
                        ? 'border-[#7D68BA] bg-[#362A5E] text-[#F7F3FF]'
                        : isJoined
                          ? 'border-[#4D3D7D] bg-[#281F47] text-[#F7F3FF]'
                          : 'border-transparent bg-transparent text-[#CDC2E8] hover:border-[#41336B] hover:bg-[#251D40] hover:text-[#F7F3FF]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Volume2
                        className={`h-4 w-4 shrink-0 ${
                          isJoined ? 'text-[#A7F3D0]' : 'text-[#9C8CC4]'
                        }`}
                      />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {callUnread > 0 && (
                        <span className="rounded-[3px] bg-[#F7B2D9] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141022]">
                          {callUnread}
                        </span>
                      )}
                      <span className="rounded-[3px] border border-[#493A78] bg-[#161126] px-2 py-0.5 font-mono text-xs font-semibold text-[#C8B6FF]">
                        {members.length}
                      </span>
                    </span>
                  </button>

                  {/* Connected participants inside this voice channel */}
                  {members.length > 0 && (
                    <div className="space-y-1.5 pl-3">
                      {members.map((p) => {
                        const isMe = p.socketId === socketId;
                        const voiceKey = `${p.socketId}:voice`;
                        const screenKey = `${p.socketId}:screen`;
                        const voiceMuted = Boolean(mutedAudioKeys[voiceKey]);
                        const screenMuted = Boolean(mutedAudioKeys[screenKey]);
                        const voiceVol = Math.round((volumes[voiceKey] ?? 1) * 100);
                        const screenVol = Math.round((volumes[screenKey] ?? 1) * 100);
                        const isExpanded = expandedPeerId === p.socketId;

                        return (
                          <div
                            key={p.socketId}
                            className="rounded-[4px] border-2 border-[#322754] bg-[#161126] px-2.5 py-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <PixelAvatar
                                profile={p.profile}
                                size={36}
                                speaking={p.media.speaking}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-sm font-semibold text-[#F7F3FF]">
                                    {p.profile.nickname}
                                  </span>
                                  {isMe && (
                                    <span className="text-xs font-medium text-[#A78BFA]">
                                      (você)
                                    </span>
                                  )}
                                </div>
                                {p.profile.statusText && (
                                  <p className="truncate text-xs text-[#BEB0DF]">
                                    {p.profile.statusText}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 text-[#A694CF]">
                                {p.media.screenSharing && (
                                  <span className="font-pixel rounded-[3px] border border-[#FB7185] bg-[#3D1F35] px-1.5 py-0.5 text-[9px] text-[#FECDD3]">
                                    LIVE
                                  </span>
                                )}
                                {p.media.camEnabled && (
                                  <Video className="h-3.5 w-3.5 text-[#C8B6FF]" />
                                )}
                                {p.media.deafened ? (
                                  <HeadphoneOff className="h-3.5 w-3.5 text-[#FCA5A5]" />
                                ) : p.media.micMuted ? (
                                  <MicOff className="h-3.5 w-3.5 text-[#FCA5A5]" />
                                ) : null}
                                {!isMe && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPeerId(isExpanded ? null : p.socketId)
                                    }
                                    title="Ajustar volume individual"
                                    aria-label={`Volume de ${p.profile.nickname}`}
                                    className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[4px] transition ${
                                      isExpanded
                                        ? 'bg-[#3A2E63] text-[#F7F3FF]'
                                        : 'hover:bg-[#2A2147] hover:text-[#F7F3FF]'
                                    }`}
                                  >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {!isMe && isExpanded && (
                              <div className="mt-2.5 space-y-2.5 border-t-2 border-[#2D234D] pt-2.5 text-xs">
                                <div>
                                  <div className="mb-1 flex items-center justify-between text-[#DDD1FF]">
                                    <span>Voz</span>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono tabular-nums">
                                        {voiceMuted ? 'MUDO' : `${voiceVol}%`}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => roomSession.toggleAudioKeyMuted(voiceKey)}
                                        title={voiceMuted ? 'Desmutar pessoa' : 'Mutar pessoa'}
                                        className={`flex h-6 w-6 items-center justify-center rounded-[3px] border ${
                                          voiceMuted
                                            ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                                            : 'border-[#544387] bg-[#2B224A] text-[#DDD1FF]'
                                        }`}
                                      >
                                        {voiceMuted ? (
                                          <VolumeX className="h-3 w-3" />
                                        ) : (
                                          <Volume2 className="h-3 w-3" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    type="range"
                                    min={0}
                                    max={200}
                                    value={voiceMuted ? 0 : voiceVol}
                                    onChange={(e) =>
                                      roomSession.setPeerVolume(
                                        voiceKey,
                                        Number(e.target.value) / 100,
                                      )
                                    }
                                    className="h-2 w-full cursor-pointer accent-[#C8B6FF]"
                                  />
                                </div>
                                {p.media.screenSharing && (
                                  <div>
                                    <div className="mb-1 flex items-center justify-between text-[#FDE68A]">
                                      <span className="flex items-center gap-1">
                                        <Monitor className="h-3.5 w-3.5" />
                                        Som da tela
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono tabular-nums">
                                          {screenMuted ? 'MUDO' : `${screenVol}%`}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => roomSession.toggleAudioKeyMuted(screenKey)}
                                          title={screenMuted ? 'Ativar som da tela' : 'Mutar som da tela'}
                                          className={`flex h-6 w-6 items-center justify-center rounded-[3px] border ${
                                            screenMuted
                                              ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                                              : 'border-[#544387] bg-[#2B224A] text-[#FDE68A]'
                                          }`}
                                        >
                                          {screenMuted ? (
                                            <VolumeX className="h-3 w-3" />
                                          ) : (
                                            <Volume2 className="h-3 w-3" />
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={200}
                                      value={screenMuted ? 0 : screenVol}
                                      onChange={(e) =>
                                        roomSession.setPeerVolume(
                                          screenKey,
                                          Number(e.target.value) / 100,
                                        )
                                      }
                                      className="h-2 w-full cursor-pointer accent-[#FDE68A]"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Online participants outside voice */}
        {room.participants.some((p) => p.channelId === null) && (
          <div className="mt-5">
            <span className="mb-1.5 block px-1.5 text-[11px] font-bold uppercase tracking-wider text-[#A694CF]">
              No chat (fora da voz)
            </span>
            <div className="space-y-1.5">
              {room.participants
                .filter((p) => p.channelId === null)
                .map((p) => (
                  <div
                    key={p.socketId}
                    className="flex items-center gap-2.5 rounded-[4px] px-2 py-1.5 text-sm text-[#CDC2E8]"
                  >
                    <PixelAvatar profile={p.profile} size={30} />
                    <span className="truncate">{p.profile.nickname}</span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Discord-Style Voice Connection Status Strip (clickable to jump back to video stage!) */}
      {activeVoiceChannel && (
        <div className="flex items-center justify-between border-t-2 border-[#3A2E61] bg-[#241C40] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => {
              openVoiceView();
              onCloseDrawer?.();
            }}
            className="min-w-0 flex-1 text-left transition hover:opacity-90"
            title="Voltar para a tela da chamada"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[1px] bg-[#A7F3D0]" />
              <span className="text-xs font-bold text-[#A7F3D0]">Voz conectada</span>
            </div>
            <p className="truncate text-xs text-[#CDC2E8]">{activeVoiceChannel.name}</p>
          </button>
          <button
            type="button"
            onClick={() => void roomSession.joinChannel(null)}
            title="Desconectar da voz (continuar só no chat)"
            aria-label="Desconectar da voz"
            className="pixel-btn-danger flex min-h-[38px] min-w-[38px] items-center justify-center"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Discord-Style Bottom User Bar */}
      <div className="border-t-2 border-[#3E3166] bg-[#161126] p-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[4px] p-1 text-left transition hover:bg-[#241C40]"
            title="Editar perfil"
          >
            <PixelAvatar profile={profile} size={38} speaking={me?.media.speaking} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#F7F3FF]">{profile.nickname}</p>
              <p className="truncate text-xs text-[#B8A8DF]">
                {profile.statusText || 'Online'}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void roomSession.toggleMute()}
              title={micMuted ? 'Ativar microfone' : 'Mutar microfone'}
              aria-label={micMuted ? 'Ativar microfone' : 'Mutar microfone'}
              className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] border-2 transition ${
                micMuted || deafened
                  ? 'border-[#9F4463] bg-[#3D1F35] text-[#FECDD3]'
                  : 'border-transparent text-[#DDD1FF] hover:border-[#493A78] hover:bg-[#261E42]'
              }`}
            >
              {micMuted || deafened ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => roomSession.toggleDeafen()}
              title={deafened ? 'Reativar áudio' : 'Ensurdecer'}
              aria-label={deafened ? 'Reativar áudio' : 'Ensurdecer'}
              className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] border-2 transition ${
                deafened
                  ? 'border-[#9F4463] bg-[#3D1F35] text-[#FECDD3]'
                  : 'border-transparent text-[#DDD1FF] hover:border-[#493A78] hover:bg-[#261E42]'
              }`}
            >
              {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Configurações"
              aria-label="Configurações"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] border-2 border-transparent text-[#DDD1FF] transition hover:border-[#493A78] hover:bg-[#261E42]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
