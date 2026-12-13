import { registerSW } from 'virtual:pwa-register';

type Listener = (updateAvailable: boolean) => void;

let updateAvailableState = false;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<Listener>();
let initialized = false;

function notify() {
  listeners.forEach((fn) => fn(updateAvailableState));
}

export function initPWAUpdate(): void {
  if (initialized) return;
  initialized = true;

  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  let hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      updateAvailableState = true;
      notify();
    } else {
      hadController = true;
    }
  });

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateAvailableState = true;
      notify();
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      }
    },
  });
}

export function subscribePWAUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(updateAvailableState);
  return () => {
    listeners.delete(listener);
  };
}

export async function applyPWAUpdate(): Promise<void> {
  if (updateSWFn) {
    try {
      await updateSWFn(true);
    } catch {
      // fall through to reload
    }
  }
  window.location.reload();
}
