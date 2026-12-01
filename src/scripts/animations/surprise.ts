import { q } from "./core/utils";

type Disposer = () => void;

interface SurpriseItem {
  kind: string;
  name: string;
  context: string;
  href: string;
  hrefLabel: string;
}

/** SRA 3.5 — Surprise Archive. Real entries only; preview before navigating. */
export function initSurpriseArchive(): Disposer | null {
  const host = q<HTMLElement>("[data-surprise]");
  if (!host || host.dataset.surpriseBound === "true") return null;

  const trigger = q<HTMLButtonElement>("[data-surprise-trigger]", host);
  const card = q<HTMLElement>("[data-surprise-card]", host);
  const poolNode = q<HTMLScriptElement>("[data-surprise-pool]", host);
  if (!trigger || !card || !poolNode?.textContent) return null;

  let pool: SurpriseItem[] = [];
  try {
    const parsed = JSON.parse(poolNode.textContent) as unknown;
    if (Array.isArray(parsed)) pool = parsed as SurpriseItem[];
  } catch {
    pool = [];
  }

  let lastIndex = -1;
  host.dataset.surpriseBound = "true";

  const renderCard = (item: SurpriseItem): void => {
    card.replaceChildren();

    const kicker = document.createElement("p");
    kicker.className = "surprise-kicker";
    kicker.textContent = `Artifact found · ${item.kind}`;
    card.appendChild(kicker);

    const name = document.createElement("p");
    name.className = "surprise-name";
    name.textContent = item.name;
    card.appendChild(name);

    const context = document.createElement("p");
    context.className = "surprise-context";
    context.textContent = item.context;
    card.appendChild(context);

    const links = document.createElement("div");
    links.className = "surprise-links";

    const open = document.createElement("a");
    open.href = item.href;
    open.textContent = `${item.hrefLabel} ↗`;
    if (/^https?:\/\//.test(item.href)) {
      open.target = "_blank";
      open.rel = "noopener noreferrer";
    }
    links.appendChild(open);

    const again = document.createElement("button");
    again.type = "button";
    again.className = "surprise-again";
    again.textContent = "Discover another ↻";
    again.addEventListener("click", pick, { once: true });
    links.appendChild(again);

    card.appendChild(links);
  };

  const pick = (): void => {
    if (pool.length === 0) return;
    let index = Math.floor(Math.random() * pool.length);
    if (pool.length > 1) {
      let guard = 0;
      while (index === lastIndex && guard < 8) {
        index = Math.floor(Math.random() * pool.length);
        guard += 1;
      }
    }
    lastIndex = index;
    const item = pool[index];
    if (!item) return;
    renderCard(item);
    card.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
  };

  trigger.addEventListener("click", pick);

  return () => {
    trigger.removeEventListener("click", pick);
    delete host.dataset.surpriseBound;
  };
}
