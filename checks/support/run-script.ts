import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

export type ScriptRun = {
  /** `null` when a signal ended the process, for example the timeout. */
  exitCode: number | null;
  stdout: string;
  stderr: string;
};

/**
 * Runs a script of this repository in a new Node.js process and waits for that process to end. The
 * checks run workers this way, so that a worker can die without taking the test or the CRM simulator
 * with it.
 */
export async function runScript(script: URL, args: string[]): Promise<ScriptRun> {
  const child = spawn(process.execPath, [fileURLToPath(script), ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
  });
  const [stdout, stderr, [exitCode]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, 'exit') as Promise<[number | null]>,
  ]);
  return { exitCode, stdout, stderr };
}
