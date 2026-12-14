# Insult-as-a-Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a tiny public HTTP API that returns a witty insult matched to a CI failure type, deployable as a Cloudflare Worker and as a Docker image, with copy-paste snippets for GitHub Actions, GitLab CI, Drone, Woodpecker and plain shell.

**Architecture:** One TypeScript codebase. A pure core (`src/core/`) does picking, parsing, formatting and validation. A runtime-agnostic Hono app (`src/app.ts`) wires routes to the core and takes the insult pool as an argument. Two thin entrypoints, `src/worker.ts` (Cloudflare) and `src/server.ts` (Node, used by Docker), each bundle `data/insults.json`.

**Tech Stack:** TypeScript (NodeNext ESM), Node 22, Hono, `@hono/node-server`, Vitest, Biome, Wrangler, Docker, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-14-insult-as-a-service-design.md`

## Global Constraints

- Node `>=22`; ESM (`"type": "module"`); relative imports use the `.js` extension (NodeNext).
- Failure types, exactly: `build`, `test`, `lint`, `deploy`, `timeout`, `general`.
- Unknown or missing `type` falls back to `general`; it is never an error.
- Mild pool by default; `spicy=1` or `spicy=true` adds the spicy pool (mild plus spicy).
- `seed` is 1 to 128 characters; longer or empty seeds are ignored (random pick).
- No `seed`: `Cache-Control: no-store`. With `seed`: `Cache-Control: public, max-age=86400`.
- Insult `text`: 1 to 200 characters, one line, no control characters, no duplicates (case-insensitive).
- Mild entries contain no profanity (checked against a word list in the test suite).
- Content minimums (mild / spicy): build 40/20, test 40/20, lint 30/15, deploy 30/15, timeout 25/12, general 50/25.
- Insults target the code, build, process and situation; never protected characteristics, real named people or companies, health, family or bereavement.
- Every CI snippet uses `curl -fsS --max-time 5 ... || true` and passes the commit SHA as `seed`.
- No `name=` parameter, no auth, no stored user data.
- No AI attribution trailers on commits or PRs. Commit messages are short single-line `-m` strings.
- Work on branch `feat/initial-service`, never commit to `main` after Task 1. The owner creates the GitHub repo and does the first push.
- Content tasks (8 to 12) must be done before the CI workflows (Task 13), because the per-type minimum tests fail until the pools are full.

## File Structure

```
package.json, tsconfig.json, tsconfig.build.json, biome.json, .gitignore, .editorconfig
LICENSE, NOTICE, renovate.json, wrangler.toml, Dockerfile, .dockerignore, compose.yml
data/insults.json            the pool (one entry per line)
data/targets.json            per-type minimums
src/core/types.ts            TYPES, FailureType, Insult, PickOptions, PickResult
src/core/pick.ts             fnv1a, pick
src/core/params.ts           parseParams
src/core/format.ts           toJson, toText, toMarkdown
src/core/count.ts            countPool
src/core/profanity.ts        containsProfanity
src/core/validate.ts         validateInsults, shortfalls
src/core/serialize.ts        serializePool (one entry per line)
src/ratelimit.ts             rateLimit middleware (Node image only)
src/app.ts                   createApp(pool, options)
src/worker.ts                Cloudflare entry
src/server.ts                Node entry
scripts/add.ts               merge a batch file into data/insults.json
scripts/stats.ts             print pool counts versus targets
scripts/docker-smoke.sh      build and smoke-test the image
tests/*.test.ts              one test file per module
.github/workflows/ci.yml, release.yml
README.md, CONTRIBUTING.md
```

---

### Task 1: Scaffold the project

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `biome.json`, `.gitignore`, `.editorconfig`, `LICENSE`, `NOTICE`, `renovate.json`, `tests/sanity.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `start`, `build`, `lint`, `typecheck`, `test`, `stats`; working `vitest`, `tsc`, `biome`.

- [ ] **Step 1: Create the working branch and install dependencies**

```bash
cd /home/modem7/project/insult-as-a-service
git switch -c feat/initial-service
npm init -y >/dev/null
npm install hono @hono/node-server
npm install -D typescript vitest tsx @biomejs/biome wrangler @types/node
```

- [ ] **Step 2: Replace `package.json` scripts and metadata**

Edit the generated `package.json` so these fields are exactly as below (keep the `dependencies` and `devDependencies` npm wrote, and delete `main`, `keywords`, `author` and the placeholder `test` script):

```json
{
  "name": "insult-as-a-service",
  "version": "0.1.0",
  "private": true,
  "description": "A tiny API that insults failed builds.",
  "license": "MIT",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "start": "node dist/src/server.js",
    "build": "tsc -p tsconfig.build.json",
    "lint": "biome check .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "stats": "tsx scripts/stats.ts",
    "worker:dev": "wrangler dev",
    "worker:deploy": "wrangler deploy"
  }
}
```

- [ ] **Step 3: Write `tsconfig.json` and `tsconfig.build.json`**

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src", "tests", "scripts", "data/*.json"]
}
```

`tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "noEmit": false, "outDir": "dist", "rootDir": "." },
  "include": ["src/server.ts", "data/insults.json"]
}
```

- [ ] **Step 4: Write `.gitignore`, `.editorconfig`, `biome.json`**

`.gitignore`:

```
node_modules/
dist/
dist-worker/
.wrangler/
.env
*.log
```

`.editorconfig`:

```
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
indent_style = space
indent_size = 2
trim_trailing_whitespace = true
```

Run `npx biome init`, then edit the generated `biome.json` so it contains the following (keep the `$schema` line Biome generated; the keys below are the Biome 2.x ones, so if `biome check` rejects a key, follow its error message):

```json
{
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["**", "!data/insults.json"] },
  "formatter": { "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "javascript": { "formatter": { "quoteStyle": "single" } },
  "linter": { "enabled": true, "rules": { "recommended": true } }
}
```

`data/insults.json` is excluded because `scripts/add.ts` (Task 4) owns its formatting.

- [ ] **Step 5: Write `LICENSE`, `NOTICE`, `renovate.json`**

`LICENSE`: the standard MIT text with `Copyright (c) 2026 modem7`.

`NOTICE`:

```
insult-as-a-service
Copyright (c) 2026 modem7

Some insults are adapted from modem7/zsh-insulter, a fork of NoobGajen/zsh-insulter,
which is released under the MIT licence. Their copyright remains with their authors.

Inspired by hotheadhacker/no-as-a-service (MIT) and AnkurGel/insult-as-a-service.
No code or text is copied from AnkurGel/insult-as-a-service, which carries no licence.
```

`renovate.json`:

```json
{
  "$schema": "https://docs.renovatebot.com/renovate-schema.json",
  "extends": ["config:recommended", "docker:pinDigests", "helpers:pinGitHubActionDigests"]
}
```

Check whether the owner's shared preset should be used instead: `ls /home/modem7/project/renovate-config`. If it has a default preset, extend that (`"github>modem7/renovate-config"`) in place of `config:recommended`.

- [ ] **Step 6: Write a sanity test and run the toolchain**

`tests/sanity.test.ts`:

```ts
import { expect, it } from 'vitest';

it('runs the test toolchain', () => {
  expect(1 + 1).toBe(2);
});
```

Run: `npm test && npm run typecheck && npm run lint`
Expected: 1 test passes, typecheck and lint exit 0. Fix any Biome formatting findings with `npx biome check --write .`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold TypeScript project"
```

---

### Task 2: Core types and the seeded pick

**Files:**
- Create: `src/core/types.ts`, `src/core/pick.ts`, `tests/pick.test.ts`

**Interfaces:**
- Produces:
  - `TYPES: readonly ['build','test','lint','deploy','timeout','general']`
  - `type FailureType`, `interface Insult { text: string; types: FailureType[]; spicy: boolean }`
  - `interface PickOptions { type: FailureType; spicy: boolean; seed?: string }`
  - `interface PickResult { insult: string; type: FailureType; spicy: boolean }`
  - `fnv1a(input: string): number` (unsigned 32-bit)
  - `pick(pool: readonly Insult[], opts: PickOptions, random?: () => number): PickResult | null`

- [ ] **Step 1: Write `src/core/types.ts`**

```ts
export const TYPES = ['build', 'test', 'lint', 'deploy', 'timeout', 'general'] as const;

export type FailureType = (typeof TYPES)[number];

export interface Insult {
  text: string;
  types: FailureType[];
  spicy: boolean;
}

export interface PickOptions {
  type: FailureType;
  spicy: boolean;
  seed?: string;
}

export interface PickResult {
  insult: string;
  type: FailureType;
  spicy: boolean;
}
```

- [ ] **Step 2: Write the failing tests**

`tests/pick.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { fnv1a, pick } from '../src/core/pick.js';
import type { Insult } from '../src/core/types.js';

const pool: Insult[] = [
  { text: 'mild build a', types: ['build'], spicy: false },
  { text: 'mild build b', types: ['build'], spicy: false },
  { text: 'spicy build', types: ['build'], spicy: true },
  { text: 'mild general', types: ['general'], spicy: false },
  { text: 'spicy general', types: ['general'], spicy: true },
  { text: 'mild test', types: ['test'], spicy: false },
];

describe('fnv1a', () => {
  it('is stable and unsigned', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    expect(fnv1a('abc')).toBeGreaterThanOrEqual(0);
  });
});

describe('pick', () => {
  it('returns only mild entries of the requested type by default', () => {
    for (let i = 0; i < 50; i++) {
      const r = pick(pool, { type: 'build', spicy: false });
      expect(r?.type).toBe('build');
      expect(r?.spicy).toBe(false);
    }
  });

  it('includes spicy entries when opted in', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = pick(pool, { type: 'build', spicy: true });
      if (r) seen.add(r.insult);
    }
    expect(seen.has('spicy build')).toBe(true);
    expect(seen.has('mild build a')).toBe(true);
  });

  it('falls back to general when the type has no entries', () => {
    const r = pick(pool, { type: 'lint', spicy: false });
    expect(r).toEqual({ insult: 'mild general', type: 'general', spicy: false });
  });

  it('returns null when nothing matches, even after fallback', () => {
    expect(pick([], { type: 'build', spicy: false })).toBeNull();
    const onlySpicy: Insult[] = [{ text: 'x', types: ['general'], spicy: true }];
    expect(pick(onlySpicy, { type: 'general', spicy: false })).toBeNull();
  });

  it('is deterministic for the same seed, type and tone', () => {
    const a = pick(pool, { type: 'build', spicy: true, seed: 'abc123' });
    const b = pick(pool, { type: 'build', spicy: true, seed: 'abc123' });
    expect(a).toEqual(b);
  });

  it('uses the injected random source when there is no seed', () => {
    const first = pick(pool, { type: 'build', spicy: false }, () => 0);
    const last = pick(pool, { type: 'build', spicy: false }, () => 0.999);
    expect(first?.insult).toBe('mild build a');
    expect(last?.insult).toBe('mild build b');
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `npx vitest run tests/pick.test.ts`
Expected: FAIL, cannot resolve `../src/core/pick.js`.

- [ ] **Step 4: Implement `src/core/pick.ts`**

```ts
import type { FailureType, Insult, PickOptions, PickResult } from './types.js';

/** 32-bit FNV-1a hash, returned as an unsigned integer. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function candidates(pool: readonly Insult[], type: FailureType, spicy: boolean): Insult[] {
  return pool.filter((i) => i.types.includes(type) && (spicy || !i.spicy));
}

export function pick(
  pool: readonly Insult[],
  opts: PickOptions,
  random: () => number = Math.random,
): PickResult | null {
  let type = opts.type;
  let list = candidates(pool, type, opts.spicy);
  if (list.length === 0 && type !== 'general') {
    type = 'general';
    list = candidates(pool, type, opts.spicy);
  }
  if (list.length === 0) return null;

  const index =
    opts.seed !== undefined
      ? fnv1a(`${opts.seed}|${type}|${opts.spicy ? 1 : 0}`) % list.length
      : Math.floor(random() * list.length);
  const chosen = list[index] as Insult;
  return { insult: chosen.text, type, spicy: chosen.spicy };
}
```

- [ ] **Step 5: Run tests, then commit**

Run: `npx vitest run tests/pick.test.ts && npm run typecheck`
Expected: all pass.

```bash
git add src/core/types.ts src/core/pick.ts tests/pick.test.ts
git commit -m "feat: core types and seeded pick"
```

---

### Task 3: Query parsing, formatters and counts

**Files:**
- Create: `src/core/params.ts`, `src/core/format.ts`, `src/core/count.ts`, `tests/params.test.ts`, `tests/format.test.ts`, `tests/count.test.ts`
- Modify: `docs/superpowers/specs/2026-12-14-insult-as-a-service-design.md` (seed rule)

**Interfaces:**
- Consumes: `TYPES`, `FailureType`, `Insult`, `PickResult` from `src/core/types.ts`.
- Produces:
  - `MAX_SEED = 128`; `interface Params { type: FailureType; spicy: boolean; seed?: string }`; `parseParams(query: URLSearchParams): Params`
  - `toJson(r: PickResult): { insult: string; type: FailureType; spicy: boolean }`, `toText(r): string`, `toMarkdown(r): string`
  - `interface CountResult { total: number; types: Record<FailureType, { mild: number; spicy: number }> }`; `countPool(pool: readonly Insult[]): CountResult`

- [ ] **Step 1: Write the failing tests**

`tests/params.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { MAX_SEED, parseParams } from '../src/core/params.js';

const q = (s: string) => new URLSearchParams(s);

describe('parseParams', () => {
  it('defaults to general, mild, no seed', () => {
    expect(parseParams(q(''))).toEqual({ type: 'general', spicy: false });
  });
  it('accepts a known type case-insensitively', () => {
    expect(parseParams(q('type=TEST')).type).toBe('test');
  });
  it('falls back to general for an unknown type', () => {
    expect(parseParams(q('type=banana')).type).toBe('general');
  });
  it('treats 1 and true as spicy, anything else as mild', () => {
    expect(parseParams(q('spicy=1')).spicy).toBe(true);
    expect(parseParams(q('spicy=true')).spicy).toBe(true);
    expect(parseParams(q('spicy=0')).spicy).toBe(false);
    expect(parseParams(q('spicy=yes')).spicy).toBe(false);
  });
  it('keeps a valid seed', () => {
    expect(parseParams(q('seed=abc')).seed).toBe('abc');
    expect(parseParams(q(`seed=${'a'.repeat(MAX_SEED)}`)).seed).toHaveLength(MAX_SEED);
  });
  it('ignores an empty or over-long seed', () => {
    expect(parseParams(q('seed=')).seed).toBeUndefined();
    expect(parseParams(q(`seed=${'a'.repeat(MAX_SEED + 1)}`)).seed).toBeUndefined();
  });
});
```

`tests/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { toJson, toMarkdown, toText } from '../src/core/format.js';

const r = { insult: 'Nice try.', type: 'build', spicy: false } as const;

describe('formatters', () => {
  it('toJson exposes insult, type and spicy only', () => {
    expect(toJson(r)).toEqual({ insult: 'Nice try.', type: 'build', spicy: false });
  });
  it('toText ends with a newline', () => {
    expect(toText(r)).toBe('Nice try.\n');
  });
  it('toMarkdown is a blockquote', () => {
    expect(toMarkdown(r)).toBe('> Nice try.\n');
  });
});
```

`tests/count.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { countPool } from '../src/core/count.js';
import type { Insult } from '../src/core/types.js';

describe('countPool', () => {
  it('counts per type and tone, with multi-type entries counted in each type', () => {
    const pool: Insult[] = [
      { text: 'a', types: ['build', 'lint'], spicy: false },
      { text: 'b', types: ['build'], spicy: true },
      { text: 'c', types: ['general'], spicy: false },
    ];
    const c = countPool(pool);
    expect(c.total).toBe(3);
    expect(c.types.build).toEqual({ mild: 1, spicy: 1 });
    expect(c.types.lint).toEqual({ mild: 1, spicy: 0 });
    expect(c.types.general).toEqual({ mild: 1, spicy: 0 });
    expect(c.types.deploy).toEqual({ mild: 0, spicy: 0 });
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/params.test.ts tests/format.test.ts tests/count.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the three modules**

`src/core/params.ts`:

```ts
import { type FailureType, TYPES } from './types.js';

export const MAX_SEED = 128;

export interface Params {
  type: FailureType;
  spicy: boolean;
  seed?: string;
}

export function parseParams(query: URLSearchParams): Params {
  const rawType = (query.get('type') ?? '').toLowerCase();
  const type = (TYPES as readonly string[]).includes(rawType) ? (rawType as FailureType) : 'general';

  const rawSpicy = (query.get('spicy') ?? '').toLowerCase();
  const spicy = rawSpicy === '1' || rawSpicy === 'true';

  const rawSeed = query.get('seed');
  const seed = rawSeed !== null && rawSeed.length > 0 && rawSeed.length <= MAX_SEED ? rawSeed : undefined;

  return { type, spicy, seed };
}
```

`src/core/format.ts`:

```ts
import type { FailureType, PickResult } from './types.js';

export function toJson(r: PickResult): { insult: string; type: FailureType; spicy: boolean } {
  return { insult: r.insult, type: r.type, spicy: r.spicy };
}

export function toText(r: PickResult): string {
  return `${r.insult}\n`;
}

export function toMarkdown(r: PickResult): string {
  return `> ${r.insult}\n`;
}
```

`src/core/count.ts`:

```ts
import { type FailureType, type Insult, TYPES } from './types.js';

export interface CountResult {
  total: number;
  types: Record<FailureType, { mild: number; spicy: number }>;
}

export function countPool(pool: readonly Insult[]): CountResult {
  const types = Object.fromEntries(TYPES.map((t) => [t, { mild: 0, spicy: 0 }])) as CountResult['types'];
  for (const insult of pool) {
    for (const t of new Set(insult.types)) {
      types[t][insult.spicy ? 'spicy' : 'mild']++;
    }
  }
  return { total: pool.length, types };
}
```

- [ ] **Step 4: Record the seed rule in the spec**

In `docs/superpowers/specs/2026-12-14-insult-as-a-service-design.md`, replace the line

`- `seed`: any string up to 128 characters. A deterministic pick`

with

`- `seed`: a string of 1 to 128 characters (empty or longer is ignored and the pick is random). A deterministic pick`

- [ ] **Step 5: Run tests, then commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass.

```bash
git add src/core tests docs/superpowers/specs
git commit -m "feat: query parsing, formatters and pool counts"
```

---

### Task 4: Data validation, authoring scripts and empty data files

**Files:**
- Create: `src/core/profanity.ts`, `src/core/validate.ts`, `src/core/serialize.ts`, `data/insults.json`, `data/targets.json`, `scripts/add.ts`, `scripts/stats.ts`, `tests/validate.test.ts`, `tests/serialize.test.ts`, `tests/data.test.ts`

**Interfaces:**
- Consumes: `TYPES`, `Insult`, `FailureType`; `countPool`.
- Produces:
  - `containsProfanity(text: string): boolean`
  - `interface Minimums { mild: number; spicy: number }`, `type TargetMap = Record<FailureType, Minimums>`
  - `validateInsults(pool: unknown): string[]` (structural errors, empty when valid)
  - `shortfalls(pool: readonly Insult[], targets: TargetMap): string[]` (messages like `build: mild 12/40`)
  - `serializePool(pool: readonly Insult[]): string` (one entry per line, trailing newline; `[]\n` when empty)
  - CLI `npx tsx scripts/add.ts <batch.json>`; `npm run stats`

- [ ] **Step 1: Write the failing tests**

`tests/validate.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { containsProfanity } from '../src/core/profanity.js';
import { shortfalls, validateInsults } from '../src/core/validate.js';
import type { Insult } from '../src/core/types.js';

const ok: Insult = { text: 'A fine insult.', types: ['build'], spicy: false };

describe('containsProfanity', () => {
  it('matches whole words only', () => {
    expect(containsProfanity('what a shit build')).toBe(true);
    expect(containsProfanity('Bloody hell')).toBe(true);
    expect(containsProfanity('the class will assume a shell')).toBe(false);
  });
});

describe('validateInsults', () => {
  it('accepts a valid pool', () => {
    expect(validateInsults([ok])).toEqual([]);
  });
  it('rejects a non-array', () => {
    expect(validateInsults({})).toEqual(['pool must be an array']);
  });
  it('rejects malformed entries', () => {
    expect(validateInsults([{ text: 1, types: [], spicy: 'no' }]).length).toBeGreaterThan(0);
  });
  it('rejects empty and over-long text', () => {
    expect(validateInsults([{ ...ok, text: '' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'x'.repeat(201) }]).length).toBeGreaterThan(0);
  });
  it('rejects control characters and newlines', () => {
    expect(validateInsults([{ ...ok, text: 'two\nlines' }]).length).toBeGreaterThan(0);
  });
  it('rejects unknown or empty types', () => {
    expect(validateInsults([{ ...ok, types: ['nope'] }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, types: [] }]).length).toBeGreaterThan(0);
  });
  it('rejects case-insensitive duplicates', () => {
    const errs = validateInsults([ok, { ...ok, text: 'a FINE insult.' }]);
    expect(errs.some((e) => e.includes('duplicate'))).toBe(true);
  });
  it('rejects profanity in mild entries but allows it in spicy ones', () => {
    expect(validateInsults([{ ...ok, text: 'This is shit.' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'This is shit.', spicy: true }])).toEqual([]);
  });
});

describe('shortfalls', () => {
  const targets = {
    build: { mild: 2, spicy: 1 },
    test: { mild: 0, spicy: 0 },
    lint: { mild: 0, spicy: 0 },
    deploy: { mild: 0, spicy: 0 },
    timeout: { mild: 0, spicy: 0 },
    general: { mild: 0, spicy: 0 },
  };
  it('reports each type and tone below its minimum', () => {
    expect(shortfalls([ok], targets)).toEqual(['build: mild 1/2', 'build: spicy 0/1']);
  });
  it('reports nothing when minimums are met', () => {
    const pool: Insult[] = [
      ok,
      { ...ok, text: 'Another one.' },
      { ...ok, text: 'Spicy one, damn.', spicy: true },
    ];
    expect(shortfalls(pool, targets)).toEqual([]);
  });
});
```

`tests/serialize.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { serializePool } from '../src/core/serialize.js';

describe('serializePool', () => {
  it('writes one entry per line', () => {
    const out = serializePool([
      { text: 'a', types: ['build'], spicy: false },
      { text: 'b', types: ['test', 'lint'], spicy: true },
    ]);
    expect(out).toBe(
      '[\n  {"text":"a","types":["build"],"spicy":false},\n  {"text":"b","types":["test","lint"],"spicy":true}\n]\n',
    );
    expect(JSON.parse(out)).toHaveLength(2);
  });
  it('writes an empty pool as []', () => {
    expect(serializePool([])).toBe('[]\n');
  });
});
```

`tests/data.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import insults from '../data/insults.json' with { type: 'json' };
import targets from '../data/targets.json' with { type: 'json' };
import { TYPES, type Insult } from '../src/core/types.js';
import { type TargetMap, shortfalls, validateInsults } from '../src/core/validate.js';

describe('data/insults.json', () => {
  it('passes structural validation', () => {
    expect(validateInsults(insults)).toEqual([]);
  });

  it.each(TYPES)('meets the minimum count for %s', (type) => {
    const missing = shortfalls(insults as Insult[], targets as TargetMap).filter((m) =>
      m.startsWith(`${type}:`),
    );
    expect(missing).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/validate.test.ts tests/serialize.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement profanity, validate and serialize**

`src/core/profanity.ts`:

```ts
const WORDS = [
  'shit', 'shite', 'shitty', 'bullshit', 'fuck', 'fucked', 'fucking', 'fucker', 'damn', 'damned',
  'goddamn', 'hell', 'crap', 'crappy', 'ass', 'asshole', 'arse', 'arsehole', 'bastard', 'bitch',
  'piss', 'pissed', 'bollocks', 'dick', 'twat', 'wank', 'wanker', 'bloody', 'bugger', 'prick',
  'cock', 'cunt',
];

const PATTERN = new RegExp(`\\b(?:${WORDS.join('|')})\\b`, 'i');

export function containsProfanity(text: string): boolean {
  return PATTERN.test(text);
}
```

`src/core/serialize.ts`:

```ts
import type { Insult } from './types.js';

export function serializePool(pool: readonly Insult[]): string {
  if (pool.length === 0) return '[]\n';
  return `[\n${pool.map((i) => `  ${JSON.stringify(i)}`).join(',\n')}\n]\n`;
}
```

`src/core/validate.ts`:

```ts
import { containsProfanity } from './profanity.js';
import { countPool } from './count.js';
import { type FailureType, type Insult, TYPES } from './types.js';

export interface Minimums {
  mild: number;
  spicy: number;
}
export type TargetMap = Record<FailureType, Minimums>;

const CONTROL = /[\u0000-\u001f\u007f]/;

export function validateInsults(pool: unknown): string[] {
  if (!Array.isArray(pool)) return ['pool must be an array'];
  const errors: string[] = [];
  const seen = new Set<string>();

  pool.forEach((entry: unknown, index) => {
    const at = `entry ${index}`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${at}: must be an object`);
      return;
    }
    const { text, types, spicy } = entry as Record<string, unknown>;

    if (typeof spicy !== 'boolean') errors.push(`${at}: spicy must be a boolean`);
    if (!Array.isArray(types) || types.length === 0) {
      errors.push(`${at}: types must be a non-empty array`);
    } else if (!types.every((t) => (TYPES as readonly unknown[]).includes(t))) {
      errors.push(`${at}: unknown type in ${JSON.stringify(types)}`);
    }

    if (typeof text !== 'string') {
      errors.push(`${at}: text must be a string`);
      return;
    }
    if (text.length < 1 || text.length > 200) errors.push(`${at}: text must be 1 to 200 characters`);
    if (CONTROL.test(text)) errors.push(`${at}: text has control characters or a newline`);
    const key = text.toLowerCase();
    if (seen.has(key)) errors.push(`${at}: duplicate text "${text}"`);
    seen.add(key);
    if (spicy === false && containsProfanity(text)) {
      errors.push(`${at}: mild entry contains profanity: "${text}"`);
    }
  });

  return errors;
}

export function shortfalls(pool: readonly Insult[], targets: TargetMap): string[] {
  const counts = countPool(pool).types;
  const out: string[] = [];
  for (const type of TYPES) {
    for (const tone of ['mild', 'spicy'] as const) {
      const have = counts[type][tone];
      const need = targets[type][tone];
      if (have < need) out.push(`${type}: ${tone} ${have}/${need}`);
    }
  }
  return out;
}
```

- [ ] **Step 4: Write the data files and scripts**

`data/insults.json`: the single line `[]` plus a newline.

`data/targets.json`:

```json
{
  "build": { "mild": 40, "spicy": 20 },
  "test": { "mild": 40, "spicy": 20 },
  "lint": { "mild": 30, "spicy": 15 },
  "deploy": { "mild": 30, "spicy": 15 },
  "timeout": { "mild": 25, "spicy": 12 },
  "general": { "mild": 50, "spicy": 25 }
}
```

`scripts/add.ts`:

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { serializePool } from '../src/core/serialize.js';
import type { Insult } from '../src/core/types.js';
import { validateInsults } from '../src/core/validate.js';

const DATA = new URL('../data/insults.json', import.meta.url);

const batchPath = process.argv[2];
if (!batchPath) {
  console.error('usage: tsx scripts/add.ts <batch.json>');
  process.exit(2);
}

const existing = JSON.parse(readFileSync(DATA, 'utf8')) as Insult[];
const batch = JSON.parse(readFileSync(batchPath, 'utf8')) as Insult[];
const merged = [...existing, ...batch];

const errors = validateInsults(merged);
if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\nNothing written. ${errors.length} problem(s).`);
  process.exit(1);
}

writeFileSync(DATA, serializePool(merged));
console.log(`Added ${batch.length}. Pool is now ${merged.length}.`);
```

`scripts/stats.ts`:

```ts
import { readFileSync } from 'node:fs';
import { countPool } from '../src/core/count.js';
import { TYPES, type Insult } from '../src/core/types.js';
import type { TargetMap } from '../src/core/validate.js';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const pool = read('insults.json') as Insult[];
const targets = read('targets.json') as TargetMap;
const counts = countPool(pool);

console.log(`total: ${counts.total}`);
for (const t of TYPES) {
  const c = counts.types[t];
  const m = targets[t];
  const flag = c.mild >= m.mild && c.spicy >= m.spicy ? 'ok ' : 'LOW';
  console.log(`${flag} ${t.padEnd(8)} mild ${c.mild}/${m.mild}  spicy ${c.spicy}/${m.spicy}`);
}
```

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/validate.test.ts tests/serialize.test.ts && npm run typecheck && npm run lint && npm run stats`
Expected: validate and serialize tests pass; `stats` prints `total: 0` and six `LOW` rows. `tests/data.test.ts` is expected to fail the six minimum tests until Tasks 8 to 12 are done; do not run the full suite in CI before then.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: data validation and authoring scripts"
```

---

### Task 5: The Hono app

**Files:**
- Create: `src/app.ts`, `tests/app.test.ts`

**Interfaces:**
- Consumes: `pick`, `parseParams`, `toJson/toText/toMarkdown`, `countPool`, `Insult`, `PickResult`.
- Produces: `interface AppOptions { limiter?: MiddlewareHandler }`; `createApp(pool: readonly Insult[], options?: AppOptions): Hono`. Routes: `/`, `/insult`, `/insult/text`, `/insult/markdown`, `/count`, `/healthz`.

- [ ] **Step 1: Write the failing tests**

`tests/app.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Insult } from '../src/core/types.js';

const pool: Insult[] = [
  { text: 'Mild build', types: ['build'], spicy: false },
  { text: 'Spicy build', types: ['build'], spicy: true },
  { text: 'Mild general', types: ['general'], spicy: false },
  { text: 'Mild test', types: ['test'], spicy: false },
];
const app = createApp(pool);

describe('insult endpoints', () => {
  it('GET /insult returns JSON with insult, type and spicy', async () => {
    const res = await app.request('/insult?type=test');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ insult: 'Mild test', type: 'test', spicy: false });
  });

  it('GET / is the same as /insult', async () => {
    const res = await app.request('/?type=test');
    expect(await res.json()).toEqual({ insult: 'Mild test', type: 'test', spicy: false });
  });

  it('falls back to general for an unknown type', async () => {
    const res = await app.request('/insult?type=banana');
    expect(await res.json()).toEqual({ insult: 'Mild general', type: 'general', spicy: false });
  });

  it('never returns spicy entries unless opted in', async () => {
    for (let i = 0; i < 40; i++) {
      const body = (await (await app.request('/insult?type=build')).json()) as { spicy: boolean };
      expect(body.spicy).toBe(false);
    }
  });

  it('returns spicy entries when opted in', async () => {
    const seen = new Set<boolean>();
    for (let i = 0; i < 100; i++) {
      const body = (await (await app.request('/insult?type=build&spicy=1')).json()) as { spicy: boolean };
      seen.add(body.spicy);
    }
    expect(seen.has(true)).toBe(true);
  });

  it('GET /insult/text is plain text ending in a newline', async () => {
    const res = await app.request('/insult/text?type=test');
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toBe('Mild test\n');
  });

  it('GET /insult/markdown is a blockquote', async () => {
    const res = await app.request('/insult/markdown?type=test');
    expect(res.headers.get('content-type')).toContain('text/markdown');
    expect(await res.text()).toBe('> Mild test\n');
  });

  it('is deterministic and cacheable with a seed', async () => {
    const a = await app.request('/insult?type=build&spicy=1&seed=abc');
    const b = await app.request('/insult?type=build&spicy=1&seed=abc');
    expect(await a.text()).toBe(await b.text());
    expect(a.headers.get('cache-control')).toBe('public, max-age=86400');
  });

  it('is not cacheable without a seed', async () => {
    const res = await app.request('/insult');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 503 JSON when the pool is empty', async () => {
    const res = await createApp([]).request('/insult');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'no insults available' });
  });
});

describe('other endpoints', () => {
  it('GET /count returns per-type counts', async () => {
    const body = (await (await app.request('/count')).json()) as {
      total: number;
      types: Record<string, { mild: number; spicy: number }>;
    };
    expect(body.total).toBe(4);
    expect(body.types.build).toEqual({ mild: 1, spicy: 1 });
  });

  it('GET /healthz returns ok', async () => {
    const res = await app.request('/healthz');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });

  it('returns 404 JSON for unknown paths', async () => {
    const res = await app.request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not found' });
  });

  it('returns 405 with Allow for non-GET methods', async () => {
    const res = await app.request('/insult', { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
  });

  it('sends CORS and nosniff headers', async () => {
    const res = await app.request('/insult');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('runs an injected limiter before the routes', async () => {
    const limited = createApp(pool, {
      limiter: async (c) => c.json({ error: 'rate limit exceeded' }, 429),
    });
    expect((await limited.request('/insult')).status).toBe(429);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/app.test.ts`
Expected: FAIL, cannot resolve `../src/app.js`.

- [ ] **Step 3: Implement `src/app.ts`**

```ts
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { countPool } from './core/count.js';
import { toJson, toMarkdown, toText } from './core/format.js';
import { parseParams } from './core/params.js';
import { pick } from './core/pick.js';
import type { Insult } from './core/types.js';

export interface AppOptions {
  /** Optional middleware run before every route (used for the Node image's rate limit). */
  limiter?: MiddlewareHandler;
}

