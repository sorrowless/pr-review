# pr-review

Local CLI/TUI that lists open GitHub/GitLab PRs from your git remotes, runs an AI review, lets you triage inline comments, and publishes **only** what you approve.

![Demo](docs/media/pr-review-demo.gif)

## Documentation

| Language | Guide |
|----------|--------|
| English | [docs/en/README.md](docs/en/README.md) |
| Русский | [docs/ru/README.md](docs/ru/README.md) |

Screenshots, GIF and MP4: [docs/media/](docs/media/)

## Quick start

```bash
git clone https://github.com/sorrowless/pr-review.git
cd pr-review
make prepare   # brew: gh, glab, git-delta (if missing) + npm ci
make build
make install   # puts `pr-review` on PATH

cd /path/to/your/repo
pr-review
```

Config: `~/.config/pr-review/config.toml` (or env — see the guides).  
API key is required for `api.openai.com` and **optional** for custom OpenAI-compatible URLs.

## License

[GPL-3.0-only](./LICENSE)
