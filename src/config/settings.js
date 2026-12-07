import 'dotenv/config';
import { z } from 'zod';

const boolFromEnv = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
  DATABASE_URL: z.string().optional(),
  PGHOST: z.string().optional(),
  PGPORT: z.string().optional(),
  PGUSER: z.string().optional(),
  PGPASSWORD: z.string().optional(),
  PGDATABASE: z.string().optional(),
  ADMIN_IDS: z.string().default(''),
  /** Comma-separated channel chat ids for auto-react allowlist. Empty = all (except blacklist). */
  CHANNEL_REACT_IDS: z.string().default(''),
  /** Comma-separated channel chat ids that must never get auto-react. */
  CHANNEL_REACT_BLACKLIST: z.string().default(''),
  /** Delay before reacting to a channel post, in milliseconds. Default: 60000 (1 min). */
  CHANNEL_REACT_DELAY_MS: z.coerce.number().int().min(0).default(60_000),
  /** Telegram chat/channel id for join/leave logs (e.g. -100xxxxxxxxxx). */
  LOG_CHANNEL_ID: z.string().default(''),

  /** File share global toggles & limits */
  FILE_SHARE_ENABLED: boolFromEnv,
  /** Link lifetime in days. 0 = never expires. Default 7. */
  FILE_SHARE_TTL_DAYS: z.coerce.number().int().min(0).default(7),
  /** Max downloads per link. 0 = unlimited. Default 100. */
  FILE_SHARE_MAX_DOWNLOADS: z.coerce.number().int().min(0).default(100),
  /** If true, deactivate share right after a successful delivery. */
  FILE_SHARE_DELETE_AFTER_SEND: boolFromEnv,

  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  RATE_LIMIT_GENERAL: z.coerce.number().default(20),
  RATE_LIMIT_LIGHT: z.coerce.number().default(10),
  RATE_LIMIT_EXPENSIVE: z.coerce.number().default(3),
  RATE_LIMIT_CONCURRENT: z.coerce.number().default(2),
  MAINTENANCE_MODE: boolFromEnv,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(parsed.error.format());
  process.exit(1);
}

const env = parsed.data;

function parseIdList(raw) {
  return String(raw || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
    .map((id) => Number(id))
    .filter((id) => !Number.isNaN(id));
}

const adminIds = parseIdList(env.ADMIN_IDS);
const channelReactIds = parseIdList(env.CHANNEL_REACT_IDS);
const channelReactBlacklist = parseIdList(env.CHANNEL_REACT_BLACKLIST);

const logChannelRaw = env.LOG_CHANNEL_ID.trim();
const logChannelId = logChannelRaw ? Number(logChannelRaw) : null;

// FILE_SHARE_ENABLED defaults to true when unset
const fileShareEnabled =
  process.env.FILE_SHARE_ENABLED === undefined || process.env.FILE_SHARE_ENABLED === ''
    ? true
    : Boolean(env.FILE_SHARE_ENABLED);

export const settings = {
  botToken: env.BOT_TOKEN,
  databaseUrl: env.DATABASE_URL,
  pg: {
    host: env.PGHOST || 'localhost',
    port: Number(env.PGPORT) || 5432,
    user: env.PGUSER || 'postgres',
    password: env.PGPASSWORD || '',
    database: env.PGDATABASE || 'toolbox_bot',
  },
  adminIds,
  channelReactIds,
  channelReactBlacklist,
  channelReactDelayMs: env.CHANNEL_REACT_DELAY_MS,
  logChannelId: logChannelId && !Number.isNaN(logChannelId) ? logChannelId : null,
  fileShare: {
    enabled: fileShareEnabled,
    ttlDays: env.FILE_SHARE_TTL_DAYS,
    maxDownloads: env.FILE_SHARE_MAX_DOWNLOADS,
    deleteAfterSend: Boolean(env.FILE_SHARE_DELETE_AFTER_SEND),
  },
  nodeEnv: env.NODE_ENV,
  logLevel: env.LOG_LEVEL,
  isProduction: env.NODE_ENV === 'production',
  isDev: env.NODE_ENV === 'development',
  rateLimits: {
    general: env.RATE_LIMIT_GENERAL,
    light: env.RATE_LIMIT_LIGHT,
    expensive: env.RATE_LIMIT_EXPENSIVE,
    concurrent: env.RATE_LIMIT_CONCURRENT,
  },
  maintenanceMode: env.MAINTENANCE_MODE || false,
  defaultLanguage: 'fa',
  supportedLanguages: ['fa', 'en'],
  maxInputLength: 8000,
  maxHistoryItems: 50,
  paginationSize: 8,
};

export default settings;
