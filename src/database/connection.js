import pg from 'pg';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

let pool = null;

export function getPool() {
  if (pool) return pool;

  const config = settings.databaseUrl
    ? { connectionString: settings.databaseUrl, max: 10, idleTimeoutMillis: 30000 }
    : {
        host: settings.pg.host,
        port: settings.pg.port,
        user: settings.pg.user,
        password: settings.pg.password,
        database: settings.pg.database,
        max: 10,
        idleTimeoutMillis: 30000,
      };

  pool = new Pool(config);

  pool.on('error', (err) => {
    logger.error('Unexpected database pool error', { error: err.message });
  });

  return pool;
}

export async function query(text, params = []) {
  const p = getPool();
  const start = Date.now();
  try {
    const result = await p.query(text, params);
    const duration = Date.now() - start;
    if (duration > 3000) {
      logger.warn(`Slow query (${duration}ms)`, {
        sql: text.replace(/\s+/g, ' ').slice(0, 80),
      });
    }
    return result;
  } catch (err) {
    logger.error('Database query error', {
      error: err.message,
      sql: text.replace(/\s+/g, ' ').slice(0, 80),
    });
    throw err;
  }
}

export async function withTransaction(fn) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('Database pool closed');
  }
}

export default { getPool, query, withTransaction, closePool };
