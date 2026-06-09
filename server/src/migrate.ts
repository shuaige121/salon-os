import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool } from './db.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  const sql = await readFile(join(dir, f), 'utf8');
  await pool.query(sql);
  console.log('applied migration:', f);
}
await pool.end();
console.log('migrations done');
