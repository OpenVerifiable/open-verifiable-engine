/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Server Command
 * 
 * Starts the C2PA API server
 */

import chalk from 'chalk';

export async function serverCommand(options: { port: string; host: string }) {
  console.log(chalk.bold.cyan('\n🚀 Starting OVE C2PA Server\n'));
  
  // Import and start the server
  const { join } = await import('node:path');
  const serverPath = join(process.cwd(), 'server.ts');
  
  process.env.PORT = options.port;
  process.env.HOST = options.host;
  
  // Dynamic import server
  try {
    await import(serverPath);
  } catch (error) {
    console.error(chalk.red('❌ Failed to start server:'), (error as Error).message);
    process.exit(1);
  }
}

