import type { FC, ReactElement } from 'react';
import type { PixelAvatarId, UserProfile } from '@lazynuki/shared';

interface PixelAvatarProps {
  profile: Pick<UserProfile, 'avatarType' | 'avatarPreset' | 'avatarDataUrl' | 'nickname' | 'accentColor'>;
  size?: number;
  speaking?: boolean;
  className?: string;
}

/**
 * High-clarity mascot portraits (smooth downscaling, zero grainy nearest-neighbor crunch)
 * + 6 upgraded 16x16 crisp SVG pixel-art characters.
 */
function renderSvgAvatar(id: PixelAvatarId): ReactElement {
  if (id === 'nuki-wizard') {
    return (
      <img
        src="/mascot/icon.png"
        alt="Guaxinim Mago"
        draggable={false}
        className="h-full w-full object-cover"
      />
    );
  }
  if (id === 'nuki-headphones') {
    return (
      <img
        src="/mascot/in-call.png"
        alt="Guaxinim em Call"
        draggable={false}
        className="h-full w-full object-contain bg-[#1E1A2E] p-0.5"
      />
    );
  }

  switch (id) {
    case 'lilac-cat':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#211B36" />
          {/* Ears */}
          <rect x="3" y="2" width="2" height="3" fill="#9D7FF5" />
          <rect x="11" y="2" width="2" height="3" fill="#9D7FF5" />
          <rect x="4" y="3" width="1" height="2" fill="#F9A8D4" />
          <rect x="11" y="3" width="1" height="2" fill="#F9A8D4" />
          {/* Head */}
          <rect x="3" y="5" width="10" height="8" fill="#C4B5FD" />
          <rect x="2" y="6" width="12" height="6" fill="#C4B5FD" />
          <rect x="4" y="13" width="8" height="1" fill="#A78BFA" />
          {/* Forehead stripes */}
          <rect x="7" y="5" width="2" height="2" fill="#8B5CF6" />
          {/* Sleepy eyes */}
          <rect x="4" y="8" width="2" height="2" fill="#181326" />
          <rect x="10" y="8" width="2" height="2" fill="#181326" />
          <rect x="4" y="8" width="1" height="1" fill="#F4F1FA" />
          <rect x="10" y="8" width="1" height="1" fill="#F4F1FA" />
          {/* Blush & nose */}
          <rect x="3" y="10" width="2" height="1" fill="#F9A8D4" />
          <rect x="11" y="10" width="2" height="1" fill="#F9A8D4" />
          <rect x="7" y="10" width="2" height="1" fill="#181326" />
          <rect x="6" y="11" width="4" height="1" fill="#EDE9FE" />
        </svg>
      );
    case 'star-owl':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#19162E" />
          {/* Ear tufts */}
          <rect x="3" y="2" width="2" height="2" fill="#6366F1" />
          <rect x="11" y="2" width="2" height="2" fill="#6366F1" />
          {/* Body */}
          <rect x="3" y="4" width="10" height="9" fill="#5B5FC7" />
          <rect x="2" y="5" width="12" height="7" fill="#5B5FC7" />
          {/* Belly */}
          <rect x="5" y="10" width="6" height="3" fill="#C4B5FD" />
          <rect x="6" y="11" width="1" height="1" fill="#818CF8" />
          <rect x="9" y="11" width="1" height="1" fill="#818CF8" />
          {/* Big cozy eyes */}
          <rect x="4" y="5" width="3" height="3" fill="#FEF3C7" />
          <rect x="9" y="5" width="3" height="3" fill="#FEF3C7" />
          <rect x="5" y="6" width="2" height="2" fill="#181326" />
          <rect x="10" y="6" width="2" height="2" fill="#181326" />
          <rect x="5" y="6" width="1" height="1" fill="#FFFFFF" />
          <rect x="10" y="6" width="1" height="1" fill="#FFFFFF" />
          {/* Beak & feet */}
          <rect x="7" y="8" width="2" height="2" fill="#FDE68A" />
          <rect x="5" y="13" width="2" height="1" fill="#FDE68A" />
          <rect x="9" y="13" width="2" height="1" fill="#FDE68A" />
        </svg>
      );
    case 'sleepy-ghost':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#1A162C" />
          {/* Tiny stars */}
          <rect x="2" y="2" width="1" height="1" fill="#FDE68A" />
          <rect x="13" y="3" width="1" height="1" fill="#C4B5FD" />
          {/* Ghost silhouette */}
          <rect x="5" y="3" width="6" height="1" fill="#F4F1FA" />
          <rect x="4" y="4" width="8" height="2" fill="#F4F1FA" />
          <rect x="3" y="6" width="10" height="6" fill="#EDE9FE" />
          <rect x="3" y="12" width="2" height="2" fill="#DDD6FE" />
          <rect x="7" y="12" width="2" height="2" fill="#DDD6FE" />
          <rect x="11" y="12" width="2" height="2" fill="#DDD6FE" />
          {/* Sleepy face */}
          <rect x="5" y="7" width="2" height="1" fill="#1A1726" />
          <rect x="9" y="7" width="2" height="1" fill="#1A1726" />
          <rect x="4" y="8" width="2" height="1" fill="#F9A8D4" />
          <rect x="10" y="8" width="2" height="1" fill="#F9A8D4" />
          <rect x="7" y="9" width="2" height="1" fill="#A78BFA" />
        </svg>
      );
    case 'pixel-fox':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#23192F" />
          {/* Ears */}
          <rect x="3" y="2" width="2" height="3" fill="#FB923C" />
          <rect x="11" y="2" width="2" height="3" fill="#FB923C" />
          <rect x="3" y="2" width="1" height="1" fill="#431407" />
          <rect x="12" y="2" width="1" height="1" fill="#431407" />
          {/* Head */}
          <rect x="3" y="5" width="10" height="7" fill="#FB923C" />
          <rect x="2" y="7" width="12" height="4" fill="#FDBA74" />
          {/* Cream cheeks */}
          <rect x="3" y="9" width="10" height="4" fill="#FFF7ED" />
          <rect x="5" y="13" width="6" height="1" fill="#FED7AA" />
          {/* Eyes & nose */}
          <rect x="4" y="7" width="2" height="2" fill="#1A1726" />
          <rect x="10" y="7" width="2" height="2" fill="#1A1726" />
          <rect x="4" y="7" width="1" height="1" fill="#FFFFFF" />
          <rect x="10" y="7" width="1" height="1" fill="#FFFFFF" />
          <rect x="7" y="10" width="2" height="1" fill="#1A1726" />
        </svg>
      );
    case 'cozy-frog':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#191D2F" />
          {/* Eye bumps */}
          <rect x="3" y="3" width="3" height="3" fill="#86EFAC" />
          <rect x="10" y="3" width="3" height="3" fill="#86EFAC" />
          <rect x="4" y="4" width="2" height="2" fill="#13111C" />
          <rect x="10" y="4" width="2" height="2" fill="#13111C" />
          <rect x="4" y="4" width="1" height="1" fill="#FFFFFF" />
          <rect x="10" y="4" width="1" height="1" fill="#FFFFFF" />
          {/* Face */}
          <rect x="2" y="6" width="12" height="7" fill="#6EE7B7" />
          <rect x="4" y="9" width="8" height="4" fill="#D1FAE5" />
          {/* Blush & smile */}
          <rect x="3" y="8" width="2" height="1" fill="#F9A8D4" />
          <rect x="11" y="8" width="2" height="1" fill="#F9A8D4" />
          <rect x="6" y="8" width="4" height="1" fill="#13111C" />
        </svg>
      );
    case 'crt-buddy':
    default:
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          <rect width="16" height="16" fill="#181526" />
          {/* Monitor casing */}
          <rect x="2" y="3" width="12" height="9" fill="#C4B5FD" />
          <rect x="2" y="11" width="12" height="1" fill="#8B7BB5" />
          {/* Screen */}
          <rect x="3" y="4" width="10" height="6" fill="#1B172C" />
          {/* Happy pixel face */}
          <rect x="5" y="6" width="2" height="1" fill="#FDE68A" />
          <rect x="9" y="6" width="2" height="1" fill="#FDE68A" />
          <rect x="7" y="8" width="2" height="1" fill="#C4B5FD" />
          {/* Power LED & stand */}
          <rect x="11" y="11" width="2" height="1" fill="#FB7185" />
          <rect x="6" y="12" width="4" height="1" fill="#7C6AA6" />
          <rect x="5" y="13" width="6" height="1" fill="#A78BFA" />
        </svg>
      );
  }
}

