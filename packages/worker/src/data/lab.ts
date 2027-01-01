// The lab's own record. It moved here from mamaev.coach, which is now about the
// author. Change a number only when the lab's registry changes.
export const AUTHOR_URL = 'https://mamaev.coach/';

/** The same person on both sites, for search engines. */
export const AUTHOR_LD = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Alexander Mamaev',
  url: AUTHOR_URL,
  sameAs: ['https://viberuler.dev/', 'https://github.com/master5d'],
};

export const LAB = Object.freeze({
  since: 'December 2022',
  hypotheses: { judged: 37, kept: 8 },
  rules: [
    { title: 'Eight machines', text: 'Our own floor. Every function has a local path that still works when the clouds go dark.' },
    { title: 'One door to models', text: 'Every model call goes through one gateway, never straight to a vendor.' },
    { title: 'Honest signal', text: '“Checked” and “could not check” look different. No verdict is fitted to a result.' },
  ],
});
