# Insult-as-a-Service for failed pipelines: design

Date: 2026-12-14
Status: approved in conversation, awaiting written-spec review

## Purpose

A tiny public HTTP API that returns a witty insult matched to the kind of CI failure (build, test, lint, deploy, timeout). Pipelines on GitHub Actions, GitLab CI, Drone, Woodpecker and plain shell call it from a failure step and print the result in the log or a PR/MR comment.

Inspired by `modem7/zsh-insulter` (fork of NoobGajen/zsh-insulter, MIT), `hotheadhacker/no-as-a-service` (MIT) and `AnkurGel/insult-as-a-service`. No code is copied from the AnkurGel repo (no licence). Insults ported from the zsh-insulter fork keep the MIT attribution in `NOTICE`.

## Non-goals (v1)

- No `name=` parameter (needs sanitising, invites abuse).
- No published GitHub Action, GitLab include or Drone plugin image; docs snippets only.
- No auth, accounts, stored user data or analytics beyond Cloudflare's own.

## Architecture

One TypeScript codebase, three layers:

- `src/core/`: pure logic, no runtime APIs. `pick(pool, {type, spicy, seed})`, type/tone filtering, seeded PRNG, response formatters.
- `src/app.ts`: a Hono app wiring routes to core. Runtime-agnostic.
- `src/worker.ts` (Cloudflare Worker entry) and `src/server.ts` (Node entry via `@hono/node-server`, used by the Docker image). Each is a few lines.

Insults ship as bundled JSON (`data/insults.json`), imported at build time. There is no database and no runtime I/O.

## Data

`data/insults.json` is an array of `{ "text": string, "types": Type[], "spicy": boolean }` where `Type` is `build | test | lint | deploy | timeout | general`.

Rules, enforced by a validation test that fails CI:

- No duplicate `text` (case-insensitive).
- Every type has at least its minimum count in each tone (below).
- `text` is 1 to 200 characters, a single line, no control characters.
- `types` is non-empty and every value is a known type.
- Mild entries contain no profanity (checked against a small word list in the test).

### Content plan

"Substantial" targets for v1, counting entries whose `types` include the type (an entry may serve several):

| Type | Mild | Spicy |
|---|---|---|
| build | 40 | 20 |
| test | 40 | 20 |
| lint | 30 | 15 |
| deploy | 30 | 15 |
| timeout | 25 | 12 |
| general | 50 | 25 |

That is roughly 300 distinct insults after de-duplication. Targets are the validation minimums, not just aims.

Content rules:

- Punch at the code, the build, the process and the situation, never at protected characteristics, real named people or companies, or anything about health, family or bereavement.
- Tied to its failure type where possible (flaky tests, red pipelines, linter nits, a deploy to production on a Friday, a job that ran until it was killed).
- Varied form: one-liners, mock status messages, fake error codes, backhanded encouragement, dry corporate-speak.
- Original wording. Lines ported from the zsh-insulter fork are only those that suit CI and are not `${USER}`-templated; shell-specific ones are dropped. Classic public-domain-style quips are fine; no verbatim lines from other insult generators.
- Spicy entries may swear but still follow the first rule.
- Authoring is done in batches per type, with a review pass for the rules above before merge.

## API

All endpoints are `GET`, read-only.

| Endpoint | Returns |
|---|---|
| `/` and `/insult` | JSON `{ "insult", "type", "spicy" }` |
| `/insult/text` | `text/plain; charset=utf-8`, insult plus newline |
| `/insult/markdown` | `text/markdown`, a blockquote for PR and MR comments |
| `/count` | JSON pool sizes per type and tone |
| `/healthz` | `200 ok`, for Docker and monitoring |

Query parameters on the insult endpoints:

- `type`: one of the six types. Unknown or missing falls back to `general` (never an error, so a typo cannot break a pipeline step).
- `spicy`: `1` or `true` opts in to the sweary pool (default mild only). With `spicy` on, the pool is mild plus spicy.
- `seed`: a string of 1 to 128 characters (empty or longer is ignored and the pick is random). A deterministic pick (hash of seed, type and tone), so a re-run of the same commit gives the same insult. Without a seed the pick is random and responses are `Cache-Control: no-store`. With a seed they are cacheable (`public, max-age=86400`).

Other behaviour: open CORS, `405` for non-GET, `404` JSON for unknown paths, `X-Content-Type-Options: nosniff`. Rate limiting is left to Cloudflare; the Docker image has an optional in-process limit via env var.

## Pipeline usage

README snippets for GitHub Actions (`if: failure()`), GitLab CI (`after_script`, checking `$CI_JOB_STATUS`), Drone and Woodpecker (`when: status: [failure]`), and plain shell. Every snippet:

- uses `curl -fsS --max-time 5 ... || true`, so the insulter can never fail or slow a build;
- passes the commit SHA as `seed`;
- picks `type` for the step that failed.

A GitHub and GitLab variant posts the markdown form as a comment.

## Deployment

- Cloudflare Worker via `wrangler`, config in `wrangler.toml`. Deploying needs a Cloudflare API token as a repo secret, which the owner adds.
- Docker image: multi-stage, Node 22 slim or distroless, non-root, read-only root filesystem, healthcheck on `/healthz`, multi-arch, published to GHCR, base image pinned by digest.
- Self-host example: a `compose.yml` in the README.

## Repository

New repo `modem7/insult-as-a-service`, MIT, default branch `main`. Standard starter files via the `creating-repos` skill (README, LICENSE, NOTICE, CONTRIBUTING for adding insults, renovate config, `.editorconfig`). Creating the GitHub repo and the first push are done by the owner, per branch-guard rules.

## Testing and CI

- Unit tests (Vitest): `pick` (type fallback, tone filter, seed determinism, empty-pool safety), formatters, seed hashing.
- Data validation test as above.
- Route tests with `app.request` for every endpoint, bad params, 404 and 405.
- Docker smoke test: start the image, `curl /healthz` and `/insult/text`.
- GitHub Actions workflow: lint, typecheck, test, build image on PRs; deploy Worker and push image on a release tag.

## Open items for the owner

- Cloudflare account, API token and the public hostname.
- GitHub repo creation and first push.
