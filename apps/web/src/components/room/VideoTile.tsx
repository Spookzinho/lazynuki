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
    const el = internalRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    void el.play().catch(() => {});
  }, [stream]);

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