type Format = 'json' | 'text' | 'markdown';

export function createApp(pool: readonly Insult[], options: AppOptions = {}): Hono {
  const app = new Hono();

  app.use('*', cors({ origin: '*', allowMethods: ['GET', 'HEAD', 'OPTIONS'] }));
  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      c.header('Allow', 'GET, HEAD, OPTIONS');
      return c.json({ error: 'method not allowed' }, 405);
    }
    await next();
  });
  if (options.limiter) app.use('*', options.limiter);

  const insult = (format: Format) => (c: Context) => {
    const params = parseParams(new URL(c.req.url).searchParams);
    const result = pick(pool, params);
    if (!result) {
      c.header('Cache-Control', 'no-store');
      return c.json({ error: 'no insults available' }, 503);
    }
    c.header('Cache-Control', params.seed !== undefined ? 'public, max-age=86400' : 'no-store');
    if (format === 'json') return c.json(toJson(result));
    if (format === 'text') return c.text(toText(result));
    return c.body(toMarkdown(result), 200, { 'Content-Type': 'text/markdown; charset=utf-8' });
  };

  app.get('/', insult('json'));
  app.get('/insult', insult('json'));
  app.get('/insult/text', insult('text'));
  app.get('/insult/markdown', insult('markdown'));

  app.get('/count', (c) => {
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(countPool(pool));
  });

  app.get('/healthz', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.text('ok');
  });

  app.notFound((c) => c.json({ error: 'not found' }, 404));

  return app;
}
```

- [ ] **Step 4: Run tests, then commit**

Run: `npx vitest run tests/app.test.ts && npm run typecheck && npm run lint`
Expected: all pass. If Biome flags import order or formatting, run `npx biome check --write .` and re-run.

```bash
git add src/app.ts tests/app.test.ts
git commit -m "feat: Hono app with insult, count and health routes"
```

---

### Task 6: Rate limiter, Node server and Worker entry

**Files:**
- Create: `src/ratelimit.ts`, `src/server.ts`, `src/worker.ts`, `wrangler.toml`, `tests/ratelimit.test.ts`

**Interfaces:**
- Consumes: `createApp`, `Insult`.
- Produces: `rateLimit(opts: { limit: number; windowMs: number; now?: () => number; key?: (c: Context) => string }): MiddlewareHandler`; Node server reading `PORT` (default 3000) and `RATE_LIMIT_PER_MINUTE` (default 0, meaning off); Worker default export.

- [ ] **Step 1: Write the failing limiter test**

`tests/ratelimit.test.ts`:

```ts
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { rateLimit } from '../src/ratelimit.js';

