export type AppLanguage = "en" | "pl";

export type I18nKey =
  | "settings.preferences"
  | "settings.description"
  | "settings.theme"
  | "settings.defaultView"
  | "settings.showHiddenFiles"
  | "settings.showHiddenFilesDesc"
  | "settings.language"
  | "settings.appearanceAccent"
  | "settings.backgroundStyle"
  | "settings.globalShortcut"
  | "settings.globalShortcutDesc"
  | "settings.globalShortcutWarning"
  | "settings.theme.light"
  | "settings.theme.dark"
  | "settings.theme.system"
  | "settings.view.grid"
  | "settings.view.list"
  | "settings.language.en"
  | "settings.language.pl"
  | "settings.accent.blue"
  | "settings.accent.emerald"
  | "settings.accent.amber"
  | "settings.accent.rose"
  | "settings.bg.default"
  | "settings.bg.ocean"
  | "settings.bg.sunset"
  | "settings.bg.forest"
  | "sidebar.quickAccess"
  | "sidebar.trash"
  | "sidebar.storage"
  | "sidebar.favorites"
  | "sidebar.settings"
  | "topbar.pathPlaceholder"
  | "topbar.searchPlaceholder"
  | "explorer.split"
  | "explorer.sizeTree"
  | "explorer.newTab"
  | "explorer.noResults"
  | "explorer.noResultsDesc"
  | "explorer.clearSearch"
  | "explorer.emptyFolder"
  | "explorer.emptyFolderDesc"
  | "explorer.newFolder"
  | "dialogs.newFolder"
  | "dialogs.folderName"
  | "common.cancel"
  | "common.create"
  | "sizeTree.title"
  | "sizeTree.description"
  | "sizeTree.drives"
  | "sizeTree.loadingDrives"
  | "sizeTree.noDrives"
  | "sizeTree.freeSpace"
  | "sizeTree.selectDrivePrompt"
  | "sizeTree.refresh"
  | "sizeTree.showHidden"
  | "sizeTree.cumulativeHint"
  | "sizeTree.panelTitle"
  | "sizeTree.loadingTree"
  | "sizeTree.treeUnavailable"
  | "sizeTree.ctx.analyzeFromHere"
  | "sizeTree.ctx.expand"
  | "sizeTree.ctx.collapse"
  | "sizeTree.ctx.refreshNode"
  | "sizeTree.ctx.delete"
  | "sizeTree.ctx.copyName"
  | "sizeTree.ctx.copyPath"
  | "sizeTree.moreFolders"
  | "sizeTree.alert.importantTitle"
  | "sizeTree.alert.moveToTrashTitle"
  | "sizeTree.alert.importantDescPrefix"
  | "sizeTree.alert.importantDescSuffix"
  | "sizeTree.alert.moveToTrashDescPrefix"
  | "sizeTree.alert.deleting"
  | "sizeTree.alert.confirmImportant"
  | "sizeTree.alert.confirmMove"
  | "sizeTree.kind.file"
  | "sizeTree.kind.directory"
  | "fileMenu.open"
  | "fileMenu.openParent"
  | "fileMenu.openInNewTab"
  | "fileMenu.rename"
  | "fileMenu.duplicate"
  | "fileMenu.cut"
  | "fileMenu.copy"
  | "fileMenu.pasteInto"
  | "fileMenu.copyName"
  | "fileMenu.copyPath"
  | "fileMenu.packToArchive"
  | "fileMenu.extractHere"
  | "fileMenu.extractTo"
  | "fileMenu.addToFavorites"
  | "fileMenu.removeFromFavorites"
  | "fileMenu.delete"
  | "fileMenu.properties"
  | "common.cancel"
  | "common.create"
  | "common.madeWith"
  | "common.by";

