#!/bin/bash

# Nexplorer Installation Script
# Installs dependencies and builds the project

set -e

echo "🚀 Installing Nexplorer..."
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install it first:"
    echo "   https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js $(node --version) found"
echo "✅ npm $(npm --version) found"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

echo ""
echo "🔨 Building Nexplorer..."
npm run build

echo ""
echo "✅ Installation complete!"
echo ""
echo "To run Nexplorer, execute:"
echo "  ./run.sh"
echo ""
echo "Or manually run:"
echo "  npm run desktop"
echo ""
