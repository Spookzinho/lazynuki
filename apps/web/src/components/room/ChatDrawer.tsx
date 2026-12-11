import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FC,
  type FormEvent,
  type ReactElement,
} from 'react';
import { LIMITS, QUICK_REACTIONS } from '@lazynuki/shared';
import {
  ArrowLeft,
  Copy,
  Hash,
  ImagePlus,
  Menu,
  MessageSquare,
  Plus,
  Send,
  Smile,
  SmilePlus,
  Volume2,
  X,
} from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { useRoomStore } from '../../store/roomStore';
import { compressImageFile, PixelAvatar } from '../pixel/PixelAvatars';
import { EmojiPicker } from './EmojiPicker';

interface ChatDrawerProps {
  channelId: string;
  channelTitle: string;
  variant?: 'drawer' | 'full';
  onClose?: () => void;
  onOpenMobileSidebar?: () => void;
  onReturnToVoice?: () => void;
  activeVoiceChannelName?: string | null;
}

function renderMessageWithLinks(text: string): (string | ReactElement)[] {
  const urlRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      try {
        const parsed = new URL(part);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return (
            <a
              key={idx}
              href={parsed.toString()}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-[#DDD1FF] underline decoration-[#C8B6FF] underline-offset-2 hover:text-[#F7F3FF]"
            >
              {part}
            </a>
          );
        }
      } catch {
        // Fall through to plain text if URL is malformed
      }
    }
    return part;
  });
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const ChatDrawer: FC<ChatDrawerProps> = ({
  channelId,
  channelTitle,
  variant = 'drawer',
  onClose,
  onOpenMobileSidebar,
  onReturnToVoice,
  activeVoiceChannelName,
}) => {
  const { room, showToast } = useRoomStore();
  const myUserId = useProfileStore((s) => s.profile.userId);

  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [openQuickBarMsgId, setOpenQuickBarMsgId] = useState<string | null>(null);
  const [emojiPickerTarget, setEmojiPickerTarget] = useState<
    { mode: 'composer' } | { mode: 'reaction'; messageId: string } | null
  >(null);
  const [sending, setSending] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  const channelMessages = useMemo(
    () => (room?.messages ?? []).filter((m) => (m.channelId ?? 'text-geral') === channelId),
    [room?.messages, channelId],
  );

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelMessages.length, channelId]);

  const loadImageFile = async (file: File) => {
    try {
      const dataUrl = await compressImageFile(file, { maxDim: 1280, quality: 0.8 });
      if (dataUrl.length > LIMITS.MAX_CHAT_IMAGE_DATA_URL_LENGTH) {
        showToast('Imagem muito grande para o chat.');
        return;
      }
      setPendingImage(dataUrl);
    } catch {
      showToast('Não foi possível processar essa imagem.');
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await loadImageFile(file);
          return;
        }
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await loadImageFile(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !pendingImage) return;
    setSending(true);
    try {
      const res = await roomSession.sendChat(channelId, text.trim(), pendingImage ?? undefined);
      if (!res.ok) {
        showToast(res.error ?? 'Erro ao enviar mensagem.');
      } else {
        setText('');
        setPendingImage(null);
      }
    } finally {
      setSending(false);
    }
  };

  const handleEmojiPicked = (emoji: string) => {
    if (!emojiPickerTarget) return;
    if (emojiPickerTarget.mode === 'reaction') {
      roomSession.toggleReaction(emojiPickerTarget.messageId, emoji);
      setOpenQuickBarMsgId(null);
    } else {
      setText((prev) => `${prev}${emoji}`);
      textInputRef.current?.focus();
    }
    setEmojiPickerTarget(null);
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

  if (!room) return null;

  const isFull = variant === 'full';

  return (
    <>
      <section
        className={
          isFull
            ? 'flex min-h-0 flex-1 flex-col bg-[#161126]'
            : 'flex h-full w-80 max-w-[90vw] shrink-0 flex-col border-l-2 border-[#3E3166] bg-[#1B152F] sm:w-84'
        }
      >
        {/* Header */}
        <header className="flex min-h-[56px] flex-wrap items-center justify-between gap-2 border-b-2 border-[#352A57] bg-[#211A3A] px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {isFull && onOpenMobileSidebar && (
              <button
                type="button"
                onClick={onOpenMobileSidebar}
                aria-label="Abrir canais"
                className="pixel-btn flex min-h-[40px] min-w-[40px] items-center justify-center bg-[#2B224A] text-[#DDD1FF] md:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            {isFull ? (
              <Hash className="h-4 w-4 shrink-0 text-[#C8B6FF]" />
            ) : (
              <MessageSquare className="h-4 w-4 shrink-0 text-[#C8B6FF]" />
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F7F3FF] sm:text-base">
                {channelTitle}
              </h2>
              {!isFull && (
                <p className="truncate text-[11px] text-[#A694CF]">Chat exclusivo desta call</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isFull && onReturnToVoice && (
              <button
                type="button"
                onClick={onReturnToVoice}
                className="pixel-btn inline-flex min-h-[38px] items-center gap-1.5 bg-[#312654] px-3 py-1.5 text-xs font-semibold text-[#DDD1FF] hover:bg-[#3E3169]"
              >
                {activeVoiceChannelName ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-[#A7F3D0]" />
                    <span className="hidden sm:inline">Voltar para {activeVoiceChannelName}</span>
                    <span className="sm:hidden">Chamada</span>
                  </>
                ) : (
                  <>
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Chamada</span>
                  </>
                )}
              </button>
            )}

            {isFull && (
              <button
                type="button"
                onClick={handleCopyInvite}
                className="pixel-btn hidden min-h-[38px] items-center gap-1.5 bg-[#2A2147] px-3 py-1.5 text-xs font-semibold text-[#DDD1FF] hover:bg-[#382C5E] sm:inline-flex"
              >
                <Copy className="h-3.5 w-3.5" />
                Convidar
              </button>
            )}

            {!isFull && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar chat da call"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2E244F] hover:text-[#F7F3FF]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {/* Messages (Discord-style tight nick-to-message spacing + consecutive message grouping) */}
        <div
          className={`flex-1 overflow-y-auto px-3.5 py-3.5 ${
            isFull ? 'mx-auto w-full max-w-4xl sm:px-6' : ''
          }`}
        >
          {channelMessages.length === 0 ? (
            <div className="rounded-[4px] border-2 border-dashed border-[#493A78] bg-[#1C1630] p-5 text-center text-sm text-[#B8A8DF]">
              {isFull ? (
                <>
                  Bem-vindo ao canal <strong className="text-[#DDD1FF]">#{channelTitle}</strong>!
                  Este chat é independente do chat das chamadas de voz.
                </>
              ) : (
                <>
                  Chat exclusivo de <strong className="text-[#DDD1FF]">{channelTitle}</strong> —
                  separado do <span className="text-[#C8B6FF]">#geral</span>. Cole prints com{' '}
                  <kbd className="rounded-[3px] border border-[#544387] bg-[#271F44] px-1.5 py-0.5 font-mono text-xs text-[#DDD1FF]">
                    Ctrl+V
                  </kbd>
                  .
                </>
              )}
            </div>
          ) : (
            channelMessages.map((msg, idx) => {
              const prev = idx > 0 ? channelMessages[idx - 1] : undefined;
              const isGrouped = Boolean(
                prev &&
                  prev.senderProfile.userId === msg.senderProfile.userId &&
                  msg.timestamp - prev.timestamp < 3 * 60_000,
              );
              const reactionEntries = Object.entries(msg.reactions);
              const quickOpen = openQuickBarMsgId === msg.id;
              const avatarSize = isFull ? 38 : 34;

              return (
                <div
                  key={msg.id}
                  className={`group relative rounded-[4px] border border-transparent px-2 pr-10 transition hover:border-[#352A57] hover:bg-[#231B3E] ${
                    isGrouped ? 'py-0.5' : idx === 0 ? 'py-1' : 'mt-2.5 py-1'
                  }`}
                >
                  {/* Floating reaction button — out of flow so nick & message stay tightly paired! */}
                  <button
                    type="button"
                    onClick={() => setOpenQuickBarMsgId(quickOpen ? null : msg.id)}
                    title="Reagir com emoji"
                    aria-label="Adicionar reação"
                    className={`absolute right-1.5 top-0.5 z-10 flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[4px] border border-[#493A78] bg-[#1C1630] text-[#B8A8DF] transition hover:bg-[#312654] hover:text-[#F7F3FF] ${
                      quickOpen
                        ? 'opacity-100'
                        : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                    }`}
                  >
                    <SmilePlus className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex items-start gap-2.5">
                    {isGrouped ? (
                      <div
                        style={{ width: avatarSize }}
                        className="flex shrink-0 items-center justify-end pt-0.5 font-mono text-[10px] text-[#8E7DB5] opacity-0 transition group-hover:opacity-100"
                      >
                        {formatTime(msg.timestamp)}
                      </div>
                    ) : (
                      <PixelAvatar profile={msg.senderProfile} size={avatarSize} className="mt-0.5" />
                    )}

                    <div className="min-w-0 flex-1">
                      {!isGrouped && (
                        <div className="flex items-baseline gap-2 leading-tight">
                          <span
                            style={{ color: msg.senderProfile.accentColor }}
                            className="truncate text-sm font-bold leading-tight"
                          >
                            {msg.senderProfile.nickname}
                          </span>
                          <span className="font-mono text-[11px] leading-tight text-[#A694CF]">
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>
                      )}

                      {msg.text && (
                        <p className="mt-0.5 break-words text-sm leading-snug text-[#F7F3FF]">
                          {renderMessageWithLinks(msg.text)}
                        </p>
                      )}

                      {msg.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(msg.imageDataUrl ?? null)}
                          className="mt-1.5 block overflow-hidden rounded-[4px] border-2 border-[#493A78] bg-[#141022]"
                        >
                          <img
                            src={msg.imageDataUrl}
                            alt="Imagem enviada no chat"
                            className="max-h-64 w-full object-contain"
                          />
                        </button>
                      )}

                      {quickOpen && (
                        <div className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-[4px] border-2 border-[#544387] bg-[#161126] p-1">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                roomSession.toggleReaction(msg.id, emoji);
                                setOpenQuickBarMsgId(null);
                              }}
                              className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[3px] text-base hover:bg-[#312654]"
                            >
                              {emoji}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setEmojiPickerTarget({ mode: 'reaction', messageId: msg.id })
                            }
                            title="Ver todos os emojis"
                            aria-label="Mais emojis"
                            className="flex min-h-[34px] items-center gap-1 rounded-[3px] border border-[#544387] bg-[#2B224A] px-2 text-xs font-bold text-[#DDD1FF] hover:bg-[#382C5E]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Todos
                          </button>
                        </div>
                      )}

                      {reactionEntries.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {reactionEntries.map(([emoji, users]) => {
                            const reacted = users.includes(myUserId);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => roomSession.toggleReaction(msg.id, emoji)}
                                className={`inline-flex min-h-[28px] items-center gap-1 rounded-[4px] border-2 px-2 py-0.5 text-xs transition ${
                                  reacted
                                    ? 'border-[#C8B6FF] bg-[#362A5E] text-[#F7F3FF]'
                                    : 'border-[#3E3166] bg-[#161126] text-[#CDC2E8] hover:border-[#6A56A6]'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="font-mono text-[11px] tabular-nums">
                                  {users.length}
                                </span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              setEmojiPickerTarget({ mode: 'reaction', messageId: msg.id })
                            }
                            title="Adicionar outro emoji"
                            aria-label="Adicionar outro emoji"
                            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[4px] border-2 border-[#3E3166] bg-[#161126] text-[#A694CF] hover:border-[#6A56A6] hover:text-[#F7F3FF]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Pending pasted image preview */}
        {pendingImage && (
          <div className="border-t-2 border-[#352A57] bg-[#161126] px-4 py-2.5">
            <div className="relative inline-block">
              <img
                src={pendingImage}
                alt="Pré-visualização"
                className="h-20 rounded-[4px] border-2 border-[#544387] object-cover"
              />
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="Remover imagem"
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-[3px] bg-[#FB7185] text-[#141022]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className={`border-t-2 border-[#352A57] bg-[#161126] p-3 ${
            isFull ? '' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div
            className={`pixel-input flex items-center gap-1.5 px-2 py-1.5 ${
              isFull ? 'mx-auto max-w-4xl' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              title="Anexar imagem (ou cole com Ctrl+V)"
              aria-label="Anexar imagem"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[3px] text-[#A694CF] hover:bg-[#271F44] hover:text-[#DDD1FF]"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setEmojiPickerTarget({ mode: 'composer' })}
              title="Inserir emoji"
              aria-label="Inserir emoji"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[3px] text-[#A694CF] hover:bg-[#271F44] hover:text-[#FDE68A]"
            >
              <Smile className="h-4 w-4" />
            </button>
            <input
              ref={textInputRef}
              type="text"
              maxLength={LIMITS.MAX_CHAT_TEXT_LENGTH}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={handlePaste}
              placeholder={isFull ? `Mensagem em #${channelTitle}...` : `Chat da call (${channelTitle})...`}
              className="min-h-[38px] min-w-0 flex-1 bg-transparent py-1 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || (!text.trim() && !pendingImage)}
              aria-label="Enviar mensagem"
              className="pixel-btn-primary flex min-h-[38px] min-w-[38px] items-center justify-center disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Full Emoji Picker Modal (for both reactions & message composer!) */}
      {emojiPickerTarget && (
        <EmojiPicker
          title={
            emojiPickerTarget.mode === 'reaction' ? 'REAGIR COM EMOJI' : 'INSERIR EMOJI'
          }
          onSelect={handleEmojiPicked}
          onClose={() => setEmojiPickerTarget(null)}
        />
      )}

      {/* Lightbox for full-size pasted screenshots */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Fechar imagem"
            className="pixel-btn absolute right-5 top-5 flex min-h-[44px] min-w-[44px] items-center justify-center bg-[#2A2147] text-[#F7F3FF]"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Imagem ampliada"
            className="pixel-box max-h-[90vh] max-w-[92vw] object-contain"
          />
        </div>
      )}
    </>
  );
};
