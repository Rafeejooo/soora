import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    // Manga image proxy — CDN requires Referer: https://mangapill.com/
    {
      name: 'manga-image-proxy',
      configureServer(server) {
        server.middlewares.use('/manga-img', async (req, res) => {
          const params = new URL(req.url, 'http://localhost').searchParams;
          const url = params.get('url');
          if (!url) { res.statusCode = 400; res.end('Missing url'); return; }
          try {
            const response = await fetch(url, {
              headers: { 'Referer': 'https://mangapill.com/' },
            });
            if (!response.ok) throw new Error(`CDN ${response.status}`);
            res.setHeader('Content-Type', response.headers.get('content-type') || 'image/jpeg');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            const buffer = await response.arrayBuffer();
            res.end(Buffer.from(buffer));
          } catch {
            res.statusCode = 502;
            res.end('Image proxy error');
          }
        });
      },
    },
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/proxy': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
})
