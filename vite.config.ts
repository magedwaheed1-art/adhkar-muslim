import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        registerType: 'autoUpdate',
        injectRegister: false,
        manifest: false,
        includeAssets: [
          'manifest.json',
          'offline.html',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'tasbih-icon-192x192.png',
          'prayer-icon-192x192.png',
        ],
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,json,woff,woff2,mp4,mp3}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'disable-hmr-client-websocket',
        apply: 'serve',
        enforce: 'post',
        transform(code: string, id: string) {
          if (
            (process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE)) &&
            id.includes('vite/dist/client/client.mjs')
          ) {
            return code
              .replace(
                'console.debug("[vite] connecting...");',
                'console.debug("[vite] HMR disabled in preview.");'
              )
              .replace(
                /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
              );
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE) ? false : undefined,
      watch: process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE) ? null : {},
    },
  };
});
