# Demo media

Captured against [`sorrowless/ansible_tempo`](https://github.com/sorrowless/ansible_tempo) PR **#3** (*Fix listen interface in container*). No secrets are shown; the publish frame is a UI mock (the live demo quit without posting).

| File | Description |
|------|-------------|
| `01-pr-picker.png` | Open PR list |
| `02-reviewing.png` | Review in progress |
| `03-triage-highlight.png` | Triage with highlighted target line |
| `03b-triage-next.png` | Next comment |
| `04-published.png` | Publish result screen |
| `pr-review-demo.gif` | Slideshow GIF |
| `pr-review-demo.mp4` | Same sequence as MP4 |

Regenerate (optional):

```bash
bash scripts/capture-demo.sh
# then improve PNGs / slideshow:
./.venv-docs/bin/python scripts/ansi_to_png.py
# ffmpeg steps as in docs build notes
```
