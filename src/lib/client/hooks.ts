// Small browser hooks built on useSyncExternalStore so server HTML and the first client render always agree.
'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = (): (() => void) => () => undefined;

// Viewer's IANA time zone; "UTC" while rendering on the server and during hydration.
export const useViewerTimeZone = (): string =>
  useSyncExternalStore(noopSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', () => 'UTC');

// Page origin on the client, a fallback during server render.
export const useOrigin = (fallback: string): string => useSyncExternalStore(noopSubscribe, () => window.location.origin, () => fallback);

// Page hostname (needed as the Twitch embed parent); empty during server render.
export const useHostname = (): string => useSyncExternalStore(noopSubscribe, () => window.location.hostname, () => '');

// Whether the Web Share API exists on this device.
export const useCanNativeShare = (): boolean =>
  useSyncExternalStore(noopSubscribe, () => typeof navigator.share === 'function', () => false);

const subscribeFullscreen = (listener: () => void): (() => void) => {
  document.addEventListener('fullscreenchange', listener);
  return () => document.removeEventListener('fullscreenchange', listener);
};

// Fullscreen state and toggle for venue screens.
export function useFullscreen() {
  const active = useSyncExternalStore(subscribeFullscreen, () => document.fullscreenElement !== null, () => false);
  const supported = useSyncExternalStore(noopSubscribe, () => document.fullscreenEnabled, () => false);
  const toggle = async (): Promise<void> => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // The browser refused (for example, no user gesture); nothing else to do.
    }
  };
  return { active, supported, toggle };
}

const screenListeners = new Set<() => void>();
const subscribeScreen = (listener: () => void): (() => void) => {
  screenListeners.add(listener);
  return () => screenListeners.delete(listener);
};

// Big-screen mode (venue displays, stream overlays): a data attribute on <html> hides the chrome and scales the type up.
export function useBigScreen(): readonly [boolean, (value: boolean) => void] {
  const on = useSyncExternalStore(subscribeScreen, () => document.documentElement.hasAttribute('data-screen'), () => false);
  const set = (value: boolean): void => {
    if (value) document.documentElement.setAttribute('data-screen', '');
    else document.documentElement.removeAttribute('data-screen');
    screenListeners.forEach((listener) => listener());
  };
  return [on, set] as const;
}

const tickListeners = new Set<() => void>();
let tickTimer: ReturnType<typeof setInterval> | undefined;
const subscribeTick = (listener: () => void): (() => void) => {
  tickListeners.add(listener);
  tickTimer ??= setInterval(() => tickListeners.forEach((notify) => notify()), 1000);
  return () => {
    tickListeners.delete(listener);
    if (tickListeners.size === 0 && tickTimer) { clearInterval(tickTimer); tickTimer = undefined; }
  };
};

// Current time in whole seconds, refreshed every second; 0 during server rendering so hydration always matches.
export const useNow = (): number => useSyncExternalStore(subscribeTick, () => Math.floor(Date.now() / 1000) * 1000, () => 0);
