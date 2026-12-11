import { useEffect, useRef, useState, type ChangeEvent, type FC } from 'react';
import {
  ACCENT_COLORS,
  LIMITS,
  PIXEL_AVATAR_IDS,
  type PixelAvatarId,
} from '@lazynuki/shared';
import { Sliders, Upload, User, X } from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { useRoomStore } from '../../store/roomStore';
import { AVATAR_LABELS, compressImageFile, PixelAvatar } from '../pixel/PixelAvatars';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: FC<SettingsModalProps> = ({ onClose }) => {
  const { profile, prefs, updateProfile, updatePrefs } = useProfileStore();
  const showToast = useRoomStore((s) => s.showToast);

  const [tab, setTab] = useState<'audio' | 'profile'>('audio');
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void navigator.mediaDevices?.enumerateDevices().then((devices) => {
      if (!active) return;
      setMics(devices.filter((d) => d.kind === 'audioinput'));
      setCams(devices.filter((d) => d.kind === 'videoinput'));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveAudio = async () => {
    await roomSession.applyAudioPrefs();
    showToast('Configurações de áudio e vídeo aplicadas.');
    onClose();
  };

  const handleSaveProfile = () => {
    if (!profile.nickname.trim()) {
      showToast('Seu nick não pode ficar vazio.');
      return;
    }
    roomSession.updateProfileLive(profile);
    showToast('Perfil atualizado na sala!');
    onClose();
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, { maxDim: 192, quality: 0.85 });
      if (dataUrl.length > LIMITS.MAX_AVATAR_DATA_URL_LENGTH) {
        showToast('Imagem muito grande para avatar.');
        return;
      }
      updateProfile({ avatarType: 'custom', avatarDataUrl: dataUrl });
    } catch {
      showToast('Não foi possível ler essa imagem.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0814]/80 p-4">
      <div className="pixel-box max-h-[90dvh] w-full max-w-lg overflow-y-auto bg-[#1D1633] p-5 sm:p-6">
        <div className="flex items-center justify-between border-b-2 border-[#352A57] pb-3.5">
          <h2 className="text-lg font-bold text-[#F7F3FF]">Configurações</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2C234B] hover:text-[#F7F3FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-[4px] border-2 border-[#3A2E61] bg-[#130F21] p-1">
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-[3px] text-xs font-semibold transition ${
              tab === 'audio'
                ? 'border-2 border-[#6D59AA] bg-[#312654] text-[#F7F3FF]'
                : 'border-2 border-transparent text-[#B8A8DF]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-[#C8B6FF]" />
            Áudio & Câmera
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-[3px] text-xs font-semibold transition ${
              tab === 'profile'
                ? 'border-2 border-[#6D59AA] bg-[#312654] text-[#F7F3FF]'
                : 'border-2 border-transparent text-[#B8A8DF]'
            }`}
          >
            <User className="h-3.5 w-3.5 text-[#FDE68A]" />
            Meu Perfil
          </button>
        </div>

        {tab === 'audio' ? (
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="mic-device" className="mb-1 block text-xs font-semibold text-[#DDD1FF]">
                Microfone
              </label>
              <select
                id="mic-device"
                value={prefs.micDeviceId}
                onChange={(e) => updatePrefs({ micDeviceId: e.target.value })}
                className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF]"
              >
                <option value="default">Padrão do sistema</option>
                {mics.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microfone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cam-device" className="mb-1 block text-xs font-semibold text-[#DDD1FF]">
                Câmera
              </label>
              <select
                id="cam-device"
                value={prefs.camDeviceId}
                onChange={(e) => updatePrefs({ camDeviceId: e.target.value })}
                className="pixel-input min-h-[44px] w-full px-3 py-2 text-sm text-[#F7F3FF]"
              >
                <option value="default">Padrão do sistema</option>
                {cams.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Câmera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 rounded-[4px] border-2 border-[#3E3166] bg-[#151026] p-3.5 text-sm">
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between">
                <span className="text-[#F7F3FF]">Supressão de ruído</span>
                <input
                  type="checkbox"
                  checked={prefs.noiseSuppression}
                  onChange={(e) => updatePrefs({ noiseSuppression: e.target.checked })}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between">
                <span className="text-[#F7F3FF]">Cancelamento de eco</span>
                <input
                  type="checkbox"
                  checked={prefs.echoCancellation}
                  onChange={(e) => updatePrefs({ echoCancellation: e.target.checked })}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between">
                <span className="text-[#F7F3FF]">Controle automático de ganho</span>
                <input
                  type="checkbox"
                  checked={prefs.autoGainControl}
                  onChange={(e) => updatePrefs({ autoGainControl: e.target.checked })}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>
              <label className="flex min-h-[42px] cursor-pointer items-center justify-between border-t-2 border-[#2D234D] pt-2.5">
                <div>
                  <span className="block text-[#F7F3FF]">Push-to-Talk (segurar Espaço)</span>
                  <span className="text-xs text-[#A694CF]">
                    Mantém o mic fechado até você segurar a barra de espaço.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.pushToTalk}
                  onChange={(e) => updatePrefs({ pushToTalk: e.target.checked })}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between border-t-2 border-[#2D234D] pt-2.5">
                <span className="text-[#F7F3FF]">Efeitos sonoros retrô 8-bit</span>
                <input
                  type="checkbox"
                  checked={prefs.sfxEnabled}
                  onChange={(e) => updatePrefs({ sfxEnabled: e.target.checked })}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pixel-btn min-h-[44px] bg-[#2B224A] px-4 py-2 text-xs font-semibold text-[#DDD1FF]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAudio()}
                className="pixel-btn-primary min-h-[44px] px-4 py-2 text-xs font-bold"
              >
                Aplicar áudio
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <PixelAvatar profile={profile} size={58} />
              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  maxLength={LIMITS.MAX_NICKNAME_LENGTH}
                  value={profile.nickname}
                  onChange={(e) => updateProfile({ nickname: e.target.value })}
                  placeholder="Seu nick"
                  className="pixel-input min-h-[42px] w-full px-3 py-2 text-sm text-[#F7F3FF]"
                />
                <input
                  type="text"
                  maxLength={48}
                  value={profile.statusText ?? ''}
                  onChange={(e) => updateProfile({ statusText: e.target.value })}
                  placeholder="Status curtinho"
                  className="pixel-input min-h-[40px] w-full px-3 py-1.5 text-sm text-[#F7F3FF]"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#DDD1FF]">Avatar</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="pixel-btn inline-flex min-h-[36px] items-center gap-1.5 bg-[#2A2147] px-3 py-1 text-xs font-semibold text-[#DDD1FF]"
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
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {PIXEL_AVATAR_IDS.map((id: PixelAvatarId) => {
                  const selected = profile.avatarType === 'preset' && profile.avatarPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={AVATAR_LABELS[id]}
                      onClick={() => updateProfile({ avatarType: 'preset', avatarPreset: id })}
                      className={`flex min-h-[46px] items-center justify-center rounded-[4px] border-2 p-1 ${
                        selected ? 'border-[#DDD1FF] bg-[#3E3169]' : 'border-[#332854] bg-[#151026]'
                      }`}
                    >
                      <PixelAvatar
                        profile={{ ...profile, avatarType: 'preset', avatarPreset: id }}
                        size={38}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#DDD1FF]">Cor de destaque</span>
              <div className="flex gap-2">
                {ACCENT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateProfile({ accentColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-[3px] border-2 ${
                      profile.accentColor === hex ? 'border-[#F7F3FF]' : 'border-[#141022] opacity-80'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pixel-btn min-h-[44px] bg-[#2B224A] px-4 py-2 text-xs font-semibold text-[#DDD1FF]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                className="pixel-btn-primary min-h-[44px] px-4 py-2 text-xs font-bold"
              >
                Salvar perfil
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
