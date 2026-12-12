import { useEffect, useState, type FC, type ReactNode, type RefObject } from 'react';
import { ArrowLeftRight, GripHorizontal, Volume2, VolumeX } from 'lucide-react';
import type { FloatingTileRect } from '../../store/profileStore';

interface FloatingTileProps {
  containerRef: RefObject<HTMLDivElement | null>;
  rect: FloatingTileRect;
  onChangeRect: (next: FloatingTileRect) => void;
  borderColor?: string;
  label: string;
  isSpeaking?: boolean;
  isMutedByMe?: boolean;
  onToggleMute?: () => void;
  onSwapFocus?: () => void;
  swapFocusTitle?: string;
  statusBadge?: ReactNode;
  children: ReactNode;
}

const SIZE_PRESETS = [
  { id: 'P', width: 192 },
  { id: 'M', width: 272 },
  { id: 'G', width: 384 },
] as const;

export const FloatingTile: FC<FloatingTileProps> = ({
  containerRef,
  rect,
  onChangeRect,
  borderColor,
  label,
  isSpeaking = false,
  isMutedByMe = false,
  onToggleMute,
  onSwapFocus,
  swapFocusTitle = 'Trocar destaque (tela ↔ câmera)',
  statusBadge,
  children,
}) => {
  const [bounds, setBounds] = useState({ width: 900, height: 520 });
  const [draft, setDraft] = useState<FloatingTileRect | null>(null);
  const [hovered, setHovered] = useState(false);

  const active = draft ?? rect;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        setBounds({ width: box.width, height: box.height });
      }
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [containerRef]);

  const maxW = Math.max(168, Math.min(540, bounds.width - 16));
  const clampedW = Math.max(168, Math.min(maxW, active.width));
  const tileH = Math.round((clampedW * 9) / 16);
  const clampedX = Math.max(8, Math.min(bounds.width - clampedW - 8, active.xPct * bounds.width));
  const clampedY = Math.max(8, Math.min(bounds.height - tileH - 8, active.yPct * bounds.height));

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = clampedX;
    const startY = clampedY;
    let latest: FloatingTileRect = active;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      const nx = Math.max(8, Math.min(bounds.width - clampedW - 8, startX + dx));
      const ny = Math.max(8, Math.min(bounds.height - tileH - 8, startY + dy));
      latest = {
        xPct: bounds.width > 0 ? nx / bounds.width : active.xPct,
        yPct: bounds.height > 0 ? ny / bounds.height : active.yPct,
        width: clampedW,
      };
      setDraft(latest);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDraft(null);
      onChangeRect(latest);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startW = clampedW;
    let latest: FloatingTileRect = active;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : (dy * 16) / 9;
      const maxAllowedW = Math.min(540, bounds.width - clampedX - 8);
      const maxAllowedByH = ((bounds.height - clampedY - 8) * 16) / 9;
      const nextW = Math.max(168, Math.min(maxAllowedW, maxAllowedByH, startW + delta));
      latest = {
        xPct: bounds.width > 0 ? clampedX / bounds.width : active.xPct,
        yPct: bounds.height > 0 ? clampedY / bounds.height : active.yPct,
        width: Math.round(nextW),
      };
      setDraft(latest);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDraft(null);
      onChangeRect(latest);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const applyPresetWidth = (targetWidth: number) => {
    const safeW = Math.min(targetWidth, Math.max(168, bounds.width - 16));
    const safeH = Math.round((safeW * 9) / 16);
    const nx = Math.max(8, Math.min(bounds.width - safeW - 8, clampedX));
    const ny = Math.max(8, Math.min(bounds.height - safeH - 8, clampedY));
    onChangeRect({
      xPct: bounds.width > 0 ? nx / bounds.width : rect.xPct,
      yPct: bounds.height > 0 ? ny / bounds.height : rect.yPct,
      width: Math.round(safeW),
    });
  };

  return (
    <div
      data-floating-tile={label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={() => setHovered(true)}
      style={{
        left: `${Math.round(clampedX)}px`,
        top: `${Math.round(clampedY)}px`,
        width: `${Math.round(clampedW)}px`,
        height: `${tileH}px`,
        borderColor: isSpeaking ? '#FDE68A' : borderColor ?? '#6D59AA',
      }}
      className="pixel-box group absolute z-30 overflow-hidden bg-[#1D1633]/96 shadow-lg"
    >
      {/* Content */}
      <div className="h-full w-full">{children}</div>

      {/* Top Drag Handle & Quick Controls Bar */}
      <div
        onPointerDown={startDrag}
        style={{ touchAction: 'none' }}
        className={`absolute inset-x-0 top-0 z-10 flex cursor-grab items-center justify-between gap-1 border-b border-[#3E3166]/80 bg-[#141022]/88 px-2 py-1 text-[11px] transition-opacity active:cursor-grabbing ${
          hovered || draft ? 'opacity-100' : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1 text-[#F7F3FF]">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[#A694CF]" />
          <span className="truncate font-semibold">{label}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {SIZE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPresetWidth(preset.width)}
              title={`Tamanho ${preset.id} (${preset.width}px)`}
              className={`rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                Math.abs(clampedW - preset.width) < 35
                  ? 'border-[#DDD1FF] bg-[#C8B6FF] text-[#141022]'
                  : 'border-[#493A78] bg-[#241C40] text-[#CDC2E8] hover:text-[#F7F3FF]'
              }`}
            >
              {preset.id}
            </button>
          ))}

          {onSwapFocus && (
            <button
              type="button"
              onClick={onSwapFocus}
              title={swapFocusTitle}
              aria-label={swapFocusTitle}
              className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-[#493A78] bg-[#241C40] text-[#C8B6FF] hover:border-[#C8B6FF] hover:text-[#F7F3FF]"
            >
              <ArrowLeftRight className="h-3 w-3" />
            </button>
          )}

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              title={isMutedByMe ? 'Desmutar pessoa' : 'Mutar pessoa localmente'}
              aria-label={isMutedByMe ? `Desmutar ${label}` : `Mutar ${label}`}
              className={`flex h-6 w-6 items-center justify-center rounded-[3px] border ${
                isMutedByMe
                  ? 'border-[#FB7185] bg-[#3D1F35] text-[#FECDD3]'
                  : 'border-[#493A78] bg-[#241C40] text-[#DDD1FF] hover:border-[#C8B6FF]'
              }`}
            >
              {isMutedByMe ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Bottom Name / Status Pill */}
      <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-6 flex items-center gap-1.5">
        <div className="flex max-w-full items-center gap-1.5 rounded-[3px] border border-[#493A78]/80 bg-[#141022]/90 px-2 py-0.5 text-[11px]">
          <span className="truncate font-semibold text-[#F7F3FF]">{label}</span>
          {statusBadge}
        </div>
      </div>

      {/* Bottom-Right Corner Resize Handle (Mouse + Tablet Touch) */}
      <div
        data-resize-handle="true"
        onPointerDown={startResize}
        style={{ touchAction: 'none' }}
        title="Arraste para redimensionar"
        className="absolute bottom-0 right-0 z-20 flex h-5 w-5 cursor-nwse-resize items-end justify-end p-0.5"
      >
        <span className="h-2.5 w-2.5 border-b-2 border-r-2 border-[#C8B6FF]" />
      </div>
    </div>
  );
};
