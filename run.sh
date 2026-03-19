#!/bin/bash

# Nexplorer Run Script
# Launches the Electron app

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🚀 Starting Nexplorer..."

# Build only when required to avoid slow startup from app search/shortcuts.
if [[ ! -f "dist/electron/main.cjs" || ! -f "dist/index.cjs" || ! -f "dist/public/index.html" ]]; then
	echo "📦 Build artifacts missing, building once..."
	npm run build
fi

exec ./node_modules/.bin/electron .
