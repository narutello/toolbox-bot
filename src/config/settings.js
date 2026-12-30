import 'dotenv/config';
import { z } from 'zod';

const boolFromEnv = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const DEFAULT_REACT_EMOJIS = ['❤', '😍', '👍', '🔥', '👏'];

const envSchema = z.object({
  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
  /**
   * Extra bot tokens (comma or newline separated).
   * These run as lightweight channel-reactors only — not the full toolbox UI.
   * Example: BOT_TOKENS=123:AAA,456:BBB
   */
  BOT_TOKENS: z.string().default(''),
  DATABASE_URL: z.string().optional(),
  PGHOST: z.string().optional(),
  PGPORT: z.string().optional(),
  PGUSER: z.string().optional(),
  PGPASSWORD: z.string().optional(),
  PGDATABASE: z.string().optional(),
  ADMIN_IDS: z.string().default(''),
  CHANNEL_REACT_IDS: z.string().default(''),
  CHANNEL_REACT_BLACKLIST: z.string().default(''),
  /** Delay before the first reaction (order 0). Later bots: DELAY * FACTOR^order */
  CHANNEL_REACT_DELAY_MS: z.coerce.number().int().min(0).default(30_000),
  /**
   * Multiply delay for each next bot.
   * order0=DELAY, order1=DELAY*FACTOR, order2=DELAY*FACTOR^2, ...
   * Default 1.5. Set 1 for everyone at the same DELAY (use STAGGER for fixed gaps).
   */
  CHANNEL_REACT_DELAY_FACTOR: z.coerce.number().min(1).default(1.5),
  /** Fixed extra gap between bots when FACTOR is 1. Otherwise ignored for spacing. */
  CHANNEL_REACT_STAGGER_MS: z.coerce.number().int().min(0).default(0),
  /** Comma-separated reaction emojis. Default: ❤,😍,👍,🔥,👏 */
  CHANNEL_REACT_EMOJIS: z.string().default(''),
  LOG_CHANNEL_ID: z.string().default(''),

  FILE_SHARE_ENABLED: boolFromEnv,
  FILE_SHARE_TTL_DAYS: z.coerce.number().int().min(0).default(7),
  FILE_SHARE_MAX_DOWNLOADS: z.coerce.number().int().min(0).default(100),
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

function parseTokenList(raw) {
  return String(raw || '')
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function parseEmojiList(raw) {
  const list = String(raw || '')
    .split(/[,\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  return list.length ? list : DEFAULT_REACT_EMOJIS;
}

const adminIds = parseIdList(env.ADMIN_IDS);
const channelReactIds = parseIdList(env.CHANNEL_REACT_IDS);
const channelReactBlacklist = parseIdList(env.CHANNEL_REACT_BLACKLIST);
const channelReactEmojis = parseEmojiList(env.CHANNEL_REACT_EMOJIS);

const primaryToken = env.BOT_TOKEN.trim();
const extraTokens = parseTokenList(env.BOT_TOKENS).filter((t) => t !== primaryToken);
const seen = new Set([primaryToken]);
const uniqueExtra = [];
for (const t of extraTokens) {
  if (!seen.has(t)) {
    seen.add(t);
    uniqueExtra.push(t);
  }
}

const logChannelRaw = env.LOG_CHANNEL_ID.trim();
const logChannelId = logChannelRaw ? Number(logChannelRaw) : null;

const fileShareEnabled =
  process.env.FILE_SHARE_ENABLED === undefined || process.env.FILE_SHARE_ENABLED === ''
    ? true
    : Boolean(env.FILE_SHARE_ENABLED);

export const settings = {
  botToken: primaryToken,
  reactorTokens: uniqueExtra,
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
  channelReactDelayFactor: env.CHANNEL_REACT_DELAY_FACTOR,
  channelReactStaggerMs: env.CHANNEL_REACT_STAGGER_MS,
  channelReactEmojis,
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
