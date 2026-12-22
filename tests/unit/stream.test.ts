import { describe, expect, it } from 'vitest';
import { buildEmbedUrl, parseStreamUrl } from '@/lib/stream';

describe('parseStreamUrl', () => {
  it.each([
    ['https://www.twitch.tv/VexoraEsport', { provider: 'twitch', kind: 'channel', id: 'vexoraesport' }],
    ['https://twitch.tv/videos/123456789', { provider: 'twitch', kind: 'video', id: '123456789' }],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', { provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' }],
    ['https://youtu.be/dQw4w9WgXcQ', { provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' }],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', { provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' }],
    ['https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv', { provider: 'youtube', kind: 'channel', id: 'UCabcdefghijklmnopqrstuv' }],
  ])('accepts %s', (url, expected) => {
    expect(parseStreamUrl(url)).toEqual(expected);
  });

  it.each([
    'javascript:alert(1)',
    'https://evil.example/twitch.tv/vexora',
    'https://twitch.tv.evil.example/vexora',
    'https://www.twitch.tv/directory',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/@handle',
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(parseStreamUrl(url)).toBeNull();
  });
});

describe('buildEmbedUrl', () => {
  it('adds the required Twitch parent and uses the privacy-friendly YouTube domain', () => {
    expect(buildEmbedUrl({ provider: 'twitch', kind: 'channel', id: 'vexora' }, 'vexora.gg')).toBe(
      'https://player.twitch.tv/?channel=vexora&parent=vexora.gg&autoplay=false',
    );
    expect(buildEmbedUrl({ provider: 'twitch', kind: 'video', id: '42' }, 'localhost')).toContain('video=v42&parent=localhost');
    expect(buildEmbedUrl({ provider: 'youtube', kind: 'video', id: 'dQw4w9WgXcQ' }, 'x')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    );
    expect(buildEmbedUrl({ provider: 'youtube', kind: 'channel', id: 'UCabcdefghijklmnopqrstuv' }, 'x')).toContain('live_stream?channel=UC');
  });
});
