export type ChimeKind = 'join' | 'leave' | 'mute' | 'unmute' | 'live' | 'message';

interface RemoteAudioChannel {
  key: string;
  source: MediaStreamAudioSourceNode;
  gainNode: GainNode;
  hiddenAudioEl: HTMLAudioElement;
}

/**
 * Manages:
 * 1) Independent per-peer voice & screen audio GainNodes (0% - 200% volume boost)
 * 2) Local microphone Voice Activity Detection (VAD) for speaking rings
 * 3) Synthesized cozy 8-bit retro chimes (zero external audio files)
 */
export class AudioMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly channels = new Map<string, RemoteAudioChannel>();
  private readonly volumes = new Map<string, number>();
  private readonly mutedKeys = new Set<string>();
  private masterVolume = 1;
  private deafened = false;
  private sfxEnabled = true;
  private unlockListenersBound = false;

  // VAD state
  private vadSource: MediaStreamAudioSourceNode | null = null;
  private vadAnalyser: AnalyserNode | null = null;
  private vadTimer: number | null = null;
  private lastSpeaking = false;
  private quietFrames = 0;

  /**
   * Unlocks Web AudioContext on the first touch/click gesture — essential for iPadOS / Android tablets.
   */
  bindTabletAudioUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    const unlock = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      for (const ch of this.channels.values()) {
        if (ch.hiddenAudioEl.paused) {
          void ch.hiddenAudioEl.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.deafened ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private effectiveChannelGain(key: string): number {
    if (this.deafened || this.mutedKeys.has(key)) return 0;
    return this.volumes.get(key) ?? 1;
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  setMasterVolume(volume0To2: number): void {
    const clamped = Math.max(0, Math.min(2, volume0To2));
    this.masterVolume = clamped;
    if (this.masterGain && this.ctx) {
      const target = this.deafened ? 0 : clamped;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(deafened ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    }
    for (const [key, ch] of this.channels.entries()) {
      ch.gainNode.gain.setTargetAtTime(this.effectiveChannelGain(key), ch.gainNode.context.currentTime, 0.02);
    }
  }

  setChannelMuted(key: string, muted: boolean): void {
    if (muted) {
      this.mutedKeys.add(key);
    } else {
      this.mutedKeys.delete(key);
    }
    const ch = this.channels.get(key);
    if (ch) {
      ch.gainNode.gain.setTargetAtTime(this.effectiveChannelGain(key), ch.gainNode.context.currentTime, 0.02);
    }
  }

  setVolume(key: string, volume0To2: number): void {
    const clamped = Math.max(0, Math.min(2, volume0To2));
    this.volumes.set(key, clamped);
    if (clamped > 0 && this.mutedKeys.has(key)) {
      this.mutedKeys.delete(key);
    }
    const ch = this.channels.get(key);
    if (ch) {
      ch.gainNode.gain.setTargetAtTime(this.effectiveChannelGain(key), ch.gainNode.context.currentTime, 0.02);
    }
  }

  getVolume(key: string): number {
    return this.volumes.get(key) ?? 1;
  }

  attachRemoteStream(key: string, stream: MediaStream): void {
    this.detachRemoteStream(key);
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const audioOnly = new MediaStream(audioTracks);

    // Chromium requires a muted <audio> element attached to remote WebRTC streams
    // so MediaStreamAudioSourceNode actively pulls frames.
    const hiddenAudioEl = document.createElement('audio');
    hiddenAudioEl.srcObject = audioOnly;
    hiddenAudioEl.muted = true;
    hiddenAudioEl.autoplay = true;
    void hiddenAudioEl.play().catch(() => {});

    const source = ctx.createMediaStreamSource(audioOnly);
    const gainNode = ctx.createGain();
    gainNode.gain.value = this.effectiveChannelGain(key);

    source.connect(gainNode);
    gainNode.connect(this.masterGain ?? ctx.destination);

    this.channels.set(key, { key, source, gainNode, hiddenAudioEl });
  }

  detachRemoteStream(key: string): void {
    const existing = this.channels.get(key);
    if (!existing) return;
    this.channels.delete(key);
    try {
      existing.source.disconnect();
      existing.gainNode.disconnect();
      existing.hiddenAudioEl.pause();
      existing.hiddenAudioEl.srcObject = null;
    } catch {
      // Ignore cleanup errors
    }
  }

  startLocalVad(track: MediaStreamTrack | null, onSpeakingChange: (speaking: boolean) => void): void {
    this.stopLocalVad();
    if (!track) {
      onSpeakingChange(false);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const stream = new MediaStream([track]);
    this.vadSource = ctx.createMediaStreamSource(stream);
    this.vadAnalyser = ctx.createAnalyser();
    this.vadAnalyser.fftSize = 512;
    this.vadAnalyser.smoothingTimeConstant = 0.6;
    this.vadSource.connect(this.vadAnalyser);

    const buffer = new Uint8Array(this.vadAnalyser.fftSize);
    this.lastSpeaking = false;
    this.quietFrames = 0;

    this.vadTimer = window.setInterval(() => {
      if (!this.vadAnalyser || track.readyState !== 'live' || !track.enabled) {
        if (this.lastSpeaking) {
          this.lastSpeaking = false;
          onSpeakingChange(false);
        }
        return;
      }

      this.vadAnalyser.getByteTimeDomainData(buffer);
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i++) {
        const normalized = ((buffer[i] ?? 128) - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / buffer.length);

      if (rms > 0.022) {
        this.quietFrames = 0;
        if (!this.lastSpeaking) {
          this.lastSpeaking = true;
          onSpeakingChange(true);
        }
      } else {
        this.quietFrames++;
        if (this.lastSpeaking && this.quietFrames > 4) {
          this.lastSpeaking = false;
          onSpeakingChange(false);
        }
      }
    }, 80);
  }

  stopLocalVad(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.vadSource) {
      try {
        this.vadSource.disconnect();
      } catch {
        // Ignore
      }
      this.vadSource = null;
    }
    this.vadAnalyser = null;
    this.lastSpeaking = false;
  }

  playChime(kind: ChimeKind): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sequences: Record<ChimeKind, Array<{ freq: number; dur: number; delay: number }>> = {
      join: [
        { freq: 523.25, dur: 0.09, delay: 0 },
        { freq: 659.25, dur: 0.11, delay: 0.08 },
        { freq: 783.99, dur: 0.14, delay: 0.16 },
      ],
      leave: [
        { freq: 587.33, dur: 0.09, delay: 0 },
        { freq: 440.0, dur: 0.14, delay: 0.09 },
      ],
      mute: [{ freq: 349.23, dur: 0.07, delay: 0 }],
      unmute: [{ freq: 587.33, dur: 0.07, delay: 0 }],
      live: [
        { freq: 523.25, dur: 0.08, delay: 0 },
        { freq: 783.99, dur: 0.08, delay: 0.07 },
        { freq: 1046.5, dur: 0.16, delay: 0.14 },
      ],
      message: [{ freq: 698.46, dur: 0.055, delay: 0 }],
    };

    const notes = sequences[kind];
    const now = ctx.currentTime;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.delay);
      gain.gain.setValueAtTime(0.0001, now + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.06, now + note.delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.dur + 0.01);
    }
  }

  destroy(): void {
    this.stopLocalVad();
    for (const key of [...this.channels.keys()]) {
      this.detachRemoteStream(key);
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