export const PixelAvatar: FC<PixelAvatarProps> = ({
  profile,
  size = 44,
  speaking = false,
  className = '',
}) => {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderColor: speaking ? '#FDE68A' : profile.accentColor,
        boxShadow: speaking ? '0 0 0 2px rgba(253, 230, 138, 0.45)' : undefined,
      }}
      className={`relative shrink-0 overflow-hidden rounded-[4px] border-2 bg-[#1C1630] transition-shadow duration-150 ${className}`}
      title={profile.nickname}
    >
      {profile.avatarType === 'custom' && profile.avatarDataUrl ? (
        <img
          src={profile.avatarDataUrl}
          alt={profile.nickname}
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : (
        renderSvgAvatar(profile.avatarPreset)
      )}
    </div>
  );
};

export const AVATAR_LABELS: Record<PixelAvatarId, string> = {
  'nuki-wizard': 'Nuki Mago',
  'nuki-headphones': 'Nuki Call',
  'lilac-cat': 'Gatinho Lilás',
  'star-owl': 'Corujinha',
  'sleepy-ghost': 'Fantasminha',
  'pixel-fox': 'Raposinha',
  'cozy-frog': 'Sapinho',
  'crt-buddy': 'Monitor CRT',
};

/**
 * Compresses an uploaded/pasted image file into a lightweight WebP/JPEG data URL
 * so avatars and pasted screenshots stay snappy over Socket.IO.
 */
export async function compressImageFile(
  file: File,
  options: { maxDim: number; quality?: number },
): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, options.maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas unavailable');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const quality = options.quality ?? 0.82;
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', quality);
}
