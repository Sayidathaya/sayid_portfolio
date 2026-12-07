/**
 * SRA 3.7 — deterministic constellation layout.
 *
 * The evidence graph is a fixed, authored composition rather than a force
 * simulation: every visitor sees the same districts, hubs and node order. The
 * layout is derived only from the validated graph, never from invented data.
 */

import type { ConstellationGraph, ConstellationNode, ConstellationNodeKind } from "./constellation";

export const CONSTELLATION_WIDTH = 1200;
export const CONSTELLATION_HEIGHT = 760;

export type ConstellationCategory =
  | "skills"
  | "experience"
  | "projects"
  | "certificates"
  | "documentation";

export const CATEGORY_ORDER: ConstellationCategory[] = [
  "skills",
  "experience",
  "projects",
  "certificates",
  "documentation",
];

export const CATEGORY_LABEL: Record<ConstellationCategory, string> = {
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  certificates: "Certificates",
  documentation: "Documentation",
};

export const CATEGORY_TONE: Record<ConstellationCategory, string> = {
  skills: "var(--color-accent-purple)",
  experience: "var(--color-accent-red)",
  projects: "var(--color-accent-yellow)",
  certificates: "var(--color-accent-blue)",
  documentation: "var(--color-muted)",
};

export function categoryOf(kind: ConstellationNodeKind): ConstellationCategory {
  switch (kind) {
    case "skill-group":
    case "skill":
      return "skills";
    case "experience":
      return "experience";
    case "project":
      return "projects";
    case "certificate":
    case "certificate-group":
      return "certificates";
    case "documentation":
      return "documentation";
  }
}

export const NODE_TONE: Record<ConstellationNodeKind, string> = {
  "skill-group": "var(--color-accent-blue)",
  skill: "var(--color-accent-purple)",
  experience: "var(--color-accent-red)",
  project: "var(--color-accent-yellow)",
  certificate: "var(--color-accent-blue)",
  "certificate-group": "var(--color-accent-purple)",
  documentation: "var(--color-muted)",
};

export interface ConstellationRegion {
  category: ConstellationCategory;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  tone: string;
}

export interface PositionedConstellationNode {
  node: ConstellationNode;
  category: ConstellationCategory;
  x: number;
  y: number;
  size: number;
  tone: string;
  /** Hubs, experiences and projects keep a visible name; satellites reveal theirs on hover. */
  alwaysLabel: boolean;
  /** Bottom-row labels sit above the node so they stay inside their district. */
  labelAbove: boolean;
}

export interface PositionedConstellationEdge {
  from: string;
  to: string;
  kind: string;
  path: string;
}

export interface ConstellationLayout {
  width: number;
  height: number;
  regions: ConstellationRegion[];
  nodes: PositionedConstellationNode[];
  edges: PositionedConstellationEdge[];
}

const REGIONS: Record<ConstellationCategory, Omit<ConstellationRegion, "category" | "label" | "tone">> =
  {
    skills: { x: 440, y: 240, width: 330, height: 330 },
    experience: { x: 40, y: 60, width: 330, height: 210 },
    projects: { x: 830, y: 60, width: 330, height: 150 },
    certificates: { x: 40, y: 280, width: 350, height: 460 },
    documentation: { x: 800, y: 280, width: 360, height: 460 },
  };

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Node placement is grouped by real containment edges:
 * - skill groups own their skill satellites
 * - certificate groups own their certificate satellites
 * - project / certificate documents keep their dedicated evidence grid
 */
