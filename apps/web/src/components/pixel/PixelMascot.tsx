import type { FC } from 'react';

export type MascotState = 'idle' | 'in-call' | 'live' | 'icon';

interface PixelMascotProps {
  state?: MascotState;
  size?: number;
  className?: string;
  groundedShadow?: boolean;
  alt?: string;
}

const MASCOT_SRC: Record<MascotState, string> = {
  idle: '/mascot/idle.png',
  'in-call': '/mascot/in-call.png',
  live: '/mascot/live.png',
  icon: '/mascot/icon.png',
};

export const PixelMascot: FC<PixelMascotProps> = ({
  state = 'idle',
  size = 112,
  className = '',
  groundedShadow = false,
  alt = 'Mascote LazyNuki',
}) => {
  return (
    <img
      src={MASCOT_SRC[state]}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      style={{
        width: size,
        height: size,
        filter: groundedShadow ? 'drop-shadow(0 8px 14px rgba(10, 8, 18, 0.72))' : undefined,
      }}
      className={`select-none object-contain ${className}`}
    />
  );
};
