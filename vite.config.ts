import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import type {Plugin} from 'vite';
import {defineConfig} from 'vite';

const COOP_COEP_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

function onnxRuntimeAssetsPlugin(): Plugin {
  const ortDistDir = path.resolve(__dirname, 'node_modules/onnxruntime-web/dist');

  return {
    name: 'onnxruntime-web-assets',
    configureServer(server) {
      server.middlewares.use('/ort', (req, res, next) => {
        const reqPath = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!reqPath || reqPath.includes('..')) {
          next();
          return;
        }
        const filePath = path.join(ortDistDir, reqPath);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          if (reqPath.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          } else if (reqPath.endsWith('.mjs') || reqPath.endsWith('.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          }
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle(error?: Error) {
      if (error || !fs.existsSync(ortDistDir)) {
        return;
      }
      const distOrtDir = path.resolve(__dirname, 'dist/ort');
      fs.mkdirSync(distOrtDir, {recursive: true});
      for (const file of fs.readdirSync(ortDistDir)) {
        if (file.endsWith('.wasm') || file.startsWith('ort-wasm')) {
          fs.copyFileSync(path.join(ortDistDir, file), path.join(distOrtDir, file));
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      onnxRuntimeAssetsPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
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
    ],
    optimizeDeps: {
      include: ['onnxruntime-web', 'onnxruntime-web/webgpu'],
    },
    worker: {
      format: 'es' as const,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      headers: COOP_COEP_HEADERS,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      headers: COOP_COEP_HEADERS,
    },
  };
});
