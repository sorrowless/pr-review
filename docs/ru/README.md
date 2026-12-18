# pr-review — руководство пользователя (русский)

`pr-review` — локальный CLI/TUI: находит открытые PR/MR GitHub/GitLab по git-remote, запускает AI-ревью, даёт вам разобрать inline-комментарии и публикует **только** то, что вы одобрили.

- [English version](../en/README.md)
- Демо: [скриншоты и GIF](../media/)

![Выбор PR](../media/01-pr-picker.png)

## Что делает инструмент

1. Запускаете `pr-review` внутри локального git-репозитория.
2. Он обнаруживает remote’ы и показывает открытые PR/MR (номер, заголовок, head-коммит, remote).
3. **Enter** — сразу стартует ревью выбранного PR.
4. Существующие review-комментарии подгружаются и попадают в промпт модели.
5. Режим **diff-only** или **repo-context** выбирается эвристикой.
6. Вы листаете findings, видите focused-diff с подсветкой целевой строки, одобряете / правите / отклоняете.
7. **x** публикует одобренные комментарии на GitHub или GitLab и печатает URL результата.

Без явной публикации на remote ничего не уходит.

![Focused diff с подсветкой строки](../media/03-triage-highlight.png)

## Требования

- Node.js 20+
- macOS/Linux с git
- [delta](https://github.com/dandavison/delta) в `PATH` (`brew install git-delta`)
- Желательно: `gh` и/или `glab` для auth
- OpenAI-совместимый LLM endpoint (ключ обязателен для `api.openai.com`; для кастомных URL — **опционален**)

## Установка

```bash
git clone https://github.com/sorrowless/pr-review.git
cd pr-review
make prepare   # brew: gh, glab, git-delta (если нет) + npm ci
make build
make install   # линкует `pr-review` в PATH
```

Полезные цели: `make help`, `make test`, `make clean`, `make unlink`.

## Конфигурация

Файл (создаётся при первом запуске, если его нет): `~/.config/pr-review/config.toml`

```toml
[llm]
base_url = "https://api.openai.com/v1"
# api_key = "sk-..."          # нужен для api.openai.com; для кастомных URL можно не задавать
model = "gpt-4o-mini"
# max_tokens = 65536          # 0 = не слать лимит (удобно для локальных/thinking-моделей)

[review]
# Язык summary и inline-комментариев AI
comment_language = "ru"      # en, ru, "Russian", "Deutsch", …
# Внешний редактор для `e` (многострочный). Иначе $VISUAL / $EDITOR / nano
# editor = "nvim"
# editor = "code --wait"

[auth]
# github_token = "ghp_..."
# gitlab_token = "glpat-..."
```

| Переменная | Назначение |
|------------|------------|
| `PR_REVIEW_API_KEY` / `OPENAI_API_KEY` | ключ LLM (на кастомном `base_url` необязателен) |
| `PR_REVIEW_BASE_URL` | OpenAI-совместимый base URL |
| `PR_REVIEW_MODEL` | имя модели |
| `PR_REVIEW_MAX_TOKENS` | бюджет completion; `0` — не отправлять `max_tokens` |
| `PR_REVIEW_JSON_MODE` | слать `response_format: json_object` (`true`/`false`). По умолчанию **on** для `api.openai.com`, **off** для кастомных URL |
| `PR_REVIEW_COMMENT_LANGUAGE` / `PR_REVIEW_LANGUAGE` | язык комментариев AI (`en`, `ru`, `Russian`, …) |
| `PR_REVIEW_EDITOR` / `VISUAL` / `EDITOR` | внешний редактор для правки комментариев (`code --wait`, `nvim`, …) |
| `GITHUB_TOKEN` / `PR_REVIEW_GITHUB_TOKEN` | GitHub PAT (если нет `gh`) |
| `GITLAB_TOKEN` / `PR_REVIEW_GITLAB_TOKEN` | GitLab PAT (если нет `glab`) |

## Использование

```bash
cd /path/to/your/repo
pr-review              # интерактивный TUI
pr-review --list       # список PR/MR без TUI
pr-review --help
```

### Клавиши (triage)

| Клавиша | Действие |
|---------|----------|
| `n` / `↓` | следующий комментарий |
| `p` / `↑` | предыдущий |
| `a` | одобрить |
| `r` | отклонить |
| `e` | редактировать во внешнем редакторе (`$EDITOR`) |
| `d` | показать/скрыть focused diff |
| `x` | опубликовать одобренные |
| `q` | выход |

![Результат публикации](../media/04-published.png)

## Демо

Снято на [`sorrowless/ansible_tempo`](https://github.com/sorrowless/ansible_tempo), PR **#3** (*Fix listen interface in container*).

![Demo GIF](../media/pr-review-demo.gif)

1. **Выбор PR** — список открытых PR с remote’ов.
2. **Прогресс ревью** — diff, существующие комментарии, вызов LLM.
3. **Triage** — focused diff с подсветкой строки комментария; approve/reject/edit.
4. **Публикация** — на remote уходят только одобренные комментарии; печатается URL.

## Архитектура

```
packages/core   # remotes, провайдеры GitHub/GitLab, LLM, triage, diff-snippet
packages/cli    # Ink TUI (`pr-review`)
```

`@pr-review/core` рассчитан на переиспользование в будущем VS Code-расширении.

## Лицензия

[GPL-3.0-only](../../LICENSE)
