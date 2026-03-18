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

# Create desktop entry for Linux
if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    echo "📌 Installing desktop entry for application launcher..."
    
    APPS_DIR="$HOME/.local/share/applications"
    ICONS_DIR="$HOME/.local/share/icons/hicolor/256x256/apps"
    mkdir -p "$APPS_DIR"
    mkdir -p "$ICONS_DIR"
    
    # Get the absolute path to the project
    PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    DESKTOP_FILE="$APPS_DIR/nexplorer.desktop"
    ICON_FILE="$ICONS_DIR/nexplorer.svg"
    
    # Copy icon
    if [ -f "$PROJECT_DIR/assets/icon.svg" ]; then
        cp "$PROJECT_DIR/assets/icon.svg" "$ICON_FILE"
        echo "✅ Icon installed"
    fi
    
    # Create desktop entry with correct exec path
    cat > "$DESKTOP_FILE" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Nexplorer
Comment=A modern file manager built with Electron, React and TypeScript
Exec=$PROJECT_DIR/run.sh
Icon=nexplorer
Categories=Utility;FileManager;
StartupNotify=true
Terminal=false
MimeType=inode/directory;
EOF
    
    chmod +x "$DESKTOP_FILE"
    
    # Update desktop database (if available)
    if command -v update-desktop-database &> /dev/null; then
        update-desktop-database "$APPS_DIR" 2>/dev/null || true
    fi
    
    # Update icon cache (if available)
    if command -v gtk-update-icon-cache &> /dev/null; then
        gtk-update-icon-cache "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
    fi
    
    echo "✅ Desktop entry installed at: $DESKTOP_FILE"
fi

echo ""
echo "✅ Installation complete!"
echo ""
echo "To run Nexplorer, execute:"
echo "  ./run.sh"
echo ""
echo "Or search for 'Nexplorer' in your applications menu"
echo ""