function appWith(now: () => number) {
  const app = new Hono();
  app.use('*', rateLimit({ limit: 2, windowMs: 60_000, now }));
  app.get('/', (c) => c.text('ok'));
  return app;
}
const from = (ip: string) => ({ headers: { 'x-forwarded-for': ip } });

describe('rateLimit', () => {
  it('allows up to the limit, then returns 429 with Retry-After', async () => {
    const app = appWith(() => 0);
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
    const third = await app.request('/', from('1.1.1.1'));
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).toBe('60');
  });

  it('counts each client separately', async () => {
    const app = appWith(() => 0);
    await app.request('/', from('1.1.1.1'));
    await app.request('/', from('1.1.1.1'));
    expect((await app.request('/', from('2.2.2.2'))).status).toBe(200);
  });

  it('resets after the window', async () => {
    let t = 0;
    const app = appWith(() => t);
    await app.request('/', from('1.1.1.1'));
    await app.request('/', from('1.1.1.1'));
    t = 60_001;
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/ratelimit.test.ts`
Expected: FAIL, cannot resolve `../src/ratelimit.js`.

- [ ] **Step 3: Implement `src/ratelimit.ts`**

```ts
import type { Context, MiddlewareHandler } from 'hono';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
  key?: (c: Context) => string;
}

const defaultKey = (c: Context): string =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

/** Fixed-window, in-memory limiter. Per process only; Cloudflare handles the Worker. */
export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
  const now = opts.now ?? Date.now;
  const keyOf = opts.key ?? defaultKey;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return async (c, next) => {
    const t = now();
    const key = keyOf(c);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + opts.windowMs };
      hits.set(key, entry);
    }
    entry.count++;

    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    }

    if (entry.count > opts.limit) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return c.json({ error: 'rate limit exceeded' }, 429);
    }
    await next();
  };
}
```

- [ ] **Step 4: Write the entrypoints and Wrangler config**

`src/worker.ts`:

```ts
import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import type { Insult } from './core/types.js';

