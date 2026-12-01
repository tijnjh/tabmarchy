# privacy policy

last updated: december 1, 2026

tabmarchy does not collect, sell or share any personal data. it has no analytics, no tracking and no server.

## what the extension reads

| permission | what it is used for |
| --- | --- |
| `bookmarks` | to show the links in your bookmarks bar on the new tab page |
| `history` | to count the sites that you visit most in the last 90 days and show the top 12 |
| `favicon` | to show the icons of those sites, from the browser's own cache |
| `storage` | to save your settings |

your bookmarks and history are read on your device and stay there. the extension never sends them anywhere

## what the extension stores

- **settings**: your selected theme and the selected wallpaper for each theme. they are kept in `chrome.storage.sync`, so the browser syncs them to the other browsers on your account, if you turned on sync. the extension developer cannot access them
- **wallpapers**: up to 12 resized wallpapers, kept in the extension's local storage (IndexedDB) on your device
- **last theme**: the name of the last theme, kept in `localStorage` so the page shows the right colours at once

## network requests

the only requests the extension makes are image downloads from `raw.githubusercontent.com` (the [tijnjh/omarchy-wallpapers](https://github.com/tijnjh/omarchy-wallpapers) repository). these requests contain no personal data. like any web request, GitHub can see your IP address. see the [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)

## contact

for questions, open an issue at [github.com/tijnjh/tabmarchy](https://github.com/tijnjh/tabmarchy/issues)
