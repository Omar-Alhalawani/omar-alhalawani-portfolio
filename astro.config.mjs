import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Keep public metadata stable across preview deployments.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export default defineConfig({
  site: host ? `https://${host}` : 'https://omar-alhalawani-portfolio.vercel.app',
  output: 'static',
  trailingSlash: 'never',
  integrations: [react()],
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
