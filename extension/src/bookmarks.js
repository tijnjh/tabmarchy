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

export function render(list, links) {
  if (!links.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "your bookmarks bar is empty";
    list.replaceChildren(empty);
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
