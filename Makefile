# pr-review — common developer targets
#
#   make help
#   make prepare
#   make build
#   make install
#   make test
#   make clean

.PHONY: help prepare prepare-system prepare-npm build install test typecheck clean run unlink

NPM ?= npm
BREW ?= brew
CLI_WORKSPACE := @pr-review/cli

# Homebrew formulae for external CLI deps (macOS)
BREW_FORMULAE := gh glab git-delta

help:
	@echo "Targets:"
	@echo "  prepare   Install system CLIs (brew on macOS) + npm dependencies"
	@echo "  build     Compile packages/core and packages/cli"
	@echo "  install   Build, then link \`pr-review\` onto PATH (npm link)"
	@echo "  test      Run unit tests"
	@echo "  typecheck Typecheck all workspaces"
	@echo "  run       Build and run CLI in the current directory"
	@echo "  unlink    Remove global \`pr-review\` link"
	@echo "  clean     Remove build artifacts (packages/*/dist)"

prepare: prepare-system prepare-npm

prepare-npm:
	$(NPM) ci

# Install gh, glab, and delta when missing.
# On macOS uses Homebrew; elsewhere prints how to install manually.
prepare-system:
	@set -e; \
	os=$$(uname -s); \
	if [ "$$os" = "Darwin" ]; then \
		if ! command -v $(BREW) >/dev/null 2>&1; then \
			echo "prepare: Homebrew not found. Install from https://brew.sh then re-run make prepare"; \
			exit 1; \
		fi; \
		for formula in $(BREW_FORMULAE); do \
			case "$$formula" in \
				git-delta) bin=delta ;; \
				*) bin=$$formula ;; \
			esac; \
			if command -v "$$bin" >/dev/null 2>&1; then \
				echo "prepare: $$bin already on PATH"; \
			elif $(BREW) list --formula "$$formula" >/dev/null 2>&1; then \
				echo "prepare: $$formula installed via brew but $$bin not on PATH — check brew prefix"; \
			else \
				echo "prepare: installing $$formula via brew…"; \
				$(BREW) install "$$formula"; \
			fi; \
		done; \
	else \
		missing=""; \
		command -v gh >/dev/null 2>&1 || missing="$$missing gh"; \
		command -v glab >/dev/null 2>&1 || missing="$$missing glab"; \
		command -v delta >/dev/null 2>&1 || missing="$$missing delta"; \
		if [ -n "$$missing" ]; then \
			echo "prepare: non-macOS host; install missing tools manually:$$missing"; \
			echo "prepare: continuing with npm deps (tokens can still auth without gh/glab)"; \
		else \
			echo "prepare: gh, glab, delta already on PATH"; \
		fi; \
	fi

build:
	$(NPM) run build

install: build
	$(NPM) link -w $(CLI_WORKSPACE)
	@echo "install: \`pr-review\` linked — try: pr-review --help"

test:
	$(NPM) test

typecheck:
	$(NPM) run typecheck

run: build
	$(NPM) run pr-review -- $(ARGS)

unlink:
	-$(NPM) unlink -g pr-review
	@echo "unlink: removed global pr-review link (if present)"

clean:
	rm -rf packages/core/dist packages/cli/dist
	@echo "clean: removed package dist/ dirs"
