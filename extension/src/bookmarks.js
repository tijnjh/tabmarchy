// links directly in the bookmarks bar. folders and bookmarklets are left out

// a plain link can't open these from an extension page, the tabs api can
const PRIVILEGED = /^(chrome|chrome-extension|edge|brave|vivaldi|opera|about|file|view-source):/i;

export async function barLinks() {
  const [root] = await chrome.bookmarks.getTree();
  const tops = root.children ?? [];

  // folderType is newer chromium; older builds only know the bar by id "1".
  // signed-in chrome can have two bars (account and device), so take both
  let bars = tops.filter((node) => node.folderType === "bookmarks-bar");
  if (!bars.length) bars = tops.filter((node) => node.id === "1");
  if (!bars.length) bars = tops.slice(0, 1);

  return bars
    .flatMap((bar) => bar.children ?? [])
    .filter((node) => node.url && !node.url.startsWith("javascript:"));
}

const DAY = 24 * 60 * 60 * 1000;

// "https://www.github.com/x" -> "github.com". null for anything but a web page
function siteOf(url) {
  try {
    const { protocol, host } = new URL(url);
    return /^https?:$/.test(protocol) ? host.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

/**
 * the sites visited most, minus the ones already in the bar. counted from
 * history rather than chrome.topSites, which only holds what the browser's own
 * new tab page tracks and stayed empty in brave
 */
export async function mostVisited(bar, count) {
  const now = Date.now();
  const history = await chrome.history.search({ text: "", startTime: now - 90 * DAY, maxResults: 5000 });
  const taken = new Set(bar.map((node) => siteOf(node.url)));
  const sites = new Map();

  for (const item of history) {
    const site = siteOf(item.url);
    if (!site || taken.has(site)) continue;

    const { origin, pathname } = new URL(item.url);
    const entry = sites.get(site) ?? { url: `${origin}/`, title: "", score: 0 };

    // a visit counts half as much for every two weeks since the page was last seen
    entry.score += item.visitCount * 0.5 ** ((now - item.lastVisitTime) / (14 * DAY));
    if (pathname === "/" && item.title) entry.title = item.title;
    sites.set(site, entry);
  }

  return [...sites.values()].sort((a, b) => b.score - a.score).slice(0, count);
}

function favicon(url) {
  const src = new URL(chrome.runtime.getURL("/_favicon/"));
  src.searchParams.set("pageUrl", url);
  src.searchParams.set("size", "32");
  return src.href;
}

function title(node) {
  if (node.title) return node.title;

  try {
    return new URL(node.url).hostname.replace(/^www\./, "");
  } catch {
    return node.url;
  }
}

function arrow() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-arrow");
  svg.setAttribute("aria-hidden", "true");
  svg.append(use);
  return svg;
}

export function render(list, links, emptyText) {
  if (!links.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = emptyText;
    list.replaceChildren(...(emptyText ? [empty] : []));
    return;
  }

  list.replaceChildren(
    ...links.map((node) => {
      const a = document.createElement("a");
      a.href = node.url;
      a.title = node.url;

      const icon = document.createElement("img");
      icon.src = favicon(node.url);
      icon.alt = "";

      const name = document.createElement("span");
      name.className = "title";
      name.textContent = title(node);

      a.append(icon, name, arrow());

      const li = document.createElement("li");
      li.append(a);
      return li;
    }),
  );
}

export function openPrivileged(list) {
  const open = (e) => {
    const a = e.target.closest("a");
    if (!a || !PRIVILEGED.test(a.href)) return;
    if (e.type === "auxclick" && e.button !== 1) return;

    e.preventDefault();
    const background = e.type === "auxclick" || e.ctrlKey || e.metaKey;

    if (background || e.shiftKey) chrome.tabs.create({ url: a.href, active: !background });
    else chrome.tabs.update({ url: a.href });
  };

  list.addEventListener("click", open);
  list.addEventListener("auxclick", open);
}

/**
 * arrow keys move through the grids as if they were one: sideways in reading
 * order, up and down by a row, straight across from one grid into the next
 */
export function arrowKeys(lists) {
  document.addEventListener("keydown", (e) => {
    if (!e.key.startsWith("Arrow") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

    // every grid cut into its rows as laid out, top to bottom
    const rows = lists.flatMap((list) => {
      const items = [...list.querySelectorAll("a")];
      const columns = getComputedStyle(list).gridTemplateColumns.split(" ").length;
      return Array.from({ length: Math.ceil(items.length / columns) }, (_, i) =>
        items.slice(i * columns, (i + 1) * columns),
      );
    });

    const items = rows.flat();
    const at = items.indexOf(document.activeElement);

    // from nothing focused, an arrow enters the grid. elsewhere (header, picker) arrows keep their own job
    if (!items.length || (at === -1 && document.activeElement !== document.body)) return;
    e.preventDefault();

    if (at === -1) return items[0].focus();

    const row = rows.findIndex((r) => r.includes(document.activeElement));
    const column = rows[row].indexOf(document.activeElement);
    // a row can be shorter than the one it's entered from: land on its last link
    const sameColumn = (r) => r && r[Math.min(column, r.length - 1)];

    const next = {
      ArrowLeft: items[at - 1],
      ArrowRight: items[at + 1],
      ArrowUp: sameColumn(rows[row - 1]),
      ArrowDown: sameColumn(rows[row + 1]),
    }[e.key];

    next?.focus();
  });
}

export function watch(fn) {
  let timer;

  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(fn, 50);
  };

  for (const event of ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered", "onImportEnded"]) {
    chrome.bookmarks[event]?.addListener(later);
  }
}
