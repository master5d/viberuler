/** One simple command of a shell line, quotes removed. */
export interface Cmd {
  words: string[];
  /** Targets of `>` and `>>`. */
  writes: { path: string; append: boolean }[];
  /** Body of a here-document fed to it. */
  heredoc?: string;
  /** The separator after it: `|`, `&&`, `;`, a newline… */
  sep: string;
}

const MAX_DEPTH = 40;

/**
 * Splits a bash or PowerShell line into simple commands in one linear pass.
 * Not a full shell grammar: it knows quotes, comments, redirects, here-documents,
 * PowerShell here-strings and `$( … )` — enough to tell a command from text
 * that only talks about one. Commands inside `$( … )` come before the outer one.
 * Throws when a quote or a here-document never ends: the rest was not understood.
 */
export function scanShell(src: string, powershell = false): Cmd[] {
  const escape = powershell ? '`' : '\\';
  const closing = (ch: string, from: number): number => {
    const at = src.indexOf(ch, from);
    if (at === -1) throw new Error('open quote');
    return at;
  };
  const out: Cmd[] = [];
  let i = 0;

  const scan = (depth: number): Cmd[] => {
    if (depth > MAX_DEPTH) throw new Error('nested too deep');
    const own: Cmd[] = [];
    let cur: Cmd = { words: [], writes: [], sep: '' };
    let word: string | null = null;
    let role: 'word' | 'write' | 'append' | 'skip' = 'word';
    let parens = 0;
    const pending: { tag: string; indented: boolean; cmd: Cmd }[] = [];

    const endWord = (): void => {
      if (word === null) return;
      if (role === 'word') cur.words.push(word);
      else if (role !== 'skip') cur.writes.push({ path: word, append: role === 'append' });
      word = null;
      role = 'word';
    };
    const endCmd = (sep: string): void => {
      endWord();
      if (cur.words.length > 0 || cur.writes.length > 0) {
        cur.sep = sep;
        own.push(cur);
        out.push(cur);
      }
      cur = { words: [], writes: [], sep: '' };
    };
    const substitution = (): string => {
      i += 2; // `$(`
      const inner = scan(depth + 1);
      return inner.length === 1 ? (printedBy(inner[0]!) ?? '$()') : '$()';
    };

    while (i < src.length) {
      const ch = src[i]!;
      const next = src[i + 1];
      if (ch === '\n') {
        endWord();
        i++;
        for (const { tag, indented, cmd } of pending.splice(0)) {
          const start = i;
          let end = -1;
          while (i < src.length) {
            const nl = src.indexOf('\n', i);
            const stop = nl === -1 ? src.length : nl;
            const line = stop - i < tag.length + 200 ? src.slice(i, stop).replace(/\r$/, '') : '';
            const isTag = (indented ? line.replace(/^\t+/, '') : line) === tag;
            if (isTag) end = i;
            i = nl === -1 ? src.length : nl + 1;
            if (isTag) break;
          }
          if (end === -1) throw new Error('open here-document');
          cmd.heredoc = src.slice(start, end);
        }
        // The line break itself must survive a body that ran up to it.
        endCmd('\n');
      } else if (ch === ' ' || ch === '\t' || ch === '\r') {
        endWord();
        i++;
      } else if (ch === escape && (next === '\n' || (next === '\r' && src[i + 2] === '\n'))) {
        endWord();
        i += next === '\r' ? 3 : 2;
      } else if (ch === escape && next !== undefined && ` "'$\\;&|()<>#`.includes(next)) {
        word = (word ?? '') + next;
        i += 2;
      } else if ((ch === "'" || ch === '"') && word === '@' && (next === '\n' || next === '\r')) {
        const from = src.indexOf('\n', i) + 1;
        const close = closing(`\n${ch}@`, from - 1);
        word = src.slice(from, Math.max(from, close));
        i = close + 3;
      } else if (ch === '$' && next === "'" && !powershell) {
        const from = i + 2; // $'it\'s'
        for (i = from; i < src.length && src[i] !== "'"; ) i += src[i] === '\\' ? 2 : 1;
        if (i >= src.length) throw new Error('open quote');
        word = (word ?? '') + src.slice(from, i++).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
      } else if (ch === "'") {
        const close = closing("'", i + 1);
        word = (word ?? '') + src.slice(i + 1, close);
        i = close + 1;
      } else if (ch === '"') {
        const parts: string[] = [];
        i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === escape && '"\\$`'.includes(src[i + 1] ?? ' ')) {
            parts.push(src[i + 1]!);
            i += 2;
          } else if (src[i] === '$' && src[i + 1] === '(') {
            parts.push(substitution());
          } else {
            const from = i++;
            while (i < src.length && !'"\\`$'.includes(src[i]!)) i++;
            parts.push(src.slice(from, i));
          }
        }
        if (i >= src.length) throw new Error('open quote');
        i++;
        word = (word ?? '') + parts.join('');
      } else if (ch === '$' && next === '(') {
        const text = substitution();
        word = (word ?? '') + text;
      } else if (ch === '#' && word === null) {
        const nl = src.indexOf('\n', i);
        i = nl === -1 ? src.length : nl;
      } else if (ch === '>' || (ch === '&' && next === '>')) {
        if (word !== null && /^\d+$/.test(word)) word = null; // `2>`
        endWord();
        i += ch === '&' ? 2 : 1;
        const append = src[i] === '>';
        if (append || src[i] === '|') i++;
        if (src[i] === '&') {
          i++;
          while (i < src.length && /[\d-]/.test(src[i]!)) i++;
        } else {
          role = append ? 'append' : 'write';
        }
      } else if (ch === '<') {
        endWord();
        const here = !powershell && src.startsWith('<<', i) && src[i + 2] !== '<'
          ? /^<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([A-Za-z_][\w.-]*))/.exec(src.slice(i, i + 80))
          : null;
        if (here) {
          pending.push({ tag: (here[2] ?? here[3] ?? here[4])!, indented: here[1] === '-', cmd: cur });
          i += here[0].length;
        } else {
          while (src[i] === '<') i++;
          role = 'skip';
        }
      } else if (ch === ';' || ch === '&' || ch === '|') {
        const two = next === ch;
        endCmd(two ? ch + ch : ch);
        i += two ? 2 : 1;
      } else if (ch === '(') {
        endCmd('(');
        parens++;
        i++;
      } else if (ch === ')') {
        endCmd(')');
        i++;
        if (parens === 0 && depth > 0) return own;
        parens = Math.max(0, parens - 1);
      } else {
        const from = i++;
        while (i < src.length && !/[\s\\`'"$#<>;&|()]/.test(src[i]!)) i++;
        word = (word ?? '') + src.slice(from, i);
      }
    }
    endCmd('');
    return own;
  };

  scan(0);
  return out;
}

/** Text a command prints, when the line itself says so: `cat <<EOF`, `echo`, `printf`. */
export function printedBy(c: Cmd): string | undefined {
  const [name, ...args] = c.words;
  if (name === 'cat' && args.length === 0) return c.heredoc;
  if (name === 'echo') return args.filter((a) => !/^-[neE]+$/.test(a)).join(' ');
  if (name === 'printf') {
    const format = args[0] ?? '';
    return (/^%s/.test(format) ? (args[1] ?? '') : format).replace(/\\n/g, '\n');
  }
  return undefined;
}
