# pr-review — common developer targets
#
#   make help
#   make prepare
#   make build
#   make install
#   make test
#   make clean

.PHONY: help prepare build install test typecheck clean run unlink

NPM ?= npm
CLI_WORKSPACE := @pr-review/cli

help:
	@echo "Targets:"
	@echo "  prepare   Install npm dependencies (npm ci)"
	@echo "  build     Compile packages/core and packages/cli"
	@echo "  install   Build, then link \`pr-review\` onto PATH (npm link)"
	@echo "  test      Run unit tests"
	@echo "  typecheck Typecheck all workspaces"
	@echo "  run       Build and run CLI in the current directory"
	@echo "  unlink    Remove global \`pr-review\` link"
	@echo "  clean     Remove build artifacts (packages/*/dist)"

prepare:
	$(NPM) ci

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
