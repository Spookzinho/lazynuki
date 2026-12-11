import { describe, expect, it } from 'vitest';
import { enhanceOpusStereoSdp, sortPreferredVideoCodecs } from './sdpHelpers';

describe('sdpHelpers', () => {
  it('enables stereo and high bitrate on Opus fmtp line', () => {
    const sampleSdp = [
      'v=0',
      'm=audio 9 UDP/TLS/RTP/SAVPF 111',
      'a=rtpmap:111 opus/48000/2',
      'a=fmtp:111 minptime=10;useinbandfec=1',
      '',
    ].join('\r\n');

    const enhanced = enhanceOpusStereoSdp(sampleSdp, 192_000);
    expect(enhanced).toContain('stereo=1');
    expect(enhanced).toContain('sprop-stereo=1');
    expect(enhanced).toContain('maxaveragebitrate=192000');
  });

  it('orders video codecs according to user preference', () => {
    const codecs = [
      { mimeType: 'video/VP8' },
      { mimeType: 'video/H264' },
      { mimeType: 'video/VP9' },
      { mimeType: 'video/AV1' },
    ];

    expect(sortPreferredVideoCodecs(codecs, 'H264')[0]?.mimeType).toBe('video/H264');
    expect(sortPreferredVideoCodecs(codecs, 'AV1')[0]?.mimeType).toBe('video/AV1');
    expect(sortPreferredVideoCodecs(codecs, 'auto')[0]?.mimeType).toBe('video/VP9');
  });
});
