import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

const APP_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

const THREE_VERSION = '0.187.0';

/**
 * `vite build --mode artifact` makes a copy for hosting on claude.ai: it contains only this
 * project's own code, and loads Three.js from jsDelivr and the fonts from Google Fonts.
 */
function artifactHtml(): Plugin {
  const importMap = {
    imports: {
      three: `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js`,
      'three/addons/': `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm/`,
    },
  };
  return {
    name: 'torii-artifact-html',
    transformIndexHtml(html) {
      return html
        .replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '')
        .replace(
          '<meta name="description"',
          `<link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=M+PLUS+Rounded+1c:wght@500;700&display=swap" />\n    <script type="importmap">${JSON.stringify(importMap)}</script>\n    <meta name="description"`,
        );
    },
  };
}

/** Every file under `dir`, as paths relative to it with forward slashes. */
function filesIn(dir: string, prefix = ''): string[] {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((e) => {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    return e.isDirectory() ? filesIn(dir, rel) : [rel];
  });
}

/**
 * Writes dist/sw.js (from src/pwa/sw-template.js) once the build is on disk: it lists every file
 * to cache for offline play and names the cache after a hash of their contents. A build that
 * changes nothing in the game (say, a README edit) gives the same sw.js byte for byte, so players
 * are only offered an update when the game itself changed.
 */
function serviceWorker(): Plugin {
  return {
    name: 'torii-service-worker',
    apply: 'build',
    closeBundle() {
      const dir = fileURLToPath(new URL('./dist', import.meta.url));
      const files = filesIn(dir)
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(dir, f)));
      const template = readFileSync(new URL('./src/pwa/sw-template.js', import.meta.url), 'utf8');
      const sw = template
        .replace('__HASH__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify(files.map((f) => `./${f}`)));
      writeFileSync(join(dir, 'sw.js'), sw);
    },
  };
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    // Relative base so the build works from any folder: GitHub Pages, Capacitor, or a file host.
    base: './',
    resolve: artifact
      ? { alias: [{ find: /^@fontsource\/.*\.css$/, replacement: fileURLToPath(new URL('./src/ui/empty.css', import.meta.url)) }] }
      : {},
    plugins: artifact ? [artifactHtml()] : [serviceWorker()],
    define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
    build: {
      target: 'es2020',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 900,
      outDir: artifact ? 'dist-artifact' : 'dist',
      copyPublicDir: !artifact,
      rollupOptions: artifact ? { external: ['three', /^three\/addons\//] } : {},
    },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  };
});
