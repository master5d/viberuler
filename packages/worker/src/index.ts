import { handleFavicon } from './routes/favicon.js';
import { handleHome } from './routes/home.js';
import { handleYear } from './routes/year.js';
import { handleSubmit } from './routes/submit.js';
import { handleLeaderboard, handlePercentile } from './routes/leaderboard.js';
import { handleShare } from './routes/share.js';
import { handleBadge } from './routes/badge.js';
import { handleOg } from './routes/og.js';
import { handleStory } from './routes/story.js';
import { handleContact } from './routes/contact.js';
import { handleCard } from './routes/card.js';

export interface Env {
  DB: D1Database;
  GITHUB_CLIENT_ID: string;
  // Contact form (home footer → Cloudflare Email Routing). CONTACT_EMAIL is a
  // send_email binding; to/from are vars. Free — no external mail provider.
  CONTACT_EMAIL?: SendEmail;
  CONTACT_TO?: string;
  CONTACT_FROM?: string;
}

export type RouteHandler = (req: Request, env: Env, url: URL) => Promise<Response>;

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  try {
    if (request.method === 'GET' && (pathname === '/' || pathname === '/leaderboard')) {
      return await handleHome(request, env, url);
    }
    if (request.method === 'GET' && pathname === '/2026') return handleYear();
    if (request.method === 'GET' && (pathname === '/favicon.svg' || pathname === '/favicon.ico')) {
      return handleFavicon();
    }
    if (request.method === 'GET' && pathname === '/api/health') {
      return json({ ok: true });
    }
    if (request.method === 'GET' && pathname === '/api/leaderboard') return await handleLeaderboard(request, env, url);
    if (request.method === 'GET' && pathname === '/api/percentile') return await handlePercentile(request, env, url);
    if (request.method === 'GET' && pathname === '/api/stats-badge') return await handleBadge(request, env);
    if (request.method === 'POST' && pathname === '/api/submit') {
      return await handleSubmit(request, env, url);
    }
    if (request.method === 'POST' && pathname === '/api/contact') {
      return await handleContact(request, env);
    }
    if (request.method === 'GET' && pathname.startsWith('/u/')) return await handleShare(request, env, url);
    if (request.method === 'GET' && pathname === '/card') return await handleCard(request, env, url);
    if (request.method === 'GET' && pathname.startsWith('/og/')) return await handleOg(request, env, url);
    if (request.method === 'GET' && pathname.startsWith('/story/')) return await handleStory(request, env, url);
    return json({ error: 'not found' }, 404);
  } catch (err) {
    console.log(JSON.stringify({ level: 'error', msg: String(err), path: pathname }));
    return json({ error: 'internal error' }, 500);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    // Link checkers and preview bots ask with HEAD: same answer as GET, no body.
    const head = request.method === 'HEAD';
    const res = await route(head ? new Request(request, { method: 'GET' }) : request, env);
    // Rebuilt, not mutated: headers of a cached or fetched response are read-only.
    const headers = new Headers(res.headers);
    headers.set('x-content-type-options', 'nosniff');
    if (!headers.has('referrer-policy')) headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    return new Response(head ? null : res.body, { status: res.status, statusText: res.statusText, headers });
  },
} satisfies ExportedHandler<Env>;
