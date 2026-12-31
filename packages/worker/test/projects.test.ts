import { describe, it, expect } from 'vitest';
import { PROJECTS } from '../src/data/projects.js';
import { YEAR, dayIndex } from '../src/ruler.js';

describe('project list', () => {
  it.each(PROJECTS.map((p) => [p.name, p] as const))('%s has a link, a licence and a real date', (_n, p) => {
    expect(p.url).toMatch(/^https:\/\/github\.com\/master5d\/[a-z0-9-]+$/);
    expect(p.licence).toBeTruthy();
    expect(p.opened).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${p.opened}T00:00:00Z`).toISOString().slice(0, 10)).toBe(p.opened);
    expect(dayIndex(p.opened)).toBeGreaterThanOrEqual(0);
    expect(dayIndex(p.opened)).toBeLessThan(YEAR.by_day.length);
    expect(p.id).toMatch(/^[a-z][a-z-]*$/);
  });

  it('has unique anchors, and none that collides with a page section', () => {
    const ids = [...PROJECTS.map((p) => p.id), 'tools', 'apps', 'shelf', 'board', 'contact', 'contact-form', 'copied'];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never puts two labels of close dates on one row', () => {
    for (const a of PROJECTS) {
      for (const b of PROJECTS) {
        if (a === b || a.row !== b.row) continue;
        expect(Math.abs(dayIndex(a.opened) - dayIndex(b.opened)), `${a.name} / ${b.name}`).toBeGreaterThan(40);
      }
    }
  });
});

describe('year data adds up', () => {
  const sum = (o: number[]): number => o.reduce((a, b) => a + b, 0);
  it('gives one total by day, by month and by hour', () => {
    expect(YEAR.by_day).toHaveLength(365);
    expect(sum(YEAR.by_day)).toBe(YEAR.commits);
    expect(sum(Object.values(YEAR.by_month))).toBe(YEAR.commits);
    expect(sum(Object.values(YEAR.by_hour))).toBe(YEAR.commits);
    expect(Object.keys(YEAR.by_hour)).toEqual(Array.from({ length: 24 }, (_, i) => String(i)));
  });
  it('agrees with itself on the busiest day and the active days', () => {
    expect(Math.max(...YEAR.by_day)).toBe(YEAR.busiest_day.commits);
    expect(YEAR.by_day[dayIndex(YEAR.busiest_day.date)]).toBe(YEAR.busiest_day.commits);
    expect(YEAR.by_day.filter((n) => n > 0)).toHaveLength(YEAR.active_days);
  });
});
