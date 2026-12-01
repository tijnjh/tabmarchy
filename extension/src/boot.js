// paint the last used theme before the first frame. chrome.storage is async, so
// settings.js mirrors the chosen theme into localStorage, which reads at once

globalThis.paintTheme = (id) => {
  const { themes } = globalThis.TABMARCHY;
  const theme = themes[id] ?? themes["tokyo-night"];
  const root = document.documentElement;

  for (const [name, value] of Object.entries(theme.vars)) {
    root.style.setProperty(name, value);
  }

  root.style.colorScheme = theme.mode;
};

let last = null;

try {
  last = localStorage.getItem("tabmarchy:theme");
} catch {}

globalThis.paintTheme(last);
