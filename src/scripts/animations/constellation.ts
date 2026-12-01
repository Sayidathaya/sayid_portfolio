import { neighbors, KIND_LABEL } from "../../data/constellation";
import type { ConstellationGraph, ConstellationNode } from "../../data/constellation";
import { q, qa } from "./core/utils";

type Disposer = () => void;

const clearDetail = (panel: HTMLElement): void => panel.replaceChildren();

export function initConstellation(): Disposer | null {
  const host = q<HTMLElement>("[data-constellation]");
  if (!host || host.dataset.constellationBound === "true") return null;

  const dataNode = q<HTMLScriptElement>("[data-constellation-data]", host);
  const detail = q<HTMLElement>("[data-constellation-detail]", host);
  const status = q<HTMLElement>("[data-constellation-status]", host);
  if (!dataNode?.textContent || !detail) return null;

  let graph: ConstellationGraph;
  try {
    graph = JSON.parse(dataNode.textContent) as ConstellationGraph;
  } catch {
    return null;
  }

  const buttons = qa<HTMLButtonElement>("button[data-node-id]", host);
  const svgNodes = qa<SVGGElement>(".constellation-node", host);
  const edges = qa<SVGPathElement>(".constellation-edge", host);
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n] as const));

  host.dataset.constellationBound = "true";

  const clearSelection = (): void => {
    delete host.dataset.selected;
    for (const btn of buttons) btn.setAttribute("aria-pressed", "false");
    for (const n of svgNodes) {
      n.removeAttribute("data-selected");
      n.removeAttribute("data-dim");
    }
    for (const e of edges) {
      e.removeAttribute("data-active");
      e.removeAttribute("data-dim");
    }
    clearDetail(detail);
    detail.hidden = true;
    if (status) status.textContent = `${graph.nodes.length} real nodes · ${graph.edges.length} evidence links. Select any node.`;
  };

  const renderDetail = (node: ConstellationNode, related: ConstellationNode[]): void => {
    clearDetail(detail);

    const title = document.createElement("h3");
    title.textContent = node.label;
    detail.appendChild(title);

    const kind = document.createElement("p");
    kind.textContent = KIND_LABEL[node.kind] + (node.meta ? ` · ${node.meta}` : "");
    detail.appendChild(kind);

    const linksWrap = document.createElement("div");
    linksWrap.className = "constellation-detail-links";

    if (node.href) {
      const a = document.createElement("a");
      a.href = node.href;
      a.textContent = node.kind === "documentation" ? "Open document ↗" : "Go to original evidence ↗";
      if (/^https?:\/\//.test(node.href)) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      linksWrap.appendChild(a);
    }
    for (const link of node.links ?? []) {
      const a = document.createElement("a");
      a.href = link.href;
      a.textContent = `${link.label} ↗`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      linksWrap.appendChild(a);
    }
    if (linksWrap.childElementCount > 0) detail.appendChild(linksWrap);

    if (related.length > 0) {
      const heading = document.createElement("p");
      heading.textContent = "Connected to:";
      detail.appendChild(heading);
      const list = document.createElement("ul");
      list.className = "constellation-related";
      for (const rel of related) {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "constellation-node-btn";
        b.dataset.nodeId = rel.id;
        b.textContent = `${rel.label} (${KIND_LABEL[rel.kind]})`;
        li.appendChild(b);
        list.appendChild(li);
      }
      detail.appendChild(list);
    } else {
      const p = document.createElement("p");
      p.textContent = "No source-established connections.";
      detail.appendChild(p);
    }

    detail.hidden = false;
  };

  const select = (nodeId: string): void => {
    const node = nodeById.get(nodeId);
    if (!node) return;

    const relatedEdges = neighbors(graph, nodeId);
    const relatedIds = new Set<string>();
    for (const e of relatedEdges) {
      relatedIds.add(e.from === nodeId ? e.to : e.from);
    }

    host.dataset.selected = nodeId;

    for (const btn of buttons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.nodeId === nodeId));
    }
    for (const n of svgNodes) {
      const id = n.dataset.nodeId ?? "";
      n.toggleAttribute("data-selected", id === nodeId);
      n.toggleAttribute("data-dim", !(id === nodeId || relatedIds.has(id)));
    }
    for (const e of edges) {
      const active = e.dataset.edgeFrom === nodeId || e.dataset.edgeTo === nodeId;
      e.toggleAttribute("data-active", active);
      e.toggleAttribute("data-dim", !active);
    }

    const related = [...relatedIds]
      .map((id) => nodeById.get(id))
      .filter((n): n is ConstellationNode => Boolean(n))
      .filter((n) => n.id !== nodeId);

    renderDetail(node, related);
    if (status) status.textContent = `${node.label}: ${related.length} connection${related.length === 1 ? "" : "s"}.`;
  };

  const onClick = (event: Event): void => {
    const target = event.currentTarget;
    const id = target instanceof HTMLElement ? target.dataset.nodeId : null;
    if (!id) return;
    if (host.dataset.selected === id) {
      clearSelection();
      return;
    }
    select(id);
  };

  // Support clicking on related buttons inside the detail panel too.
  const onDetailClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const id = target.dataset.nodeId;
    if (id) select(id);
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    if (host.dataset.selected) {
      event.preventDefault();
      clearSelection();
    }
  };

  const nodeButtons = buttons.filter((b) => !detail.contains(b));
  for (const btn of nodeButtons) btn.addEventListener("click", onClick);
  detail.addEventListener("click", onDetailClick);
  document.addEventListener("keydown", onKeydown);

  return () => {
    for (const btn of nodeButtons) btn.removeEventListener("click", onClick);
    detail.removeEventListener("click", onDetailClick);
    document.removeEventListener("keydown", onKeydown);
    delete host.dataset.constellationBound;
  };
}
