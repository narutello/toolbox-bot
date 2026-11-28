import { readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, query, closePool } from './connection.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, 'migrations');

async function ensureMigrationsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function getAppliedVersions() {
  const res = await query('SELECT version FROM schema_migrations ORDER BY version');
  return new Set(res.rows.map((r) => r.version));
}

async function getMigrationFiles() {
  const files = await readdir(migrationsDir);
  return files
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => {
      const match = f.match(/^(\d+)/);
      return { version: match ? Number(match[1]) : 0, file: f };
    })
    .filter((m) => m.version > 0);
}

async function applyMigration(version, file) {
  const sql = await readFile(join(migrationsDir, file), 'utf8');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [
      version,
    ]);
    await client.query('COMMIT');
    logger.info(`Applied migration ${version}: ${file}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await ensureMigrationsTable();
  const applied = await getAppliedVersions();
  const migrations = await getMigrationFiles();

  let appliedCount = 0;
  for (const m of migrations) {
    if (!applied.has(m.version)) {
      await applyMigration(m.version, m.file);
      appliedCount++;
    }
  }

  if (appliedCount === 0) {
    logger.info('No new migrations to apply');
  } else {
    logger.info(`Applied ${appliedCount} migration(s)`);
  }
}

async function status() {
  await ensureMigrationsTable();
  const applied = await getAppliedVersions();
  const migrations = await getMigrationFiles();

  console.log('Migration status:');
  for (const m of migrations) {
    const status = applied.has(m.version) ? '✓ applied' : '✗ pending';
    console.log(`  ${m.version}: ${m.file} [${status}]`);
  }
}

// Allow running as standalone script
const isMain = process.argv[1] && process.argv[1].endsWith('migrate.js');

if (isMain) {
  const args = process.argv.slice(2);
  const showStatus = args.includes('--status');

  try {
    if (showStatus) {
      await status();
    } else {
      await migrate();
    }
  } catch (err) {
    logger.error('Migration failed', { error: err.message });
    process.exit(1);
  } finally {
    await closePool();
  }
}
