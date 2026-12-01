// { theme, walls: { [theme]: file } }, synced across the user's browsers.
// each theme remembers its own wallpaper

const { themes, walls } = globalThis.TABMARCHY;
const KEY = "settings";
const DEFAULT_THEME = "tokyo-night";

function normalize(value) {
  return {
    theme: themes[value?.theme] ? value.theme : DEFAULT_THEME,
    walls: value?.walls ?? {},
  };
}

export async function load() {
  const stored = await chrome.storage.sync.get(KEY);
  return normalize(stored[KEY]);
}

export function save(settings) {
  return chrome.storage.sync.set({ [KEY]: settings });
}

/** changes made in other tabs and on other devices */
export function watch(fn) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes[KEY]) fn(normalize(changes[KEY].newValue));
  });
}

/** the wallpaper picked for a theme, or the theme's first one */
export function wallpaperOf(settings, theme = settings.theme) {
  const list = walls[theme];
  const picked = settings.walls[theme];
  return list.includes(picked) ? picked : list[0];
}

export function paint(settings) {
  globalThis.paintTheme(settings.theme);

  try {
    localStorage.setItem("tabmarchy:theme", settings.theme);
  } catch {}
}
