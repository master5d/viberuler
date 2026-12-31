import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

/**
 * The question is written to stdout, so stdin and stdout must both be terminals.
 * stderr does not count: with `2>err.log` the user still sees the question.
 */
export function isInteractive(input: { isTTY?: boolean }, output: { isTTY?: boolean }): boolean {
  return Boolean(input.isTTY && output.isTTY);
}

/** Host of the board for the question, or null when the base URL is unusable. */
export function boardHost(apiBase: string): string | null {
  try {
    const u = new URL(apiBase);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.host ? u.host : null;
  } catch {
    return null;
  }
}

/** Answers that publish. Enter alone is a yes: the question says so. */
export function isYes(answer: string | null): boolean {
  if (answer === null) return false;
  const a = answer.trim().toLowerCase();
  return a === '' || a === 'y' || a === 'yes';
}

/**
 * A scan can take a minute. An Enter pressed during it waits in the terminal
 * buffer and would answer a question the user has not seen yet. Drop that input.
 */
export async function drainInput(input: Readable, ms = 60): Promise<void> {
  const drop = (): void => {};
  input.on('data', drop);
  input.resume();
  await new Promise((r) => setTimeout(r, ms));
  input.off('data', drop);
  input.pause();
}

/**
 * Ask one question. Returns null when the input closes without an answer
 * (Ctrl+C, Ctrl+D): a closed terminal is never a yes.
 */
export async function askLine(
  question: string,
  input: Readable = process.stdin,
  output: Writable = process.stdout,
): Promise<string | null> {
  await drainInput(input);
  // readline never emits 'close' on a stream that has already ended.
  if (input.readableEnded || input.destroyed) return null;
  const rl = createInterface({ input, output });
  return new Promise((resolve) => {
    let answer: string | null = null;
    rl.on('close', () => resolve(answer));
    rl.question(question, (a) => {
      answer = a;
      rl.close();
    });
  });
}
