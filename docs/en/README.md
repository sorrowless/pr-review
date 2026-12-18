# pr-review — User guide (English)

`pr-review` is a local CLI/TUI that lists open GitHub/GitLab pull requests from your git remotes, runs an AI review, lets you triage inline comments, and publishes **only** what you approve.

- [Русская версия](../ru/README.md)
- Demo: [screenshots & GIF](../media/)

![PR picker](../media/01-pr-picker.png)

## What it does

1. You run `pr-review` inside a local git checkout.
2. It discovers remotes and lists open PRs/MRs (number, title, head commit, remote).
3. You select one with **Enter** — review starts immediately.
4. Existing review comments are loaded and included in the AI prompt.
5. The tool chooses **diff-only** or **repo-context** mode heuristically.
6. You navigate AI findings, see a focused diff with the target line highlighted, then approve / edit / reject.
7. **x** publishes approved comments to GitHub or GitLab and prints the result URL.

Nothing is posted without your explicit publish step.

![Focused diff with highlighted line](../media/03-triage-highlight.png)

## Requirements

- Node.js 20+
- macOS/Linux with git
- [delta](https://github.com/dandavison/delta) on `PATH` (`brew install git-delta`)
- Optional but recommended: `gh` and/or `glab` for auth
- OpenAI-compatible LLM endpoint (API key required for `api.openai.com`; **optional** for custom base URLs)

## Install

```bash
git clone https://github.com/sorrowless/pr-review.git
cd pr-review
make prepare   # brew: gh, glab, git-delta (if missing) + npm ci
make build
make install   # links `pr-review` onto PATH
```

Useful targets: `make help`, `make test`, `make clean`, `make unlink`.

## Configuration

Config file (created on first run if missing): `~/.config/pr-review/config.toml`

```toml
[llm]
base_url = "https://api.openai.com/v1"
# api_key = "sk-..."          # required for api.openai.com; optional for custom URLs
model = "gpt-4o-mini"
# max_tokens = 65536          # 0 = omit (recommended for local/thinking models)

[review]
# Language for AI summary + inline comments
comment_language = "en"      # en, ru, "Russian", "Deutsch", …
# External editor for `e` (multi-line). Else $VISUAL / $EDITOR / nano
# editor = "nvim"
# editor = "code --wait"

[auth]
# github_token = "ghp_..."
# gitlab_token = "glpat-..."
```

| Variable | Purpose |
|----------|---------|
| `PR_REVIEW_API_KEY` / `OPENAI_API_KEY` | LLM key (optional on custom `base_url`) |
| `PR_REVIEW_BASE_URL` | OpenAI-compatible base URL |
| `PR_REVIEW_MODEL` | Model name |
| `PR_REVIEW_MAX_TOKENS` | Completion budget; `0` omits `max_tokens` |
| `PR_REVIEW_JSON_MODE` | Send `response_format: json_object` (`true`/`false`). Default **on** for `api.openai.com`, **off** for custom URLs |
| `PR_REVIEW_COMMENT_LANGUAGE` / `PR_REVIEW_LANGUAGE` | Language for AI comments (`en`, `ru`, `Russian`, …) |
| `PR_REVIEW_EDITOR` / `VISUAL` / `EDITOR` | External editor for comment edits (`code --wait`, `nvim`, …) |
| `GITHUB_TOKEN` / `PR_REVIEW_GITHUB_TOKEN` | GitHub PAT (if not using `gh`) |
| `GITLAB_TOKEN` / `PR_REVIEW_GITLAB_TOKEN` | GitLab PAT (if not using `glab`) |

## Usage

```bash
cd /path/to/your/repo
pr-review              # interactive TUI
pr-review --list       # non-interactive PR/MR listing
pr-review --help
```

### Keyboard (triage)

| Key | Action |
|-----|--------|
| `n` / `↓` | Next comment |
| `p` / `↑` | Previous comment |
| `a` | Approve |
| `r` | Reject |
| `e` | Edit body in external editor (`$EDITOR`) |
| `d` | Toggle focused diff |
| `x` | Publish approved comments |
| `q` | Quit |

![Publishing result](../media/04-published.png)

## Demo walkthrough

Recorded against [`sorrowless/ansible_tempo`](https://github.com/sorrowless/ansible_tempo) PR **#3** (*Fix listen interface in container*).

![Demo GIF](../media/pr-review-demo.gif)

1. **PR picker** — open PRs from remotes.
2. **Review progress** — fetch diff, load comments, call the LLM.
3. **Triage** — focused diff with the commented line highlighted; approve/reject/edit.
4. **Publish** — only approved comments go to the remote; URL is printed.

## Architecture

```
packages/core   # remotes, GitHub/GitLab providers, LLM, triage model, diff snippets
packages/cli    # Ink TUI (`pr-review`)
```

`@pr-review/core` is shared so a VS Code extension can reuse it later.

## License

[GPL-3.0-only](../../LICENSE)
