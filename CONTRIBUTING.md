# Contributing

Thanks for helping. Issues and pull requests are welcome in Turkish or English.

## Setup

Follow "Try it" in the [README](README.md). Before opening a pull request, run:

```sh
pnpm test && pnpm typecheck && pnpm lint
```

## Guidelines

- One change per pull request, with a short description of what and why. Link the issue it fixes.
- Rule changes in `src/server/enrollment.ts` need a test in `src/server/enrollment.test.ts`.
- Visible text goes in all three dictionaries (`src/i18n/dictionaries`); if you do not speak Kurmancî or Zazakî, add the Turkish text and say so in the pull request so a native speaker can translate it.
- Keep the public site usable on a small phone, with a keyboard and with a screen reader: labelled fields, visible focus, enough contrast.
- Nothing specific to one municipality in code: names, logos and texts come from settings.
- Database changes: edit `src/db/schema.ts`, then `pnpm db:generate`, and commit the new migration.

## Translations

Native speakers reviewing Kurmancî and Zazakî are especially welcome. Open an issue or a pull request against `src/i18n/dictionaries/kmr.ts` or `zza.ts`.
