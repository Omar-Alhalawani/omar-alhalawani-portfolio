import { readFileSync, writeFileSync } from 'node:fs';

// The Astro adapter bundles on-demand routes into one Build Output function.
// Source globs in vercel.json only address standalone Vercel functions.
const url = new URL('../.vercel/output/functions/_render.func/.vc-config.json', import.meta.url);
const config = JSON.parse(readFileSync(url, 'utf8'));
config.supportsCancellation = true;
writeFileSync(url, JSON.stringify(config, null, 2));
