#!/usr/bin/env tsx
/**
 * OVE C2PA HTTP API — entrypoint (listens on PORT).
 */

import { createEngineServer } from './src/server-app.js';

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';

async function main() {
  try {
    const fastify = await createEngineServer();
    await fastify.listen({ port: PORT, host: HOST });
    console.log('');
    console.log('OVE Server Running');
    console.log('==================');
    console.log(`URL: http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/health`);
    console.log('');
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  console.log('\nShutting down...');
  process.exit(0);
});

main();
