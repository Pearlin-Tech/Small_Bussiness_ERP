import { useEffect, useState } from 'react';

let pendingSwWorker = null;
const updateListeners = new Set();

function notifyUpdate(worker) {
  pendingSwWorker = worker;
  updateListeners.forEach((fn) => fn(true));
}

export function registerPwaServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  // Avoid caching dev HMR modules; register in production builds only.
  if (import.meta.env.DEV) return;

  // Only reload when a new version takes over from one that was already controlling this page.
  // A first visit also fires controllerchange, and reloading then would look like a redirect.
  const hadController = Boolean(navigator.serviceWorker.controller);
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdate(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate(installing);
            }
          });
        });

        // Periodically check for app updates when online
        window.setInterval(() => {
          if (navigator.onLine) reg.update().catch(() => {});
        }, 60 * 60 * 1000);
      })
      .catch(() => {});

    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !hadController) return;
      reloading = true;
      window.location.reload();
    });
  });
}

export function applyPwaUpdate() {
  if (pendingSwWorker) {
    pendingSwWorker.postMessage({ type: 'SKIP_WAITING' });
  } else {
    window.location.reload();
  }
}

export function usePwaUpdate() {
  const [available, setAvailable] = useState(Boolean(pendingSwWorker));
  useEffect(() => {
    const listener = (val) => setAvailable(val);
    updateListeners.add(listener);
    return () => updateListeners.delete(listener);
  }, []);
  return { available, applyUpdate: applyPwaUpdate };
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return online;
}

export function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function isIosSafariDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return isIos && isSafari;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMode = (e) => setInstalled(e.matches || window.navigator.standalone === true);
    mq?.addEventListener?.('change', onMode);

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      mq?.removeEventListener?.('change', onMode);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const canPromptNative = !installed && Boolean(deferredPrompt);
  const showIosOption = !installed && !deferredPrompt && isIosSafariDevice();
  const canInstall = canPromptNative || showIosOption;

  const triggerInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    if (showIosOption) {
      setIosGuideOpen(true);
    }
  };

  return {
    installed,
    canInstall,
    isIos: showIosOption,
    iosGuideOpen,
    setIosGuideOpen,
    triggerInstall,
  };
}

export function readDraft(key) {
  try {
    const raw = window.localStorage.getItem(`bizora_draft_${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(key, data) {
  try {
    window.localStorage.setItem(`bizora_draft_${key}`, JSON.stringify(data));
  } catch {}
}

export function clearDraft(key) {
  try {
    window.localStorage.removeItem(`bizora_draft_${key}`);
  } catch {}
}
