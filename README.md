# tabmarchy

a new tab page for chromium-based browsers in the style of [omarchy.org](https://omarchy.org): your bookmarks bar below a wallpaper from the omarchy theme that you select

tabmarchy is an unofficial project. it has no affiliation with omarchy or the omacom foundation, and they do not endorse it

- all 24 omarchy themes, with the palettes from [omacom/omarchy](https://github.com/omacom/omarchy)
- full-resolution wallpapers from [tijnjh/omarchy-wallpapers](https://github.com/tijnjh/omarchy-wallpapers). the wallpaper picker shows only the wallpapers of the current theme, and each theme remembers its selection
- favorites: the links directly in the bookmarks bar, with favicons. the page hides folders and bookmarklets
- most visited: below the favorites, the 12 sites that you visit most. the page counts them from your history, gives recent visits more weight and skips the sites that are already in favorites

## install

1. open `chrome://extensions`
2. enable **Developer mode**
3. click **Load unpacked**
4. select the `extension/` folder
5. open a new tab. when chrome asks if you want to keep the changed new tab page, keep it

## how it works

| piece | where |
| --- | --- |
| page | `extension/newtab.html`, `extension/css/newtab.css` |
| theme before the first paint | `extension/src/boot.js` reads the last theme from `localStorage` |
| settings | `extension/src/settings.js` keeps `{ theme, walls }` in `chrome.storage.sync`, so your settings sync to all browsers that use your account |
| bookmarks | `extension/src/bookmarks.js` gets the top-level links of the bookmarks bar and the most visited sites. when a bookmark changes, it renders them again. the arrow keys move through the two grids as one grid, in all four directions |
| wallpapers | `extension/src/wallpaper.js` downloads each wallpaper one time, shrinks it to the width of your screen and keeps the 12 most recent in `IndexedDB`. until the first download is complete, a 640px thumbnail shows instead |
| pickers | `extension/src/picker.js`: the theme picker from omarchy.org, a deck of slanted cards. the arrow keys browse, enter selects and esc closes the picker |
| palettes and wallpaper list | `extension/src/themes.js`, a generated file |

if a theme colour is too faint for text, the text uses a readable version of that colour (`--fg-dim`, `--*-text`): the same hue, but lighter or darker. borders and fills use the exact theme colours

## update the themes and wallpapers

```sh
node scripts/gen-themes.ts
```

the script needs node 22.18+, which runs typescript directly without a build step. it reads the default branch of the two repos and pins their current commits. thus the wallpaper URLs never change under a cached copy. after you run the script, reload the extension

## limits

- on each new tab, chromium puts the cursor in the address bar, and the page cant take it. the pickers work with the mouse. after a picker opens, they also work with the keyboard
- the favicons come from the browser cache. a bookmark that you never visited shows a globe
- each wallpaper needs a network connection the first time it shows. after that, it works offline

## credits

- fonts: jetbrains mono and geist (SIL OFL 1.1, see `extension/fonts/`)
- palettes: omacom/omarchy (MIT)
- the wallpapers belong to their artists. the extension does not include them. it downloads them from the wallpaper repo
- omarchy is a pending trademark of the omacom foundation

## privacy

tabmarchy collects no data. see [PRIVACY.md](PRIVACY.md)
