# tabmarchy

A new tab page for Chromium-based browsers, styled like [omarchy.org](https://omarchy.org): your bookmarks bar under a wallpaper from your chosen Omarchy theme.

tabmarchy is an unofficial project. It is not affiliated with or endorsed by Omarchy or the Omacom Foundation.

- all 24 Omarchy themes, palettes taken from [omacom/omarchy](https://github.com/omacom/omarchy)
- full-res wallpapers from [tijnjh/omarchy-wallpapers](https://github.com/tijnjh/omarchy-wallpapers); the wallpaper picker only shows the current theme's wallpapers, and each theme remembers its pick
- favorites: the links directly in the bookmarks bar, with favicons; folders and bookmarklets are hidden
- most visited: under the favorites, the 12 sites you visit most, counted from your history (recent visits weigh more), minus the ones already in favorites

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension/` folder.
3. Open a new tab. Chrome asks once whether to keep the changed new tab page; keep it.

## How it works

| piece | where |
| --- | --- |
| page | `extension/newtab.html`, `extension/css/newtab.css` |
| theme before first paint | `extension/src/boot.js` (reads the last theme from `localStorage`) |
| settings | `extension/src/settings.js`: `{ theme, walls }` in `chrome.storage.sync`, so they follow you across browsers you're signed in to |
| bookmarks | `extension/src/bookmarks.js`: the bar's top-level links and the most visited sites, re-rendered live when bookmarks change. Arrow keys move through both grids as one, in all four directions |
| wallpapers | `extension/src/wallpaper.js`: each one is downloaded once, shrunk to your screen width, and kept in IndexedDB (the 12 most recent). A 640px thumbnail stands in until the first download finishes |
| pickers | `extension/src/picker.js`: the omarchy.org theme picker, a deck of slanted cards. Arrow keys browse, Enter picks, Esc closes |
| palettes and wallpaper list | `extension/src/themes.js`, generated |

Colours used for text get a readable version wherever the theme's own colour is too faint (`--fg-dim`, `--*-text`): the same hue, only lighter or darker. Borders and fills use the theme's exact colours.

## Updating themes and wallpapers

```sh
node scripts/gen-themes.ts
```

Needs Node 22.18+, which runs TypeScript directly, no build step. It reads both repos' default branches and pins their current commits, so wallpaper URLs never change under a cached copy. Reload the extension afterwards.

## Limits

- Chromium puts the cursor in the address bar on every new tab; the page can't take it. The pickers work with the mouse, and with the keyboard once open.
- Favicons come from the browser's own cache: a bookmark you've never visited shows a globe.
- The first view of each wallpaper needs a network connection. After that it works offline.

## Credits

Fonts: JetBrains Mono and Geist (SIL OFL 1.1, see `extension/fonts/`). Palettes: omacom/omarchy (MIT). Wallpapers belong to their artists; the extension doesn't bundle any, it downloads them from the wallpaper repo. Omarchy is a pending trademark of the Omacom Foundation.