export default createApp(insults as Insult[]);
```

`src/server.ts`:

```ts
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import type { Insult } from './core/types.js';
import { rateLimit } from './ratelimit.js';

const port = Number(process.env.PORT ?? 3000);
const limit = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 0);

const limiter =
  limit > 0
    ? rateLimit({
        limit,
        windowMs: 60_000,
        key: (c) =>
          c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
          getConnInfo(c).remote.address ||
          'unknown',
      })
    : undefined;

const app = createApp(insults as Insult[], { limiter });

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`insult-as-a-service listening on :${info.port}`);
});
```

`wrangler.toml`:

```toml
name = "insult-as-a-service"
main = "src/worker.ts"
compatibility_date = "2026-12-01"
workers_dev = true
```

Note for the README (Task 14): `X-Forwarded-For` is trusted for the limit, so only enable `RATE_LIMIT_PER_MINUTE` behind a reverse proxy that sets it.

- [ ] **Step 5: Verify**

Run: `npx vitest run tests/ratelimit.test.ts && npm run typecheck && npm run lint`
Expected: pass.

Run the Node server briefly (the pool is still empty, so only `/healthz` is expected to work):

```bash
PORT=3999 npx tsx src/server.ts & SERVER_PID=$!
sleep 2
curl -fsS http://127.0.0.1:3999/healthz
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3999/insult/text
kill $SERVER_PID
```

Expected: `ok`, then `503`.

Verify the Worker bundles without a Cloudflare account:

Run: `npx wrangler deploy --dry-run --outdir dist-worker`
Expected: ends with a "Total Upload" size line and "--dry-run: exiting now."; no login prompt. If Wrangler asks for login, run it with `CLOUDFLARE_ACCOUNT_ID=dummy` set and stop at the dry-run line; do not log in.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: node server, worker entry and rate limiter"
```

