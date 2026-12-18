# opencourse

Course registration for municipalities. Citizens browse free courses and apply online without an account; directorate staff register people at the desk and run waitlists, lotteries, attendance, SMS and certificates. Online and desk applications go through the same server-side rules and write to the same records.

- **Public site** in Türkçe, Kurmancî and Zazakî (`/tr`, `/kmr`, `/zza`), mobile first, with an accessibility menu (text size, high contrast, simple view). Each Kurdish language can be switched off.
- **Staff area** at `/login` and `/dashboard`, in Turkish, with password plus SMS code login. Each user sees only their own directorate's data, and the server enforces it.
- **First-run setup** at `/setup`: organisation name per language, logo, languages, the first administrator and an SMS test.

## Used by

| Municipality | Site |
| --- | --- |
| Bağlar Belediyesi (Diyarbakır) | [kurs.baglar.bel.tr](https://kurs.baglar.bel.tr) |

Running it somewhere? Open a pull request to add your municipality.

## Try it

Needs Node 26 and pnpm 12. pnpm installs only packages published at least a day ago and runs no dependency install scripts unless `allowBuilds` in `pnpm-workspace.yaml` permits them; keep both defaults.

```sh
pnpm install
cp .env.example .env.local     # set SMS_SHOW_CODES=true to see login codes on screen while SMS is mocked
pnpm db:seed                   # a fictional "Örnek Belediyesi" with courses and sample applicants
pnpm dev
```

Demo accounts all use the password `opencourse-demo`; with `SMS_SHOW_CODES=true` the login screen lists them and shows the SMS code.

| User | Role |
| --- | --- |
| `bilgiislem` | System administrator: all directorates, settings |
| `baskan` | Executive: summary numbers only |
| `kadin.yonetici`, `genclik.yonetici`, `kultur.yonetici` | Directorate manager: approves large SMS sends, manages users |
| `kadin.personel`, `genclik.personel`, `kultur.personel` | Registration staff |
| `egitmen.kadin`, `egitmen.elif` | Instructor: attendance on the phone only |

To see the setup wizard instead, skip `pnpm db:seed` and run `pnpm db:migrate`.

Checks: `pnpm test`, `pnpm typecheck`, `pnpm lint`.

## Install for a municipality

```sh
cp .env.example .env    # set SESSION_SECRET, PUBLIC_BASE_URL and the SMS settings
NEXT_DEPLOYMENT_ID=$(date +%Y%m%d%H%M%S) docker compose build   # a new ID per deploy reloads pages left open
docker compose up -d
docker compose logs app | grep "Setup code"
```

Open `https://<your site>/setup` and enter that code. Until setup is finished every page leads there, and only someone who can read the server log (or set `SETUP_CODE`) can complete it. Afterwards add directorates and centres under Ayarlar, then terms and courses under Kurslar.

The container applies migrations on start, runs as a non-root user and keeps the database and uploaded logo in the `data` volume. Application documents are stored inside the database, so they are covered by the backup below; the logo file is not, so keep a copy of it. It listens on `127.0.0.1:3000`; put it behind a reverse proxy with TLS and set `TRUST_PROXY_HOPS` to the number of proxies.

- **Health:** `GET /api/health` returns 200 when the server answers and the database is readable; Docker marks the container unhealthy after three failures.
- **Hardening:** read-only filesystem (only the data volume, `/tmp` and the image cache are writable), all Linux capabilities dropped, no privilege escalation, a process limit and an init process.
- **Backups:** Litestream streams every change within a second to `LITESTREAM_REPLICA_URL`, with point-in-time restore over the last 7 days. The default (`file:///backup`) keeps the copy in the `backup` volume on the same server: it undoes mistakes and corruption, but not a lost disk, and `docker compose down -v` deletes it along with the data. Point it at storage on another machine before go-live (see `.env.example`); a fresh server with an empty volume then restores the latest backup before the app starts.

Restore to a moment in the past (the time is UTC):

```sh
docker compose stop app
docker compose run --rm --entrypoint litestream app restore -config /etc/litestream.yml \
  -force -timestamp 2026-12-20T14:00:00Z /app/data/app.db
docker compose start app
```

Create or recover an administrator from the server, with the password read from a root-only file so it never shows up in a shell history or log:

```sh
sudo sh -c 'umask 077; openssl rand -base64 24 > /root/opencourse-admin.txt'
sudo sh -c 'docker compose --profile tools run --rm -T seed pnpm -s user:admin <username> <mobile> "<Full Name>" < /root/opencourse-admin.txt'
```

## SMS

`SMS_PROVIDER=mock` stores every message in `sms_messages` and logs it; the dashboard's SMS report shows them. `SMS_PROVIDER=ttmesaj` sends through the TT Mesaj REST API with `TTMESAJ_USERNAME`, `TTMESAJ_PASSWORD` and the approved sender name in `TTMESAJ_ORIGINATOR`; set `TTMESAJ_TOKEN_USERNAME` and `TTMESAJ_TOKEN_PASSWORD` if TT Mesaj issued a separate API user. Send a test from the last setup step, or with `pnpm -s sms:test <mobile>`. Another provider is one class implementing `send` in `src/server/sms.ts`.

## Rules (`src/server/enrollment.ts`)

- TC kimlik no is checked with the checksum algorithm. Age is calculated on the term's class start date. Gender and education requirements are checked too.
- One group per course; no two groups with overlapping times; at most N courses per term (default 2, set per term).
- Applications are accepted only inside the term's application window. Groups without a centre, schedule or capacity show as "Yakında".
- Queue groups: seats are given in order and the seat holder gets an SMS invite. They must come to the centre with their ID within 48 hours (configurable per group); after that the seat passes to the next person on the waitlist.
- Lottery groups: applications stay "Ön kayıt" until the window closes. The draw runs once and records the time, the user and the seed; the rest join the waitlist in draw order.
- Desk registration needs "Kimliği gördüm". If a seat is free, registration is final immediately.
- Registration rules (Ayarlar > Kayıt koşulları) add a health declaration, an emergency contact or document uploads to the form, as optional or required. A rule applies to every course, a directorate, a category, a centre or one course; when several match, the strictest level wins and the text comes from the narrowest rule. Minors always give a guardian, which also counts as their emergency contact.
- A background ticker (`src/instrumentation.ts`) expires lapsed invites and sends scheduled SMS every minute.

## Security

- In production the app refuses to start without a `SESSION_SECRET` of at least 32 characters, and warns when SMS is mocked.
- Every page gets a per-request nonce Content Security Policy (`src/proxy.ts`), plus HSTS, `nosniff`, `X-Frame-Options` and a restrictive `Permissions-Policy` (`next.config.ts`).
- OTP codes are hashed, single use, valid for 3 minutes and limited to 5 attempts; sending is limited per phone and per IP. Codes are masked in the stored SMS log.
- Staff login is throttled after 10 failures per account or 30 per IP in 15 minutes. Changing a password signs out the user's other sessions.
- Logos are accepted only as PNG, JPEG or WebP, checked by their content, and served with a sandboxing CSP.
- Application documents are accepted only as PDF, PNG, JPEG or WebP (checked by content, at most 3 files of 2 MB), are downloadable only by staff of the course's directorate, are served as attachments with a sandboxing CSP, and every download is written to the audit log. Health notes are shown only to the directorate's staff and the group's instructors.

Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Stack

Next.js 16 (App Router, server actions), TypeScript, Tailwind CSS 4, shadcn/ui (Base UI), Drizzle ORM on SQLite (libsql), Vitest. SQLite keeps hosting simple on a single municipal server; the schema is plain Drizzle, so moving to PostgreSQL later is a driver change.

## Translations

Kurmancî and Zazakî strings live in `src/i18n/dictionaries` and welcome review by native speakers. Course texts in Kurdish are entered by the directorates; when one is empty, the Turkish text is shown.

## License

[MIT](LICENSE). Built by [Happy Hacking Space](https://happyhacking.space) volunteers.
