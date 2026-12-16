import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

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

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    // Relative base so the build works from any folder: GitHub Pages, Capacitor, or a file host.
    base: './',
    resolve: artifact
      ? { alias: [{ find: /^@fontsource\/.*\.css$/, replacement: fileURLToPath(new URL('./src/ui/empty.css', import.meta.url)) }] }
      : {},
    plugins: artifact ? [artifactHtml()] : [],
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
