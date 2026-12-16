import vercel from '@astrojs/vercel';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Keep public metadata on the custom domain across all deployments.
export default defineConfig({
  site: 'https://omaralhalawani.dev',
  output: 'static',
  adapter: vercel(),
  trailingSlash: 'never',
  integrations: [react()],
  build: { client: './', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
