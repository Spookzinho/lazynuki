import { useEffect, useRef, type FC } from 'react';

interface VideoStreamProps {
  stream: MediaStream;
  muted?: boolean;
  mirrored?: boolean;
  fit?: 'contain' | 'cover';
  className?: string;
  videoRefExternal?: (el: HTMLVideoElement | null) => void;
}

export const VideoStream: FC<VideoStreamProps> = ({
  stream,
  muted = true,
  mirrored = false,
  fit = 'contain',
  className = '',
  videoRefExternal,
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = internalRef.current as (HTMLVideoElement & { playsInline?: boolean }) | null;
    if (!el) return;

    el.muted = muted;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    if (muted) {
      el.setAttribute('muted', '');
    }

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    const tryPlay = () => {
      void el.play().catch(() => {});
    };

    tryPlay();
    el.addEventListener('loadedmetadata', tryPlay);
    return () => {
      el.removeEventListener('loadedmetadata', tryPlay);
    };
  }, [stream, muted]);

  return (
    <video
      ref={(el) => {
        internalRef.current = el;
        videoRefExternal?.(el);
      }}
      autoPlay
      playsInline
      muted={muted}
      className={`${fit === 'cover' ? 'object-cover' : 'object-contain'} ${mirrored ? '-scale-x-100' : ''} ${className}`}
    />
  );
};
