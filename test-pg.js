
import { Client } from 'pg';

const client = new Client({
  connectionString: 'postgres://postgres:password@127.0.0.1:5432/originvault',
});

async function test() {
  try {
    await client.connect();
    console.log('✅ Connected to Postgres successfully');
    const res = await client.query('SELECT NOW()');
    console.log('Time:', res.rows[0]);
    await client.end();
  } catch (err) {
    console.error('❌ Connection failed:', err);
  }
}

test();

