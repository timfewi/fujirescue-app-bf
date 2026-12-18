[private]
default:
    @just --list

# Install frontend and Python dependencies from the lockfiles
setup:
    bun install --frozen-lockfile
    bun scripts/run.ts sync

# Start the API and Vite together
dev:
    bun run dev

# Start the API with automatic reload
api:
    bun run api

# Start only the Vite development server
web:
    @bun scripts/check-web.ts || bun run web

# Run backend and frontend tests
test:
    bun run test

# Type-check and build the frontend
build:
    bun run build

# Serve the existing production build on port 8010
start:
    bun run start

# Check Python lint rules and formatting
lint:
    bun scripts/run.ts ruff check
    bun scripts/run.ts ruff format --check

# Format Python files
fmt:
    bun scripts/run.ts ruff format

# Run the same checks as CI
check:
    bun run check
    just lint
