import { useEffect } from 'react';

type WakeLockNav = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinel>;
  };
};

let activeSentinel: WakeLockSentinel | null = null;
let keepVideoEl: HTMLVideoElement | null = null;
let desiredActive = false;
let listenersAttached = false;
let isEnforcing = false;
let lastNativeAcquireAt = 0;

function getOrCreateKeepVideo(): HTMLVideoElement | null {
  if (typeof document === 'undefined') return null;
  if (keepVideoEl) return keepVideoEl;
  const v = document.createElement('video');
  v.src = '/keep-awake.mp4';
  v.muted = true;
  v.loop = true;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.setAttribute('muted', '');
  v.setAttribute('aria-hidden', 'true');
  v.tabIndex = -1;
  // Visually tiny and non-interactive (avoid display:none so browsers keep decoding frames)
  v.style.position = 'fixed';
  v.style.width = '1px';
  v.style.height = '1px';
  v.style.bottom = '0';
  v.style.left = '0';
  v.style.opacity = '0.001';
  v.style.pointerEvents = 'none';
  v.style.zIndex = '-1';
  document.body.appendChild(v);
  keepVideoEl = v;
  return v;
}

async function tryAcquireNativeWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return false;
  if (document.visibilityState !== 'visible') return false;
  const nav = navigator as WakeLockNav;
  if (!nav.wakeLock) return false;
  try {
    if (activeSentinel && !activeSentinel.released) return true;
    const sentinel = await nav.wakeLock.request('screen');
    if (!desiredActive) {
      sentinel.release().catch(() => {});
      return false;
    }
    const acquiredAt = Date.now();
    lastNativeAcquireAt = acquiredAt;
    activeSentinel = sentinel;
    sentinel.addEventListener('release', () => {
      if (activeSentinel === sentinel) {
        activeSentinel = null;
        if (desiredActive && document.visibilityState === 'visible') {
          if (Date.now() - lastNativeAcquireAt > 3000) {
            void enforceWakeLock();
          } else {
            void tryStartFallbackVideo();
          }
        }
      }
    });
    return true;
  } catch {
    return false;
  }
}

async function tryStartFallbackVideo(): Promise<boolean> {
  const v = getOrCreateKeepVideo();
  if (!v) return false;
  try {
    if (!v.paused) return true;
    await v.play();
    return true;
  } catch {
    return false;
  }
}

async function enforceWakeLock(): Promise<void> {
  if (!desiredActive || isEnforcing) return;
  isEnforcing = true;
  try {
    const gotNative = await tryAcquireNativeWakeLock();
    // Always keep the silent video fallback running if native Wake Lock is unavailable/blocked
    if (!gotNative && desiredActive) {
      await tryStartFallbackVideo();
    } else if (keepVideoEl && !keepVideoEl.paused) {
      keepVideoEl.pause();
    }
  } finally {
    isEnforcing = false;
  }
}

function releaseAll(): void {
  if (activeSentinel) {
    activeSentinel.release().catch(() => {});
    activeSentinel = null;
  }
  if (keepVideoEl && !keepVideoEl.paused) {
    keepVideoEl.pause();
  }
}

function onReacquireEvent(): void {
  if (!desiredActive) return;
  if (document.visibilityState === 'visible') {
    void enforceWakeLock();
  }
}

function onUserGesture(): void {
  if (!desiredActive) return;
  void enforceWakeLock();
}

function ensureGlobalListeners(): void {
  if (listenersAttached || typeof document === 'undefined') return;
  listenersAttached = true;
  document.addEventListener('visibilitychange', onReacquireEvent);
  window.addEventListener('focus', onReacquireEvent);
  window.addEventListener('pageshow', onReacquireEvent);
  document.addEventListener('touchstart', onUserGesture, { passive: true });
  document.addEventListener('pointerdown', onUserGesture, { passive: true });
  document.addEventListener('click', onUserGesture, { passive: true });
}

export function setScreenWakeLockDesired(active: boolean): void {
  desiredActive = active;
  ensureGlobalListeners();
  if (active) {
    void enforceWakeLock();
  } else {
    releaseAll();
  }
}

export function useKeepScreenOn(active: boolean): void {
  useEffect(() => {
    setScreenWakeLockDesired(active);
    if (!active) return;
    // Periodically verify the lock stays alive while reading/listening
    const timer = window.setInterval(() => {
      if (desiredActive && document.visibilityState === 'visible') {
        if ((!activeSentinel || activeSentinel.released) && (!keepVideoEl || keepVideoEl.paused)) {
          void enforceWakeLock();
        }
      }
    }, 20000);
    return () => {
      window.clearInterval(timer);
    };
  }, [active]);
}