---

### Task 7: Docker image

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `compose.yml`, `scripts/docker-smoke.sh`

**Interfaces:**
- Consumes: `npm run build` output at `dist/src/server.js`.
- Produces: image `insult-as-a-service:smoke` (local), `compose.yml` example; smoke script `IMAGE=... EXPECT_INSULTS=1 scripts/docker-smoke.sh`.

- [ ] **Step 1: Look up the base image digest**

Run: `docker buildx imagetools inspect node:22-slim --format '{{json .Manifest.Digest}}'`
Expected: a quoted `sha256:...` string. Use it as `DIGEST` in the next step (without quotes).

- [ ] **Step 2: Write `Dockerfile`, `.dockerignore`, `compose.yml`**

`Dockerfile` (replace `DIGEST` with the digest from Step 1, so the `ARG` line reads `node:22-slim@sha256:...`):

```dockerfile
# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:22-slim@DIGEST

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY data ./data
RUN npm run build && npm prune --omit=dev

FROM ${NODE_IMAGE}
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/src/server.js"]
```

`.dockerignore`:

```
node_modules
dist
dist-worker
.git
.github
docs
tests
scripts
*.md
```

`compose.yml`:

```yaml
services:
  insult:
    image: ghcr.io/modem7/insult-as-a-service:latest
    restart: unless-stopped
    read_only: true
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    environment:
      PORT: "3000"
      # Only enable behind a reverse proxy that sets X-Forwarded-For.
      RATE_LIMIT_PER_MINUTE: "120"
    ports:
      - "3000:3000"
```

