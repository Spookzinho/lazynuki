import { useEffect, useRef, useState, type ChangeEvent, type FC, type FormEvent } from 'react';
import {
  ACCENT_COLORS,
  APP_NAME,
  LIMITS,
  PIXEL_AVATAR_IDS,
  type PixelAvatarId,
} from '@lazynuki/shared';
import { ArrowRight, Lock, Plus, Upload } from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { AVATAR_LABELS, compressImageFile, PixelAvatar } from '../pixel/PixelAvatars';
import { PixelCampfire } from '../pixel/PixelCampfire';
import { PixelFireflies } from '../pixel/PixelFireflies';
import { PixelMascot } from '../pixel/PixelMascot';

interface HomeViewProps {
  initialRoomCode?: string;
}

export const HomeView: FC<HomeViewProps> = ({ initialRoomCode }) => {
  const { profile, updateProfile } = useProfileStore();

  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [roomName, setRoomName] = useState('Toca da Madrugada');
  const [roomPassword, setRoomPassword] = useState('');
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinRoomInfo, setJoinRoomInfo] = useState<{
    exists: boolean;
    name?: string;
    hasPassword?: boolean;
    participantCount?: number;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialRoomCode) return;
    let active = true;
    void roomSession.getRoomInfo(initialRoomCode).then((info) => {
      if (active) setJoinRoomInfo(info);
    });
    return () => {
      active = false;
    };
  }, [initialRoomCode]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, { maxDim: 192, quality: 0.85 });
      if (dataUrl.length > LIMITS.MAX_AVATAR_DATA_URL_LENGTH) {
        setError('Imagem muito grande para avatar. Tente uma foto menor.');
        return;
      }
      updateProfile({ avatarType: 'custom', avatarDataUrl: dataUrl });
      setError(null);
    } catch {
      setError('Não foi possível ler essa imagem.');
    } finally {
      e.target.value = '';
    }
  };

  const normalizeCodeInput = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/room\/([A-Za-z0-9_-]+)/);
    return (match?.[1] ?? trimmed).toUpperCase();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile.nickname.trim()) {
      setError('Escolha um nick antes de entrar.');
      return;
    }
    if (!roomName.trim()) {
      setError('Dê um nome para a sala.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await roomSession.createRoom(roomName.trim(), roomPassword.trim() || undefined);
      if (!res.ok) {
        setError(res.error ?? 'Erro ao criar a sala.');
      }
    } catch (err) {
      setError((err as Error).message || 'Sem conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile.nickname.trim()) {
      setError('Escolha um nick antes de entrar.');
      return;
    }
    const cleanCode = normalizeCodeInput(joinCode);
    if (!cleanCode) {
      setError('Cole o código ou link de convite.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await roomSession.joinRoom(cleanCode, joinPassword.trim() || undefined);
      if (!res.ok) {
        if (res.code === 'INVALID_PASSWORD') {
          setJoinRoomInfo((prev) => ({ ...(prev ?? { exists: true }), exists: true, hasPassword: true }));
        }
        setError(res.error ?? 'Não foi possível entrar na sala.');
      }
    } catch (err) {
      setError((err as Error).message || 'Sem conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#141022] text-[#F7F3FF]">
      {/* Full-bleed pixel-art forest background + large campfire nestled in the clearing */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/scenes/forest-night.jpg"
          alt=""
          draggable={false}
          className="h-full w-full object-cover object-bottom contrast-[1.08] saturate-[1.15]"
        />

        {/* Large animated campfire integrated into the mossy forest clearing */}
        <div
          className="absolute bottom-[0.5%] left-1/2 -translate-x-1/2 sm:bottom-[1.5%] lg:bottom-[2%]"
          aria-hidden="true"
        >
          <div
            className="animate-campfire-glow absolute -inset-x-24 -bottom-4 -top-8 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(251, 146, 60, 0.38) 0%, rgba(217, 70, 239, 0.16) 52%, transparent 75%)',
            }}
          />
          <div className="hidden sm:block">
            <PixelCampfire size={224} showGroundGlow={false} />
          </div>
          <div className="block sm:hidden">
            <PixelCampfire size={168} showGroundGlow={false} />
          </div>
        </div>

        {/* Light edge tint so forest colors remain rich and crisp */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(20, 16, 34, 0.1) 0%, rgba(20, 16, 34, 0.25) 62%, rgba(14, 10, 24, 0.52) 100%)',
          }}
        />
      </div>

      {/* Bright glowing fireflies across the forest */}
      <PixelFireflies />

      {/* Centered Fantasy Pixel-Art Card */}
      <div className="relative z-20 mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center px-4 pb-36 pt-6 sm:px-6 sm:pb-44">
        {/* Minimal Pixel Brand Header */}
        <header className="mb-5 flex items-center gap-3.5">
          <div className="pixel-panel overflow-hidden bg-[#1C1630] p-0.5">
            <PixelMascot state="icon" size={44} />
          </div>
          <span className="font-pixel text-2xl tracking-wider text-[#F7F3FF] drop-shadow-[0_3px_0_rgba(14,10,24,0.9)]">
            {APP_NAME}
          </span>
        </header>

        {/* Single Unified Flat Pastel-Plum Pixel-RPG Panel */}
        <main className="pixel-box w-full max-w-[544px] bg-[#1C1630]/94 p-5 sm:p-6">
          {/* Profile Section */}
          <section className="space-y-4">
            <div className="flex items-center gap-4">
              <PixelAvatar profile={profile} size={66} />
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-nick"
                    className="mb-1 block text-xs font-semibold text-[#DDD1FF]"
                  >
                    Seu nick
                  </label>
                  <input
                    id="profile-nick"
                    type="text"
                    maxLength={LIMITS.MAX_NICKNAME_LENGTH}
                    value={profile.nickname}
                    onChange={(e) => updateProfile({ nickname: e.target.value })}
                    placeholder="Ex: guaxi"
                    className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-status"
                    className="mb-1 block text-xs font-semibold text-[#DDD1FF]"
                  >
                    Status (opcional)
                  </label>
                  <input
                    id="profile-status"
                    type="text"
                    maxLength={48}
                    value={profile.statusText ?? ''}
                    onChange={(e) => updateProfile({ statusText: e.target.value })}
                    placeholder="tomando um cafézinho"
                    className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
                  />
                </div>
              </div>
            </div>

            {/* Avatar Picker */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#DDD1FF]">Avatar</span>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {ACCENT_COLORS.map((hex) => {
                      const active = profile.accentColor.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateProfile({ accentColor: hex })}
                          aria-label={`Cor ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`h-6 w-6 rounded-[3px] border-2 transition-transform ${
                            active
                              ? 'scale-110 border-[#F7F3FF]'
                              : 'border-[#141022] opacity-80 hover:opacity-100'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pixel-btn inline-flex min-h-[36px] items-center gap-1.5 bg-[#2A2147] px-3 py-1 text-xs font-semibold text-[#DDD1FF] hover:bg-[#382C5E]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Foto
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {PIXEL_AVATAR_IDS.map((id: PixelAvatarId) => {
                  const selected =
                    profile.avatarType === 'preset' && profile.avatarPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateProfile({ avatarType: 'preset', avatarPreset: id })}
                      title={AVATAR_LABELS[id]}
                      aria-label={AVATAR_LABELS[id]}
                      className={`flex min-h-[48px] items-center justify-center rounded-[4px] border-2 p-1 transition ${
                        selected
                          ? 'border-[#DDD1FF] bg-[#3E3169]'
                          : 'border-[#332854] bg-[#151026] opacity-90 hover:border-[#624E9E] hover:opacity-100'
                      }`}
                    >
                      <PixelAvatar
                        profile={{
                          ...profile,
                          avatarType: 'preset',
                          avatarPreset: id,
                          accentColor: selected ? profile.accentColor : '#483975',
                        }}
                        size={44}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="my-5 h-[2px] w-full bg-[#352A57]" />

          {/* Create / Join Room Section */}
          <section>
            <div className="grid grid-cols-2 gap-2 rounded-[4px] border-2 border-[#3A2E61] bg-[#130F21] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('create');
                  setError(null);
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[3px] text-sm font-semibold transition ${
                  mode === 'create'
                    ? 'border-2 border-[#6D59AA] bg-[#312654] text-[#F7F3FF]'
                    : 'border-2 border-transparent text-[#B8A8DF] hover:text-[#F7F3FF]'
                }`}
              >
                <Plus className="h-4 w-4 text-[#C8B6FF]" />
                Criar sala
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('join');
                  setError(null);
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[3px] text-sm font-semibold transition ${
                  mode === 'join'
                    ? 'border-2 border-[#6D59AA] bg-[#312654] text-[#F7F3FF]'
                    : 'border-2 border-transparent text-[#B8A8DF] hover:text-[#F7F3FF]'
                }`}
              >
                <ArrowRight className="h-4 w-4 text-[#FDE68A]" />
                Entrar com código
              </button>
            </div>

            {mode === 'create' ? (
              <form onSubmit={handleCreate} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="room-name"
                      className="mb-1 block text-xs font-semibold text-[#DDD1FF]"
                    >
                      Nome da sala
                    </label>
                    <input
                      id="room-name"
                      type="text"
                      maxLength={LIMITS.MAX_ROOM_NAME_LENGTH}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Toca da Madrugada"
                      className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="room-pass"
                      className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#DDD1FF]"
                    >
                      <Lock className="h-3.5 w-3.5 text-[#A78BFA]" />
                      Senha (opcional)
                    </label>
                    <input
                      id="room-pass"
                      type="password"
                      maxLength={64}
                      value={roomPassword}
                      onChange={(e) => setRoomPassword(e.target.value)}
                      placeholder="Livre por link"
                      className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
                    />
                  </div>
                </div>

                {error && (
                  <p className="rounded-[4px] border-2 border-[#FB7185] bg-[#3D1F35] px-3.5 py-2.5 text-xs font-semibold text-[#FECDD3]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="pixel-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  <span>{loading ? 'Abrindo sala...' : 'Criar e entrar agora'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="mt-4 space-y-4">
                {joinRoomInfo?.exists && joinRoomInfo.name && (
                  <div className="pixel-panel bg-[#292047] px-3.5 py-2.5 text-sm">
                    <span className="font-semibold text-[#F7F3FF]">{joinRoomInfo.name}</span>
                    <span className="ml-2 text-xs text-[#CDC2E8]">
                      · {joinRoomInfo.participantCount ?? 0} na sala
                    </span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="join-code"
                    className="mb-1 block text-xs font-semibold text-[#DDD1FF]"
                  >
                    Código ou link de convite
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="NUKI-4829"
                    className="pixel-input min-h-[44px] w-full px-3 py-2 font-mono text-sm uppercase text-[#F7F3FF] placeholder:font-sans placeholder:normal-case placeholder:text-[#8E7DB5]"
                  />
                </div>

                {(joinRoomInfo?.hasPassword || joinPassword.length > 0) && (
                  <div>
                    <label
                      htmlFor="join-pass"
                      className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#DDD1FF]"
                    >
                      <Lock className="h-3.5 w-3.5 text-[#FDE68A]" />
                      Senha da sala
                    </label>
                    <input
                      id="join-pass"
                      type="password"
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Digite a senha"
                      className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF] placeholder:text-[#8E7DB5]"
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-[4px] border-2 border-[#FB7185] bg-[#3D1F35] px-3.5 py-2.5 text-xs font-semibold text-[#FECDD3]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="pixel-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  <span>{loading ? 'Conectando...' : 'Entrar na call'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </section>
        </main>
      </div>
    </div>
  );
};
