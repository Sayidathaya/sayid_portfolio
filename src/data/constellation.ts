/**
 * SRA 3.5 — PROOF-OF-WORK CONSTELLATION data layer.
 *
 * Builds a typed relationship graph ONLY from real source data. No invented
 * connections: edges are drawn when real fields match (exact normalized label)
 * or when a real field references a real collection id. Broken references are
 * detected and thrown at build time. No fake stats, no fake proficiency.
 */

export type ConstellationNodeKind =
  | "skill-group"
  | "skill"
  | "experience"
  | "project"
  | "certificate"
  | "certificate-group"
  | "documentation";

export type ConstellationEdgeKind =
  | "contains"
  | "member-of"
  | "uses-skill"
  | "documents";

export interface ConstellationNode {
  id: string;
  kind: ConstellationNodeKind;
  label: string;
  href?: string;
  meta?: string;
  /** Real external/evidence links attached to this node. */
  links?: Array<{ label: string; href: string }>;
}

export interface ConstellationEdge {
  from: string;
  to: string;
  kind: ConstellationEdgeKind;
}

export interface ConstellationGraph {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
}

/* Minimal structural inputs so this module stays pure (no astro:content). */
export interface ConstellationSkillGroup {
  id: string;
  label: string;
  items: string[];
  tone?: string;
}
export interface ConstellationExperience {
  id: string;
  role: string;
  organization: string;
  period?: string;
  summary?: string;
  technologies?: string[];
}
export interface ConstellationProject {
  slug: string;
  title: string;
  description?: string;
  technologies?: string[];
  year?: string;
  role?: string;
  notes?: string;
  repositoryUrl?: string;
  demoUrl?: string;
}
export interface ConstellationCertificate {
  id: string;
  title: string;
  issuer?: string;
  category: string;
  file?: string;
  verifyUrl?: string;
  date?: string;
}
export interface ConstellationCertificateGroup {
  id: string;
  label: string;
}

export interface ConstellationInput {
  skills: ConstellationSkillGroup[];
  experience: ConstellationExperience[];
  projects: ConstellationProject[];
  certificates: ConstellationCertificate[];
  certificateGroups: ConstellationCertificateGroup[];
}

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const norm = (value: string): string => value.toLowerCase().trim().replace(/\s+/g, " ");

