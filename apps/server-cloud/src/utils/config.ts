import { writeFile } from 'fs/promises';
import { join } from 'path';

export async function saveLogtoConfig(appId: string): Promise<void> {
  const envPath = join(process.cwd(), '.env.local');
  const content = `VITE_LOGTO_APP_ID=${appId}\n`;
  
  await writeFile(envPath, content, 'utf-8');
}


















