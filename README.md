# Nexplorer

A modern, lightweight file manager built with Electron, React, and TypeScript. Features advanced storage analysis, archive support, and a beautiful dark-themed interface.

## Features ✨

- **File Management**: Browse, copy, move, rename, and delete files with ease
- **Storage Analysis**: Visualize disk usage with an interactive size tree analyzer
- **Archive Support**: Create and extract 7z archives with password protection
- **File Preview**: View text, images, PDFs, videos, and audio files directly
- **Keyboard Shortcuts**: Global hotkey support (Win+E, Ctrl+Alt+F, Cmd+Shift+E)
- **Theme Customization**: Multiple accent colors and background styles
- **Multi-language**: English and Polish support with easy extensibility
- **Favorites & Trash**: Quick access to frequently used folders and safe deletion

## Installation

### Requirements
- Node.js 16+
- npm or yarn

### Quick Install (Recommended)

```bash
git clone https://github.com/vertixu/nexplorer.git
cd nexplorer

# Make install script executable (one-time)
chmod +x install.sh

# Run installation
./install.sh
```

Then run the app with:
```bash
./run.sh
```

### Manual Build from Source

```bash
git clone https://github.com/vertixu/nexplorer.git
cd nexplorer
npm install
npm run check      # TypeScript check
npm run build      # Build for production
npm run desktop    # Launch Electron app
```

### Create Distributable

```bash
# Build AppImage for Linux
npm run dist:desktop

# Output will be in: `dist/Nexplorer-1.0.0.AppImage`
```

## Development

Quick start with script:
```bash
chmod +x dev.sh
./dev.sh
```

Or manually:
```bash
npm run dev        # In one terminal
npm run desktop    # In another terminal
```

Build and run:
```bash
npm run build
npm run desktop
```

## Tech Stack

- **Frontend**: React 18, TypeScript, TailwindCSS, Radix UI
- **Backend**: Express, Drizzle ORM, PostgreSQL
- **Desktop**: Electron with Vite bundling
- **State Management**: TanStack Query (React Query)

## Project Structure

```
nexplorer/
├── client/              # React frontend app
│   ├── src/
│   │   ├── components/  # UI components
│   │   ├── hooks/       # React hooks (files, settings, favorites)
│   │   ├── pages/       # Page components
│   │   └── lib/         # Utilities and i18n
│   └── index.html
├── server/              # Express backend
│   ├── routes.ts        # API endpoints
│   ├── storage.ts       # File system & database operations
│   └── db.ts            # Database initialization
├── electron/            # Electron main/preload
│   ├── main.ts          # Main process
│   └── preload.ts       # IPC bridge
└── shared/              # Shared types and schemas
    ├── routes.ts        # API contract
    └── schema.ts        # Database & validation schemas
```

## API Endpoints

### Files
- `GET /api/files/list?path=...` - List files in directory
- `GET /api/files/tree?path=...&depth=4` - Get folder tree
- `GET /api/files/usage-tree?path=...&depth=4` - Get size tree with disk usage
- `POST /api/files/trash` - Move items to trash
- `POST /api/files/trash/undo` - Restore from trash
- `POST /api/files/delete-batch` - Permanently delete items

### Settings
- `GET /api/settings` - Get user settings
- `PUT /api/settings` - Update settings

### Favorites
- `GET /api/favorites` - List favorites
- `POST /api/favorites` - Add favorite
- `DELETE /api/favorites/:id` - Remove favorite

## Configuration

Settings are persisted in:
- **Linux/macOS**: `~/.config/elegant-explorer/data.json`
- **Windows**: `%APPDATA%/elegant-explorer/data.json`

Customizable settings:
- Theme (light/dark/system)
- Default view (grid/list)
- Hidden files visibility
- Language (en/pl)
- Accent color
- Background style
- Global shortcut toggle

## Keyboard Shortcuts

### Global (when enabled in settings)
- **Windows**: `Win+E`
- **MacOS**: `Cmd+Shift+E`
- **All Systems**: `Ctrl+Alt+F`

### In App
- `Ctrl+A` / `Cmd+A` - Select all
- `Delete` - Delete selected items
- `Ctrl+C` / `Cmd+C` - Copy
- `Ctrl+X` / `Cmd+X` - Cut
- `Ctrl+V` / `Cmd+V` - Paste

## License

MIT License - see LICENSE file for details

## Author

Made with ❤️ by [vertixu](https://github.com/vertixu)

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support

If you encounter any issues or have feature requests, please open an [issue](https://github.com/vertixu/nexplorer/issues).

---

**Note**: This is a personal project. Feel free to fork, modify, and use as needed!
# Nexplorer
