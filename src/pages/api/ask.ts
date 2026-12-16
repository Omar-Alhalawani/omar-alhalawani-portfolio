import type { APIRoute } from 'astro';
import { chat } from '../../lib/chat/server';
import { generate } from '../../lib/chat/provider';
export const prerender = false;
export const ALL: APIRoute = ({ request }) =>
  chat(request, { env: process.env, dev: import.meta.env.DEV, generate });
