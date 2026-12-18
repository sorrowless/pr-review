# pr-review

Local CLI/TUI that lists open GitHub/GitLab PRs from your git remotes, runs an AI review, lets you triage inline comments, then publishes only what you approve.

Shared logic lives in `@pr-review/core` so a VS Code extension can reuse it later. Diff coloring is delegated to [delta](https://github.com/dandavison/delta) — not reimplemented.

## Requirements

- Node.js 20+
- [delta](https://github.com/dandavison/delta) on `PATH` (e.g. `brew install git-delta`)
- Git repository with GitHub and/or GitLab remotes
- Auth:
  - Prefer `gh auth login` / `glab auth login` when installed
  - Or set `GITHUB_TOKEN` / `GITLAB_TOKEN` (aliases: `PR_REVIEW_GITHUB_TOKEN`, `PR_REVIEW_GITLAB_TOKEN`)
- LLM: OpenAI-compatible API key

## Install

```bash
cd /Users/sbog/Development/personal/github.com/sorrowless/pr-review
make prepare   # brew: gh, glab, git-delta (if missing) + npm ci
make build     # compile @pr-review/core + @pr-review/cli
make install   # build + npm link → puts `pr-review` on PATH
```

On macOS, `make prepare` installs missing external CLIs via Homebrew (`gh`, `glab`, `git-delta`). Auth can still use env tokens if you skip those CLIs.

Or the same steps via npm:

```bash
npm ci
npm run build
npm link -w @pr-review/cli
```

Useful Make targets: `make help`, `make test`, `make clean`, `make unlink`.

## Configure

Config file (created on first run if missing):

`~/.config/pr-review/config.toml`

```toml
[llm]
base_url = "https://api.openai.com/v1"
api_key = "sk-..."
model = "gpt-4o-mini"

[auth]
# github_token = "ghp_..."
# gitlab_token = "glpat-..."
```

Environment overrides:

| Variable | Purpose |
|----------|---------|
| `PR_REVIEW_API_KEY` / `OPENAI_API_KEY` | LLM API key (required for `api.openai.com`; **optional** for custom base URLs) |
| `PR_REVIEW_BASE_URL` | OpenAI-compatible base URL (must include `/v1` if required by the host) |
| `PR_REVIEW_MODEL` | Model name |
| `PR_REVIEW_MAX_TOKENS` | Completion budget (`max_tokens`). Default `65536` on `api.openai.com`; **`0` (omit)** on custom URLs so local/thinking models are not truncated. Set explicitly if you want a cap |
| `GITHUB_TOKEN` / `PR_REVIEW_GITHUB_TOKEN` | GitHub PAT |
| `GITLAB_TOKEN` / `PR_REVIEW_GITLAB_TOKEN` | GitLab PAT |

## Run

```bash
cd /path/to/your/repo
pr-review
pr-review --list   # non-interactive listing of open PRs/MRs
# or without link:
node /Users/sbog/Development/personal/github.com/sorrowless/pr-review/packages/cli/dist/index.js
```

Flow:

1. Discovers remotes; lists open PRs/MRs (number, title, head commit, remote).
2. Enter selects a PR and starts review immediately.
3. Loads existing review comments into the AI prompt.
4. Chooses **diff-only** or **repo-context** heuristically.
5. Shows a delta-rendered diff snippet + AI comments.
6. Navigate (`n`/`p`), **a**pprove, **r**eject, **e**dit; reply slots exist for your own comments.
7. **x** publishes approved comments and prints the result URL.

Nothing is posted until you explicitly publish approved comments.

## Monorepo layout

```
packages/core   # remotes, GitHub/GitLab providers, LLM, triage model, delta helper
packages/cli    # Ink TUI entrypoint (`pr-review`)
```

## Development

```bash
make prepare && make build && make test
# or:
npm run build && npm test && npm run typecheck
```

## License

[GPL-3.0-only](./LICENSE)
