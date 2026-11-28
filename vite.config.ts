import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from main.ts so a new deploy takes over (and reloads) on the next visit instead of the one after.
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'LifeSim: Choices',
        short_name: 'LifeSim',
        description: 'A 3D life simulator about the choices that shape a life.',
        theme_color: '#1d2440',
        background_color: '#1d2440',
        display: 'fullscreen',
        orientation: 'any',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1000 },
  test: { include: ['src/**/*.test.ts'] },
});
