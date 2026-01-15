import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

/**
 * Best-effort process detector for local dev UX.
 * We keep it simple and robust: if the command isn't available, we just return false.
 */
export async function checkProcessRunning(pattern: string): Promise<boolean> {
  try {
    const { stdout } = await execAsync(`ps aux | grep "${pattern}" | grep -v grep`);
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

export async function isPortInUse(port: number): Promise<boolean> {
  try {
    // lsof is common on mac/linux; if not present, we'll just return false.
    const { stdout } = await execAsync(`lsof -ti:${port}`);
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}




















