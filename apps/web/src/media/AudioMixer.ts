export type ChimeKind = 'join' | 'leave' | 'mute' | 'unmute' | 'live' | 'message';

interface RemoteAudioChannel {
  key: string;
  trackSignature: string;
  audioOnly: MediaStream;
  audioEl: HTMLAudioElement;
  source: MediaStreamAudioSourceNode | null;
  gainNode: GainNode | null;
  analyser: AnalyserNode | null;
}

function isSafariWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isSafariBrowser =
    /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(ua);
  return isIosDevice || isSafariBrowser;
}

/**
 * Manages:
 * 1) Independent per-peer voice & screen audio GainNodes (0% - 200% volume boost on Chromium/Firefox)
 *    plus automatic native <audio> playback fallback on iPadOS/iOS/Safari WebKit (avoiding WebKit's
 *    silent remote-MediaStreamSource quirk) and when AudioContext is awaiting gesture unlock
 * 2) Local microphone Voice Activity Detection (VAD) for speaking rings
 * 3) Synthesized cozy 8-bit retro chimes (zero external audio files)
 */
export class AudioMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sinkContainer: HTMLDivElement | null = null;
  private readonly channels = new Map<string, RemoteAudioChannel>();
  private readonly volumes = new Map<string, number>();
  private readonly mutedKeys = new Set<string>();
  private masterVolume = 1;
  private deafened = false;
  private sfxEnabled = true;
  private unlockListenersBound = false;
  private audioBlocked = false;
  private onAudioBlockedCb: ((blocked: boolean) => void) | null = null;

  // VAD state
  private vadSource: MediaStreamAudioSourceNode | null = null;
  private vadAnalyser: AnalyserNode | null = null;
  private vadTimer: number | null = null;
  private lastSpeaking = false;
  private quietFrames = 0;

  // Outgoing screen-audio sidechain anti-echo ducking state
  private screenSource: MediaStreamAudioSourceNode | null = null;
  private screenDuckGain: GainNode | null = null;
  private screenDest: MediaStreamAudioDestinationNode | null = null;
  private screenDuckTimer: number | null = null;
  private screenDuckRawTrack: MediaStreamTrack | null = null;
  private screenDuckHoldFrames = 0;

  onAudioBlockedChange(cb: (blocked: boolean) => void): void {
    this.onAudioBlockedCb = cb;
  }

  private setAudioBlocked(blocked: boolean): void {
    if (this.audioBlocked === blocked) return;
    this.audioBlocked = blocked;
    this.onAudioBlockedCb?.(blocked);
  }

  /**
   * Unlocks Web AudioContext & paused <audio> elements on touch/click/key gesture —
   * essential for iPadOS / Android tablets and link-join desktop sessions.
   */
  bindTabletAudioUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    const unlock = () => {
      void this.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  async unlockAudio(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore
      }
    }

    let anyStillBlocked = false;
    for (const ch of this.channels.values()) {
      this.applyChannelRouting(ch);
      if (ch.audioEl.paused) {
        try {
          await ch.audioEl.play();
        } catch {
          anyStillBlocked = true;
        }
      }
    }
    this.setAudioBlocked(anyStillBlocked);
  }

  private ensureSinkContainer(): HTMLDivElement | null {
    if (typeof document === 'undefined' || !document.body) return null;
    if (!this.sinkContainer || !document.body.contains(this.sinkContainer)) {
      const div = document.createElement('div');
      div.id = 'lazynuki-audio-sink';
      div.setAttribute('aria-hidden', 'true');
      div.style.cssText =
        'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
      document.body.appendChild(div);
      this.sinkContainer = div;
    }
    return this.sinkContainer;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.deafened ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.ctx.onstatechange = () => {
        for (const ch of this.channels.values()) {
          this.applyChannelRouting(ch);
        }
      };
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

  private canUseWebAudioGain(): boolean {
    return !isSafariWebKit() && this.ctx?.state === 'running';
  }

  private ensureWebAudioNodes(ch: RemoteAudioChannel): void {
    if (ch.source || isSafariWebKit()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaStreamSource(ch.audioOnly);
      const gainNode = ctx.createGain();
      gainNode.gain.value = this.effectiveChannelGain(ch.key);
      let analyser: AnalyserNode | null = null;
      if (ch.key.endsWith(':voice')) {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
      }
      source.connect(gainNode);
      gainNode.connect(this.masterGain ?? ctx.destination);
      ch.source = source;
      ch.gainNode = gainNode;
      ch.analyser = analyser;
    } catch {
      // Fall back cleanly to direct <audio> playback
    }
  }

  private applyChannelRouting(ch: RemoteAudioChannel): void {
    const channelGain = this.effectiveChannelGain(ch.key);
    const totalEffective = this.deafened ? 0 : channelGain * this.masterVolume;

    if (this.canUseWebAudioGain()) {
      this.ensureWebAudioNodes(ch);
      if (ch.gainNode && this.ctx) {
        ch.audioEl.muted = true;
        ch.gainNode.gain.setTargetAtTime(channelGain, this.ctx.currentTime, 0.02);
        return;
      }
    }

    // Direct HTMLAudioElement playback (used on Safari/iPadOS/iOS & while AudioContext is suspended)
    if (ch.gainNode && this.ctx) {
      ch.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
    }
    ch.audioEl.muted = totalEffective <= 0;
    ch.audioEl.volume = Math.max(0, Math.min(1, totalEffective));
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
    for (const ch of this.channels.values()) {
      this.applyChannelRouting(ch);
    }
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(deafened ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    }
    for (const ch of this.channels.values()) {
      this.applyChannelRouting(ch);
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
      this.applyChannelRouting(ch);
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
      this.applyChannelRouting(ch);
    }
  }

  getVolume(key: string): number {
    return this.volumes.get(key) ?? 1;
  }

  attachRemoteStream(key: string, stream: MediaStream): void {
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      this.detachRemoteStream(key);
      return;
    }

    const trackSignature = audioTracks
      .map((t) => t.id)
      .sort()
      .join('|');
    const existing = this.channels.get(key);
    if (existing && existing.trackSignature === trackSignature) {
      this.applyChannelRouting(existing);
      return;
    }

    this.detachRemoteStream(key);

    const ctx = this.ensureContext();
    const audioOnly = new MediaStream(audioTracks);
    const audioEl = document.createElement('audio') as HTMLAudioElement & { playsInline?: boolean };
    audioEl.srcObject = audioOnly;
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.setAttribute('playsinline', '');

    const sink = this.ensureSinkContainer();
    sink?.appendChild(audioEl);

    const ch: RemoteAudioChannel = {
      key,
      trackSignature,
      audioOnly,
      audioEl,
      source: null,
      gainNode: null,
      analyser: null,
    };

    if (ctx && ctx.state === 'running' && !isSafariWebKit()) {
      this.ensureWebAudioNodes(ch);
    }

    this.channels.set(key, ch);
    this.applyChannelRouting(ch);

    void audioEl.play().then(
      () => {
        if (this.channels.size > 0 && !this.hasAnyBlockedAudio()) {
          this.setAudioBlocked(false);
        }
      },
      () => {
        this.setAudioBlocked(true);
      },
    );
  }

  private hasAnyBlockedAudio(): boolean {
    for (const ch of this.channels.values()) {
      if (ch.audioEl.paused) return true;
    }
    return false;
  }

  detachRemoteStream(key: string): void {
    const existing = this.channels.get(key);
    if (!existing) return;
    this.channels.delete(key);
    try {
      existing.source?.disconnect();
      existing.gainNode?.disconnect();
      existing.analyser?.disconnect();
      existing.audioEl.pause();
      existing.audioEl.srcObject = null;
      existing.audioEl.remove();
    } catch {
      // Ignore cleanup errors
    }
    if (this.channels.size === 0 || !this.hasAnyBlockedAudio()) {
      this.setAudioBlocked(false);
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
    if (!ctx || ctx.state !== 'running') return;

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

  /**
   * Routes outgoing screen/system audio through a stereo Web Audio sidechain GainNode that
   * attenuates (-16 dB) whenever any remote voice channel is actively speaking, eliminating
   * residual loopback echo even on browsers without OS-level restrictOwnAudio isolation.
   */
  processScreenAudioTrack(rawTrack: MediaStreamTrack): MediaStreamTrack {
    this.stopScreenAudioAntiEcho();
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || isSafariWebKit()) {
      return rawTrack;
    }

    try {
      const source = ctx.createMediaStreamSource(new MediaStream([rawTrack]));
      const duckGain = ctx.createGain();
      duckGain.gain.value = 1;
      const dest = ctx.createMediaStreamDestination();
      dest.channelCount = 2;
      dest.channelCountMode = 'explicit';

      source.connect(duckGain);
      duckGain.connect(dest);

      const processedTrack = dest.stream.getAudioTracks()[0];
      if (!processedTrack) {
        source.disconnect();
        duckGain.disconnect();
        return rawTrack;
      }

      this.screenSource = source;
      this.screenDuckGain = duckGain;
      this.screenDest = dest;
      this.screenDuckRawTrack = rawTrack;
      this.screenDuckHoldFrames = 0;

      const sampleBuf = new Uint8Array(256);
      this.screenDuckTimer = window.setInterval(() => {
        if (!this.screenDuckGain || !this.ctx || rawTrack.readyState !== 'live') return;

        let remoteActive = false;
        for (const [k, ch] of this.channels.entries()) {
          if (!k.endsWith(':voice') || !ch.analyser) continue;
          ch.analyser.getByteTimeDomainData(sampleBuf);
          let sumSq = 0;
          for (let i = 0; i < sampleBuf.length; i++) {
            const v = ((sampleBuf[i] ?? 128) - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / sampleBuf.length);
          if (rms > 0.012) {
            remoteActive = true;
            break;
          }
        }

        const now = this.ctx.currentTime;
        if (remoteActive) {
          this.screenDuckHoldFrames = 7; // ~280ms hold to cover brief pauses between syllables
          this.screenDuckGain.gain.setTargetAtTime(0.14, now, 0.015);
        } else if (this.screenDuckHoldFrames > 0) {
          this.screenDuckHoldFrames--;
        } else {
          this.screenDuckGain.gain.setTargetAtTime(1.0, now, 0.08);
        }
      }, 40);

      return processedTrack;
    } catch {
      return rawTrack;
    }
  }

  stopScreenAudioAntiEcho(): void {
    if (this.screenDuckTimer !== null) {
      window.clearInterval(this.screenDuckTimer);
      this.screenDuckTimer = null;
    }
    try {
      this.screenSource?.disconnect();
      this.screenDuckGain?.disconnect();
      this.screenDest?.stream.getTracks().forEach((t) => t.stop());
      this.screenDuckRawTrack?.stop();
    } catch {
      // Ignore cleanup errors
    }
    this.screenSource = null;
    this.screenDuckGain = null;
    this.screenDest = null;
    this.screenDuckRawTrack = null;
    this.screenDuckHoldFrames = 0;
  }

  destroy(): void {
    this.stopScreenAudioAntiEcho();
    this.stopLocalVad();
    for (const key of [...this.channels.keys()]) {
      this.detachRemoteStream(key);
    }
    this.sinkContainer?.remove();
    this.sinkContainer = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
