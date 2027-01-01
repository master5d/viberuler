import { describe, it, expect } from 'vitest';
import { exports } from 'cloudflare:workers';

describe('GET /favicon.svg', () => {
  it('draws the ruler: yellow tape, ink ticks, red stop', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/favicon.svg');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    const body = await res.text();
    for (const color of ['#FFC61A', '#17181C', '#A1120D']) expect(body).toContain(color);
    expect(body).not.toContain('<text');
  });

  it('sets cache-control: public, max-age=604800, immutable', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/favicon.svg');
    expect(res.headers.get('cache-control')).toBe('public, max-age=604800, immutable');
  });
});
