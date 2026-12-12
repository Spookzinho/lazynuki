import { create } from 'zustand';
import {
  ACCENT_COLORS,
  type PixelAvatarId,
  type PreferredCodec,
  type ScreenQualityId,
  type UserProfile,
} from '@lazynuki/shared';

const STORAGE_KEY = 'lazynuki.profile.v1';

export type StageLayoutMode = 'floating' | 'split' | 'strip' | 'hidden';
export type StripSize = 'sm' | 'md' | 'lg';

export interface FloatingTileRect {
  xPct: number;
  yPct: number;
  width: number;
}

export interface AudioVideoPrefs {
  micDeviceId: string;
  camDeviceId: string;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  pushToTalk: boolean;
  sfxEnabled: boolean;
  defaultScreenPreset: ScreenQualityId;
  preferredCodec: PreferredCodec;
  includeSystemAudio: boolean;
  restrictOwnAudio: boolean;
  antiEchoDucking: boolean;
  stageLayout: StageLayoutMode;
  stripSize: StripSize;
  splitRatio: number;
  onlyVideoParticipants: boolean;
  floatingTilePos: FloatingTileRect;
}

interface PersistedState {
  profile: UserProfile;
  prefs: AudioVideoPrefs;
}

interface ProfileStore extends PersistedState {
  updateProfile: (patch: Partial<UserProfile>) => void;
  updatePrefs: (patch: Partial<AudioVideoPrefs>) => void;
}

function createDefaultUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `nuki-${Math.random().toString(36).slice(2, 10)}`;
}

const DEFAULT_PREFS: AudioVideoPrefs = {
  micDeviceId: 'default',
  camDeviceId: 'default',
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  pushToTalk: false,
  sfxEnabled: true,
  defaultScreenPreset: '1080p60',
  preferredCodec: 'auto',
  includeSystemAudio: true,
  restrictOwnAudio: true,
  antiEchoDucking: true,
  stageLayout: 'floating',
  stripSize: 'md',
  splitRatio: 0.68,
  onlyVideoParticipants: false,
  floatingTilePos: { xPct: 0.72, yPct: 0.62, width: 260 },
};

function loadInitial(): PersistedState {
  const fallback: PersistedState = {
    profile: {
      userId: createDefaultUserId(),
      nickname: '',
      avatarType: 'preset',
      avatarPreset: 'nuki-wizard' as PixelAvatarId,
      accentColor: ACCENT_COLORS[0],
      statusText: 'tomando um cafézinho',
    },
    prefs: { ...DEFAULT_PREFS },
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      profile: {
        ...fallback.profile,
        ...parsed.profile,
        userId: parsed.profile?.userId || fallback.profile.userId,
      },
      prefs: {
        ...DEFAULT_PREFS,
        ...parsed.prefs,
      },
    };
  } catch {
    return fallback;
  }
}

function persist(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

const initial = loadInitial();

export const useProfileStore = create<ProfileStore>((set, get) => ({
  profile: initial.profile,
  prefs: initial.prefs,
  updateProfile: (patch) => {
    const nextProfile = { ...get().profile, ...patch };
    set({ profile: nextProfile });
    persist({ profile: nextProfile, prefs: get().prefs });
  },
  updatePrefs: (patch) => {
    const nextPrefs = { ...get().prefs, ...patch };
    set({ prefs: nextPrefs });
    persist({ profile: get().profile, prefs: nextPrefs });
  },
}));
