#!/usr/bin/env bash
# Capture pr-review TUI panes via tmux → ANSI → PNG (does NOT publish).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MEDIA="$ROOT/docs/media"
TEMPO="${TEMPO_REPO:-/Users/sbog/Development/personal/github.com/sorrowless/sorrowless.tempo}"
SESSION="pr-review-docs-demo"
COLS=110
ROWS=36
PR_BIN="${PR_BIN:-$ROOT/packages/cli/dist/index.js}"

mkdir -p "$MEDIA"
export TERM=xterm-256color

cleanup() {
  tmux has-session -t "=$SESSION" 2>/dev/null && tmux kill-session -t "$SESSION" || true
}
trap cleanup EXIT

cleanup
tmux new-session -d -s "$SESSION" -x "$COLS" -y "$ROWS" -c "$TEMPO" -- /bin/zsh -l
# Some tmux configs start windows at index 1 — resolve the pane target dynamically.
TARGET="$(tmux list-panes -t "$SESSION" -F '#{session_name}:#{window_index}.#{pane_index}' | head -n1)"
echo "tmux target: $TARGET"
tmux send-keys -t "$TARGET" "clear; node '$PR_BIN'" C-m

capture() {
  local name="$1"
  sleep 0.4
  tmux capture-pane -t "$TARGET" -e -p > "$MEDIA/${name}.ans"
  ansilove -c "$COLS" -o "$MEDIA/${name}.png" "$MEDIA/${name}.ans" >/dev/null
  echo "captured $name"
}

# Wait for PR picker
for i in $(seq 1 60); do
  pane="$(tmux capture-pane -t "$TARGET" -p)"
  if echo "$pane" | grep -qE 'Open PRs|#[0-9]+'; then
    break
  fi
  if echo "$pane" | grep -qi 'error'; then
    echo "$pane" >&2
    exit 1
  fi
  sleep 0.5
done
capture "01-pr-picker"

# Start review on the selected (first) PR
tmux send-keys -t "$TARGET" Enter
sleep 1.2
capture "02-reviewing"

# Wait for triage screen (LLM can be slow)
echo "waiting for triage / LLM…"
for i in $(seq 1 900); do
  pane="$(tmux capture-pane -t "$TARGET" -p)"
  if echo "$pane" | grep -qE 'Comment |focused diff|triage='; then
    break
  fi
  if echo "$pane" | grep -qiE '^Error:|LLM API '; then
    echo "$pane" >&2
    # still capture whatever we have
    capture "02b-error-or-progress"
    exit 1
  fi
  # refresh reviewing snapshot periodically
  if (( i % 20 == 0 )); then
    capture "02-reviewing"
  fi
  sleep 1
done
capture "03-triage-highlight"

# Flip to next comment if any, for a second triage frame
tmux send-keys -t "$TARGET" n
sleep 0.6
capture "03b-triage-next"

# Quit without publishing
tmux send-keys -t "$TARGET" q
sleep 0.3

echo "done → $MEDIA"
