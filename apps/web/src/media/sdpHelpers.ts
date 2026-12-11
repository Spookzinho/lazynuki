import type { PreferredCodec, ScreenQualityPreset } from '@lazynuki/shared';

/**
 * Enhances Opus audio fmtp parameters in an SDP string so shared system/game/movie audio
 * preserves stereo fidelity at high bitrate instead of falling back to narrowband mono voice.
 */
export function enhanceOpusStereoSdp(sdp: string, bitrateBps = 192_000): string {
  const lines = sdp.split('\r\n');
  let opusPayload: string | null = null;

  for (const line of lines) {
    const match = line.match(/^a=rtpmap:(\d+)\s+opus\/48000\/2/i);
    if (match?.[1]) {
      opusPayload = match[1];
      break;
    }
  }

  if (!opusPayload) return sdp;

  const fmtpPrefix = `a=fmtp:${opusPayload} `;
  let foundFmtp = false;

  const updated = lines.map((line) => {
    if (!line.startsWith(fmtpPrefix)) return line;
    foundFmtp = true;

    const existingParams = line
      .slice(fmtpPrefix.length)
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean);

    const paramMap = new Map<string, string>();
    for (const entry of existingParams) {
      const [k, v] = entry.split('=');
      if (k) paramMap.set(k, v ?? '');
    }

    paramMap.set('stereo', '1');
    paramMap.set('sprop-stereo', '1');
    paramMap.set('useinbandfec', '1');
    paramMap.set('maxaveragebitrate', String(bitrateBps));

    const rebuilt = [...paramMap.entries()]
      .map(([k, v]) => (v ? `${k}=${v}` : k))
      .join(';');
    return `${fmtpPrefix}${rebuilt}`;
  });

  if (!foundFmtp) {
    const rtpIndex = updated.findIndex((line) => line.startsWith(`a=rtpmap:${opusPayload} `));
    if (rtpIndex !== -1) {
      updated.splice(
        rtpIndex + 1,
        0,
        `${fmtpPrefix}minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=${bitrateBps}`,
      );
    }
  }

  return updated.join('\r\n');
}

export function sortPreferredVideoCodecs<T extends { mimeType: string }>(
  codecs: readonly T[],
  preferred: PreferredCodec,
): T[] {
  const priorityOrder =
    preferred === 'auto'
      ? ['video/vp9', 'video/h264', 'video/av1', 'video/vp8']
      : [`video/${preferred.toLowerCase()}`, 'video/vp9', 'video/h264', 'video/av1', 'video/vp8'];

  const rank = (mime: string): number => {
    const lower = mime.toLowerCase();
    const idx = priorityOrder.indexOf(lower);
    return idx === -1 ? priorityOrder.length : idx;
  };

  return [...codecs].sort((a, b) => rank(a.mimeType) - rank(b.mimeType));
}

export async function applyScreenEncodingParameters(
  sender: RTCRtpSender,
  preset: ScreenQualityPreset,
): Promise<void> {
  if (sender.track && 'contentHint' in sender.track) {
    try {
      sender.track.contentHint = preset.contentHint;
    } catch {
      // Ignore browsers that restrict contentHint
    }
  }

  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }

    const primary = params.encodings[0]!;
    primary.maxBitrate = preset.maxBitrateBps;
    primary.maxFramerate = preset.frameRate;
    primary.priority = 'high';
    if ('networkPriority' in primary) {
      (primary as RTCRtpEncodingParameters & { networkPriority?: string }).networkPriority = 'high';
    }
    params.degradationPreference = preset.degradationPreference;

    await sender.setParameters(params);
  } catch {
    // Graceful fallback if the browser rejects any parameter field
  }
}

export function applyTransceiverCodecPreference(
  transceiver: RTCRtpTransceiver,
  preferred: PreferredCodec,
): void {
  if (typeof transceiver.setCodecPreferences !== 'function') return;
  const capabilities = RTCRtpSender.getCapabilities?.('video');
  if (!capabilities?.codecs?.length) return;
  try {
    const ordered = sortPreferredVideoCodecs(capabilities.codecs, preferred);
    transceiver.setCodecPreferences(ordered);
  } catch {
    // Ignore if browser rejects reordered codecs
  }
}
