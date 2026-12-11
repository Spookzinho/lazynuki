import { create } from 'zustand';
import type { ChatMessage, MediaState, RoomSnapshot } from '@lazynuki/shared';
import type { PeerTelemetry, StreamKind } from '../media/MediaTransportAdapter';

export interface RemoteStreams {
  camera?: MediaStream;
  screen?: MediaStream;
}

export type ActiveRoomView =
  | { kind: 'voice' }
  | { kind: 'text'; channelId: string };

interface RoomStore {
  socketId: string | null;
  connected: boolean;
  hasTurn: boolean;
  room: RoomSnapshot | null;
  activeView: ActiveRoomView;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteStreams: Record<string, RemoteStreams>;
  telemetry: Record<string, PeerTelemetry>;
  volumes: Record<string, number>;
  mutedAudioKeys: Record<string, boolean>;
  masterVolume: number;
  unreadByChannel: Record<string, number>;
  chatOpen: boolean;
  theaterMode: boolean;
  screenMinimized: boolean;
  statsOpen: boolean;
  mixerOpen: boolean;
  audioBlocked: boolean;
  focusedScreenSocketId: string | null;
  toast: string | null;

  setConnection: (connected: boolean, socketId: string | null) => void;
  setHasTurn: (hasTurn: boolean) => void;
  setRoom: (room: RoomSnapshot | null) => void;
  openTextChannel: (channelId: string) => void;
  openVoiceView: () => void;
  clearChannelUnread: (channelId: string) => void;
  updateParticipantMedia: (socketId: string, media: MediaState) => void;
  appendMessage: (message: ChatMessage) => void;
  updateMessageReactions: (messageId: string, reactions: Record<string, string[]>) => void;
  setLocalCameraStream: (stream: MediaStream | null) => void;
  setLocalScreenStream: (stream: MediaStream | null) => void;
  setRemoteStream: (socketId: string, kind: StreamKind, stream: MediaStream) => void;
  removeRemoteStream: (socketId: string, kind: StreamKind) => void;
  setTelemetry: (telemetry: Record<string, PeerTelemetry>) => void;
  setVolume: (key: string, value: number) => void;
  setAudioKeyMuted: (key: string, muted: boolean) => void;
  setMasterVolume: (value: number) => void;
  setChatOpen: (open: boolean) => void;
  setTheaterMode: (theater: boolean) => void;
  setScreenMinimized: (minimized: boolean) => void;
  setStatsOpen: (open: boolean) => void;
  setMixerOpen: (open: boolean) => void;
  setAudioBlocked: (blocked: boolean) => void;
  setFocusedScreenSocketId: (socketId: string | null) => void;
  showToast: (msg: string) => void;
  resetRoomState: () => void;
}

let toastTimer: number | null = null;

function getMyVoiceChannelId(room: RoomSnapshot | null, socketId: string | null): string | null {
  if (!room || !socketId) return null;
  return room.participants.find((p) => p.socketId === socketId)?.channelId ?? null;
}

