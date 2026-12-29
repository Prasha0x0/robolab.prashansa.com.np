import config from './site.config.mjs';
import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://' + config.domain,
  output: 'static',
  image: { service: { entrypoint: 'astro/assets/services/sharp', config: { webp: { lossless: true } } } },
  trailingSlash: 'always',
  outDir: './dist',
  build: { format: 'directory', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  vite: { build: { assetsInlineLimit: 0 } }
});
