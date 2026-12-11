import type { FC } from 'react';
import { Activity, X } from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';

interface StatsOverlayProps {
  onClose: () => void;
}

function formatRate(kbps: number | null): string {
  if (kbps === null) return '—';
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(2)} Mbps`;
  return `${kbps} kbps`;
}

export const StatsOverlay: FC<StatsOverlayProps> = ({ onClose }) => {
  const { room, telemetry, hasTurn } = useRoomStore();
  const entries = Object.values(telemetry);

  return (
    <div className="pixel-box w-80 max-w-[90vw] bg-[#18122B] p-4 text-xs">
      <div className="mb-3 flex items-center justify-between border-b-2 border-[#352A57] pb-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#C8B6FF]" />
          <span className="font-pixel text-[11px] tracking-wide text-[#F7F3FF]">
            STATS FOR NERDS
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar telemetria"
          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#CDC2E8] hover:bg-[#2B224A] hover:text-[#F7F3FF]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="py-3 text-[#CDC2E8]">
          Aguardando outro participante na mesma sala de voz para medir WebRTC em tempo real.
        </p>
      ) : (
        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {entries.map((stat) => {
            const peer = room?.participants.find((p) => p.socketId === stat.socketId);
            const peerName = peer?.profile.nickname ?? stat.socketId.slice(0, 6);
            return (
              <div
                key={stat.socketId}
                className="rounded-[4px] border-2 border-[#3E3166] bg-[#211A3A] p-3 font-mono tabular-nums"
              >
                <div className="mb-2 flex items-center justify-between font-sans">
                  <span className="font-bold text-[#F7F3FF]">{peerName}</span>
                  <span
                    className={`rounded-[3px] px-1.5 py-0.5 text-[10px] font-bold ${
                      stat.connectionState === 'connected'
                        ? 'bg-[#362A5E] text-[#DDD1FF]'
                        : 'bg-[#3A2E4D] text-[#FDE68A]'
                    }`}
                  >
                    {stat.route === 'relay'
                      ? 'TURN RELAY'
                      : stat.route === 'direct'
                        ? 'P2P DIRETO'
                        : stat.connectionState.toUpperCase()}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <dt className="text-[#A694CF]">Ping</dt>
                    <dd className="text-[#F7F3FF]">
                      {stat.rttMs !== null ? `${stat.rttMs} ms` : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#A694CF]">Perda</dt>
                    <dd className="text-[#F7F3FF]">
                      {stat.packetLossPct !== null ? `${stat.packetLossPct}%` : '—'}
                    </dd>
                  </div>

                  {stat.outboundVideoWidth && (
                    <>
                      <div className="flex justify-between">
                        <dt className="text-[#A694CF]">Envio</dt>
                        <dd className="text-[#FDE68A]">
                          {stat.outboundVideoWidth}x{stat.outboundVideoHeight}@
                          {stat.outboundVideoFps ?? 0}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#A694CF]">Up Bitrate</dt>
                        <dd className="text-[#FDE68A]">{formatRate(stat.outboundVideoKbps)}</dd>
                      </div>
                    </>
                  )}

                  {stat.inboundVideoWidth && (
                    <>
                      <div className="flex justify-between">
                        <dt className="text-[#A694CF]">Recebido</dt>
                        <dd className="text-[#C8B6FF]">
                          {stat.inboundVideoWidth}x{stat.inboundVideoHeight}@
                          {stat.inboundVideoFps ?? 0}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#A694CF]">Down Bitrate</dt>
                        <dd className="text-[#C8B6FF]">{formatRate(stat.inboundVideoKbps)}</dd>
                      </div>
                    </>
                  )}

                  <div className="flex justify-between">
                    <dt className="text-[#A694CF]">Codec</dt>
                    <dd className="text-[#F7F3FF]">
                      {stat.inboundVideoCodec ?? stat.outboundVideoCodec ?? 'Opus'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#A694CF]">Áudio</dt>
                    <dd className="text-[#F7F3FF]">{formatRate(stat.audioKbps)}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between border-t-2 border-[#352A57] pt-2 text-[11px] text-[#A694CF]">
        <span>WebRTC P2P Mesh</span>
        <span>{hasTurn ? 'TURN ativo' : 'STUN padrão'}</span>
      </div>
    </div>
  );
};
