/**
 * Project cartridge swap.
 *
 * The project atlas stays the navigation source: every stop already links to a
 * real world. This controller only loads the documented metadata of the
 * hovered/focused stop into the cartridge display, and lets keyboard/touch
 * visitors cycle the same real cartridges without adding another route set.
 */

const root = document.querySelector<HTMLElement>("[data-mv-cartridge]");

if (root) {
  const stops = Array.from(
    document.querySelectorAll<HTMLAnchorElement>("[data-mv-cartridge-index]"),
  );
  const glyphs = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-cartridge-glyph]"));
  const code = root.querySelector<HTMLElement>("[data-mv-cartridge-code]");
  const kicker = root.querySelector<HTMLElement>("[data-mv-cartridge-kicker]");
  const title = root.querySelector<HTMLElement>("[data-mv-cartridge-title]");
  const meta = root.querySelector<HTMLElement>("[data-mv-cartridge-meta]");
  const tech = root.querySelector<HTMLElement>("[data-mv-cartridge-tech]");
  const status = root.querySelector<HTMLElement>("[data-mv-cartridge-status]");
  const open = root.querySelector<HTMLAnchorElement>("[data-mv-cartridge-open]");
  const previous = root.querySelector<HTMLButtonElement>("[data-mv-cartridge-prev]");
  const next = root.querySelector<HTMLButtonElement>("[data-mv-cartridge-next]");

  if (stops.length > 0) {
    let active = 0;

    const render = (index: number, announce = false): void => {
      const stop = stops[index];
      if (!stop) return;
      active = index;

      const stopTitle = stop.dataset.mvCartridgeTitle ?? "Project cartridge";
      if (code) code.textContent = stop.dataset.mvCartridgeCode ?? "--";
      if (kicker) kicker.textContent = stop.dataset.mvCartridgeKicker ?? "Project cartridge";
      if (title) title.textContent = stopTitle;
      if (meta) meta.textContent = stop.dataset.mvCartridgeMeta ?? "--";
      if (tech) tech.textContent = stop.dataset.mvCartridgeTech ?? "--";
      if (status) status.textContent = `Loaded // ${stopTitle} cartridge`;

      for (const glyph of glyphs) {
        glyph.hidden = glyph.dataset.mvCartridgeGlyph !== String(index);
      }

      if (open) {
        open.href = stop.dataset.mvCartridgeHref ?? stop.getAttribute("href") ?? "#projects";
        open.setAttribute("aria-label", `Enter ${stopTitle} world`);
      }

      root.dataset.activeIndex = String(index);
      if (announce && status) status.setAttribute("data-announce", "true");
    };

    const cycle = (direction: number): void => {
      render((active + direction + stops.length) % stops.length, true);
    };

    previous?.addEventListener("click", () => cycle(-1));
    next?.addEventListener("click", () => cycle(1));

    for (const [index, stop] of stops.entries()) {
      stop.addEventListener("pointerenter", () => render(index));
      stop.addEventListener("focus", () => render(index));
    }

    render(0);
  }
}

export {};
