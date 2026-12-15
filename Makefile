# personal-hub-admin's tasks. Everything runs in containers (Node from the pinned image; the
# browser tests in Playwright's image). `make dev` puts this checkout's build into personal-hub's
# running platform (../personal-hub, or PLATFORM_DIR).
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
PLATFORM_DIR ?= ../personal-hub
IMAGE := tkotosz/personal-hub-admin
# This repository's release: personal-hub's compose.yaml pins tkotosz/personal-hub-admin:<VERSION>
# (a release: bump it, tag vVERSION, push; the image workflow publishes it).
VERSION := 0.14.0
NODE := docker run --rm -u $(HOST_UID):$(HOST_GID) -e npm_config_cache=/tmp/npm -v $(CURDIR):/app -w /app
PLAYWRIGHT := mcr.microsoft.com/playwright:v1.65.2-noble
PLATFORM := docker compose --project-directory $(PLATFORM_DIR) -f $(PLATFORM_DIR)/compose.yaml

.PHONY: lint test test-browser check mock schema image dev dev-stop

lint: ## TypeScript (strict, no emit)
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s lint'

test: ## Unit tests (Vitest)
	$(NODE) node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npm run -s test'

test-browser: ## Browser tests: Chromium against the mock API (mock/mock-api.ts), no platform needed
	$(NODE) -e HOME=/tmp $(PLAYWRIGHT) sh -c 'npm ci -s --no-audit --no-fund || exit 1; npx vite --mode mock --logLevel warn & server=$$!; npm run -s test:browser; status=$$?; kill $$server; exit $$status'

check: lint test test-browser ## Everything above

mock: ## The app on http://localhost:5173 against the mock API (no platform needed)
	$(NODE) -p 127.0.0.1:5173:5173 node:26.15.0-alpine sh -c 'npm ci -s --no-audit --no-fund && npx vite --mode mock'

schema: ## Refresh the snapshot of the composed admin API from a running personal-hub (PLATFORM_DIR)
	cp $(PLATFORM_DIR)/var/supergraph/admin.schema.graphql schema/admin.graphql

image: ## Build the release image locally, as the image workflow publishes it ($(IMAGE):$(VERSION))
	docker build -q -t $(IMAGE):$(VERSION) .

dev: ## Run this checkout's build in personal-hub's running platform instead of the pinned image
	docker build -q -t $(IMAGE):dev .
	$(PLATFORM) -f $(CURDIR)/compose.platform-dev.yaml up -d --wait admin

dev-stop: ## Back to the pinned image in personal-hub's platform
	$(PLATFORM) up -d --wait admin
