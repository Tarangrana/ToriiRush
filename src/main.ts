import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-500.css';
import '@fontsource/m-plus-rounded-1c/latin-700.css';
import './ui/style.css';
import { Game } from './game/game';

async function boot(): Promise<void> {
  const root = document.getElementById('app')!;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const loading = document.getElementById('loading');

  // Labels on gates are drawn into canvases, so the display font must be ready first.
  try {
    await Promise.race([
      Promise.all([document.fonts.load('48px "Dela Gothic One"'), document.fonts.load('700 16px "M PLUS Rounded 1c"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    // fall back to system fonts
  }

  try {
    const game = new Game(canvas, root);
    game.start();
    (window as unknown as { __game?: Game }).__game = game;
  } catch (err) {
    console.error(err);
    const e = document.createElement('div');
    e.id = 'error';
    e.textContent = 'Torii Rush needs WebGL, which this browser could not start. Try another browser or device.';
    root.appendChild(e);
  }
  loading?.classList.add('gone');
  setTimeout(() => loading?.remove(), 500);

  registerServiceWorker();
}

/** Offline support when installed as an app. Skipped in frames and on plain http. */
function registerServiceWorker(): void {
  const inFrame = window.top !== window.self;
  const hosted = import.meta.env.MODE === 'artifact';
  if (inFrame || hosted || !('serviceWorker' in navigator) || !window.isSecureContext || import.meta.env.DEV) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // offline support is optional
  });
}

void boot();
