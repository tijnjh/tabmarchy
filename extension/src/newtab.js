import * as bookmarks from "./bookmarks.js";
import { createPicker } from "./picker.js";
import * as store from "./settings.js";
import * as wallpaper from "./wallpaper.js";

const { themes, walls } = globalThis.TABMARCHY;
const ids = Object.keys(themes);
const $ = (id) => document.getElementById(id);
const FREQUENT = 12;

const links = bookmarks.barLinks();
let settings = await store.load();

function apply() {
  const { theme } = settings;
  const file = store.wallpaperOf(settings);
  const list = walls[theme];

  store.paint(settings);
  $("theme-name").textContent = themes[theme].name;
  $("wall-pos").textContent = `${list.indexOf(file) + 1} / ${list.length}`;
  wallpaper.show($("scene"), theme, file);
}

function update(next) {
  settings = next;
  apply();
  store.save(next);
}

// "0-liftoff.webp" -> "liftoff"
const prettify = (file) => file.replace(/\.\w+$/, "").replace(/^\d+-/, "").replaceAll("-", " ");

// like the site, a theme's name is painted in that theme's own colours
function nameColors({ mode, vars }) {
  return mode === "light"
    ? { fill: vars["--bg"], stroke: vars["--fg-bright"] }
    : { fill: vars["--fg-bright"], stroke: vars["--bg"] };
}

const picker = createPicker($("picker"));

$("open-theme").addEventListener("click", () => {
  const items = ids.map((id) => ({
    id,
    name: themes[id].name,
    image: wallpaper.thumbUrl(id, store.wallpaperOf(settings, id)),
    colors: nameColors(themes[id]),
  }));

  picker.open(items, ids.indexOf(settings.theme), (item) => update({ ...settings, theme: item.id }));
});

$("open-wall").addEventListener("click", () => {
  const { theme } = settings;
  const list = walls[theme];

  const items = list.map((file) => ({
    id: file,
    name: prettify(file),
    image: wallpaper.thumbUrl(theme, file),
  }));

  picker.open(items, list.indexOf(store.wallpaperOf(settings)), (item) =>
    update({ ...settings, walls: { ...settings.walls, [theme]: item.id } }),
  );
});

store.watch((next) => {
  settings = next;
  apply();
});

apply();

const favorites = $("favorites");
const frequent = $("frequent");

async function showLinks(bar) {
  bookmarks.render(favorites, bar, "your bookmarks bar is empty");

  const often = await bookmarks.mostVisited(bar, FREQUENT).catch((err) => {
    console.warn("tabmarchy: could not read the most visited sites", err);
    return [];
  });

  bookmarks.render(frequent, often);
  frequent.closest("section").hidden = !often.length;
}

bookmarks.openPrivileged(favorites);
bookmarks.openPrivileged(frequent);
bookmarks.arrowKeys([favorites, frequent]);
bookmarks.watch(async () => showLinks(await bookmarks.barLinks()));
await showLinks(await links);
