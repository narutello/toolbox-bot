# Toolbox Bot

Production-ready Telegram utility bot with Persian & English support.

A modular platform providing 26+ everyday tools (password generator, JSON tools, converters, calculators, QR codes, and more) through a clean Telegram interface.

## Features

- **26 utility tools** across Security, Developer, Text, Generators, and Utility categories
- **Bilingual**: Persian (default) and English
- **Favorites & History** (metadata only — no sensitive data stored)
- **Admin panel**: stats, user search, tool enable/disable, maintenance mode, broadcast
- **Rate limiting** (in-memory token bucket)
- **PostgreSQL** with migrations and connection pooling
- **Modular tool registry** — add new tools without touching core code
- **Long polling** deployment (no webhook required)

## Architecture

```
src/
  index.js          # Entry point
  bot.js            # Bot setup & middleware
  config/           # Settings & env validation
  core/             # Tool registry
  commands/         # User-facing handlers
  admin/            # Admin panel
  tools/            # Tool implementations by category
  database/         # Connection, migrations, repositories
  services/         # Business logic
  middleware/       # Auth, rate limit, user
  locales/          # fa.js / en.js
  utils/            # Crypto, keyboard, logger
tests/
  unit/
```

## Requirements

- Node.js 20+ (LTS)
- PostgreSQL 14+
- Telegram Bot Token from [@BotFather](https://t.me/BotFather)

## Installation

```bash
git clone https://github.com/narutello/toolbox-bot.git
cd toolbox-bot
npm install
cp .env.example .env
# Edit .env with your BOT_TOKEN, DATABASE_URL, ADMIN_IDS
```

## Environment Configuration

See `.env.example`. Required variables:

| Variable     | Description                          |
|--------------|--------------------------------------|
| BOT_TOKEN    | Telegram bot token                   |
| DATABASE_URL | PostgreSQL connection string         |
| ADMIN_IDS    | Comma-separated Telegram user IDs    |

## PostgreSQL Setup

```bash
# Create database
createdb toolbox_bot

# Run migrations
npm run migrate

# Check status
npm run migrate:status
```

## Running

```bash
# Production
npm start

# Development (auto-restart)
npm run dev

# Tests
npm test
```

## Adding a New Tool

1. Create a file under `src/tools/<category>/myTool.js`
2. Call `registerTool({ id, category, validate?, execute })`
3. Add localized strings in `src/locales/fa.js` and `en.js` under `tools.my_tool_id`
4. Import the file in `src/tools/index.js`

The registry automatically exposes the tool in the correct menu.

## Admin

- Set your Telegram ID in `ADMIN_IDS`
- Use `/admin` command
- Roles: `owner` (full) and `admin` (restricted)

## Deployment

Works on any Node.js host or Pterodactyl panel:

```bash
npm install --production
npm run migrate
npm start
```

Use a process manager (PM2, systemd, or panel restart policy).

**Note:** In-memory rate limiting is per process. For multi-instance deployments, add a shared store (Redis) or keep a single instance.

## Security Notes

- Secrets stay in environment variables
- Passwords and sensitive tool inputs are never stored
- Parameterized SQL queries
- HTML escaping for Telegram output
- Input size limits
- Cryptographically secure random generation

## License

MIT
