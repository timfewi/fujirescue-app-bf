set windows-shell := ["cmd.exe", "/c"]
lab := if os_family() == "windows" { "lab.cmd" } else { "./lab" }

[private]
default:
    @just --list

# Install frontend and Python dependencies from the lockfiles
setup:
    @{{lab}} setup

# Start the API and Vite together
dev:
    @{{lab}} dev

# Start the API with automatic reload
api:
    @{{lab}} api

# Start only the Vite development server
web:
    @{{lab}} web

# Run backend and frontend tests
test:
    @{{lab}} test

# Type-check and build the frontend
build:
    @{{lab}} build

# Build and serve the app on port 8010
start:
    @{{lab}} start

# Check Python lint rules and formatting
lint:
    @{{lab}} lint

# Format Python files
fmt:
    @{{lab}} fmt

# Run the same checks as CI
check:
    @{{lab}} check