- [ ] **Step 3: Write `scripts/docker-smoke.sh`**

```bash
#!/usr/bin/env bash
# Build the image, run it read-only, and check /healthz (and an insult if EXPECT_INSULTS=1).
set -euo pipefail

IMAGE="${IMAGE:-insult-as-a-service:smoke}"
NAME="ias-smoke-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker build -t "$IMAGE" .
docker run -d --name "$NAME" --read-only --cap-drop ALL -p 127.0.0.1::3000 "$IMAGE" >/dev/null

BASE="http://$(docker port "$NAME" 3000/tcp | head -n1)"

for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 "$BASE/healthz" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS --max-time 2 "$BASE/healthz" | grep -qx ok

if [ "${EXPECT_INSULTS:-0}" = "1" ]; then
  out="$(curl -fsS --max-time 2 "$BASE/insult/text?type=build&seed=smoke")"
  [ -n "$out" ] || { echo "empty insult" >&2; exit 1; }
  echo "insult: $out"
fi

echo "smoke ok"
```

Then: `chmod +x scripts/docker-smoke.sh`.

- [ ] **Step 4: Run the smoke test and check the image**

Run: `scripts/docker-smoke.sh`
Expected: ends with `smoke ok` (the insult check is skipped because the pool is still empty).

Run: `docker run --rm --entrypoint id insult-as-a-service:smoke`
Expected: `uid=1000(node) ...`, confirming the image does not run as root.

- [ ] **Step 5: Clean up and commit**

```bash
docker rmi insult-as-a-service:smoke
git add -A
git commit -m "feat: hardened Docker image and smoke test"
```

---

## Content tasks (8 to 12)

These five tasks write the insults. Each gives a batch of finished entries to ship as-is, then the number still needed to reach the minimums. Writing the rest is the task itself, so the done criteria are measurable: `npm run stats` shows the type as `ok`, and its `tests/data.test.ts` case passes.

**Authoring procedure (used in every content task):**

1. Write a batch file in the session scratchpad directory (not the repo), a JSON array of `{ "text", "types", "spicy" }`.
2. Merge it: `npx tsx scripts/add.ts <batch.json>`. It validates the whole pool first and writes nothing if anything is wrong.
3. Run `npm run stats` to see how many are still missing for the type.
4. Repeat until the type reads `ok`, then run the review checklist.

**Review checklist (every content task, before committing):**

- Each entry punches at the code, build, process or situation. Nothing about protected characteristics, health, family or bereavement, and no real named people or companies.
- Wording is original. Do not copy lines from other insult generators.
- Mix of forms across the batch: one-liners, mock status messages, fake error codes, backhanded encouragement, dry corporate-speak. No more than a third in any one form.
- Entries are tied to the failure type, not interchangeable with another type.
- Spicy entries may swear; mild entries must not (the validator enforces it).
- No `${USER}` or other templating, no trailing spaces, straight apostrophes only.
- Read the full batch aloud once. Remove any line that is merely rude and not funny.

---

### Task 8: Content, general (50 mild, 25 spicy)

**Files:**
- Modify: `data/insults.json` (via `scripts/add.ts`)

**Interfaces:**
- Consumes: `scripts/add.ts`, `npm run stats`, `tests/data.test.ts`.

- [ ] **Step 1: Ship this starter batch**

Save as `batch-general-1.json` in the scratchpad and merge it:

```json
[
  {"text":"Congratulations, you've turned a green pipeline into a learning experience.","types":["general"],"spicy":false},
  {"text":"I'd say it's not you, it's the code, but I've read the code.","types":["general"],"spicy":false},
  {"text":"Everything was going so well. Then you touched it.","types":["general"],"spicy":false},
  {"text":"That failure was a team effort, and you were the team.","types":["general"],"spicy":false},
  {"text":"Don't worry, red is a perfectly good colour on you.","types":["general"],"spicy":false},
  {"text":"Bold of you to push that and then watch the pipeline like it owed you an explanation.","types":["general"],"spicy":false},
  {"text":"Well, that was a complete shitshow, and you were the director.","types":["general"],"spicy":true},
  {"text":"Your commit history reads like a crime scene, and this is the body.","types":["general"],"spicy":false}
]
```

Command: `npx tsx scripts/add.ts <scratchpad>/batch-general-1.json`
Expected: `Added 8. Pool is now 8.`

- [ ] **Step 2: Port suitable lines from the fork**

Read `/home/modem7/project/zsh-insulter/src/zsh.command-not-found`. Port only lines that make sense for a CI failure (for example "I'd flip a table, but then I'd have to watch you try to put it back." and "Keep trying, someday you'll do something intelligent!"). Skip anything about typing commands, shells or `${USER}`. Skip lines that insult the person's intelligence rather than the work. Tag ported lines `general` and set `spicy` correctly (the fork's "shit" and "flush" lines are spicy at most). `NOTICE` already credits the fork.

- [ ] **Step 3: Write original entries until general reaches 50 mild and 25 spicy**

Follow the authoring procedure. Aim for variety: fake status messages ("Pipeline status: disappointed"), backhanded encouragement, corporate-speak ("We've decided to take this feedback offline, permanently"), and dry observations about CI itself (retries, caches, runners, the red cross). Spicy entries swear but stay on the work.

- [ ] **Step 4: Check and review**

Run: `npm run stats`
Expected: the `general` row reads `ok  general  mild >=50/50  spicy >=25/25`.

Run: `npx vitest run tests/data.test.ts -t general`
Expected: the `meets the minimum count for general` case passes, and structural validation passes.

Work through the review checklist above.

- [ ] **Step 5: Commit**

```bash
git add data/insults.json
git commit -m "content: general insults"
```

---

### Task 9: Content, build (40 mild, 20 spicy)

**Files:**
- Modify: `data/insults.json` (via `scripts/add.ts`)

- [ ] **Step 1: Ship this starter batch**

Save as `batch-build-1.json` in the scratchpad and merge it:

```json
[
  {"text":"The compiler read your code twice and still asked, 'Sorry, what?'","types":["build"],"spicy":false},
  {"text":"Your build didn't fail. It looked at your code and chose peace.","types":["build"],"spicy":false},
  {"text":"It compiled on your machine. That's the only compliment this commit will receive.","types":["build"],"spicy":false},
  {"text":"Missing dependency? Missing standards? Missing the point? Yes.","types":["build"],"spicy":false},
  {"text":"The build ran for two minutes just to tell you what you already knew.","types":["build"],"spicy":false},
  {"text":"Even the linker gave up and wrote a resignation letter.","types":["build"],"spicy":false},
  {"text":"This build is utterly buggered, and your fingerprints are on every line.","types":["build"],"spicy":true},
  {"text":"Another broken build. Fucking spectacular work, truly.","types":["build"],"spicy":true}
]
```

