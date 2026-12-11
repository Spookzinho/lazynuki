import { useEffect, useState, type FC } from 'react';

interface PixelCampfireProps {
  size?: number;
  className?: string;
  showGroundGlow?: boolean;
}

interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

/**
 * 6 hand-crafted 32x32 pixel-art frames of a flickering twilight campfire:
 * warm orange/peach core, magenta-plum upper tips, rising embers, and curling purple smoke.
 */
const FLAME_AND_SMOKE_FRAMES: PixelRect[][] = [
  // Frame 0
  [
    // Smoke wisps
    { x: 15, y: 4, w: 2, h: 2, fill: '#3B3054' },
    { x: 14, y: 7, w: 3, h: 2, fill: '#473663' },
    { x: 13, y: 10, w: 4, h: 2, fill: '#573A69' },
    { x: 16, y: 9, w: 2, h: 2, fill: '#473663' },
    // Embers
    { x: 11, y: 9, w: 1, h: 1, fill: '#FB7185' },
    { x: 21, y: 12, w: 1, h: 1, fill: '#FDBA74' },
    // Outer magenta-plum flame tips
    { x: 15, y: 12, w: 2, h: 2, fill: '#B84B77' },
    { x: 12, y: 14, w: 7, h: 3, fill: '#C85273' },
    { x: 10, y: 16, w: 11, h: 4, fill: '#E06469' },
    // Mid warm orange flame
    { x: 14, y: 15, w: 4, h: 3, fill: '#F97316' },
    { x: 11, y: 17, w: 9, h: 5, fill: '#FB923C' },
    // Inner bright peach/cream core
    { x: 13, y: 19, w: 6, h: 4, fill: '#FDBA74' },
    { x: 14, y: 20, w: 4, h: 3, fill: '#FEF3C7' },
  ],
  // Frame 1
  [
    // Smoke rising slightly left
    { x: 14, y: 3, w: 2, h: 2, fill: '#3B3054' },
    { x: 15, y: 6, w: 3, h: 2, fill: '#473663' },
    { x: 14, y: 9, w: 4, h: 3, fill: '#573A69' },
    { x: 18, y: 8, w: 2, h: 2, fill: '#473663' },
    // Embers
    { x: 12, y: 7, w: 1, h: 1, fill: '#FDBA74' },
    { x: 20, y: 10, w: 1, h: 1, fill: '#FB7185' },
    // Outer flame swaying right
    { x: 16, y: 11, w: 2, h: 3, fill: '#B84B77' },
    { x: 13, y: 14, w: 7, h: 3, fill: '#C85273' },
    { x: 11, y: 16, w: 10, h: 4, fill: '#E06469' },
    // Mid orange
    { x: 15, y: 14, w: 4, h: 4, fill: '#F97316' },
    { x: 12, y: 17, w: 8, h: 5, fill: '#FB923C' },
    // Core
    { x: 13, y: 18, w: 6, h: 5, fill: '#FDBA74' },
    { x: 15, y: 20, w: 3, h: 3, fill: '#FEF3C7' },
  ],
  // Frame 2
  [
    // Smoke drifting
    { x: 16, y: 2, w: 2, h: 1, fill: '#3B3054' },
    { x: 15, y: 5, w: 3, h: 2, fill: '#473663' },
    { x: 13, y: 8, w: 5, h: 3, fill: '#573A69' },
    { x: 12, y: 11, w: 2, h: 2, fill: '#473663' },
    // Embers
    { x: 10, y: 12, w: 1, h: 1, fill: '#FDBA74' },
    { x: 19, y: 7, w: 1, h: 1, fill: '#FB7185' },
    // Outer flame tall center
    { x: 14, y: 11, w: 3, h: 3, fill: '#B84B77' },
    { x: 12, y: 13, w: 8, h: 4, fill: '#C85273' },
    { x: 10, y: 16, w: 12, h: 4, fill: '#E06469' },
    // Mid orange
    { x: 13, y: 15, w: 6, h: 3, fill: '#F97316' },
    { x: 11, y: 17, w: 10, h: 5, fill: '#FB923C' },
    // Core
    { x: 13, y: 19, w: 6, h: 4, fill: '#FDBA74' },
    { x: 14, y: 19, w: 4, h: 4, fill: '#FEF3C7' },
  ],
  // Frame 3
  [
    // Smoke puff
    { x: 13, y: 4, w: 2, h: 2, fill: '#3B3054' },
    { x: 14, y: 7, w: 4, h: 2, fill: '#473663' },
    { x: 15, y: 10, w: 4, h: 2, fill: '#573A69' },
    // Embers
    { x: 22, y: 13, w: 1, h: 1, fill: '#FB7185' },
    { x: 11, y: 10, w: 1, h: 1, fill: '#FEF3C7' },
    // Outer flame swaying left
    { x: 13, y: 12, w: 2, h: 2, fill: '#B84B77' },
    { x: 11, y: 14, w: 8, h: 3, fill: '#C85273' },
    { x: 10, y: 17, w: 11, h: 3, fill: '#E06469' },
    // Mid orange
    { x: 12, y: 15, w: 5, h: 3, fill: '#F97316' },
    { x: 11, y: 17, w: 9, h: 5, fill: '#FB923C' },
    // Core
    { x: 13, y: 19, w: 5, h: 4, fill: '#FDBA74' },
    { x: 14, y: 20, w: 3, h: 3, fill: '#FEF3C7' },
  ],
  // Frame 4
  [
    // Smoke puff curling right
    { x: 17, y: 3, w: 2, h: 2, fill: '#3B3054' },
    { x: 16, y: 6, w: 3, h: 2, fill: '#473663' },
    { x: 14, y: 9, w: 4, h: 2, fill: '#573A69' },
    { x: 17, y: 10, w: 2, h: 2, fill: '#473663' },
    // Embers
    { x: 14, y: 6, w: 1, h: 1, fill: '#FB7185' },
    { x: 21, y: 9, w: 1, h: 1, fill: '#FDBA74' },
    // Outer flame twin peaks
    { x: 12, y: 13, w: 2, h: 2, fill: '#B84B77' },
    { x: 17, y: 12, w: 2, h: 2, fill: '#B84B77' },
    { x: 11, y: 14, w: 9, h: 3, fill: '#C85273' },
    { x: 10, y: 16, w: 11, h: 4, fill: '#E06469' },
    // Mid orange
    { x: 13, y: 15, w: 6, h: 3, fill: '#F97316' },
    { x: 12, y: 17, w: 8, h: 5, fill: '#FB923C' },
    // Core
    { x: 13, y: 19, w: 6, h: 4, fill: '#FDBA74' },
    { x: 14, y: 20, w: 4, h: 3, fill: '#FEF3C7' },
  ],
  // Frame 5
  [
    // Smoke dissipating high
    { x: 15, y: 2, w: 2, h: 2, fill: '#3B3054' },
    { x: 13, y: 6, w: 3, h: 2, fill: '#473663' },
    { x: 15, y: 9, w: 4, h: 3, fill: '#573A69' },
    // Embers
    { x: 10, y: 8, w: 1, h: 1, fill: '#FDBA74' },
    { x: 20, y: 11, w: 1, h: 1, fill: '#FEF3C7' },
    // Outer flame compact burst
    { x: 15, y: 12, w: 3, h: 2, fill: '#B84B77' },
    { x: 12, y: 14, w: 8, h: 3, fill: '#C85273' },
    { x: 11, y: 16, w: 10, h: 4, fill: '#E06469' },
    // Mid orange
    { x: 14, y: 15, w: 5, h: 3, fill: '#F97316' },
    { x: 12, y: 17, w: 9, h: 5, fill: '#FB923C' },
    // Core
    { x: 13, y: 18, w: 6, h: 5, fill: '#FDBA74' },
    { x: 14, y: 20, w: 4, h: 3, fill: '#FEF3C7' },
  ],
];

