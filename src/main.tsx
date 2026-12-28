import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface DeferredInstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredPWAInstallPrompt?: DeferredInstallEvent | null;
  }
}

// Capture beforeinstallprompt immediately before React mounts so Chrome's event is never missed
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__deferredPWAInstallPrompt = e as DeferredInstallEvent;
  window.dispatchEvent(new CustomEvent('pwa-prompt-ready'));
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/sw.js';
    navigator.serviceWorker
      .register(swUrl, {
        scope: '/',
        type: import.meta.env.DEV ? 'module' : 'classic',
        updateViaCache: 'none',
      })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Ignore registration errors in restricted preview frames
      });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