- [ ] **Step 2: Write original entries until build reaches 40 mild and 20 spicy**

Follow the authoring procedure. Themes to cover: compiler errors, missing or unpinned dependencies, "works on my machine", cache poisoning, version drift, Dockerfile layers, lockfile conflicts, build times, artifacts nobody wanted, a single typo that cost twenty minutes of runner time.

- [ ] **Step 3: Check and review**

Run: `npm run stats` and `npx vitest run tests/data.test.ts -t build`
Expected: the `build` row reads `ok`, and its data test and structural validation pass.

Work through the review checklist.

- [ ] **Step 4: Commit**

```bash
git add data/insults.json
git commit -m "content: build insults"
```

---

### Task 10: Content, test (40 mild, 20 spicy)

**Files:**
- Modify: `data/insults.json` (via `scripts/add.ts`)

- [ ] **Step 1: Ship this starter batch**

Save as `batch-test-1.json` in the scratchpad and merge it:

```json
[
  {"text":"Your tests don't catch bugs. They just keep them company.","types":["test"],"spicy":false},
  {"text":"That test has failed so often it's basically a tradition.","types":["test"],"spicy":false},
  {"text":"If you're going to delete the failing test, at least have the decency to do it quietly.","types":["test"],"spicy":false},
  {"text":"Flaky tests: because nobody trusts a green tick anyway.","types":["test"],"spicy":false},
  {"text":"The assertion was simple. The code beneath it, less so.","types":["test"],"spicy":false},
  {"text":"Coverage is 90 percent. The other 10 percent is where the bugs live.","types":["test"],"spicy":false},
  {"text":"Your test suite is a load of bollocks wrapped in a green badge, and now it's red.","types":["test"],"spicy":true},
  {"text":"The tests aren't flaky. The code is just shit on a schedule.","types":["test"],"spicy":true}
]
```

- [ ] **Step 2: Write original entries until test reaches 40 mild and 20 spicy**

Follow the authoring procedure. Themes: flaky tests, retries that hide problems, `skip` and `xit`, mocks that mock nothing, snapshot updates nobody read, tests that pass in isolation, race conditions, "it passed locally", asserting `true`, coverage theatre, tests that test the framework.

- [ ] **Step 3: Check and review**

Run: `npm run stats` and `npx vitest run tests/data.test.ts -t test`
Expected: the `test` row reads `ok`, and its data test and structural validation pass.

Work through the review checklist.

- [ ] **Step 4: Commit**

```bash
git add data/insults.json
git commit -m "content: test insults"
```

---

### Task 11: Content, lint (30 mild, 15 spicy) and deploy (30 mild, 15 spicy)

**Files:**
- Modify: `data/insults.json` (via `scripts/add.ts`)

- [ ] **Step 1: Ship the lint starter batch**

Save as `batch-lint-1.json` in the scratchpad and merge it:

```json
[
  {"text":"The linter found 47 problems, and honestly it was being generous.","types":["lint"],"spicy":false},
  {"text":"A single semicolon walked into a bar. The linter walked out with your dignity.","types":["lint"],"spicy":false},
  {"text":"Style is a personal choice. Yours was reviewed and rejected.","types":["lint"],"spicy":false},
  {"text":"Tabs or spaces, you managed to offend both.","types":["lint"],"spicy":false},
  {"text":"The formatter would fix this, if you'd ever run it.","types":["lint"],"spicy":false},
  {"text":"Unused variable detected, a fitting metaphor for the whole file.","types":["lint"],"spicy":false},
  {"text":"The linter has seen some shit, but this file made it ask for a transfer.","types":["lint"],"spicy":true},
  {"text":"Fix the damn warnings. They've been politely asking for months.","types":["lint"],"spicy":true}
]
```

- [ ] **Step 2: Write original lint entries until lint reaches 30 mild and 15 spicy**

Themes: formatting, naming, unused imports, `eslint-disable` comments, warnings left to rot, line length, trailing whitespace, the autofix flag nobody uses, config files longer than the code.

- [ ] **Step 3: Ship the deploy starter batch**

Save as `batch-deploy-1.json` in the scratchpad and merge it:

```json
[
  {"text":"Deploying on a Friday afternoon is a brave and entirely avoidable lifestyle choice.","types":["deploy"],"spicy":false},
  {"text":"Production didn't go down. It left, on purpose, pointing at your commit.","types":["deploy"],"spicy":false},
  {"text":"Rollback: the only feature of this release that works.","types":["deploy"],"spicy":false},
  {"text":"The deploy failed, which is the first responsible decision it's made all week.","types":["deploy"],"spicy":false},
  {"text":"You don't have a deployment strategy. You have hope with a webhook.","types":["deploy"],"spicy":false},
  {"text":"Staging was fine. Staging is always fine. Staging is also a liar.","types":["deploy"],"spicy":false},
  {"text":"Production is totally fucked and the deploy log has your name all over it.","types":["deploy"],"spicy":true},
  {"text":"That deploy was a bloody disaster, and the rollback is crying too.","types":["deploy"],"spicy":true}
]
```

- [ ] **Step 4: Write original deploy entries until deploy reaches 30 mild and 15 spicy**

Themes: Friday deploys, rollbacks, migrations, health checks that lie, config drift, secrets missing from the environment, "works in staging", blue/green that turned out to be just red, on-call pagers, change-freeze violations.

- [ ] **Step 5: Check and review both types**

Run: `npm run stats` and `npx vitest run tests/data.test.ts -t "lint|deploy"`
Expected: the `lint` and `deploy` rows read `ok`, and their data tests pass.

Work through the review checklist for both batches.

- [ ] **Step 6: Commit**

```bash
git add data/insults.json
git commit -m "content: lint and deploy insults"
```

---

### Task 12: Content, timeout (25 mild, 12 spicy)

**Files:**
- Modify: `data/insults.json` (via `scripts/add.ts`)

- [ ] **Step 1: Ship this starter batch**

Save as `batch-timeout-1.json` in the scratchpad and merge it:

```json
[
  {"text":"The job ran for an hour and achieved nothing. Very on-brand.","types":["timeout"],"spicy":false},
  {"text":"Something is stuck in an infinite loop. Statistically, it's the same loop as last time.","types":["timeout"],"spicy":false},
  {"text":"Waiting for a lock that will never release, much like your hopes of a quick build.","types":["timeout"],"spicy":false},
  {"text":"Timeout reached. The runner has seen enough and wants to go home.","types":["timeout"],"spicy":false},
  {"text":"Thirty minutes of silence. The pipeline is either thinking or dead, and neither is encouraging.","types":["timeout"],"spicy":false},
  {"text":"The job hung like a bastard and did sod all until the runner put it down.","types":["timeout"],"spicy":true},
  {"text":"Timed out. Again. This bloody pipeline is slower than a hungover sloth.","types":["timeout"],"spicy":true}
]
```

- [ ] **Step 2: Write original entries until timeout reaches 25 mild and 12 spicy**

Themes: hung processes, deadlocks, network calls with no timeout, waiting for input that never comes, slow runners, retries stacked on retries, downloads from a registry having a bad day, tests that "just need another minute".

- [ ] **Step 3: Check the whole pool**

Run: `npm run stats`
Expected: every row reads `ok`.

Run: `npm test && npm run typecheck && npm run lint`
Expected: the full suite now passes, including all six per-type minimum tests.

Work through the review checklist for this batch, then run one final read-through of the whole pool: `node -e "for (const i of require('./data/insults.json')) console.log(i.spicy?'S':'m', i.types.join(','), i.text)" | sort -k3 | less` and remove anything that fails the checklist (then re-run `npm run stats`).

- [ ] **Step 4: Commit**

```bash
git add data/insults.json
git commit -m "content: timeout insults"
```

---

### Task 13: GitHub Actions workflows

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/release.yml`

**Interfaces:**
- Consumes: `npm run lint|typecheck|test|build`, `scripts/docker-smoke.sh`, `wrangler.toml`.
- Produces: CI on pull requests and `main`; on a `v*` tag, a Worker deploy and a multi-arch image on GHCR.

- [ ] **Step 1: Write `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
      - run: npx wrangler deploy --dry-run --outdir dist-worker

  docker:
    runs-on: ubuntu-latest
    needs: test
    steps:
      - uses: actions/checkout@v4
      - run: EXPECT_INSULTS=1 scripts/docker-smoke.sh
