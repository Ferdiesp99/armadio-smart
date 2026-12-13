/// <reference types="vitest/config" />
import { defineConfig, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

// `npm run dev:https` runs Vite in "https" mode: the phone camera needs a secure context.
export default defineConfig(({ mode }) => {
  const plugins: PluginOption[] = [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits for "Aggiorna" (see src/components/PwaUpdater.tsx).
      registerType: 'prompt',
      injectRegister: false,
      // Icons generated from public/icon.svg, see pwa-assets.config.ts.
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: 'Armadio Smart',
        short_name: 'Armadio',
        description: 'Inventario dell’armadio con QR code: cosa c’è in ogni box e dove si trova.',
        lang: 'it',
        theme_color: '#1e3a5f',
        background_color: '#f8fafc',
        display: 'standalone',
        orientation: 'portrait',
        // Stable identity: the installed app stays the same even if start_url changes.
        id: '/',
        start_url: '/',
        scope: '/',
        shortcuts: [
          {
            name: 'Scansiona',
            short_name: 'Scansiona',
            description: 'Inquadra il QR di una box',
            url: '/#/scan',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Cerca',
            short_name: 'Cerca',
            description: 'Trova dove si trova un capo',
            url: '/#/search',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        // Full offline: every built asset is precached, SPA fallback for navigations.
        // The manifest is added by the plugin itself: listing it here would duplicate it.
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // One self-contained file: no runtime loaded through importScripts.
        inlineWorkboxRuntime: true,
      },
      devOptions: { enabled: false },
    }),
  ];
  if (mode === 'https') plugins.push(basicSsl());
  return {
    // Served at the root of the domain (Cloudflare Pages). With the hash router every page is
    // index.html, so no server-side rewrite rule is needed.
    base: '/',
    // The 3D view (three.js, ~570 kB) is a lazy chunk loaded only on its page.
    build: { chunkSizeWarningLimit: 600 },
    plugins,
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['./src/test/setup.ts'],
      alias: { 'virtual:pwa-register/react': '/src/test/stubs/pwaRegister.ts' },
      include: ['src/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['src/lib/**/*.ts'],
        exclude: ['src/**/*.test.*'],
        thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      },
    },
  };
});
