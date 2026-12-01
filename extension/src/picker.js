// omarchy.org's theme picker: a deck of slanted cards, the front one framed in
// the accent colour, two neighbours each side. used for themes and wallpapers.
// items: [{ id, name, image, colors?: { fill, stroke } }]

export function createPicker(root) {
  const deck = root.querySelector("#deck");
  const label = root.querySelector("#label");
  const name = label.querySelector("b");
  const position = label.querySelector("span");

  let items = [];
  let index = 0;
  let onChoose = null;
  let opener = null;

  function render() {
    const count = items.length;
    const cards = [];

    items.forEach((item, i) => {
      let offset = i - index;
      if (offset > count / 2) offset -= count;
      else if (offset < -count / 2) offset += count;

      const depth = Math.abs(offset);
      if (depth > 2) return;

      const card = document.createElement("button");
      card.type = "button";
      card.tabIndex = -1;
      card.className = depth === 0 ? "card front" : "card";
      card.style.zIndex = 10 - depth;
      card.style.transform = `translateX(${Math.sign(offset) * (6 + depth * 12)}%) scale(${depth ? 0.88 : 1})`;
      card.setAttribute("aria-label", depth === 0 ? `Use ${item.name}` : `Show ${item.name}`);

      const frame = document.createElement("span");
      frame.className = "in";

      const img = document.createElement("img");
      img.src = item.image;
      img.alt = "";
      img.draggable = false;

      frame.append(img);
      card.append(frame);
      card.addEventListener("click", () => (offset === 0 ? choose() : step(offset)));
      cards.push(card);
    });

    deck.replaceChildren(...cards);

    const item = items[index];
    name.textContent = item.name;
    name.style.color = item.colors?.fill ?? "";
    name.style.webkitTextStroke = item.colors ? `2px ${item.colors.stroke}` : "";
    position.textContent = `${index + 1} / ${count}`;
  }

  function step(delta) {
    index = (index + delta + items.length) % items.length;
    render();
  }

  function open(list, start, choose) {
    items = list;
    index = Math.max(start, 0);
    onChoose = choose;
    opener = document.activeElement;
    root.hidden = false;
    render();
    root.focus();
  }

  function close() {
    root.hidden = true;
    onChoose = null;
    opener?.focus();
  }

  function choose() {
    const done = onChoose;
    const item = items[index];
    close();
    done?.(item);
  }

  root.querySelector("#prev").addEventListener("click", () => step(-1));
  root.querySelector("#next").addEventListener("click", () => step(1));
  label.addEventListener("click", choose);

  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) close();
  });

  root.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      // keep focus inside the dialog
      const stops = [...root.querySelectorAll("button:not([tabindex='-1'])")];
      const at = stops.indexOf(document.activeElement);
      const next = at === -1 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
      e.preventDefault();
      stops[next].focus();
      return;
    }

    const action = {
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      Escape: close,
      // enter on a focused button presses that button instead
      Enter: e.target === root ? choose : null,
    }[e.key];

    if (!action) return;
    e.preventDefault();
    action();
  });

  return { open, close };
}
