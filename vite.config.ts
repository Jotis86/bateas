import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Las redes piden la imagen de vista previa con la dirección entera. Vercel la da al compilar;
// en otro sitio, pásala con SITIO=https://… npm run build
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL, site = process.env.SITIO ?? (host ? `https://${host}` : '');

// `npm run preview` sirve con las mismas cabeceras que Vercel, para probarlas en casa
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const headers = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));

export default defineConfig({
  // three.js ocupa casi todo el paquete
  build: { chunkSizeWarningLimit: 900 },
  preview: { headers },
  plugins: [{ name: 'sitio', transformIndexHtml: (html) => html.replaceAll('%SITIO%', site.replace(/\/$/, '')) }],
});
