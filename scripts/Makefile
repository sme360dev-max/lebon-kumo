# Project-wide commands. Run these from the repository root with GNU make.
# On Windows, use Git Bash with GNU make installed.

ifneq ($(wildcard backend/.venv/Scripts/python.exe),)
PYTHON := backend/.venv/Scripts/python.exe
else ifneq ($(wildcard backend/.venv/bin/python),)
PYTHON := backend/.venv/bin/python
else
PYTHON := python
endif
ifeq ($(OS),Windows_NT)
VENV_PYTHON := backend/.venv/Scripts/python.exe
else
VENV_PYTHON := backend/.venv/bin/python
endif

# Run any backend command against production settings (backend/.env.prod), e.g. make migrate env=prod
ifeq ($(env),prod)
export DJANGO_ENV_FILE := .env.prod
endif

.PHONY: help run backend website migrate makemigrations bootstrap superuser changepassword sync_menu shell check test-backend \
	install install-backend install-website lint typecheck test build build-demo e2e gate images keepalive

help: ## List available project commands.
	@node scripts/make-help.mjs

run: ## Start the Django API at http://127.0.0.1:8000.
	$(PYTHON) backend/manage.py runserver 127.0.0.1:8000

backend: run ## Alias for make run.

website: ## Start the Next.js website at http://localhost:3210.
	node scripts/run-website.mjs

migrate: ## Apply Django migrations.
	$(PYTHON) backend/manage.py migrate

makemigrations: ## Create Django migrations (optional: app=<name>).
	$(PYTHON) backend/manage.py makemigrations $(app)

bootstrap: ## Create or update the Café staff role.
	$(PYTHON) backend/manage.py bootstrap

superuser: ## Create an admin user by hand (add env=prod for the production database).
	$(PYTHON) backend/manage.py createsuperuser

changepassword: ## Change an admin's password, e.g. make changepassword user=admin env=prod
	$(PYTHON) backend/manage.py changepassword $(user)

sync_menu: ## Update the menu in the database from website/src/data/menu.json.
	$(PYTHON) backend/manage.py sync_menu

shell: ## Open the Django shell.
	$(PYTHON) backend/manage.py shell

check: ## Django system and migration checks.
	$(PYTHON) backend/manage.py check
	$(PYTHON) backend/manage.py makemigrations --check --dry-run

test-backend: ## Run the backend API tests.
	$(PYTHON) backend/manage.py test config admin_ui content

install: install-backend install-website ## Install backend and website dependencies.

install-backend: ## Create backend virtualenv and install Python requirements.
	python -m venv backend/.venv
	$(VENV_PYTHON) -m pip install -r backend/requirements.txt

install-website: ## Install frontend dependencies with package-lock reproducibly.
	cd website && npm ci

lint: ## Run website ESLint.
	cd website && npm run lint

typecheck: ## Type-check the website.
	cd website && npm run typecheck

test: test-backend ## Run backend tests and website unit tests.
	cd website && npm test

build: ## Build the website to website/out (live when NEXT_PUBLIC_API_BASE_URL is set).
	cd website && npm run build

build-demo: ## Build the browser-only demo website (what e2e runs against).
	cd website && npm run build:demo

e2e: ## Run Playwright against website/out (run make build-demo first).
	cd website && npm run e2e

gate: test-backend ## Full gate: backend tests, then website typecheck, lint, unit, demo build, e2e.
	cd website && npm run gate

keepalive: ## Deploy the Cloudflare Worker that pings the backend every 5 minutes (needs wrangler login).
	cd scripts/keepalive && npx wrangler deploy

images: ## Rebuild website/public/img from the source photos (needs website/_reference and scripts/ai-src).
	cd website && npm run images
