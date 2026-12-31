// Every open source project of the lab, in one place. The page is built from this
// list; to add a release, add an entry. test/projects.test.ts refuses an entry
// without a link, a licence or a date.
//
// No version numbers, stars or download counts here: they go stale in silence.

interface Base {
  /** Anchor on the page. */
  id: string;
  name: string;
  /** Source repository. */
  url: string;
  licence: 'MIT' | 'Apache 2.0' | 'CC BY 4.0';
  /** The day the public repository opened, US Central time. */
  opened: string;
  /** Row of the label above the ruler, 0 is the top. Keeps close dates from overlapping. */
  row: number;
}

export interface Tool extends Base {
  group: 'tool';
  question: string;
  answer: string;
  command: string;
  registry: 'npm' | 'PyPI';
}

export interface App extends Base {
  group: 'app';
  text: string;
  built: string;
  image?: { src: string; alt: string; width: number; height: number };
  link?: { label: string; href: string };
}

export interface ShelfItem extends Base {
  group: 'shelf';
  text: string;
  note?: string;
}

export type Project = Tool | App | ShelfItem;

const gh = (repo: string): string => `https://github.com/master5d/${repo}`;

export const PROJECTS: Project[] = [
  {
    group: 'tool', id: 'viberuler', name: 'viberuler', url: gh('viberuler'), licence: 'MIT', opened: '2026-07-07', row: 6,
    question: 'How many tokens does a dollar buy you, and did anything ship?',
    answer: 'Reads your agent logs and your git history on your own machine. Prints a scorecard. Nothing is sent unless you submit it.',
    command: 'npx viberuler', registry: 'npm',
  },
  {
    group: 'tool', id: 'mnemogate', name: 'mnemogate', url: gh('mnemogate'), licence: 'MIT', opened: '2026-12-25', row: 3,
    question: 'Did your agent just save something false to its memory?',
    answer: 'Holds a doubtful note in quarantine until you decide, and keeps a hash-chained record of what was let in.',
    command: 'pipx install mnemogate', registry: 'PyPI',
  },
  {
    group: 'tool', id: 'basanite', name: 'basanite', url: gh('basanite'), licence: 'MIT', opened: '2026-12-28', row: 2,
    question: 'The agent made it faster. Is the answer still right?',
    answer: 'Runs old and new Python code on random inputs, compares every answer, then measures the time. A wrong answer is never a win.',
    command: 'pipx install basanite', registry: 'PyPI',
  },
  {
    group: 'tool', id: 'lastcopy', name: 'lastcopy', url: gh('lastcopy'), licence: 'MIT', opened: '2026-12-28', row: 1,
    question: 'You are about to wipe a laptop. What exists only on its disk?',
    answer: 'Checks every Git repository against its server. Three possible answers: safe to wipe, do not wipe, not checked.',
    command: 'pipx install lastcopy', registry: 'PyPI',
  },
  {
    group: 'tool', id: 'awesome-checkup', name: 'awesome-checkup', url: gh('awesome-checkup'), licence: 'MIT', opened: '2026-10-07', row: 5,
    question: 'Which parts of your lab work, and which only worked once?',
    answer: 'Scores a one-person agentic lab from stage 0, absent, to stage 5, exemplary. Every item comes from a failure or a published standard.',
    command: 'npx awesome-checkup', registry: 'npm',
  },
  {
    group: 'app', id: 'mindmap', name: 'SOVRN MindMap', url: gh('sovern-mindmap'), licence: 'Apache 2.0', opened: '2026-12-30', row: 0,
    text: 'One board, six views: mind map, diagram, priority matrix, timeline, Kanban and outline. Runs in the browser or on the desktop.',
    built: 'TypeScript, Tauri',
    image: { src: '/img/mindmap.webp', alt: 'MindMap editor with a community garden project split into three branches', width: 1200, height: 701 },
    link: { label: 'Open the live editor', href: 'https://master5d.github.io/sovern-mindmap/' },
  },
  {
    group: 'app', id: 'bulat', name: 'Bulat', url: gh('bulat'), licence: 'MIT', opened: '2026-11-10', row: 4,
    text: 'Production management for small steel-fabrication shops. Shows what each order earns while it is still on the floor. Demo data in the picture.',
    built: 'Python, React, PostgreSQL. Interface in Russian',
    image: { src: '/img/bulat.webp', alt: 'Bulat morning screen in Russian with demo data: start-up checklist and month profit', width: 1200, height: 750 },
  },
  {
    group: 'app', id: 'echo', name: 'Echo', url: gh('echo'), licence: 'MIT', opened: '2026-12-22', row: 6,
    text: 'Dictation into any window, recognised on your own computer. Tuned for Russian, English and the mix of the two. A fork of Handy.',
    built: 'Rust, Tauri. Source only, no installer yet',
  },
  {
    group: 'app', id: 'melori', name: 'Melori', url: gh('melori'), licence: 'MIT', opened: '2026-12-22', row: 5,
    text: 'A record of one-to-one sessions for coaches and counsellors. Checks the client’s consent before it stores or analyses anything.',
    built: 'Rust, Python. Source only, no installer yet',
  },
  {
    group: 'app', id: 'videofab', name: 'videofab', url: gh('videofab'), licence: 'MIT', opened: '2026-12-22', row: 4,
    text: 'Command-line stations that turn a long recording into short vertical clips, plus a page where a person approves each one.',
    built: 'Node.js, ffmpeg',
  },
  {
    group: 'shelf', id: 'design-skills', name: 'claude-design-skills', url: gh('claude-design-skills'), licence: 'MIT', opened: '2026-03-27', row: 6,
    text: 'Six design skills by three authors for Claude Code, bundled for engineers who ship interfaces without a designer.',
  },
  {
    group: 'shelf', id: 'inspo', name: 'inspo', url: gh('inspo'), licence: 'CC BY 4.0', opened: '2026-10-02', row: 6,
    text: '428 hand-collected links for designers and makers, sorted by medium and checked for rot.',
  },
  {
    group: 'shelf', id: 'synergify', name: 'synergify-platform', url: gh('synergify-platform'), licence: 'MIT', opened: '2026-08-06', row: 5,
    text: 'A learning platform with its courses kept as data. Runs the vibe-coding course Tochka Sborki.',
    note: 'TypeScript. Courses in Russian',
  },
];
