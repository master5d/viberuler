// The ruler mark: a yellow tape, ink ticks, the red stop. Three ticks and no
// letters, so it still reads at 16px. Served at /favicon.svg and /favicon.ico
// (modern browsers accept SVG there; old ones show nothing).
// Cached as immutable: after a change, raise FAVICON in ruler.ts.
import { TOKENS } from '../ruler.js';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="viberuler">
<rect width="32" height="32" rx="5" fill="${TOKENS.yellow}"/>
<path d="M2 0h4v18H2zM8 0h4v10H8zM14 0h4v18h-4z" fill="${TOKENS.ink}"/>
<path d="M22 0h6v32h-6z" fill="${TOKENS.red}"/>
</svg>`;

export function handleFavicon(): Response {
  return new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml',
      'cache-control': 'public, max-age=604800, immutable',
    },
  });
}
