# Security policy

opencourse holds citizens' TC kimlik numbers, phone numbers and children's records, so we treat security reports as urgent.

## Reporting a vulnerability

Report privately through GitHub: the repository's **Security** tab, then **Report a vulnerability**. Please do not open a public issue.

Include what you found, how to reproduce it and the version or commit. We aim to answer within three working days and to ship a fix for serious issues within two weeks, and we credit reporters unless they prefer otherwise.

## Supported versions

Fixes go to the `main` branch. Municipalities running opencourse should update to the latest commit.

## Scope

In scope: this repository's code and its default configuration (`Dockerfile`, `docker-compose.yml`, `.env.example`).
Out of scope: a municipality's own servers, network and other sites; report those to the municipality.
Please test only against your own installation (`pnpm db:seed` gives you one with demo data), never a live municipal site.
