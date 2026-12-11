import type { CSSProperties, FC } from 'react';

interface FireflySpec {
  left: string;
  top: string;
  size: number;
  core: string;
  glow: string;
  duration: string;
  delay: string;
}

const FIREFLIES: FireflySpec[] = [
  { left: '6%', top: '58%', size: 6, core: '#FEF9C3', glow: '#FDE047', duration: '5.8s', delay: '0s' },
  { left: '12%', top: '34%', size: 5, core: '#F5D0FE', glow: '#D946EF', duration: '7.2s', delay: '0.8s' },
  { left: '17%', top: '72%', size: 6, core: '#CFFAFE', glow: '#67E8F9', duration: '6.4s', delay: '1.9s' },
  { left: '22%', top: '46%', size: 5, core: '#EDE9FE', glow: '#A78BFA', duration: '8.1s', delay: '0.4s' },
  { left: '9%', top: '22%', size: 4, core: '#FEF08A', glow: '#FACC15', duration: '7.5s', delay: '2.7s' },
  { left: '28%', top: '65%', size: 5, core: '#FCE7F3', glow: '#F472B6', duration: '6.1s', delay: '1.3s' },
  { left: '33%', top: '26%', size: 4, core: '#CFFAFE', glow: '#38BDF8', duration: '7.8s', delay: '3.1s' },
  { left: '15%', top: '84%', size: 5, core: '#FEF08A', glow: '#FBBF24', duration: '6.9s', delay: '2.1s' },
  { left: '40%', top: '82%', size: 5, core: '#EDE9FE', glow: '#C084FC', duration: '6.3s', delay: '0.6s' },
  { left: '61%', top: '85%', size: 6, core: '#FEF9C3', glow: '#FDE047', duration: '5.9s', delay: '1.4s' },
  { left: '68%', top: '62%', size: 6, core: '#CFFAFE', glow: '#67E8F9', duration: '7.0s', delay: '0.5s' },
  { left: '74%', top: '41%', size: 5, core: '#F5D0FE', glow: '#C084FC', duration: '6.6s', delay: '2.2s' },
  { left: '79%', top: '74%', size: 6, core: '#FEF08A', glow: '#FACC15', duration: '6.2s', delay: '1.1s' },
  { left: '84%', top: '29%', size: 5, core: '#EDE9FE', glow: '#A78BFA', duration: '7.9s', delay: '2.8s' },
  { left: '88%', top: '56%', size: 6, core: '#FCE7F3', glow: '#F472B6', duration: '6.8s', delay: '0.2s' },
  { left: '93%', top: '70%', size: 5, core: '#CFFAFE', glow: '#38BDF8', duration: '7.3s', delay: '1.7s' },
  { left: '71%', top: '22%', size: 4, core: '#FEF08A', glow: '#FDE047', duration: '8.4s', delay: '3.4s' },
  { left: '91%', top: '38%', size: 5, core: '#EDE9FE', glow: '#C084FC', duration: '6.0s', delay: '0.9s' },
];

export const PixelFireflies: FC = () => {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
      {FIREFLIES.map((ff, idx) => (
        <span
          key={idx}
          className="animate-firefly absolute block rounded-[1px]"
          style={
            {
              left: ff.left,
              top: ff.top,
              width: ff.size,
              height: ff.size,
              backgroundColor: ff.core,
              boxShadow: `0 0 ${ff.size * 2}px ${ff.core}, 0 0 ${ff.size * 4.5}px ${ff.glow}, 0 0 ${ff.size * 7}px ${ff.glow}`,
              '--ff-dur': ff.duration,
              '--ff-delay': ff.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
};