export const PixelCampfire: FC<PixelCampfireProps> = ({
  size = 96,
  className = '',
  showGroundGlow = true,
}) => {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % FLAME_AND_SMOKE_FRAMES.length);
    }, 150);

    return () => window.clearInterval(timer);
  }, []);

  const dynamicPixels = FLAME_AND_SMOKE_FRAMES[frame] ?? FLAME_AND_SMOKE_FRAMES[0]!;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      aria-hidden="true"
    >
      {showGroundGlow && (
        <div
          className="animate-campfire-glow pointer-events-none absolute inset-x-1 bottom-0 h-1/2 rounded-full blur-xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 146, 60, 0.45) 0%, rgba(251, 113, 133, 0.2) 55%, transparent 78%)',
          }}
        />
      )}

      <svg
        viewBox="4 2 24 27"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="relative z-10 h-full w-full"
      >
        {/* Subtle dark ground & mossy stones under logs */}
        <rect x="6" y="25" width="20" height="3" fill="#1C182D" opacity="0.85" />
        <rect x="8" y="24" width="16" height="4" fill="#231D38" opacity="0.85" />
        <rect x="7" y="26" width="3" height="1" fill="#2E3B46" />
        <rect x="21" y="26" width="4" height="1" fill="#2E3B46" />
        <rect x="11" y="27" width="3" height="1" fill="#374151" />
        <rect x="17" y="27" width="4" height="1" fill="#374151" />

        {/* Crossed campfire logs */}
        {/* Back dark logs */}
        <rect x="8" y="23" width="16" height="2" fill="#4A2525" />
        <rect x="9" y="22" width="14" height="2" fill="#632E2A" />
        {/* Front left-to-right log */}
        <rect x="7" y="24" width="10" height="2" fill="#592826" />
        <rect x="8" y="23" width="9" height="2" fill="#7C382B" />
        <rect x="9" y="23" width="6" height="1" fill="#A04B34" />
        {/* Front right-to-left log */}
        <rect x="15" y="24" width="10" height="2" fill="#4A2224" />
        <rect x="16" y="23" width="8" height="2" fill="#703128" />
        <rect x="17" y="23" width="5" height="1" fill="#9A4832" />
        {/* Glowing ember crevices between logs */}
        <rect x="12" y="23" width="8" height="2" fill="#EA580C" />
        <rect x="13" y="23" width="6" height="1" fill="#FDBA74" />
        <rect x="14" y="24" width="4" height="1" fill="#FEF3C7" />

        {/* Animated pixel flames, rising embers, and curling smoke */}
        {dynamicPixels.map((p, idx) => (
          <rect key={idx} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill} />
        ))}
      </svg>
    </div>
  );
};