const en: Record<I18nKey, string> = {
  "settings.preferences": "Preferences",
  "settings.description": "Customize your file explorer experience.",
  "settings.theme": "Theme",
  "settings.defaultView": "Default View",
  "settings.showHiddenFiles": "Show hidden files",
  "settings.showHiddenFilesDesc": "Files starting with a dot (.)",
  "settings.language": "Language",
  "settings.appearanceAccent": "Accent Color",
  "settings.backgroundStyle": "Background Style",
  "settings.theme.light": "Light",
  "settings.theme.dark": "Dark",
  "settings.theme.system": "System",
  "settings.view.grid": "Grid (Icons)",
  "settings.view.list": "List (Details)",
  "settings.globalShortcut": "Global Shortcut",
  "settings.globalShortcutDesc": "Open Elegant Explorer with Windows+E (or Ctrl+Alt+F on other systems)",
  "settings.globalShortcutWarning": "Requires app restart to apply",
  "settings.language.en": "English",
  "settings.language.pl": "Polski",
  "settings.accent.blue": "Blue",
  "settings.accent.emerald": "Emerald",
  "settings.accent.amber": "Amber",
  "settings.accent.rose": "Rose",
  "settings.bg.default": "Default",
  "settings.bg.ocean": "Ocean",
  "settings.bg.sunset": "Sunset",
  "settings.bg.forest": "Forest",
  "sidebar.quickAccess": "Quick Access",
  "sidebar.trash": "Trash",
  "sidebar.storage": "Storage",
  "sidebar.favorites": "Favorites",
  "sidebar.settings": "Settings",
  "topbar.pathPlaceholder": "Path...",
  "topbar.searchPlaceholder": "Search this folder...",
  "explorer.split": "Split",
  "explorer.sizeTree": "Size Tree",
  "explorer.newTab": "New tab",
  "explorer.noResults": "No results found",
  "explorer.noResultsDesc": "No files matching",
  "explorer.clearSearch": "Clear search",
  "explorer.emptyFolder": "This folder is empty",
  "explorer.emptyFolderDesc": "Right-click to create a new folder or add files here.",
  "explorer.newFolder": "New Folder",
  "dialogs.newFolder": "New Folder",
  "dialogs.folderName": "Folder Name",
  "common.cancel": "Cancel",
  "common.create": "Create",
  "common.madeWith": "Made with",
  "common.by": "by",
  "sizeTree.title": "Size Tree Analyzer",
  "sizeTree.description": "Select a drive first, then explore what folders and files use the most space.",
  "sizeTree.drives": "Drives",
  "sizeTree.loadingDrives": "Loading drives...",
  "sizeTree.noDrives": "No drives found",
  "sizeTree.freeSpace": "free",
  "sizeTree.selectDrivePrompt": "Select a drive from the left panel to start analysis.",
  "sizeTree.refresh": "Refresh",
  "sizeTree.showHidden": "Show hidden",
  "sizeTree.cumulativeHint": "Shown sizes are cumulative (folder includes all subfolders and files).",
  "sizeTree.panelTitle": "Size Tree",
  "sizeTree.loadingTree": "Loading size tree...",
  "sizeTree.treeUnavailable": "Tree unavailable",
  "sizeTree.ctx.analyzeFromHere": "Analyze from here",
  "sizeTree.ctx.expand": "Expand",
  "sizeTree.ctx.collapse": "Collapse",
  "sizeTree.ctx.refreshNode": "Refresh this node",
  "sizeTree.ctx.delete": "Delete",
  "sizeTree.ctx.copyName": "Copy name",
  "sizeTree.ctx.copyPath": "Copy path",
  "sizeTree.moreFolders": "more folders...",
  "sizeTree.alert.importantTitle": "Warning: Important Location",
  "sizeTree.alert.moveToTrashTitle": "Move to Trash",
  "sizeTree.alert.importantDescPrefix": "You are about to move an important",
  "sizeTree.alert.importantDescSuffix": "to trash. This may break apps or system behavior.",
  "sizeTree.alert.moveToTrashDescPrefix": "Move to trash",
  "sizeTree.alert.deleting": "Deleting...",
  "sizeTree.alert.confirmImportant": "I understand, move to trash",
  "sizeTree.alert.confirmMove": "Move to trash",
  "sizeTree.kind.file": "file",
  "sizeTree.kind.directory": "directory",
  "fileMenu.open": "Open",
  "fileMenu.openParent": "Open Parent Folder",
  "fileMenu.openInNewTab": "Open in New Tab",
  "fileMenu.rename": "Rename",
  "fileMenu.duplicate": "Duplicate",
  "fileMenu.cut": "Cut",
  "fileMenu.copy": "Copy",
  "fileMenu.pasteInto": "Paste Into",
  "fileMenu.copyName": "Copy Name",
  "fileMenu.copyPath": "Copy Path",
  "fileMenu.packToArchive": "Pack to Archive",
  "fileMenu.extractHere": "Extract Here",
  "fileMenu.extractTo": "Extract To...",
  "fileMenu.addToFavorites": "Add to Favorites",
  "fileMenu.removeFromFavorites": "Remove from Favorites",
  "fileMenu.delete": "Delete",
  "fileMenu.properties": "Properties",
};