export function buildConstellation(input: ConstellationInput): ConstellationGraph {
  const nodes: ConstellationNode[] = [];
  const edges: ConstellationEdge[] = [];

  const skillGroupIds = new Set<string>();
  const skillLabelIndex = new Map<string, string>(); // normalized label -> skill node id

  /* ---- SKILLS --------------------------------------------------------- */
  for (const group of input.skills) {
    const groupId = `skill-group:${group.id}`;
    skillGroupIds.add(group.id);
    nodes.push({ id: groupId, kind: "skill-group", label: group.label, meta: group.id });
    for (const item of group.items) {
      const id = `skill:${slugify(item)}`;
      nodes.push({ id, kind: "skill", label: item, meta: group.label });
      edges.push({ from: groupId, to: id, kind: "contains" });
      if (!skillLabelIndex.has(norm(item))) skillLabelIndex.set(norm(item), id);
    }
  }

  /* ---- EXPERIENCE ----------------------------------------------------- */
  for (const entry of input.experience) {
    const id = `experience:${entry.id}`;
    nodes.push({
      id,
      kind: "experience",
      label: entry.role,
      meta: `${entry.organization}${entry.period ? ` · ${entry.period}` : ""}`,
      href: "#experience",
    });
    for (const tech of entry.technologies ?? []) {
      const skillId = skillLabelIndex.get(norm(tech));
      if (skillId) edges.push({ from: id, to: skillId, kind: "uses-skill" });
    }
  }

  /* ---- PROJECTS ------------------------------------------------------- */
  for (const project of input.projects) {
    const id = `project:${project.slug}`;
    const links: Array<{ label: string; href: string }> = [];
    if (project.repositoryUrl) links.push({ label: "Repository", href: project.repositoryUrl });
    if (project.demoUrl) links.push({ label: "Live demo", href: project.demoUrl });
    nodes.push({
      id,
      kind: "project",
      label: project.title,
      meta: `${project.year ?? ""}${project.role ? ` · ${project.role}` : ""}`.trim(),
      href: `/projects/${project.slug}`,
      ...(links.length ? { links } : {}),
    });

    for (const tech of project.technologies ?? []) {
      const skillId = skillLabelIndex.get(norm(tech));
      if (skillId) edges.push({ from: id, to: skillId, kind: "uses-skill" });
    }

    /* Real documentation nodes (repository / demo). */
    if (project.repositoryUrl) {
      const docId = `documentation:${project.slug}-repository`;
      nodes.push({ id: docId, kind: "documentation", label: `${project.title} — repository`, href: project.repositoryUrl });
      edges.push({ from: id, to: docId, kind: "documents" });
    }
    if (project.demoUrl) {
      const docId = `documentation:${project.slug}-demo`;
      nodes.push({ id: docId, kind: "documentation", label: `${project.title} — live demo`, href: project.demoUrl });
      edges.push({ from: id, to: docId, kind: "documents" });
    }
  }

  /* ---- CERTIFICATES --------------------------------------------------- */
  const certGroupIds = new Set(input.certificateGroups.map((g) => g.id));
  for (const group of input.certificateGroups) {
    nodes.push({ id: `certificate-group:${group.id}`, kind: "certificate-group", label: group.label, meta: group.id });
  }
  for (const cert of input.certificates) {
    const id = `certificate:${cert.id}`;
    nodes.push({
      id,
      kind: "certificate",
      label: cert.title,
      meta: `${cert.issuer ?? ""}${cert.date ? ` · ${cert.date}` : ""}`.trim(),
      href: `#cert-${cert.id}`,
    });
    if (certGroupIds.has(cert.category)) {
      edges.push({ from: id, to: `certificate-group:${cert.category}`, kind: "member-of" });
    }
    /* Real evidence document (the credential file itself). */
    if (cert.file) {
      const docId = `documentation:certificate-${cert.id}`;
      nodes.push({ id: docId, kind: "documentation", label: `${cert.title} — document`, href: cert.file });
      edges.push({ from: id, to: docId, kind: "documents" });
    }
    if (cert.verifyUrl) {
      const docId = `documentation:certificate-${cert.id}-verify`;
      nodes.push({ id: docId, kind: "documentation", label: `${cert.title} — verify`, href: cert.verifyUrl });
      edges.push({ from: id, to: docId, kind: "documents" });
    }
  }

  /* ---- validate broken references ------------------------------------ */
  validateConstellation({ nodes, edges });

  return { nodes, edges };
}

export function validateConstellation(graph: ConstellationGraph): void {
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (ids.size !== graph.nodes.length) {
    throw new Error("Constellation: duplicate node id detected.");
  }
  for (const edge of graph.edges) {
    if (!ids.has(edge.from)) {
      throw new Error(`Constellation: broken edge source "${edge.from}" (kind ${edge.kind}).`);
    }
    if (!ids.has(edge.to)) {
      throw new Error(`Constellation: broken edge target "${edge.to}" (kind ${edge.kind}).`);
    }
  }
}

export const KIND_LABEL: Record<ConstellationNodeKind, string> = {
  "skill-group": "Skill group",
  skill: "Skill",
  experience: "Experience",
  project: "Project",
  certificate: "Certificate",
  "certificate-group": "Certificate group",
  documentation: "Documentation",
};

/** Adjacency for a node (both directions). */
export function neighbors(graph: ConstellationGraph, nodeId: string): ConstellationEdge[] {
  return graph.edges.filter((e) => e.from === nodeId || e.to === nodeId);
}