export const useRoomStore = create<RoomStore>((set, get) => ({
  socketId: null,
  connected: false,
  hasTurn: false,
  room: null,
  activeView: { kind: 'voice' },
  localCameraStream: null,
  localScreenStream: null,
  remoteStreams: {},
  telemetry: {},
  volumes: {},
  mutedAudioKeys: {},
  masterVolume: 1,
  unreadByChannel: {},
  chatOpen: typeof window !== 'undefined' ? window.innerWidth >= 1280 : true,
  theaterMode: false,
  screenMinimized: false,
  statsOpen: false,
  mixerOpen: false,
  audioBlocked: false,
  focusedScreenSocketId: null,
  toast: null,

  setConnection: (connected, socketId) => set({ connected, socketId }),
  setHasTurn: (hasTurn) => set({ hasTurn }),
  setRoom: (room) => set({ room }),

  openTextChannel: (channelId) =>
    set((state) => {
      const nextUnread = { ...state.unreadByChannel };
      delete nextUnread[channelId];
      return {
        activeView: { kind: 'text', channelId },
        unreadByChannel: nextUnread,
      };
    }),

  openVoiceView: () =>
    set((state) => {
      const myVoiceId = getMyVoiceChannelId(state.room, state.socketId);
      const nextUnread = { ...state.unreadByChannel };
      if (state.chatOpen && myVoiceId) {
        delete nextUnread[myVoiceId];
      }
      return {
        activeView: { kind: 'voice' },
        unreadByChannel: nextUnread,
      };
    }),

  clearChannelUnread: (channelId) =>
    set((state) => {
      if (!state.unreadByChannel[channelId]) return state;
      const nextUnread = { ...state.unreadByChannel };
      delete nextUnread[channelId];
      return { unreadByChannel: nextUnread };
    }),

  updateParticipantMedia: (socketId, media) =>
    set((state) => {
      if (!state.room) return state;
      return {
        room: {
          ...state.room,
          participants: state.room.participants.map((p) =>
            p.socketId === socketId ? { ...p, media } : p,
          ),
        },
      };
    }),

  appendMessage: (message) =>
    set((state) => {
      if (!state.room) return state;
      const alreadyExists = state.room.messages.some((m) => m.id === message.id);
      if (alreadyExists) return state;

      const isMine = message.senderSocketId === state.socketId;
      const myVoiceId = getMyVoiceChannelId(state.room, state.socketId);

      const viewingThisText =
        state.activeView.kind === 'text' && state.activeView.channelId === message.channelId;
      const viewingThisCallChat =
        state.activeView.kind === 'voice' && state.chatOpen && myVoiceId === message.channelId;

      const nextUnread = { ...state.unreadByChannel };
      if (!isMine && !viewingThisText && !viewingThisCallChat) {
        nextUnread[message.channelId] = (nextUnread[message.channelId] ?? 0) + 1;
      }

      return {
        room: {
          ...state.room,
          messages: [...state.room.messages, message],
        },
        unreadByChannel: nextUnread,
      };
    }),

  updateMessageReactions: (messageId, reactions) =>
    set((state) => {
      if (!state.room) return state;
      return {
        room: {
          ...state.room,
          messages: state.room.messages.map((m) =>
            m.id === messageId ? { ...m, reactions } : m,
          ),
        },
      };
    }),

  setLocalCameraStream: (stream) => set({ localCameraStream: stream }),
  setLocalScreenStream: (stream) => set({ localScreenStream: stream }),

  setRemoteStream: (socketId, kind, stream) =>
    set((state) => ({
      remoteStreams: {
        ...state.remoteStreams,
        [socketId]: {
          ...state.remoteStreams[socketId],
          [kind]: stream,
        },
      },
      focusedScreenSocketId:
        kind === 'screen' && !state.focusedScreenSocketId ? socketId : state.focusedScreenSocketId,
    })),

  removeRemoteStream: (socketId, kind) =>
    set((state) => {
      const current = state.remoteStreams[socketId];
      if (!current) return state;
      const nextPeer: RemoteStreams = { ...current };
      delete nextPeer[kind];
      const nextAll = { ...state.remoteStreams };
      if (!nextPeer.camera && !nextPeer.screen) {
        delete nextAll[socketId];
      } else {
        nextAll[socketId] = nextPeer;
      }
      return {
        remoteStreams: nextAll,
        focusedScreenSocketId:
          kind === 'screen' && state.focusedScreenSocketId === socketId
            ? null
            : state.focusedScreenSocketId,
      };
    }),

  setTelemetry: (telemetry) => set({ telemetry }),
  setVolume: (key, value) =>
    set((state) => ({
      volumes: { ...state.volumes, [key]: value },
      mutedAudioKeys: value > 0 ? { ...state.mutedAudioKeys, [key]: false } : state.mutedAudioKeys,
    })),
  setAudioKeyMuted: (key, muted) =>
    set((state) => ({
      mutedAudioKeys: { ...state.mutedAudioKeys, [key]: muted },
    })),
  setMasterVolume: (masterVolume) => set({ masterVolume }),

  setChatOpen: (open) =>
    set((state) => {
      const myVoiceId = getMyVoiceChannelId(state.room, state.socketId);
      const nextUnread = { ...state.unreadByChannel };
      if (open && myVoiceId) {
        delete nextUnread[myVoiceId];
      }
      return {
        chatOpen: open,
        unreadByChannel: nextUnread,
      };
    }),

  setTheaterMode: (theaterMode) => set({ theaterMode }),
  setScreenMinimized: (screenMinimized) =>
    set((state) => ({
      screenMinimized,
      theaterMode: screenMinimized ? false : state.theaterMode,
    })),
  setStatsOpen: (statsOpen) => set((state) => ({ statsOpen, mixerOpen: statsOpen ? false : state.mixerOpen })),
  setMixerOpen: (mixerOpen) => set((state) => ({ mixerOpen, statsOpen: mixerOpen ? false : state.statsOpen })),
  setAudioBlocked: (audioBlocked) => set({ audioBlocked }),
  setFocusedScreenSocketId: (focusedScreenSocketId) => set({ focusedScreenSocketId }),

  showToast: (msg) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = window.setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 3200);
  },

  resetRoomState: () =>
    set({
      room: null,
      activeView: { kind: 'voice' },
      localCameraStream: null,
      localScreenStream: null,
      remoteStreams: {},
      telemetry: {},
      mutedAudioKeys: {},
      unreadByChannel: {},
      theaterMode: false,
      screenMinimized: false,
      statsOpen: false,
      mixerOpen: false,
      audioBlocked: false,
      focusedScreenSocketId: null,
    }),
}));
