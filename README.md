# insult-as-a-service

[![Vibe coded with Claude](https://img.shields.io/badge/vibe%20coded%20with-Claude-D97757)](#how-this-was-made) [![CI](https://github.com/modem7/insult-as-a-service/actions/workflows/ci.yml/badge.svg)](https://github.com/modem7/insult-as-a-service/actions/workflows/ci.yml) [![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue)](LICENSE)

A tiny public API that insults failed CI jobs. Ask for an insult matched to the kind of failure (build, test, lint, deploy, timeout) and drop it into any CI pipeline: GitHub, GitLab, Drone, Woodpecker, Jenkins and more.

```console
$ curl -s "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test"
Your test double has more integrity than the test.
```

The service is also served at <https://iaas.modem7.com>. Use the `workers.dev` address above from CI: the custom domain sits behind Cloudflare bot protection, which challenges requests from datacenter IPs.

Inspired by [`zsh-insulter`](https://github.com/modem7/zsh-insulter) and [`no-as-a-service`](https://github.com/hotheadhacker/no-as-a-service).

## API

| Endpoint | Returns |
| --- | --- |
| `GET /` and `GET /insult` | JSON: the insult, its type and whether it is spicy |
| `GET /insult/text` | The insult as plain text |
| `GET /insult/markdown` | The insult as a Markdown blockquote |
| `GET /count` | How many insults there are per type and level |
| `GET /healthz` | `ok` when the service is up |

Query parameters for the three insult endpoints:

- `type` (case-insensitive): one of `build`, `test`, `lint`, `deploy`, `timeout` or `general`. Anything else falls back to `general`.
- `spicy`: `true` or `1` to include the sweary ones. Off by default, so mild is safe for work.
- `seed`: any string up to 128 characters (longer is ignored, giving a random insult), for example a commit SHA. The same seed returns the same insult (until the pool changes in a new release), so a re-run of a job repeats itself.

Caching: with a `seed` the response is cacheable for a day (`public, max-age=86400`). Without one it is `no-store`, so every call is fresh.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/request-flow-dark.svg">
  <img src="docs/request-flow.svg" alt="Request flow: a failed CI job calls the Node server or the Cloudflare Worker, which share one app. Each request passes a CORS and method guard, an optional rate limiter and a router, then the insult handler parses type, spicy and seed, picks from the insult pool and formats the reply.">
</picture>

Both entry points build the same app. The Node image can add a per-client in-memory rate limit; the Worker uses a Cloudflare rate limiting binding (120 requests per 60 seconds per `CF-Connecting-IP`, counted per Cloudflare location). The diagram sources ([light](docs/request-flow.html), [dark](docs/request-flow-dark.html)) cite the code behind each arrow.

## Use it in your pipeline

Every snippet uses a 5 second timeout and `|| true`, so the insulter can never fail or slow your build.

GitHub Actions:

```yaml
- name: Insult
  if: failure()
  run: curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=${GITHUB_SHA}" || true
```

GitHub Actions, as a PR comment (needs `permissions: pull-requests: write`):

```yaml
- name: Insult in a comment
  if: failure() && github.event_name == 'pull_request'
  env:
    GH_TOKEN: ${{ github.token }}
  run: |
    body="$(curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/markdown?type=build&seed=${GITHUB_SHA}" || true)"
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
        curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=$CI_COMMIT_SHA" || true
      fi
```

GitLab CI, as a merge request note (needs a project access token in `GITLAB_TOKEN`):

```yaml
  after_script:
    - |
      if [ "$CI_JOB_STATUS" = "failed" ] && [ -n "$CI_MERGE_REQUEST_IID" ]; then
        body="$(curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/markdown?type=build&seed=$CI_COMMIT_SHA" || true)"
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
      - curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=build&seed=$DRONE_COMMIT_SHA" || true
    when:
      status: [failure]
```

Woodpecker:

```yaml
steps:
  - name: insult
    image: curlimages/curl
    commands:
      - curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=build&seed=$CI_COMMIT_SHA" || true
    when:
      - event: [push, pull_request, tag]
        status: [failure]
```

Forgejo and Gitea Actions use the GitHub Actions syntax, so the first GitHub snippet works unchanged (`GITHUB_SHA` is set there too). The PR-comment one does not, because `gh` only talks to github.com.

Jenkins (declarative pipeline):

```groovy
pipeline {
  agent any
  stages {
    stage('Test') {
      steps { sh 'npm test' }
    }
  }
  post {
    failure {
      sh 'curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=$GIT_COMMIT" || true'
    }
  }
}
```

CircleCI:

```yaml
steps:
  - checkout
  - run: npm test
  - run:
      name: Insult
      when: on_fail
      command: curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=${CIRCLE_SHA1}" || true
```

Bitbucket Pipelines:

```yaml
pipelines:
  default:
    - step:
        script:
          - npm test
        after-script:
          - |
            if [ "$BITBUCKET_EXIT_CODE" != "0" ]; then
              curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=$BITBUCKET_COMMIT" || true
            fi
```

Azure Pipelines:

```yaml
steps:
  - script: npm test
  - script: curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=$(Build.SourceVersion)" || true
    displayName: Insult
    condition: failed()
```

Travis CI:

```yaml
script:
  - npm test
after_failure:
  - curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test&seed=$TRAVIS_COMMIT" || true
```

Anything else (Buildkite, TeamCity, Makefiles, git hooks) can use the plain shell form below. The only requirement is `curl` and a step that runs when the job fails.

Plain shell:

```bash
make test || { curl -fsS --max-time 5 "https://insult-as-a-service.modem7.workers.dev/insult/text?type=test" || true; exit 1; }
```

## Self-hosting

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
      RATE_LIMIT_PER_MINUTE: "120"
      # TRUST_PROXY: "true"
    ports:
      # With TRUST_PROXY, use "127.0.0.1:3000:3000" so clients cannot reach the port directly.
      - "3000:3000"
```

Or with plain Docker:

```bash
docker run -d --name insult -p 3000:3000 --read-only ghcr.io/modem7/insult-as-a-service:latest
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `RATE_LIMIT_PER_MINUTE` | `0` (off) | Requests per minute per client; over the limit gets `429` |
| `TRUST_PROXY` | `false` | See below |

**Behind a reverse proxy, set `TRUST_PROXY=true`.** By default the rate limit keys on the socket address, because `X-Forwarded-For` is trivially spoofed by any client. Behind a proxy every request arrives from the proxy's address, so all clients would share one limit. With `TRUST_PROXY=true` the limit keys on the rightmost `X-Forwarded-For` entry, which is the one your proxy appended. Only enable it when a proxy you control sits in front and sets that header; exposed directly to the internet, it lets clients dodge the limit. IPv6 clients are keyed on their /64 prefix (IPv4 and IPv4-mapped addresses on the full IPv4 address), so rotating addresses inside one subnet does not dodge the limit. It also assumes a single proxy hop: behind a chain such as a CDN then a reverse proxy, the rightmost entry is the CDN's address, so clients share one limit.

## Deploying the Worker

```bash
npm run worker:deploy
```

The release workflow does this on a `v*` tag, once a reviewer approves the `production` environment. Only repository admins can create `v*` tags (a tag ruleset). It needs two secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; keep them as secrets of the `production` environment, not repository secrets, so a workflow on another branch cannot read them. The Worker rate limits through the `RATE_LIMITER` binding in `wrangler.toml` (120 requests per 60 seconds per client, keyed on `CF-Connecting-IP`; the binding's period can only be 10 or 60 seconds). Without the binding, as in `wrangler dev`, it does not rate limit. `RATE_LIMIT_PER_MINUTE` and `TRUST_PROXY` apply to the Docker image only.

## Security

On 21 Dec 2026 the code and the live API were checked with automated, model-assisted tools:

- **Code audit:** Cloudflare's open-source security-audit skill (three reviewer agents, an independent second check of each finding, and a cross-unit pass) found 1 medium and 4 low issues, and no critical or high ones.
- **Dependencies:** an OSV lookup found 0 advisories in the 232 locked packages.
- **Live API:** probed read-only for methods, CORS, input handling and response headers.

The findings are being fixed or tracked in pull requests and issues. This was an automated review, not a certification, and it does not replace human review. To report a problem, open an issue.

## How this was made

> Vibe coded with [Claude](https://claude.com/claude-code), directed and reviewed by [modem7](https://github.com/modem7). The code, tests, docs and most of the insults are AI-written. Tests and CI check the behaviour, but read it before you rely on it.

## Contributing and licence

Want to add insults? See [CONTRIBUTING.md](CONTRIBUTING.md). AGPL-3.0-or-later; attribution terms and credits for adapted lines are in [NOTICE](NOTICE).
