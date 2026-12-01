// full-res wallpapers are up to 8192px and 5 MB. each one is downloaded once,
// shrunk to the screen and kept in indexeddb, so a new tab never decodes the
// original. until the first download finishes, the 640px thumbnail stands in

const { repo } = globalThis.TABMARCHY;
const STORE = "wallpapers";
const KEEP = 12;

export const thumbUrl = (theme, file) => `${repo}.thumbs/${theme}/${file.replace(/\.\w+$/, ".jpg")}`;
const fullUrl = (theme, file) => `${repo}walls/${theme}/${file}`;

let database;

function db() {
  database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("tabmarchy", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return database;
}

async function run(mode, fn) {
  const tx = (await db()).transaction(STORE, mode);
  const req = fn(tx.objectStore(STORE));

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

const neededWidth = () => Math.ceil(Math.max(screen.width, innerWidth) * devicePixelRatio);

async function cached(key) {
  const entry = await run("readonly", (store) => store.get(key));
  if (!entry) return null;
  return entry.width >= Math.min(entry.sourceWidth, neededWidth()) ? entry.blob : null;
}

async function download(theme, file, key) {
  const res = await fetch(fullUrl(theme, file));
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

  const bitmap = await createImageBitmap(await res.blob());
  const sourceWidth = bitmap.width;
  const width = Math.min(sourceWidth, neededWidth());
  const height = Math.round((bitmap.height * width) / sourceWidth);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
  await run("readwrite", (store) => store.put({ blob, width, sourceWidth, time: Date.now() }, key));
  prune();

  return blob;
}

/** keep the KEEP most recently downloaded wallpapers */
async function prune() {
  const [keys, entries] = await Promise.all([
    run("readonly", (store) => store.getAllKeys()),
    run("readonly", (store) => store.getAll()),
  ]);

  const old = keys
    .map((key, i) => ({ key, time: entries[i].time }))
    .sort((a, b) => b.time - a.time)
    .slice(KEEP);

  if (old.length) await run("readwrite", (store) => old.forEach(({ key }) => store.delete(key)));
}

let current = null;
let blobUrl = null;

function paint(el, url) {
  el.style.backgroundImage = `url("${url}")`;
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = url.startsWith("blob:") ? url : null;
}

export async function show(el, theme, file) {
  const key = `${theme}/${file}`;
  if (current === key) return;
  current = key;

  const blob = await cached(key).catch(() => null);
  if (current !== key) return;
  if (blob) return paint(el, URL.createObjectURL(blob));

  paint(el, thumbUrl(theme, file));

  try {
    const full = await download(theme, file, key);
    if (current === key) paint(el, URL.createObjectURL(full));
  } catch (err) {
    console.warn(`tabmarchy: could not download ${key}, keeping the thumbnail`, err);
  }
}
