# personal-hub-admin's tasks. Everything runs in containers (Node from the pinned image; the browser
# tests in Playwright's image). No platform needed: the browser tests run against the mock API.
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
PORT := 5180
NODE := docker run --rm -u $(HOST_UID):$(HOST_GID) -e npm_config_cache=/tmp/npm -v $(CURDIR):/app -w /app
# Dependabot updates the exact playwright-core pin. Its Chromium build must match the image.
PLAYWRIGHT_VERSION := $(shell sed -nE 's/^[[:space:]]*"playwright-core":[[:space:]]*"([0-9]+\.[0-9]+\.[0-9]+)".*/\1/p' package.json)
PLAYWRIGHT := mcr.microsoft.com/playwright:v$(PLAYWRIGHT_VERSION)-noble

.PHONY: lint test test-kit test-browser pack-kit check mock schema

lint: ## TypeScript (strict, no emit)
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s lint'

test: ## Unit tests (Vitest)
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s test'

test-kit: ## The package adventure-kit packed, installed in an empty Vite app and built
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s test:kit'

# shard=2/5 runs one part of the test files, as CI does; jobs=4 runs that many files at a time (needs idle cores: under
# load tests time out).
test-browser: ## Browser tests: Chromium against the mock API (mock/mock-api.ts), no platform needed
	$(NODE) -e HOME=/tmp -e SHARD=$(or $(shard),1/1) -e JOBS=$(or $(jobs),1) $(PLAYWRIGHT) sh -c 'npm ci -s --no-audit --no-fund || exit 1; npx vite --mode mock --logLevel warn & server=$$!; npm run -s test:browser; status=$$?; kill $$server; exit $$status'

pack-kit: ## The package adventure-kit as other apps install it: packages/adventure-kit/dist/*.tgz
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s pack:kit'

check: lint test test-kit test-browser ## Everything above

mock: ## The app on http://localhost:$(PORT) against the mock API (no platform needed)
	$(NODE) -p 127.0.0.1:$(PORT):$(PORT) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npx vite --mode mock'

schema: ## Refresh the snapshot of the composed admin API: make schema from=<file>, a composed admin.schema.graphql
	@test -f "$(from)" || { echo "usage: make schema from=<a composed admin.schema.graphql>" >&2; exit 2; }
	cp "$(from)" schema/admin.graphql
