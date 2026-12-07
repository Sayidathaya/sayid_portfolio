import {
  KIND_LABEL,
  neighbors,
  type ConstellationEdge,
  type ConstellationGraph,
  type ConstellationNode,
} from "../../data/constellation";
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  categoryOf,
  type ConstellationCategory,
} from "../../data/constellation-layout";
import { gsap, ScrollTrigger } from "./core/gsap";
import { isCalmMotion } from "./core/motion";
import { q, qa } from "./core/utils";

type Disposer = () => void;

interface ConstellationState {
  selectedId: string | null;
  query: string;
  categories: Set<ConstellationCategory>;
  mobileCategory: ConstellationCategory;
  tracePath: ConstellationNode[];
}

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const nodeMatches = (node: ConstellationNode, query: string): boolean => {
  if (!query) return true;
  const haystack = `${node.label} ${node.meta ?? ""} ${KIND_LABEL[node.kind]}`.toLowerCase();
  return haystack.includes(query);
};

export function initConstellation(): Disposer | null {
  const host = q<HTMLElement>("[data-constellation]");
  if (!host || host.dataset.constellationBound === "true") return null;

  const dataNode = q<HTMLScriptElement>("[data-constellation-data]", host);
  const detail = q<HTMLElement>("[data-constellation-detail]", host);
  const status = q<HTMLElement>("[data-constellation-status]", host);
  const map = q<HTMLElement>("[data-constellation-map]", host);
  const search = q<HTMLInputElement>("[data-constellation-search]", host);
  const searchClear = q<HTMLButtonElement>("[data-constellation-search-clear]", host);
  const results = q<HTMLElement>("[data-constellation-results]", host);
  const filterButtons = qa<HTMLButtonElement>("[data-filter-category]", host);
  const mobileTabs = qa<HTMLButtonElement>("[data-mobile-category]", host);
  const resetButton = q<HTMLButtonElement>("[data-constellation-reset]", host);
  if (!dataNode?.textContent || !detail || !status || !map) return null;

  let graph: ConstellationGraph;
  try {
    graph = JSON.parse(dataNode.textContent) as ConstellationGraph;
  } catch {
    return null;
  }

  const nodeById = new Map(graph.nodes.map((node) => [node.id, node] as const));
  const edgesByNode = new Map<string, ConstellationEdge[]>();
  for (const edge of graph.edges) {
    for (const id of [edge.from, edge.to]) {
      const list = edgesByNode.get(id) ?? [];
      list.push(edge);
      edgesByNode.set(id, list);
    }
  }

  const mapButtons = qa<HTMLButtonElement>(".constellation-canvas [data-node-id]", host);
  const mobileButtons = qa<HTMLButtonElement>("[data-mobile-node]", host);
  const indexButtons = qa<HTMLButtonElement>("[data-index-node]", host);
  const mapEdges = qa<SVGPathElement>(".constellation-edge", host);
  const regionGroups = qa<SVGGElement>("[data-region]", host);
  const edgeByKey = new Map<string, SVGPathElement>();
  for (const edge of mapEdges) {
    const from = edge.dataset.edgeFrom ?? "";
    const to = edge.dataset.edgeTo ?? "";
    edgeByKey.set([from, to].sort().join("::"), edge);
  }

  const state: ConstellationState = {
    selectedId: null,
    query: "",
    categories: new Set(CATEGORY_ORDER),
    mobileCategory: "skills",
    tracePath: [],
  };

  let rovingButton: HTMLButtonElement | null = mapButtons[0] ?? null;
  let entrance: gsap.core.Timeline | null = null;
  let selectionTimeline: gsap.core.Timeline | null = null;
  let previewTimeline: gsap.core.Tween | null = null;
  let searchTimer: number | null = null;

  host.dataset.constellationBound = "true";

  const categoryVisible = (category: ConstellationCategory): boolean =>
    state.categories.has(category);

  const nodeVisible = (node: ConstellationNode): boolean =>
    categoryVisible(categoryOf(node.kind)) && nodeMatches(node, state.query);

  const visibleMapButtons = (): HTMLButtonElement[] =>
    mapButtons.filter((button) => !button.hidden);

  const setStatus = (message?: string): void => {
    if (message) {
      status.textContent = message;
      return;
    }
    const visible = visibleMapButtons().length;
    if (state.selectedId) {
      const node = nodeById.get(state.selectedId);
      const related = edgesByNode.get(state.selectedId)?.length ?? 0;
      status.textContent = state.tracePath.length
        ? `${node?.label ?? "Selected node"} · traced evidence path of ${state.tracePath.length} nodes.`
        : `${node?.label ?? "Selected node"} · ${related} direct connection${related === 1 ? "" : "s"}.`;
      return;
    }
    const total = graph.nodes.length;
    if (state.query) {
      status.textContent = `${visible} of ${total} nodes match “${state.query}”. Select a result or node to inspect.`;
      return;
    }
    status.textContent = `${visible} of ${total} real nodes visible · ${graph.edges.length} verified links. Select any node.`;
  };

  const clearDetail = (): void => {
    detail.replaceChildren();
    detail.hidden = true;
  };

  const createMiniGraph = (node: ConstellationNode, related: ConstellationNode[]): SVGElement => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 300 190");
    svg.setAttribute("class", "constellation-mini-svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    const centre = { x: 150, y: 94 };
    const ring = related.slice(0, 6);
    const namespace = "http://www.w3.org/2000/svg";

    const centreBox = document.createElementNS(namespace, "rect");
    centreBox.setAttribute("x", String(centre.x - 8));
    centreBox.setAttribute("y", String(centre.y - 8));
    centreBox.setAttribute("width", "16");
    centreBox.setAttribute("height", "16");
    centreBox.setAttribute("class", "constellation-mini-centre");
    svg.appendChild(centreBox);

    const centreLabel = document.createElementNS(namespace, "text");
    centreLabel.setAttribute("x", String(centre.x));
    centreLabel.setAttribute("y", String(centre.y - 18));
    centreLabel.setAttribute("text-anchor", "middle");
    centreLabel.setAttribute("class", "constellation-mini-label");
    centreLabel.textContent = node.label.slice(0, 28);
    svg.appendChild(centreLabel);

    ring.forEach((neighbour, index) => {
      const angle = (Math.PI * 2 * index) / Math.max(ring.length, 3) - Math.PI / 2;
      const radius = 62;
      const point = {
        x: centre.x + Math.cos(angle) * radius * 1.7,
        y: centre.y + Math.sin(angle) * radius,
      };
      const line = document.createElementNS(namespace, "path");
      line.setAttribute(
        "d",
        `M ${centre.x} ${centre.y} Q ${(centre.x + point.x) / 2} ${(centre.y + point.y) / 2 - 12} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
      );
      line.setAttribute("fill", "none");
      line.setAttribute("class", "constellation-mini-edge");
      svg.appendChild(line);

      const dot = document.createElementNS(namespace, "rect");
      dot.setAttribute("x", String(point.x - 3));
      dot.setAttribute("y", String(point.y - 3));
      dot.setAttribute("width", "6");
      dot.setAttribute("height", "6");
      dot.setAttribute("class", "constellation-mini-node");
      svg.appendChild(dot);

      const label = document.createElementNS(namespace, "text");
      label.setAttribute("x", String(point.x));
      label.setAttribute("y", String(point.y + (point.y < centre.y ? -10 : 16)));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("class", "constellation-mini-label");
      label.textContent = neighbour.label.length > 18
        ? `${neighbour.label.slice(0, 17)}…`
        : neighbour.label;
      svg.appendChild(label);
    });

    return svg;
  };

  const findEvidencePath = (startId: string): ConstellationNode[] | null => {
    const start = nodeById.get(startId);
    if (!start || start.kind === "documentation") return null;

    const parents = new Map<string, string | null>([[startId, null]]);
    const queue: Array<{ id: string; depth: number }> = [{ id: startId, depth: 0 }];
    let destination: ConstellationNode | null = null;

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || current.depth >= 4) continue;
      for (const edge of edgesByNode.get(current.id) ?? []) {
        const nextId = edge.from === current.id ? edge.to : edge.from;
        if (parents.has(nextId)) continue;
        parents.set(nextId, current.id);
        const next = nodeById.get(nextId);
        if (!next) continue;
        if (next.kind === "documentation") {
          destination = next;
          queue.length = 0;
          break;
        }
        queue.push({ id: nextId, depth: current.depth + 1 });
      }
    }

    if (!destination) return null;
    const path: ConstellationNode[] = [];
    let cursor: string | null = destination.id;
    while (cursor) {
      const node = nodeById.get(cursor);
      if (node) path.unshift(node);
      cursor = parents.get(cursor) ?? null;
    }
    return path.length > 1 ? path : null;
  };

  const traceKey = (a: string, b: string): string => [a, b].sort().join("::");

  const renderTraceSequence = (path: ConstellationNode[]): HTMLElement => {
    const wrap = document.createElement("div");
    wrap.className = "constellation-trace-sequence";

    const heading = document.createElement("p");
    heading.className = "constellation-trace-heading";
    heading.textContent = "Evidence path traced";
    wrap.appendChild(heading);

    const list = document.createElement("ol");
    path.forEach((node, index) => {
      const item = document.createElement("li");
      if (index > 0) {
        const arrow = document.createElement("span");
        arrow.className = "constellation-trace-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "→";
        item.appendChild(arrow);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.detailNode = node.id;
      button.innerHTML = `<span>${escapeHtml(node.label)}</span><small>${escapeHtml(KIND_LABEL[node.kind])}</small>`;
      item.appendChild(button);
      list.appendChild(item);
    });
    wrap.appendChild(list);
    return wrap;
  };

  const renderDetail = (node: ConstellationNode): void => {
    const edges = neighbors(graph, node.id);
    const relatedIds = new Set<string>();
    for (const edge of edges) {
      relatedIds.add(edge.from === node.id ? edge.to : edge.from);
    }
    const related = [...relatedIds]
      .map((id) => nodeById.get(id))
      .filter((candidate): candidate is ConstellationNode => Boolean(candidate))
      .sort((a, b) => a.label.localeCompare(b.label));

    detail.replaceChildren();

    const header = document.createElement("div");
    header.className = "constellation-detail-head";
    const headerCopy = document.createElement("div");
    const kicker = document.createElement("p");
    kicker.className = "constellation-detail-kicker";
    kicker.textContent = `Evidence file // ${KIND_LABEL[node.kind]}`;
    const title = document.createElement("h3");
    title.id = "constellation-detail-title";
    title.textContent = node.label;
    const meta = document.createElement("p");
    meta.className = "constellation-detail-meta";
    meta.textContent = `${CATEGORY_LABEL[categoryOf(node.kind)]}${node.meta ? ` · ${node.meta}` : ""}`;
    headerCopy.append(kicker, title, meta);
    header.appendChild(headerCopy);

    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "constellation-detail-clear";
    clear.dataset.clearSelection = "";
    clear.setAttribute("aria-label", "Clear selected node");
    clear.textContent = "✕";
    header.appendChild(clear);
    detail.appendChild(header);

    const body = document.createElement("div");
    body.className = "constellation-detail-body";

    const main = document.createElement("div");
    main.className = "constellation-detail-main";

    const evidenceLabel = document.createElement("p");
    evidenceLabel.className = "constellation-detail-label";
    evidenceLabel.textContent = "Source links";
    main.appendChild(evidenceLabel);

    const links = document.createElement("div");
    links.className = "constellation-detail-links";
    if (node.href) {
      const anchor = document.createElement("a");
      anchor.href = node.href;
      anchor.textContent =
        node.kind === "documentation" ? "Open document ↗" : "Open evidence ↗";
      if (/^https?:\/\//.test(node.href)) {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      }
      links.appendChild(anchor);
    }
    for (const link of node.links ?? []) {
      const anchor = document.createElement("a");
      anchor.href = link.href;
      anchor.textContent = `${link.label} ↗`;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      links.appendChild(anchor);
    }
    if (links.childElementCount === 0) {
      const none = document.createElement("p");
      none.className = "constellation-detail-none";
      none.textContent = "This node is a structural hub; its evidence lives in the connected nodes.";
      main.appendChild(none);
    } else {
      main.appendChild(links);
    }

    if (!state.tracePath.length) {
      const evidencePath = findEvidencePath(node.id);
      if (evidencePath) {
        const trace = document.createElement("button");
        trace.type = "button";
        trace.className = "constellation-trace-button";
        trace.dataset.traceEvidence = "";
        trace.innerHTML = `<span>Trace evidence</span><span aria-hidden="true">↳</span>`;
        main.appendChild(trace);
        const hint = document.createElement("p");
        hint.className = "constellation-trace-hint";
        hint.textContent = `${evidencePath.map((item) => item.label).join(" → ")}`;
        main.appendChild(hint);
      }
    }

    if (state.tracePath.length > 1) {
      main.appendChild(renderTraceSequence(state.tracePath));
    }

    const connections = document.createElement("div");
    connections.className = "constellation-connections";
    const connectionHeading = document.createElement("p");
    connectionHeading.className = "constellation-detail-label";
    connectionHeading.textContent = `Direct connections // ${related.length}`;
    connections.appendChild(connectionHeading);

    if (related.length > 0) {
      const list = document.createElement("ul");
      list.className = "constellation-related";
      for (const connected of related) {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.detailNode = connected.id;
        button.innerHTML = `<span>${escapeHtml(connected.label)}</span><small>${escapeHtml(KIND_LABEL[connected.kind])}</small>`;
        item.appendChild(button);
        list.appendChild(item);
      }
      connections.appendChild(list);
    } else {
      const empty = document.createElement("p");
      empty.className = "constellation-detail-none";
      empty.textContent = "No source-established connections.";
      connections.appendChild(empty);
    }

    const mini = document.createElement("div");
    mini.className = "constellation-mini";
    mini.appendChild(createMiniGraph(node, related));
    connections.appendChild(mini);

    body.append(main, connections);
    detail.appendChild(body);

    const foot = document.createElement("p");
    foot.className = "constellation-detail-foot";
    foot.textContent = "Links are rendered from the portfolio source only. No inferred relationships.";
    detail.appendChild(foot);

    detail.hidden = false;
  };

  const applySelection = (): void => {
    const selectedId = state.selectedId;
    const relatedIds = new Set<string>();
    const relatedEdgeKeys = new Set<string>();
    if (selectedId) {
      for (const edge of edgesByNode.get(selectedId) ?? []) {
        relatedEdgeKeys.add(traceKey(edge.from, edge.to));
        relatedIds.add(edge.from === selectedId ? edge.to : edge.from);
      }
      relatedIds.delete(selectedId);
    }

    const traceEdges = new Set<string>();
    if (state.tracePath.length > 1) {
      for (let index = 1; index < state.tracePath.length; index += 1) {
        const previous = state.tracePath[index - 1];
        const current = state.tracePath[index];
        if (previous && current) traceEdges.add(traceKey(previous.id, current.id));
      }
    }
    const traceNodeIds = new Set(state.tracePath.map((node) => node.id));

    if (selectedId) host.dataset.selected = selectedId;
    else delete host.dataset.selected;
    host.toggleAttribute("data-tracing", traceEdges.size > 0);

    for (const button of mapButtons) {
      const id = button.dataset.nodeId ?? "";
      const selected = id === selectedId;
      button.setAttribute("aria-pressed", String(selected));
      button.toggleAttribute("data-selected", selected);
      button.toggleAttribute("data-related", selectedId !== null && relatedIds.has(id));
      button.toggleAttribute("data-trace", traceNodeIds.has(id));
      button.toggleAttribute("data-dim", selectedId !== null && !selected && !relatedIds.has(id));
    }

    for (const button of [...mobileButtons, ...indexButtons]) {
      const selected = button.dataset.nodeId === selectedId;
      button.setAttribute("aria-pressed", String(selected));
      button.toggleAttribute("data-selected", selected);
    }

    for (const edge of mapEdges) {
      const key = traceKey(edge.dataset.edgeFrom ?? "", edge.dataset.edgeTo ?? "");
      const active = selectedId !== null && relatedEdgeKeys.has(key);
      edge.toggleAttribute("data-active", active);
      edge.toggleAttribute("data-trace", traceEdges.has(key));
      edge.toggleAttribute("data-dim", selectedId !== null && !active && traceEdges.size > 0);
    }
  };

  const select = (nodeId: string, options: { focus?: boolean } = {}): void => {
    const node = nodeById.get(nodeId);
    if (!node) return;
    const category = categoryOf(node.kind);
    if (!categoryVisible(category)) {
      state.categories.add(category);
      const filter = filterButtons.find((button) => button.dataset.filterCategory === category);
      filter?.setAttribute("aria-pressed", "true");
    }
    state.selectedId = nodeId;
    state.tracePath = [];
    renderDetail(node);
    applySelection();
    applyFilters();
    setStatus();

    if (state.query) {
      state.mobileCategory = category;
      updateMobileTabs();
    }

    if (!isCalmMotion()) {
      const button = mapButtons.find((candidate) => candidate.dataset.nodeId === nodeId);
      if (button) {
        selectionTimeline?.kill();
        const mark = button.querySelector(".constellation-node-mark");
        selectionTimeline = gsap
          .timeline()
          .fromTo(
            mark,
            { scale: 1.6, filter: "brightness(1.7)" },
            { scale: 1, filter: "brightness(1)", duration: 0.32, ease: "steps(3)" },
          )
          .fromTo(
            detail,
            { autoAlpha: 0, y: 10 },
            { autoAlpha: 1, y: 0, duration: 0.28, ease: "steps(4)" },
            0,
          );
      }
    }

    if (options.focus) {
      if (window.matchMedia("(max-width: 63.99rem)").matches) {
        const mobile = mobileButtons.find((candidate) => candidate.dataset.nodeId === nodeId);
        mobile?.focus({ preventScroll: true });
        mobile?.scrollIntoView({ block: "nearest" });
      } else {
        const button = mapButtons.find(
          (candidate) => candidate.dataset.nodeId === nodeId && !candidate.hidden,
        );
        if (button) {
          setRoving(button);
          button.focus({ preventScroll: true });
        }
      }
    }
  };

  const clearSelection = (): void => {
    state.selectedId = null;
    state.tracePath = [];
    applySelection();
    clearDetail();
    detail.hidden = true;
    renderDetailEmpty();
    setStatus();
  };

  const renderDetailEmpty = (): void => {
    detail.replaceChildren();
    const empty = document.createElement("div");
    empty.className = "constellation-detail-empty";
    const kicker = document.createElement("p");
    kicker.className = "constellation-detail-kicker";
    kicker.textContent = "Evidence inspector";
    const title = document.createElement("h3");
    title.id = "constellation-detail-title";
    title.textContent = "Pick a node. Follow the proof.";
    const copy = document.createElement("p");
    copy.textContent =
      "The map only draws edges that exist in the portfolio source: a skill group contains a skill, a project uses a skill, a record documents the build.";
    empty.append(kicker, title, copy);
    const seed = graph.nodes.find(
      (node) => node.kind === "skill" && node.label === "JavaScript",
    );
    if (seed) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "constellation-seed";
      button.dataset.selectNode = seed.id;
      button.innerHTML = `<span>Start with ${escapeHtml(seed.label)}</span><span aria-hidden="true">→</span>`;
      empty.appendChild(button);
    }
    detail.appendChild(empty);
    detail.hidden = false;
    setStatus();
  };

  const setRoving = (button: HTMLButtonElement | null): void => {
    rovingButton = button;
    for (const candidate of mapButtons) {
      candidate.tabIndex = candidate === button ? 0 : -1;
    }
  };

  const applyFilters = (): void => {
    for (const group of regionGroups) {
      const category = group.dataset.region as ConstellationCategory | undefined;
      group.toggleAttribute("data-off", Boolean(category && !categoryVisible(category)));
    }

    for (const button of mapButtons) {
      const node = nodeById.get(button.dataset.nodeId ?? "");
      const visible = node ? nodeVisible(node) : false;
      button.hidden = !visible;
      button.setAttribute("data-match", visible ? "true" : "false");
    }

    for (const edge of mapEdges) {
      const from = buttonFor(edge.dataset.edgeFrom ?? "");
      const to = buttonFor(edge.dataset.edgeTo ?? "");
      edge.toggleAttribute("hidden", !from || !to || from.hidden || to.hidden);
    }

    for (const button of indexButtons) {
      const node = nodeById.get(button.dataset.nodeId ?? "");
      button.hidden = !node || !nodeVisible(node);
    }

    for (const button of mobileButtons) {
      const node = nodeById.get(button.dataset.nodeId ?? "");
      const item = button.closest<HTMLElement>("li");
      const inCategory = node ? categoryOf(node.kind) === state.mobileCategory : false;
      const visible = node !== undefined && nodeVisible(node) && inCategory;
      if (item) item.hidden = !visible;
    }

    const visible = visibleMapButtons();
    if (
      rovingButton &&
      (!visible.includes(rovingButton) || rovingButton.hidden)
    ) {
      setRoving(visible[0] ?? mapButtons[0] ?? null);
    } else if (!rovingButton) {
      setRoving(visible[0] ?? mapButtons[0] ?? null);
    }

    if (!state.selectedId) {
      host.toggleAttribute("data-empty", visible.length === 0);
    }
    setStatus();
  };

  const buttonFor = (nodeId: string): HTMLButtonElement | null =>
    mapButtons.find((button) => button.dataset.nodeId === nodeId) ?? null;

  const preview = (nodeId: string | null): void => {
    if (state.selectedId) return;
    previewTimeline?.kill();
    const related = new Set<string>();
    if (nodeId) {
      for (const edge of edgesByNode.get(nodeId) ?? []) {
        related.add(edge.from === nodeId ? edge.to : edge.from);
      }
    }
    for (const button of mapButtons) {
      const id = button.dataset.nodeId ?? "";
      button.toggleAttribute("data-preview", id === nodeId);
      button.toggleAttribute(
        "data-preview-related",
        nodeId !== null && id !== nodeId && related.has(id),
      );
    }
    for (const edge of mapEdges) {
      const hit =
        nodeId !== null &&
        (edge.dataset.edgeFrom === nodeId || edge.dataset.edgeTo === nodeId);
      edge.toggleAttribute("data-preview", hit);
    }
    if (nodeId && !isCalmMotion()) {
      const button = buttonFor(nodeId);
      const mark = button?.querySelector(".constellation-node-mark");
      if (mark) {
        previewTimeline = gsap.fromTo(
          mark,
          { scale: 1.25 },
          { scale: 1.08, duration: 0.16, ease: "steps(2)" },
        );
      }
    }
  };

  const clearPreview = (): void => {
    previewTimeline?.kill();
    for (const button of mapButtons) {
      button.removeAttribute("data-preview");
      button.removeAttribute("data-preview-related");
    }
    for (const edge of mapEdges) edge.removeAttribute("data-preview");
  };

  const applyTrace = (path: ConstellationNode[]): void => {
    state.tracePath = path;
    applySelection();
    const selected = state.selectedId ? nodeById.get(state.selectedId) : null;
    if (selected) renderDetail(selected);
    setStatus();
    if (!isCalmMotion()) {
      const keys = new Set<string>();
      for (let index = 1; index < path.length; index += 1) {
        const previous = path[index - 1];
        const current = path[index];
        if (previous && current) keys.add(traceKey(previous.id, current.id));
      }
      const paths = mapEdges.filter((edge) =>
        keys.has(traceKey(edge.dataset.edgeFrom ?? "", edge.dataset.edgeTo ?? "")),
      );
      if (paths.length) {
        gsap.fromTo(
          paths,
          { strokeDasharray: 600, strokeDashoffset: 600 },
          {
            strokeDashoffset: 0,
            duration: 0.5,
            stagger: 0.18,
            ease: "none",
            clearProps: "strokeDasharray,strokeDashoffset",
          },
        );
      }
      const tracedButtons = mapButtons.filter((button) => {
        const id = button.dataset.nodeId ?? "";
        return path.some((node) => node.id === id);
      });
      gsap.fromTo(
        tracedButtons,
        { scale: 0.82 },
        { scale: 1, duration: 0.32, stagger: 0.1, ease: "steps(3)", clearProps: "scale" },
      );
    }
  };

  const renderSearchResults = (): void => {
    if (!results) return;
    results.replaceChildren();
    const query = state.query;
    if (query.length < 2) {
      results.hidden = true;
      searchClear?.toggleAttribute("hidden", query.length === 0);
      return;
    }
    const matches = graph.nodes
      .filter((node) => nodeMatches(node, query))
      .sort((a, b) => {
        const categoryDelta =
          CATEGORY_ORDER.indexOf(categoryOf(a.kind)) - CATEGORY_ORDER.indexOf(categoryOf(b.kind));
        if (categoryDelta !== 0) return categoryDelta;
        return a.label.localeCompare(b.label);
      })
      .slice(0, 8);

    searchClear?.toggleAttribute("hidden", false);
    const heading = document.createElement("p");
    heading.className = "constellation-results-heading";
    heading.textContent =
      matches.length === 0
        ? `No source nodes match “${query}”.`
        : `${matches.length}${matches.length === 8 ? "+" : ""} matches · select to inspect`;
    results.appendChild(heading);

    for (const node of matches) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "constellation-result";
      button.dataset.resultNode = node.id;
      button.innerHTML = `<span>${escapeHtml(node.label)}</span><small>${escapeHtml(KIND_LABEL[node.kind])}${node.meta ? ` · ${escapeHtml(node.meta)}` : ""}</small>`;
      results.appendChild(button);
    }
    results.hidden = false;
    setStatus();
  };

  const updateMobileTabs = (): void => {
    for (const tab of mobileTabs) {
      tab.setAttribute(
        "aria-pressed",
        String(tab.dataset.mobileCategory === state.mobileCategory),
      );
    }
  };

  const setQuery = (value: string): void => {
    state.query = value.trim().toLowerCase();
    renderSearchResults();
    applyFilters();
  };

  const reset = (): void => {
    state.categories = new Set(CATEGORY_ORDER);
    state.query = "";
    state.mobileCategory = "skills";
    state.selectedId = null;
    state.tracePath = [];
    if (search) search.value = "";
    for (const button of filterButtons) button.setAttribute("aria-pressed", "true");
    updateMobileTabs();
    if (results) results.hidden = true;
    searchClear?.setAttribute("hidden", "");
    applySelection();
    applyFilters();
    clearPreview();
    renderDetailEmpty();
    setStatus("Graph reset. All evidence categories are visible.");
  };

  const onFilterClick = (event: Event): void => {
    const button = event.currentTarget;
    if (!(button instanceof HTMLButtonElement)) return;
    const category = button.dataset.filterCategory as ConstellationCategory | undefined;
    if (!category) return;
    if (state.categories.has(category)) state.categories.delete(category);
    else state.categories.add(category);
    button.setAttribute("aria-pressed", String(state.categories.has(category)));
    if (state.selectedId) {
      const selected = nodeById.get(state.selectedId);
      if (selected && !categoryVisible(categoryOf(selected.kind))) clearSelection();
    }
    applyFilters();
  };

  const onMobileTabClick = (event: Event): void => {
    const button = event.currentTarget;
    if (!(button instanceof HTMLButtonElement)) return;
    const category = button.dataset.mobileCategory as ConstellationCategory | undefined;
    if (!category) return;
    state.mobileCategory = category;
    updateMobileTabs();
    applyFilters();
  };

  const onNodeClick = (event: Event): void => {
    const target = event.currentTarget;
    if (!(target instanceof HTMLButtonElement)) return;
    const id = target.dataset.nodeId;
    if (!id) return;
    if (state.selectedId === id) {
      clearSelection();
      return;
    }
    select(id, { focus: target.hasAttribute("data-mobile-node") });
  };

  const onNodePointerEnter = (event: Event): void => {
    const target = event.currentTarget;
    if (!(target instanceof HTMLButtonElement)) return;
    preview(target.dataset.nodeId ?? null);
  };

  const onNodePointerLeave = (): void => clearPreview();

  const onNodeFocus = (event: Event): void => {
    const target = event.currentTarget;
    if (!(target instanceof HTMLButtonElement)) return;
    if (target.closest(".constellation-canvas")) {
      setRoving(target);
      preview(target.dataset.nodeId ?? null);
    }
  };

  const onNodeBlur = (event: FocusEvent): void => {
    if (event.relatedTarget instanceof Node && host.contains(event.relatedTarget)) return;
    clearPreview();
  };

  const onDetailClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const clear = target.closest<HTMLElement>("[data-clear-selection]");
    if (clear) {
      clearSelection();
      return;
    }
    const trace = target.closest<HTMLElement>("[data-trace-evidence]");
    if (trace && state.selectedId) {
      const path = findEvidencePath(state.selectedId);
      if (path) applyTrace(path);
      return;
    }
    const selectButton = target.closest<HTMLElement>("[data-select-node]");
    if (selectButton) {
      const id = selectButton.dataset.selectNode;
      if (id) select(id, { focus: true });
      return;
    }
    const related = target.closest<HTMLElement>("[data-detail-node]");
    if (related) {
      const id = related.dataset.detailNode;
      if (id) select(id);
    }
  };

  const onResultsClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const result = target.closest<HTMLElement>("[data-result-node]");
    if (!result) return;
    const id = result.dataset.resultNode;
    if (!id) return;
    const node = nodeById.get(id);
    if (node) {
      state.mobileCategory = categoryOf(node.kind);
      updateMobileTabs();
    }
    select(id, { focus: true });
    if (results) results.hidden = true;
  };

  const onSearchInput = (): void => {
    if (!search) return;
    const value = search.value;
    if (searchClear) searchClear.toggleAttribute("hidden", value.length === 0);
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => setQuery(value), 90);
  };

  const onSearchKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (search?.value) {
        if (search) search.value = "";
        setQuery("");
      }
      if (results) results.hidden = true;
      return;
    }
    if (event.key === "ArrowDown" && results && !results.hidden) {
      const first = results.querySelector<HTMLButtonElement>("[data-result-node]");
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === "Enter" && results && !results.hidden) {
      const first = results.querySelector<HTMLButtonElement>("[data-result-node]");
      if (first) {
        event.preventDefault();
        first.click();
      }
    }
  };

  const onMapKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const current = target.closest<HTMLButtonElement>(".constellation-node-hit");
    if (!current) return;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const x = Number(current.dataset.x ?? 0);
    const y = Number(current.dataset.y ?? 0);
    const direction = event.key;
    const candidates = visibleMapButtons().filter((button) => {
      if (button === current) return false;
      const bx = Number(button.dataset.x ?? 0);
      const by = Number(button.dataset.y ?? 0);
      if (direction === "ArrowLeft") return bx < x - 4;
      if (direction === "ArrowRight") return bx > x + 4;
      if (direction === "ArrowUp") return by < y - 4;
      return by > y + 4;
    });
    if (candidates.length === 0) return;
    const score = (button: HTMLButtonElement): number => {
      const bx = Number(button.dataset.x ?? 0);
      const by = Number(button.dataset.y ?? 0);
      const dx = Math.abs(bx - x);
      const dy = Math.abs(by - y);
      if (direction === "ArrowLeft" || direction === "ArrowRight") return dx + dy * 1.7;
      return dy + dx * 1.7;
    };
    candidates.sort((a, b) => score(a) - score(b));
    const next = candidates[0];
    if (next) {
      setRoving(next);
      next.focus({ preventScroll: true });
    }
  };

  const onHostKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    const active = document.activeElement;
    if (active === search && search?.value) return;
    if (!state.selectedId) return;
    event.preventDefault();
    clearSelection();
  };

  const onDocumentPointerDown = (event: Event): void => {
    if (!results || results.hidden) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (results.contains(target) || search?.contains(target) || results.parentElement?.contains(target)) {
      return;
    }
    results.hidden = true;
  };

  const onReset = (): void => reset();

  const setupEntrance = (): (() => void) | null => {
    if (isCalmMotion()) return null;
    const context = gsap.context(() => {
      entrance = gsap
        .timeline({
          scrollTrigger: {
            trigger: host,
            start: "top 82%",
            once: true,
          },
          defaults: { ease: "steps(4)" },
        })
        .from(".constellation-region", {
          autoAlpha: 0,
          y: 10,
          duration: 0.32,
          stagger: 0.06,
        })
        .from(
          ".constellation-region-label",
          { autoAlpha: 0, x: -8, duration: 0.24, stagger: 0.04 },
          "<0.08",
        )
        .from(
          mapButtons,
          { autoAlpha: 0, scale: 0.2, duration: 0.26, stagger: 0.004 },
          "<0.1",
        )
        .fromTo(
          mapEdges,
          { strokeDasharray: 2000, strokeDashoffset: 2000 },
          {
            strokeDashoffset: 0,
            duration: 0.7,
            stagger: 0.004,
            ease: "none",
            clearProps: "strokeDasharray,strokeDashoffset",
          },
          "<0.08",
        );
    }, host);
    host.dataset.constellationEntrance = "true";
    return () => context.revert();
  };

  let entranceCleanup: (() => void) | null | undefined = setupEntrance();

  for (const button of filterButtons) button.addEventListener("click", onFilterClick);
  for (const tab of mobileTabs) tab.addEventListener("click", onMobileTabClick);
  for (const button of [...mapButtons, ...mobileButtons, ...indexButtons]) {
    button.addEventListener("click", onNodeClick);
  }
  for (const button of mapButtons) {
    button.addEventListener("pointerenter", onNodePointerEnter);
    button.addEventListener("pointerleave", onNodePointerLeave);
    button.addEventListener("focus", onNodeFocus);
    button.addEventListener("blur", onNodeBlur);
  }
  map.addEventListener("keydown", onMapKeyDown);
  host.addEventListener("keydown", onHostKeyDown);
  detail.addEventListener("click", onDetailClick);
  results?.addEventListener("click", onResultsClick);
  search?.addEventListener("input", onSearchInput);
  search?.addEventListener("keydown", onSearchKeyDown);
  searchClear?.addEventListener("click", () => {
    if (search) search.value = "";
    setQuery("");
    search?.focus({ preventScroll: true });
  });
  resetButton?.addEventListener("click", onReset);
  document.addEventListener("pointerdown", onDocumentPointerDown);

  clearPreview();
  updateMobileTabs();
  applySelection();
  applyFilters();
  renderDetailEmpty();
  setRoving(mapButtons[0] ?? null);
  setStatus();

  return () => {
    entranceCleanup?.();
    entranceCleanup = null;
    entrance?.kill();
    entrance = null;
    selectionTimeline?.kill();
    previewTimeline?.kill();
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    for (const button of filterButtons) button.removeEventListener("click", onFilterClick);
    for (const tab of mobileTabs) tab.removeEventListener("click", onMobileTabClick);
    for (const button of [...mapButtons, ...mobileButtons, ...indexButtons]) {
      button.removeEventListener("click", onNodeClick);
    }
    for (const button of mapButtons) {
      button.removeEventListener("pointerenter", onNodePointerEnter);
      button.removeEventListener("pointerleave", onNodePointerLeave);
      button.removeEventListener("focus", onNodeFocus);
      button.removeEventListener("blur", onNodeBlur);
    }
    map.removeEventListener("keydown", onMapKeyDown);
    host.removeEventListener("keydown", onHostKeyDown);
    detail.removeEventListener("click", onDetailClick);
    results?.removeEventListener("click", onResultsClick);
    search?.removeEventListener("input", onSearchInput);
    search?.removeEventListener("keydown", onSearchKeyDown);
    resetButton?.removeEventListener("click", onReset);
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    ScrollTrigger.getAll().forEach((trigger) => {
      if (trigger.trigger === host) trigger.kill();
    });
    delete host.dataset.constellationBound;
  };
}