```

- [ ] **Step 2: Write `.github/workflows/release.yml`**

```yaml
name: Release

on:
  push:
    tags: ["v*"]

permissions:
  contents: read
  packages: write

jobs:
  worker:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm test
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}

  image:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-qemu-action@v3
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=raw,value=latest
      - uses: docker/build-push-action@v6
        with:
          context: .
          platforms: linux/amd64,linux/arm64
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

Renovate (`helpers:pinGitHubActionDigests`) will replace the major tags with pinned digests once the repo is on GitHub.

- [ ] **Step 3: Validate locally**

Run: `npx --yes @action-validator/cli .github/workflows/ci.yml .github/workflows/release.yml`
Expected: no errors. (If the tool is unavailable, run `python3 -c "import yaml,sys; [yaml.safe_load(open(f)) for f in sys.argv[1:]]" .github/workflows/*.yml` as a syntax check only, and say so in the hand-over.)

Run: `npm run lint && npm test`
Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add .github
git commit -m "ci: test, smoke test and release workflows"
```

---

### Task 14: README, CONTRIBUTING and docs check

**Files:**
- Create: `README.md`, `CONTRIBUTING.md`

- [ ] **Step 1: Write `README.md`**

It must contain these sections, in this order, with the exact snippets below. `https://insult.example.com` stays until the owner has a hostname (see the hand-over in Task 15).

1. **Title and one-line pitch**, a short example response, and a note that it is inspired by `zsh-insulter` and `no-as-a-service`.
2. **API**: a table of the five endpoints, then the three query parameters (`type` with the six values and the `general` fallback, `spicy`, `seed`), and a note on caching with and without `seed`.
3. **Use it in your pipeline**, with every snippet below. Add one sentence: "Every snippet uses a 5 second timeout and `|| true`, so the insulter can never fail or slow your build."

GitHub Actions:

```yaml
- name: Insult
  if: failure()
  run: curl -fsS --max-time 5 "https://insult.example.com/insult/text?type=test&seed=${GITHUB_SHA}" || true
```

GitHub Actions, as a PR comment (needs `permissions: pull-requests: write`):

```yaml
- name: Insult in a comment
  if: failure() && github.event_name == 'pull_request'
  env:
    GH_TOKEN: ${{ github.token }}
  run: |
    body="$(curl -fsS --max-time 5 "https://insult.example.com/insult/markdown?type=build&seed=${GITHUB_SHA}" || true)"
    [ -n "$body" ] && gh pr comment "${{ github.event.pull_request.number }}" --body "$body" || true
```

GitLab CI:

```yaml
test:
  script:
    - npm test
  after_script:
    - |
      if [ "$CI_JOB_STATUS" = "failed" ]; then
        curl -fsS --max-time 5 "https://insult.example.com/insult/text?type=test&seed=$CI_COMMIT_SHA" || true
      fi
```

GitLab CI, as a merge request note (needs a project access token in `GITLAB_TOKEN`):

```yaml
  after_script:
    - |
      if [ "$CI_JOB_STATUS" = "failed" ] && [ -n "$CI_MERGE_REQUEST_IID" ]; then
        body="$(curl -fsS --max-time 5 "https://insult.example.com/insult/markdown?type=build&seed=$CI_COMMIT_SHA" || true)"
        [ -n "$body" ] && curl -fsS --max-time 5 --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \
          --data-urlencode "body=$body" \
          "$CI_API_V4_URL/projects/$CI_PROJECT_ID/merge_requests/$CI_MERGE_REQUEST_IID/notes" || true
      fi
```

Drone:

```yaml
steps:
  - name: insult
    image: curlimages/curl
    commands:
      - curl -fsS --max-time 5 "https://insult.example.com/insult/text?type=build&seed=$DRONE_COMMIT_SHA" || true
    when:
      status: [failure]
```

Woodpecker:

```yaml
steps:
  - name: insult
    image: curlimages/curl
    commands:
      - curl -fsS --max-time 5 "https://insult.example.com/insult/text?type=build&seed=$CI_COMMIT_SHA" || true
    when:
      - status: [failure]
```

Plain shell:

```bash
make test || { curl -fsS --max-time 5 "https://insult.example.com/insult/text?type=test" || true; exit 1; }
```

4. **Self-hosting**: the `compose.yml` content, `docker run` one-liner, the `PORT` and `RATE_LIMIT_PER_MINUTE` variables, and the warning that the limit trusts `X-Forwarded-For`, so enable it only behind a reverse proxy that sets that header.
5. **Deploying the Worker**: `npm run worker:deploy`, plus the two repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` that the release workflow uses.
6. **Contributing and licence**: link `CONTRIBUTING.md`, MIT, and the `NOTICE` credits.

- [ ] **Step 2: Write `CONTRIBUTING.md`**

Cover: how to add an insult (append to a batch JSON and run `npx tsx scripts/add.ts batch.json`, never edit `data/insults.json` by hand), the entry fields, the content rules from the Global Constraints (target the work, not the person; original wording; mild has no profanity), the review checklist from the content tasks, and `npm run stats`, `npm test`, `npm run lint`.

- [ ] **Step 3: Verify the snippets**

Run the Woodpecker snippet through the linter: save the Woodpecker YAML to the scratchpad directory and run `woodpecker-cli lint <that file>`. Expected: no errors. If the `when` syntax is rejected, correct it in the README to the form the linter accepts.

Run the plain-shell and GitLab snippets' `curl` against a local server to prove the URLs work:

```bash
PORT=3999 npx tsx src/server.ts & SERVER_PID=$!
sleep 2
curl -fsS --max-time 5 "http://127.0.0.1:3999/insult/text?type=test&seed=abc123"
curl -fsS --max-time 5 "http://127.0.0.1:3999/insult/markdown?type=build&seed=abc123"
curl -fsS "http://127.0.0.1:3999/count"
kill $SERVER_PID
```

Expected: a test insult as text, a `> ` blockquote, and counts that meet every target.

- [ ] **Step 4: Run the docs-sync agent, then commit**

Run the `docs-sync` agent over the repo (per the owner's standing instruction) and fix every gap, contradiction or dangling reference it reports.

```bash
git add README.md CONTRIBUTING.md
git commit -m "docs: README with pipeline snippets, and CONTRIBUTING"
```

---

### Task 15: Final verification and hand-over

**Files:** none created.

- [ ] **Step 1: Full verification from a clean state**

```bash
rm -rf node_modules dist dist-worker
npm ci
npm run lint && npm run typecheck && npm test && npm run build
EXPECT_INSULTS=1 scripts/docker-smoke.sh
npm run stats
```

Expected: every command exits 0; the smoke test prints an insult then `smoke ok`; every `stats` row is `ok`.

- [ ] **Step 2: Review the branch**

Run the `code-reviewer` agent (Opus) over `git diff main...HEAD`, focused on the validator, the seeded pick, the 405/CORS ordering in `src/app.ts`, the rate limiter and the Dockerfile. Fix real findings, re-run Step 1.

- [ ] **Step 3: Clean up**

```bash
docker rmi insult-as-a-service:smoke 2>/dev/null || true
rm -rf dist-worker
git status -sb
```

Remove the batch files from the scratchpad directory. Expected: a clean working tree on `feat/initial-service`.

- [ ] **Step 4: Hand over to the owner**

Do not create the GitHub repo or push. Tell the owner, in the final message, exactly what remains:

1. Create `modem7/insult-as-a-service` on GitHub and push `feat/initial-service` (branch-guard blocks agent pushes of a new repo's first push). Open a PR into `main`.
2. Add repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, then tag `v0.1.0` to deploy the Worker and publish the image.
3. Choose the public hostname, attach it to the Worker, then replace `https://insult.example.com` in `README.md` with it (`rg insult.example.com`).
4. Merge the Renovate onboarding PR once Renovate runs.

Report anything skipped or unverified (for example, if the workflow validator was unavailable).
