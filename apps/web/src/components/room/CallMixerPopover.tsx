import type { FC } from 'react';
import { Monitor, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { roomSession } from '../../services/roomSession';
import { useRoomStore } from '../../store/roomStore';
import { PixelAvatar } from '../pixel/PixelAvatars';

interface CallMixerPopoverProps {
  onClose: () => void;
}

const QUICK_LEVELS = [50, 100, 150, 200] as const;

export const CallMixerPopover: FC<CallMixerPopoverProps> = ({ onClose }) => {
  const { room, socketId, volumes, mutedAudioKeys, masterVolume } = useRoomStore();
  if (!room) return null;

  const me = room.participants.find((p) => p.socketId === socketId);
  const remotePeers = room.participants.filter(
    (p) => p.socketId !== socketId && (me?.channelId ? p.channelId === me.channelId : true),
  );
  const masterPct = Math.round(masterVolume * 100);

  return (
    <div className="pixel-box w-84 max-w-[92vw] bg-[#18122B] p-4 text-xs">
      <div className="mb-3 flex items-center justify-between border-b-2 border-[#352A57] pb-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#C8B6FF]" />
          <span className="font-pixel text-[11px] tracking-wide text-[#F7F3FF]">MIXER DA CALL</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar mixer"
          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2B224A] hover:text-[#F7F3FF]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Master Volume */}
      <div className="mb-3 rounded-[4px] border-2 border-[#3E3166] bg-[#211A3A] p-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-bold text-[#F7F3FF]">
            <Volume2 className="h-3.5 w-3.5 text-[#C8B6FF]" />
            Volume geral da sala
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-[#DDD1FF]">{masterPct}%</span>
            {masterPct !== 100 && (
              <button
                type="button"
                onClick={() => roomSession.setMasterVolume(1)}
                className="rounded-[3px] border border-[#544387] bg-[#2B224A] px-1.5 py-0.5 text-[10px] font-semibold text-[#DDD1FF] hover:bg-[#382C5E]"
              >
                100%
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={200}
          value={masterPct}
          onChange={(e) => roomSession.setMasterVolume(Number(e.target.value) / 100)}
          className="h-2 w-full cursor-pointer accent-[#C8B6FF]"
        />
      </div>

      {/* Remote Participants & Active Streams */}
      {remotePeers.length === 0 ? (
        <p className="py-3 text-center text-[#B8A8DF]">
          Assim que outra pessoa entrar na chamada, você pode ajustar a voz dela e o som da
          transmissão por aqui (0%–200%).
        </p>
      ) : (
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {remotePeers.map((p) => {
            const voiceKey = `${p.socketId}:voice`;
            const screenKey = `${p.socketId}:screen`;
            const voiceMuted = Boolean(mutedAudioKeys[voiceKey]);
            const screenMuted = Boolean(mutedAudioKeys[screenKey]);
            const voiceVol = Math.round((volumes[voiceKey] ?? 1) * 100);
            const screenVol = Math.round((volumes[screenKey] ?? 1) * 100);

            return (
              <div
                key={p.socketId}
                className="space-y-2.5 rounded-[4px] border-2 border-[#3E3166] bg-[#211A3A] p-3"
              >
                {/* Participant Voice */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <PixelAvatar profile={p.profile} size={26} speaking={p.media.speaking} />
                      <span className="truncate font-bold text-[#F7F3FF]">{p.profile.nickname}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] tabular-nums text-[#DDD1FF]">
                        {voiceMuted ? 'MUTADO' : `${voiceVol}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() => roomSession.toggleAudioKeyMuted(voiceKey)}
                        title={voiceMuted ? 'Desmutar pessoa' : 'Mutar pessoa só para você'}
                        aria-label={voiceMuted ? `Desmutar ${p.profile.nickname}` : `Mutar ${p.profile.nickname}`}
                        className={`flex min-h-[30px] min-w-[30px] items-center justify-center rounded-[4px] border ${
                          voiceMuted
                            ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                            : 'border-[#544387] bg-[#2B224A] text-[#DDD1FF] hover:bg-[#382C5E]'
                        }`}
                      >
                        {voiceMuted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={voiceMuted ? 0 : voiceVol}
                    onChange={(e) => roomSession.setPeerVolume(voiceKey, Number(e.target.value) / 100)}
                    className="h-2 w-full cursor-pointer accent-[#C8B6FF]"
                  />
                  <div className="mt-1 flex gap-1">
                    {QUICK_LEVELS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => roomSession.setPeerVolume(voiceKey, lvl / 100)}
                        className={`flex-1 rounded-[3px] border py-0.5 font-mono text-[10px] ${
                          !voiceMuted && voiceVol === lvl
                            ? 'border-[#C8B6FF] bg-[#362A5E] text-[#F7F3FF]'
                            : 'border-[#352A57] bg-[#161126] text-[#A694CF] hover:text-[#F7F3FF]'
                        }`}
                      >
                        {lvl}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Participant Screen Share Audio */}
                {p.media.screenSharing && (
                  <div className="border-t-2 border-[#322754] pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-[#FDE68A]">
                        <Monitor className="h-3.5 w-3.5" />
                        Som da transmissão
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] tabular-nums text-[#FDE68A]">
                          {screenMuted ? 'MUDO' : `${screenVol}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => roomSession.toggleAudioKeyMuted(screenKey)}
                          title={screenMuted ? 'Ativar som da transmissão' : 'Mutar som da transmissão'}
                          aria-label={screenMuted ? 'Ativar som da transmissão' : 'Mutar som da transmissão'}
                          className={`flex min-h-[30px] min-w-[30px] items-center justify-center rounded-[4px] border ${
                            screenMuted
                              ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                              : 'border-[#544387] bg-[#2B224A] text-[#FDE68A] hover:bg-[#382C5E]'
                          }`}
                        >
                          {screenMuted ? (
                            <VolumeX className="h-3.5 w-3.5" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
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
                        roomSession.setPeerVolume(screenKey, Number(e.target.value) / 100)
                      }
                      className="h-2 w-full cursor-pointer accent-[#FDE68A]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
