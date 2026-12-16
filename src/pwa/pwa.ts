// Installed-app support: offline play and updates. GitHub Pages redeploys the game on every push
// to main; the browser then finds a new sw.js, installs it in the background, and this module
// offers a Restart (on the menu, never mid-level). If the player ignores it, the next launch of the
// app starts the new version anyway.

/** Set by vite.config.ts from package.json. */
declare const __APP_VERSION__: string;
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/** How often an app left open checks for a new version (also checked on every return to it). */
const CHECK_EVERY_MS = 30 * 60 * 1000;

interface CapacitorGlobal {
  Capacitor?: { isNativePlatform?: () => boolean };
}

function isNativeApp(): boolean {
  return !!(window as unknown as CapacitorGlobal).Capacitor?.isNativePlatform?.();
}

export function setupPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  // The Android app ships its files inside the APK: a cache there would only serve stale files
  // after an APK update. Remove one left by an older build, and don't register.
  if (isNativeApp()) {
    void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
    return;
  }
  const inFrame = window.top !== window.self;
  const hosted = import.meta.env.MODE === 'artifact';
  if (inFrame || hosted || !window.isSecureContext || import.meta.env.DEV) return;

  let restarting = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (restarting) location.reload();
  });

  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      const offer = (worker: ServiceWorker) =>
        whenOnMenu(() =>
          showUpdateToast(() => {
            restarting = true;
            worker.postMessage('skip-waiting');
            // If the worker is already gone or active, reloading still lands on the new version.
            setTimeout(() => location.reload(), 3000);
          }),
        );
      // Only an *update* waits; on the very first visit there's no controller yet.
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
        });
      });
      let lastCheck = Date.now();
      const check = () => {
        lastCheck = Date.now();
        reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60_000) check();
      });
      setInterval(check, CHECK_EVERY_MS);
    })
    .catch(() => {
      // Offline support is optional.
    });
}

/** Runs `fn` once the main menu is showing (never during a level, a result or a sheet). */
function whenOnMenu(fn: () => void): void {
  const onMenu = () => document.getElementById('menu')?.hidden === false;
  if (onMenu()) return fn();
  const timer = setInterval(() => {
    if (onMenu()) {
      clearInterval(timer);
      fn();
    }
  }, 1000);
}

function showUpdateToast(restart: () => void): void {
  if (document.getElementById('update-toast')) return;
  const el = document.createElement('div');
  el.id = 'update-toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>A new version of Torii Rush is ready.</span>
    <button class="btn" data-a="restart">Restart</button>
    <button class="later" data-a="later" aria-label="Later">Later</button>`;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.querySelector('[data-a="restart"]')!.addEventListener('click', () => {
    el.classList.add('busy');
    restart();
  });
  el.querySelector('[data-a="later"]')!.addEventListener('click', () => el.remove());
  document.getElementById('app')?.appendChild(el) ?? document.body.appendChild(el);
}
