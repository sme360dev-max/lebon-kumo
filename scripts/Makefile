# Project-wide commands. Run these from the repository root with GNU make.
# On Windows, use Git Bash with GNU make installed.
# Backend targets (Django) are added here together with backend/.

.PHONY: help website install install-website lint typecheck test build e2e gate images

help: ## List available project commands.
	@node scripts/make-help.mjs

website: ## Start the Next.js website at http://localhost:3210.
	node scripts/run-website.mjs

install: install-website ## Install all dependencies.

install-website: ## Install frontend dependencies with package-lock reproducibly.
	cd website && npm ci

lint: ## Run website ESLint.
	cd website && npm run lint

typecheck: ## Type-check the website.
	cd website && npm run typecheck

test: ## Run website unit tests.
	cd website && npm test

build: ## Build the static website to website/out.
	cd website && npm run build

e2e: ## Run Playwright against website/out (run make build first).
	cd website && npm run e2e

gate: ## Full website gate: typecheck, lint, unit, build, e2e.
	cd website && npm run gate

images: ## Rebuild website/public/img from the source photos (needs website/_reference and scripts/ai-src).
	cd website && npm run images