const pl: Record<I18nKey, string> = {
  "settings.preferences": "Ustawienia",
  "settings.description": "Dostosuj wyglad i dzialanie eksploratora.",
  "settings.theme": "Motyw",
  "settings.defaultView": "Domyslny widok",
  "settings.showHiddenFiles": "Pokaz ukryte pliki",
  "settings.showHiddenFilesDesc": "Pliki zaczynajace sie od kropki (.)",
  "settings.language": "Jezyk",
  "settings.appearanceAccent": "Kolor akcentu",
  "settings.backgroundStyle": "Styl tla",
  "settings.theme.light": "Jasny",
  "settings.theme.dark": "Ciemny",
  "settings.theme.system": "Systemowy",
  "settings.view.grid": "Siatka (ikony)",
  "settings.view.list": "Lista (szczegoly)",
  "settings.language.en": "English",
  "settings.language.pl": "Polski",
  "settings.accent.blue": "Niebieski",
  "settings.accent.emerald": "Szmaragdowy",
  "settings.accent.amber": "Bursztynowy",
  "settings.accent.rose": "Rozowy",
  "settings.bg.default": "Domyslne",
  "settings.bg.ocean": "Ocean",
  "settings.bg.sunset": "Zachod slonca",
  "settings.bg.forest": "Las",
  "sidebar.quickAccess": "Szybki dostep",
  "sidebar.trash": "Kosz",
  "sidebar.storage": "Dyski",
  "sidebar.favorites": "Ulubione",
  "sidebar.settings": "Ustawienia",
  "topbar.pathPlaceholder": "Sciezka...",
  "topbar.searchPlaceholder": "Szukaj w tym folderze...",
  "explorer.split": "Podziel",
  "explorer.sizeTree": "Drzewo rozmiaru",
  "explorer.newTab": "Nowa karta",
  "explorer.noResults": "Brak wynikow",
  "explorer.noResultsDesc": "Brak plikow pasujacych do",
  "explorer.clearSearch": "Wyczysc wyszukiwanie",
  "explorer.emptyFolder": "Ten folder jest pusty",
  "explorer.emptyFolderDesc": "Kliknij PPM, aby utworzyc nowy folder lub dodac pliki.",
  "explorer.newFolder": "Nowy folder",
  "dialogs.newFolder": "Nowy folder",
  "dialogs.folderName": "Nazwa folderu",
  "common.cancel": "Anuluj",
  "common.create": "Utworz",
  "common.madeWith": "Stworzono z",
  "common.by": "przez",
  "sizeTree.title": "Analizator drzewa rozmiaru",
  "sizeTree.description": "Najpierw wybierz dysk, a potem sprawdzaj, ktore foldery i pliki zajmuja najwiecej miejsca.",
  "sizeTree.drives": "Dyski",
  "sizeTree.loadingDrives": "Ladowanie dyskow...",
  "sizeTree.noDrives": "Nie znaleziono dyskow",
  "sizeTree.freeSpace": "wolne",
  "sizeTree.selectDrivePrompt": "Wybierz dysk z lewego panelu, aby rozpoczac analize.",
  "sizeTree.refresh": "Odswiez",
  "sizeTree.showHidden": "Pokaz ukryte",
  "sizeTree.cumulativeHint": "Pokazane rozmiary sa laczne (folder zawiera podfoldery i pliki).",
  "sizeTree.panelTitle": "Drzewo rozmiaru",
  "sizeTree.loadingTree": "Ladowanie drzewa rozmiaru...",
  "sizeTree.treeUnavailable": "Drzewo niedostepne",
  "sizeTree.ctx.analyzeFromHere": "Analizuj od tego miejsca",
  "sizeTree.ctx.expand": "Rozwin",
  "sizeTree.ctx.collapse": "Zwin",
  "sizeTree.ctx.refreshNode": "Odswiez ten wezel",
  "sizeTree.ctx.delete": "Usun",
  "sizeTree.ctx.copyName": "Kopiuj nazwe",
  "sizeTree.ctx.copyPath": "Kopiuj sciezke",
  "sizeTree.moreFolders": "wiecej folderow...",
  "sizeTree.alert.importantTitle": "Ostrzezenie: wazna lokalizacja",
  "sizeTree.alert.moveToTrashTitle": "Przenies do kosza",
  "sizeTree.alert.importantDescPrefix": "Zaraz przeniesiesz do kosza wazny",
  "sizeTree.alert.importantDescSuffix": "To moze zepsuc dzialanie aplikacji lub systemu.",
  "sizeTree.alert.moveToTrashDescPrefix": "Przenies do kosza",
  "sizeTree.alert.deleting": "Usuwanie...",
  "sizeTree.alert.confirmImportant": "Rozumiem, przenies do kosza",
  "sizeTree.alert.confirmMove": "Przenies do kosza",
  "sizeTree.kind.file": "plik",
  "sizeTree.kind.directory": "folder",
  "fileMenu.open": "Otworz",
  "fileMenu.openParent": "Otworz folder nadrzedny",
  "fileMenu.openInNewTab": "Otworz w nowej karcie",
  "fileMenu.rename": "Zmien nazwe",
  "fileMenu.duplicate": "Duplikuj",
  "fileMenu.cut": "Wytnij",
  "fileMenu.copy": "Kopiuj",
  "fileMenu.pasteInto": "Wklej do",
  "fileMenu.copyName": "Kopiuj nazwe",
  "fileMenu.copyPath": "Kopiuj sciezke",
  "fileMenu.packToArchive": "Spakuj do archiwum",
  "fileMenu.extractHere": "Wypakuj tutaj",
  "fileMenu.extractTo": "Wypakuj do...",
  "fileMenu.addToFavorites": "Dodaj do ulubionych",
  "fileMenu.removeFromFavorites": "Usun z ulubionych",
  "fileMenu.delete": "Usun",
  "fileMenu.properties": "Wlasciwosci",
  "settings.globalShortcut": "Globalny Skrot",
  "settings.globalShortcutDesc": "Otworz Elegant Explorer za pomoca Windows+E (lub Ctrl+Alt+F na innych systemach)",
  "settings.globalShortcutWarning": "Wymaga ponownego uruchomienia aplikacji",
};

const dict: Record<AppLanguage, Record<I18nKey, string>> = { en, pl };

export function t(lang: string | undefined, key: I18nKey): string {
  const safeLang: AppLanguage = lang === "pl" ? "pl" : "en";
  return dict[safeLang][key] ?? dict.en[key] ?? key;
}
