<div align="center">

# My Finances

**A personal finance tracker that handles more than one currency, and keeps your data in your own database.**

Accounts, income, expenses, transfers with real exchange amounts, monthly reports. Works in the browser and on your phone, no app store.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-47%20passing-brightgreen.svg)](tests)
[![Languages](https://img.shields.io/badge/languages-7-blue.svg)](#languages)
[![Made with](https://img.shields.io/badge/vanilla%20JS-Supabase-3ecf8e.svg)](#stack)

**[Live demo](https://allmyfinances.vercel.app)** · [Русская версия](README.ru.md)

<img src="docs/img/home.png" alt="Overview screen: balance card, accounts, monthly income and expenses" width="860">

</div>

## Why this exists

Most finance apps assume one currency. If you live with two (say UZS and USD) you end up with a spreadsheet. This app was built for exactly that case: every account has its own currency, nothing is silently summed across currencies, and when you exchange money you enter **both** amounts, so your real rate is recorded instead of a guess.

It started as a tool for one person, which is why it is small, fast and has no feature you have to learn before using it.

## Features

- **Several accounts**: cards, cash, savings, each in its own currency.
- **Income, expenses and transfers**, including UZS/USD exchange with both amounts.
- **Edit and delete** any transaction, balances recalculate.
- **Monthly overview**: income, expenses, net, a spending calendar with darker days for bigger spending.
- **Spending limits** per month and currency.
- **Search and filters** by account, type and category.
- **Export** to CSV, JSON and Excel.
- **Daily backups** of your financial records into a private storage bucket.
- **Light and dark theme**, responsive layout, works well on a phone.
- **Telegram launcher**: a tiny bot that opens the app inside Telegram.
- **Demo mode**: try everything without signing up. Demo data lives in memory only.

### Languages

Русский, English, Español, Français, Deutsch, Português, Italiano.

<div align="center">
<img src="docs/img/reports.png" alt="Reports screen with the spending calendar" width="560">
&nbsp;
<img src="docs/img/mobile-home.png" alt="Mobile overview" width="190">
</div>

## Try it in a minute

The quickest way is the [live demo](https://allmyfinances.vercel.app). To run it yourself, you do not need a backend: the demo button works offline.

```sh
git clone https://github.com/marva3/My-Finances.git
cd My-Finances
npm ci
npm run build
python3 -m http.server 8080 -d dist
```

Open http://localhost:8080 and press **View demo**. Signing in will not work until you connect your own Supabase project (see below).

## Security and privacy

- Every user's data is isolated with Postgres **row level security**; ownership is checked on accounts and transactions.
- Money is stored as **integers in minor units** (cents), never floats. Different currencies are never added together without a rate.
- The browser only ever holds the Supabase **publishable** key. The service role key lives only in server-side Edge Functions.
- Passwords are handled by Supabase Auth (hashed), the app never stores them.
- Backups are private; anonymous users cannot read them.

The repository has been scanned for secrets across its full history. There are none, only the public Supabase publishable key.

## Run your own copy

The app talks to a Supabase project and is deployed as static files (any static host works; Vercel is what it was built for).

1. Create a [Supabase](https://supabase.com) project.
2. Apply the SQL in [`supabase/migrations`](supabase/migrations) in filename order.
3. Deploy the functions in [`supabase/functions`](supabase/functions) and set `SUPABASE_SERVICE_ROLE_KEY` as a function secret.
4. Replace the values that point at the original project. They are all in this list:

| File | What to change |
|---|---|
| `src/app.js` | Supabase URL and publishable key (top of the file) |
| `src/auth.js` | `AUTH_HOST`, your project host |
| `src/advertising.js` | AdSense IDs, or stop calling `syncAdvertisement` to run without ads |
| `api/telegram-report.js`, `api/telegram-setup.js` | Supabase URL and publishable key |
| `api/telegram.js`, `scripts/configure-telegram.mjs` | `APP_URL`, where your copy is hosted |
| `supabase/functions/password-account/index.ts` | publishable key and the list of allowed origins |
| `supabase/config.toml` | `project_id` |

5. `npm run build`, then deploy the `dist/` folder.

The test fixtures use the original project host in a few places. If you change the URL, search the `tests/` folder for it and update those lines.

To enable the Telegram launcher, see [docs/TELEGRAM.md](docs/TELEGRAM.md).

## Stack

Plain JavaScript (no framework), [esbuild](https://esbuild.github.io), Supabase (Postgres, Auth, Edge Functions, Storage), ExcelJS for export, Vercel for hosting. Tests run on `node:test` with jsdom.

```sh
npm test      # 47 tests
npm run build # output in dist/
```

## Project layout

```
src/          the app (UI, finance logic, i18n, reports, export)
api/          serverless functions (Telegram)
supabase/     migrations and edge functions
tests/        unit, UI (jsdom) and SQL isolation tests
docs/         Telegram setup, screenshots
```

## Contributing

Issues and pull requests are welcome. Good places to start:

- a language you speak that is missing, or a translation that reads oddly;
- moving the project-specific values from the table above into one config file;
- an import from CSV or a bank statement;
- recurring transactions.

Please run `npm test` before opening a pull request.

## License

[MIT](LICENSE). Use it, change it, host it for yourself.

If it saves you from a spreadsheet, a star on the repo is a nice way to say so.
