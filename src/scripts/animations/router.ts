import { q, qa } from "./core/utils";

type Disposer = () => void;

interface Stop {
  label: string;
  href: string;
}

interface Route {
  id: string;
  name: string;
  stops: Stop[];
}

const STORAGE_KEY = "sra35-route";

const readRoutes = (host: HTMLElement): Route[] => {
  const node = q<HTMLScriptElement>("[data-router-data]", host);
  if (!node?.textContent) return [];
  try {
    const parsed = JSON.parse(node.textContent) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => {
        const route = entry as Partial<Route>;
        if (typeof route.id !== "string" || typeof route.name !== "string" || !Array.isArray(route.stops)) {
          return null;
        }
        const stops = route.stops
          .map((stop) => {
            const s = stop as Partial<Stop>;
            return typeof s.label === "string" && typeof s.href === "string"
              ? { label: s.label, href: s.href }
              : null;
          })
          .filter((s): s is Stop => Boolean(s));
        return { id: route.id, name: route.name, stops };
      })
      .filter((r): r is Route => Boolean(r));
  } catch {
    return [];
  }
};

const sectionIdFor = (href: string): string | null => {
  if (!href.startsWith("#")) return null;
  const id = href.slice(1);
  return document.getElementById(id) ? id : null;
};

/**
 * SRA 3.5 — Visitor Intent Router.
 * Optional, reversible, keyboard + touch safe. Never hides the rest of the
 * page; never blocks native scrolling. Route highlighting is additive.
 */
export function initVisitorRouter(): Disposer | null {
  const host = q<HTMLElement>("[data-router]");
  if (!host || host.dataset.routerBound === "true") return null;

  const toggle = q<HTMLButtonElement>("[data-router-toggle]", host);
  const panel = q<HTMLElement>("[data-router-panel]", host);
  const journey = q<HTMLElement>("[data-router-journey]", host);
  const journeyTitle = q<HTMLElement>("[data-router-journey-title]", host);
  const progress = q<HTMLElement>("[data-router-progress]", host);
  const track = q<HTMLElement>("[data-router-track]", host);
  const next = q<HTMLElement>("[data-router-next]", host);
  if (!toggle || !panel || !journey || !track || !next) return null;

  const routes = readRoutes(host);
  const routeButtons = qa<HTMLButtonElement>("[data-router-route]", host);
  const changeButton = q<HTMLButtonElement>("[data-router-change]", host);
  const clearButton = q<HTMLButtonElement>("[data-router-clear]", host);

  let activeRoute: Route | null = null;
  let observedIds: string[] = [];
  let currentIndex = 0;
  let observer: IntersectionObserver | null = null;
  host.dataset.routerBound = "true";

  const clearHighlights = (): void => {
    for (const el of qa("[data-route-active]", document)) el.removeAttribute("data-route-active");
    for (const el of qa("[data-route-target]", document)) el.removeAttribute("data-route-target");
  };

  const stopObserving = (): void => {
    observer?.disconnect();
    observer = null;
    observedIds = [];
  };

  const applyHighlights = (route: Route): void => {
    clearHighlights();
    const ids = new Set<string>();
    for (const stop of route.stops) {
      const id = sectionIdFor(stop.href);
      if (!id) continue;
      ids.add(id);
      // Highlight matching nav links (chapters + any nav anchors to this section).
      for (const link of qa<HTMLAnchorElement>(`a[href="${stop.href}"]`, document)) {
        link.setAttribute("data-route-active", "true");
      }
      document.getElementById(id)?.setAttribute("data-route-target", "true");
    }
    observedIds = [...ids];
  };

  const renderJourney = (): void => {
    if (!activeRoute) {
      journey.hidden = true;
      return;
    }
    const route = activeRoute;
    const total = route.stops.length;
    currentIndex = Math.min(currentIndex, Math.max(0, total - 1));

    track.replaceChildren();
    route.stops.forEach((stop, index) => {
      const item = document.createElement("li");
      item.className = "router-step";
      item.dataset.state = index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
      item.textContent = `${String(index + 1).padStart(2, "0")} ${stop.label}`;
      track.appendChild(item);
    });

    if (journeyTitle) journeyTitle.textContent = `Journey · ${route.name}`;
    if (progress) progress.textContent = `Step ${currentIndex + 1} of ${total}`;

    const stop = route.stops[currentIndex];
    if (stop) {
      next.replaceChildren();
      const link = document.createElement("a");
      link.href = stop.href;
      link.textContent = `Next: ${stop.label} →`;
      next.appendChild(link);
    }

    journey.hidden = false;
  };

  const observeStops = (): void => {
    stopObserving();
    if (!activeRoute) return;
    observer = new IntersectionObserver(
      (entries) => {
        // Advance "current" to the first not-yet-passed stop that's in view.
        const inView = new Set(entries.filter((e) => e.isIntersecting).map((e) => e.target.id));
        const route = activeRoute;
        if (!route) return;
        let idx = currentIndex;
        for (let i = 0; i < route.stops.length; i += 1) {
          const id = sectionIdFor(route.stops[i]?.href ?? "");
          if (id && inView.has(id)) {
            idx = i;
            break;
          }
        }
        if (idx !== currentIndex) {
          currentIndex = idx;
          renderJourney();
        }
      },
      { threshold: 0.25 },
    );
    for (const id of observedIds) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
  };

  const setActive = (routeId: string | null): void => {
    activeRoute = routeId ? routes.find((r) => r.id === routeId) ?? null : null;
    currentIndex = 0;

    for (const btn of routeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.routerRoute === activeRoute?.id));
    }

    if (activeRoute) {
      document.documentElement.dataset.route = activeRoute.id;
      try {
        window.localStorage.setItem(STORAGE_KEY, activeRoute.id);
      } catch {
        /* storage may be unavailable */
      }
      applyHighlights(activeRoute);
      observeStops();
    } else {
      delete document.documentElement.dataset.route;
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      clearHighlights();
      stopObserving();
    }
    renderJourney();
  };

  const onToggle = (): void => {
    const open = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!open));
    panel.hidden = open;
  };

  const onRouteClick = (event: Event): void => {
    const button = (event.currentTarget as HTMLButtonElement).dataset.routerRoute ?? null;
    setActive(button);
  };

  const onChange = (): void => setActive(null);
  const onClear = (): void => setActive(null);

  toggle.addEventListener("click", onToggle);
  for (const btn of routeButtons) btn.addEventListener("click", onRouteClick);
  changeButton?.addEventListener("click", onChange);
  clearButton?.addEventListener("click", onClear);

  // Restore previous selection (optional, local only).
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && routes.some((r) => r.id === saved)) setActive(saved);
  } catch {
    /* ignore */
  }

  return () => {
    toggle.removeEventListener("click", onToggle);
    for (const btn of routeButtons) btn.removeEventListener("click", onRouteClick);
    changeButton?.removeEventListener("click", onChange);
    clearButton?.removeEventListener("click", onClear);
    stopObserving();
    clearHighlights();
    delete host.dataset.routerBound;
  };
}
