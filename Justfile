set windows-shell := ["cmd.exe", "/c"]
lab := if os_family() == "windows" { "lab.cmd" } else { "./lab" }

[private]
default:
    @just --list

# Install frontend and Python dependencies from the lockfiles
setup:
    @{{lab}} setup

# Start the API and Astro together
dev:
    @{{lab}} dev

# Start the API with automatic reload
api:
    @{{lab}} api

# Start only the Astro development server
web:
    @{{lab}} web

# Run backend and frontend tests
test:
    @{{lab}} test

# Type-check and build the frontend
build:
    @{{lab}} build

# Serve the local preview on the first free port from 8010 to 8019
start:
    @{{lab}} start

# Lint TypeScript and Python and check Python formatting
lint:
    @{{lab}} lint

# Format TypeScript, CSS and Python files
fmt:
    @{{lab}} fmt

# Run the same checks as CI
check:
    @{{lab}} check