export function layoutConstellation(graph: ConstellationGraph): ConstellationLayout {
  const positions = new Map<string, { x: number; y: number }>();
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node] as const));
  const edgesFrom = new Map<string, string[]>();
  const edgesTo = new Map<string, string[]>();

  for (const edge of graph.edges) {
    edgesFrom.set(edge.from, [...(edgesFrom.get(edge.from) ?? []), edge.to]);
    edgesTo.set(edge.to, [...(edgesTo.get(edge.to) ?? []), edge.from]);
  }

  /* ---- Skills: three group clusters in the central field ---------------- */
  const skillGroups = graph.nodes
    .filter((node) => node.kind === "skill-group")
    .sort((a, b) => a.label.localeCompare(b.label));
  const skillHubs = [
    { x: 505, y: 315 },
    { x: 708, y: 315 },
    { x: 600, y: 465 },
  ];
  const satelliteOffsets = [
    [-48, 76],
    [0, 96],
    [48, 76],
    [-64, 118],
    [64, 118],
  ] as const;

  skillGroups.forEach((group, groupIndex) => {
    const hub = skillHubs[groupIndex] ?? { x: 600, y: 360 };
    positions.set(group.id, hub);
    const skills = (edgesFrom.get(group.id) ?? [])
      .map((id) => nodeById.get(id))
      .filter((node): node is ConstellationNode => node?.kind === "skill")
      .sort((a, b) => a.label.localeCompare(b.label));

    skills.forEach((skill, index) => {
      const offset = satelliteOffsets[index] ?? satelliteOffsets[0];
      const [dx, dy] = offset ?? [0, 80];
      const spread = skills.length <= 3 ? 1 : 0.78;
      positions.set(skill.id, {
        x: clamp(hub.x + dx * spread, 458, 752),
        y: clamp(hub.y + dy, 350, 552),
      });
    });
  });

  /* ---- Experience: a two-by-two record rack, left of the core ----------- */
  const experience = graph.nodes
    .filter((node) => node.kind === "experience")
    .sort((a, b) => a.label.localeCompare(b.label));
  const experienceOffsets = [
    { x: 105, y: 118 },
    { x: 292, y: 118 },
    { x: 105, y: 214 },
    { x: 292, y: 214 },
  ];
  experience.forEach((node, index) => {
    const point = experienceOffsets[index] ?? { x: 105, y: 118 };
    positions.set(node.id, point);
  });

  /* ---- Projects: an evidence row, right of the core --------------------- */
  const projects = graph.nodes
    .filter((node) => node.kind === "project")
    .sort((a, b) => a.label.localeCompare(b.label));
  const projectOffsets = [
    { x: 888, y: 132 },
    { x: 1000, y: 132 },
    { x: 1112, y: 132 },
    { x: 1056, y: 190 },
  ];
  projects.forEach((node, index) => {
    const point = projectOffsets[index] ?? { x: 1000, y: 132 };
    positions.set(node.id, point);
  });

  /* ---- Certificates: two by two group racks ----------------------------- */
  const certificateGroups = graph.nodes
    .filter((node) => node.kind === "certificate-group")
    .sort((a, b) => a.label.localeCompare(b.label));
  const certificateCells = [
    { x: 52, y: 306 },
    { x: 218, y: 306 },
    { x: 52, y: 518 },
    { x: 218, y: 518 },
  ];
  const certificateCell = { width: 164, height: 206 } as const;

  certificateGroups.forEach((group, groupIndex) => {
    const cell = certificateCells[groupIndex] ?? certificateCells[0];
    const cellX = cell?.x ?? 52;
    const cellY = cell?.y ?? 306;
    positions.set(group.id, { x: cellX + 82, y: cellY + 24 });

    const certificates = (edgesTo.get(group.id) ?? [])
      .map((id) => nodeById.get(id))
      .filter((node): node is ConstellationNode => node?.kind === "certificate")
      .sort((a, b) => a.label.localeCompare(b.label));

    certificates.forEach((certificate, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      positions.set(certificate.id, {
        x: cellX + 42 + column * (certificateCell.width - 84),
        y: cellY + 64 + row * 34,
      });
    });
  });

  /* ---- Documentation: a compact evidence matrix ------------------------- */
  const documentation = graph.nodes
    .filter((node) => node.kind === "documentation")
    .sort((a, b) => a.label.localeCompare(b.label));
  const columns = 6;
  documentation.forEach((node, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    positions.set(node.id, {
      x: 812 + column * 60,
      y: 338 + row * 58,
    });
  });

  /* ---- Assemble positioned nodes ---------------------------------------- */
  const positionedNodes: PositionedConstellationNode[] = [];
  for (const node of graph.nodes) {
    const point = positions.get(node.id);
    if (!point) continue;
    const category = categoryOf(node.kind);
    const alwaysLabel =
      node.kind === "skill-group" ||
      node.kind === "experience" ||
      node.kind === "project" ||
      node.kind === "certificate-group";
    const size =
      node.kind === "skill-group" || node.kind === "project"
        ? 14
        : node.kind === "experience" || node.kind === "certificate-group"
          ? 12
          : node.kind === "documentation"
            ? 6
            : 9;
    positionedNodes.push({
      node,
      category,
      x: point.x,
      y: point.y,
      size,
      tone: NODE_TONE[node.kind],
      alwaysLabel,
      labelAbove: node.kind === "experience" && point.y > 160,
    });
  }

  /* ---- Edges: controlled curves with deterministic bends ---------------- */
  const positionedEdges: PositionedConstellationEdge[] = [];
  let edgeIndex = 0;
  for (const edge of graph.edges) {
    const from = positions.get(edge.from);
    const to = positions.get(edge.to);
    if (!from || !to) continue;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    const direction = edgeIndex % 2 === 0 ? 1 : -1;
    const bend = Math.min(46, distance * 0.14) * direction;
    const midX = (from.x + to.x) / 2 - (dy / distance) * bend;
    const midY = (from.y + to.y) / 2 + (dx / distance) * bend;
    positionedEdges.push({
      from: edge.from,
      to: edge.to,
      kind: edge.kind,
      path: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
    });
    edgeIndex += 1;
  }

  const regions = CATEGORY_ORDER.map((category) => {
    const bounds = REGIONS[category];
    return {
      category,
      label: CATEGORY_LABEL[category],
      tone: CATEGORY_TONE[category],
      ...bounds,
    };
  });

  return {
    width: CONSTELLATION_WIDTH,
    height: CONSTELLATION_HEIGHT,
    regions,
    nodes: positionedNodes,
    edges: positionedEdges,
  };
}
