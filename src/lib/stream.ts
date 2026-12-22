// Parses organiser-supplied stream links into a strict, whitelisted description (Twitch or YouTube only)
// and builds the embed URL from it. Only validated IDs ever reach an iframe `src`, which rules out injection.
import type { StreamInfo } from '@/lib/types';

const TWITCH_CHANNEL = /^[A-Za-z0-9_]{3,25}$/;
const TWITCH_VIDEO = /^\d{1,12}$/;
const YOUTUBE_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;
const TWITCH_RESERVED = new Set(['videos', 'directory', 'downloads', 'settings', 'search', 'p', 'jobs', 'turbo', 'store']);

// Turns a pasted link into a whitelisted Twitch/YouTube description, or null when it is not a supported stream link.
export function parseStreamUrl(raw: string): StreamInfo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'twitch.tv') {
    const [first, second] = parts;
    if (first === 'videos' && second && TWITCH_VIDEO.test(second)) return { provider: 'twitch', kind: 'video', id: second };
    if (first && TWITCH_CHANNEL.test(first) && !TWITCH_RESERVED.has(first.toLowerCase())) {
      return { provider: 'twitch', kind: 'channel', id: first.toLowerCase() };
    }
    return null;
  }

  if (host === 'youtu.be') {
    const [id] = parts;
    return id && YOUTUBE_VIDEO.test(id) ? { provider: 'youtube', kind: 'video', id } : null;
  }

  if (host === 'youtube.com') {
    const [first, second] = parts;
    const watchId = url.searchParams.get('v');
    if (first === 'watch' && watchId && YOUTUBE_VIDEO.test(watchId)) return { provider: 'youtube', kind: 'video', id: watchId };
    if ((first === 'live' || first === 'embed' || first === 'shorts') && second && YOUTUBE_VIDEO.test(second)) {
      return { provider: 'youtube', kind: 'video', id: second };
    }
    if (first === 'channel' && second && YOUTUBE_CHANNEL.test(second)) return { provider: 'youtube', kind: 'channel', id: second };
  }
  return null;
}

// `parentHost` is the hostname of the page embedding the player; Twitch refuses to play without it.
export function buildEmbedUrl(stream: StreamInfo, parentHost: string): string {
  if (stream.provider === 'twitch') {
    const source = stream.kind === 'channel' ? `channel=${stream.id}` : `video=v${stream.id}`;
    return `https://player.twitch.tv/?${source}&parent=${encodeURIComponent(parentHost)}&autoplay=false`;
  }
  return stream.kind === 'channel'
    ? `https://www.youtube-nocookie.com/embed/live_stream?channel=${stream.id}&rel=0`
    : `https://www.youtube-nocookie.com/embed/${stream.id}?rel=0`;
}
