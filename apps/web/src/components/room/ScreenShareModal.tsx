import { useState, type FC } from 'react';
import {
  SCREEN_QUALITY_PRESETS,
  type PreferredCodec,
  type ScreenQualityId,
} from '@lazynuki/shared';
import { MonitorUp, ShieldCheck, Volume2, X } from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useProfileStore } from '../../store/profileStore';
import { PixelMascot } from '../pixel/PixelMascot';

interface ScreenShareModalProps {
  isAlreadySharing: boolean;
  onClose: () => void;
}

const PRESET_LIST: ScreenQualityId[] = ['1080p60', '720p60', '1440p60', 'text1080p30'];
const CODEC_OPTIONS: Array<{ id: PreferredCodec; label: string }> = [
  { id: 'auto', label: 'Automático (VP9/H264)' },
  { id: 'VP9', label: 'VP9 (Alta nitidez)' },
  { id: 'H264', label: 'H.264 (GPU / Leve)' },
  { id: 'AV1', label: 'AV1 (Ultra eficiente)' },
];

export const ScreenShareModal: FC<ScreenShareModalProps> = ({ isAlreadySharing, onClose }) => {
  const { prefs } = useProfileStore();
  const [selectedPreset, setSelectedPreset] = useState<ScreenQualityId>(
    isAlreadySharing ? roomSession.getActivePresetId() : prefs.defaultScreenPreset,
  );
  const [codec, setCodec] = useState<PreferredCodec>(prefs.preferredCodec);
  const [includeAudio, setIncludeAudio] = useState<boolean>(prefs.includeSystemAudio);
  const [restrictOwnAudio, setRestrictOwnAudio] = useState<boolean>(prefs.restrictOwnAudio);
  const [antiEchoDucking, setAntiEchoDucking] = useState<boolean>(prefs.antiEchoDucking);
  const [busy, setBusy] = useState(false);

  const supportsRestrictOwnAudio = Boolean(
    (
      navigator.mediaDevices?.getSupportedConstraints?.() as
        | (MediaTrackSupportedConstraints & { restrictOwnAudio?: boolean })
        | undefined
    )?.restrictOwnAudio,
  );

  const handleConfirm = async () => {
    setBusy(true);
    try {
      if (isAlreadySharing) {
        await roomSession.updateScreenQuality(selectedPreset, codec);
        onClose();
      } else {
        const started = await roomSession.startScreenShare(
          selectedPreset,
          codec,
          includeAudio,
          restrictOwnAudio,
          antiEchoDucking,
        );
        if (started) onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0814]/80 p-4">
      <div className="pixel-box max-h-[90dvh] w-full max-w-lg overflow-y-auto bg-[#1D1633] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#352A57] pb-4">
          <div className="flex items-center gap-3">
            <PixelMascot state="live" size={52} groundedShadow />
            <div>
              <h2 className="text-lg font-bold text-[#F7F3FF]">
                {isAlreadySharing ? 'Ajustar qualidade da tela' : 'Transmitir tela em alta qualidade'}
              </h2>
              <p className="text-xs text-[#CDC2E8]">
                Escolha o perfil ideal — dá para trocar ao vivo sem derrubar a stream.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2C234B] hover:text-[#F7F3FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Tiles */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PRESET_LIST.map((id) => {
            const preset = SCREEN_QUALITY_PRESETS[id];
            const active = selectedPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedPreset(id)}
                className={`rounded-[4px] border-2 p-3.5 text-left transition ${
                  active
                    ? 'border-[#C8B6FF] bg-[#362A5E]'
                    : 'border-[#3E3166] bg-[#151026] hover:border-[#6A56A6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel text-[11px] text-[#FDE68A]">{preset.shortLabel}</span>
                  <span className="font-mono text-xs text-[#CDC2E8]">
                    {(preset.maxBitrateBps / 1_000_000).toFixed(1)} Mbps
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-bold text-[#F7F3FF]">{preset.label}</p>
                <p className="mt-0.5 text-xs leading-snug text-[#B8A8DF]">{preset.description}</p>
              </button>
            );
          })}
        </div>

        {/* Codec & System Audio */}
        <div className="mt-4 space-y-3 rounded-[4px] border-2 border-[#3E3166] bg-[#151026] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="codec-select" className="text-xs font-semibold text-[#DDD1FF]">
              Codec de vídeo
            </label>
            <select
              id="codec-select"
              value={codec}
              onChange={(e) => setCodec(e.target.value as PreferredCodec)}
              className="pixel-input min-h-[38px] px-2.5 py-1.5 text-xs text-[#F7F3FF]"
            >
              {CODEC_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {!isAlreadySharing && (
            <>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t-2 border-[#2D234D] pt-3">
                <div className="flex items-center gap-2.5">
                  <Volume2 className="h-4 w-4 shrink-0 text-[#C8B6FF]" />
                  <div>
                    <span className="block text-xs font-semibold text-[#F7F3FF]">
                      Compartilhar áudio do sistema / aba (estéreo)
                    </span>
                    <span className="block text-[11px] text-[#A694CF]">
                      Marque &quot;Compartilhar áudio&quot; na janela do navegador.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeAudio}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="h-5 w-5 accent-[#C8B6FF]"
                />
              </label>

              {includeAudio && (
                <div className="space-y-2 border-t-2 border-[#2D234D] pt-3">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#86EFAC]" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#F7F3FF]">
                            Filtrar voz da call no áudio da tela (anti-retorno)
                          </span>
                          <span
                            className={`rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] ${
                              supportsRestrictOwnAudio
                                ? 'bg-[#1D3B2C] text-[#86EFAC]'
                                : 'bg-[#3D2E1E] text-[#FDE68A]'
                            }`}
                          >
                            {supportsRestrictOwnAudio ? 'Chrome/Edge nativo' : 'Sem suporte aqui'}
                          </span>
                        </div>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#A694CF]">
                          {supportsRestrictOwnAudio
                            ? 'Evita que a outra pessoa se escute ao transmitir Ecrã Inteiro (como no Google Meet).'
                            : 'Seu navegador atual não suporta restrictOwnAudio — prefira transmitir uma Aba ou atualize o Chrome/Edge (141+).'}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={restrictOwnAudio}
                      onChange={(e) => setRestrictOwnAudio(e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-[#C8B6FF]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#261D42] pt-2">
                    <div>
                      <span className="text-xs font-semibold text-[#F7F3FF]">
                        Atenuar áudio da tela quando alguém falar (anti-eco extra)
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-[#A694CF]">
                        Baixa rapidamente o som da transmissão (-16 dB) enquanto ela fala para zerar
                        qualquer eco residual.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={antiEchoDucking}
                      onChange={(e) => setAntiEchoDucking(e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-[#C8B6FF]"
                    />
                  </label>
                  <p className="rounded-[4px] border border-[#322754] bg-[#100C1C] px-2.5 py-2 text-[11px] leading-snug text-[#B8A8DF]">
                    <strong className="text-[#FDE68A]">Dica para jogos:</strong> se o jogo não
                    aparecer na aba &quot;Janela&quot;, mude o jogo para{' '}
                    <strong className="text-[#F7F3FF]">Janela sem Bordas</strong> ou transmita em{' '}
                    <strong className="text-[#F7F3FF]">Tela Inteira</strong> com o filtro acima ativo.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          {isAlreadySharing && (
            <button
              type="button"
              onClick={() => {
                void roomSession.stopScreenShare();
                onClose();
              }}
              className="pixel-btn-danger mr-auto min-h-[44px] px-3.5 py-2 text-xs font-bold"
            >
              Encerrar transmissão
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn min-h-[44px] bg-[#2B224A] px-4 py-2 text-xs font-semibold text-[#DDD1FF] hover:bg-[#382C5E]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="pixel-btn-primary inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            <MonitorUp className="h-4 w-4" />
            {isAlreadySharing ? 'Aplicar qualidade' : 'Escolher tela e transmitir'}
          </button>
        </div>
      </div>
    </div>
  );
};
