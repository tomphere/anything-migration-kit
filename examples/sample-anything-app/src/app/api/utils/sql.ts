import { neon } from '@neondatabase/serverless';

// Simulated Create.xyz / Anything managed Postgres helper
const connectionString = process.env.ANYTHING_DATABASE_URL;

if (!connectionString) {
  throw new Error('Missing ANYTHING_DATABASE_URL environment variable');
}

const sql = neon(connectionString);

export default sql;
