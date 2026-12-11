import type { ChromaticTone } from "../types/portfolio";

/**
 * Documented project blueprints for the existing Project Anatomy panel.
 *
 * Every component below is traceable to the project frontmatter in
 * `src/content/projects/*.md` or to notes already recorded there. Missing
 * layers are deliberately absent; the component renders an honest fallback
 * for projects without a documented blueprint.
 */
export interface BlueprintComponent {
  id: string;
  label: string;
  summary: string;
  technologies: string[];
  tone: ChromaticTone;
}

export interface BlueprintColumn {
  id: string;
  label: string;
  components: BlueprintComponent[];
}

export interface BlueprintLink {
  from: string;
  to: string;
  label: string;
}

export interface ProjectBlueprint {
  summary: string;
  environment: string;
  columns: BlueprintColumn[];
  links: BlueprintLink[];
}

const blueprints: Record<string, ProjectBlueprint> = {
  heartcalm: {
    summary:
      "Framework-free product page. HTML, CSS, JavaScript and Bootstrap 5, shipped as a static GitHub Pages build.",
    environment: "Static build · GitHub Pages · no backend documented",
    columns: [
      {
        id: "surface",
        label: "Surface",
        components: [
          {
            id: "product-page",
            label: "Product page",
            summary:
              "One-page acne water gel site built with semantic HTML, CSS and Bootstrap 5 utilities.",
            technologies: ["HTML5", "CSS3", "Bootstrap 5"],
            tone: "red",
          },
        ],
      },
      {
        id: "behavior",
        label: "Behavior",
        components: [
          {
            id: "interface-script",
            label: "Interface script",
            summary:
              "A small JavaScript layer accompanies the page; the project notes describe the build as deliberately framework-free.",
            technologies: ["JavaScript"],
            tone: "yellow",
          },
        ],
      },
      {
        id: "delivery",
        label: "Delivery",
        components: [
          {
            id: "static-build",
            label: "Static build",
            summary:
              "Published as a static GitHub Pages build. No server, database or API is documented for this project.",
            technologies: ["GitHub Pages"],
            tone: "blue",
          },
        ],
      },
    ],
    links: [
      { from: "surface", to: "behavior", label: "enhances" },
      { from: "behavior", to: "delivery", label: "ships" },
    ],
  },

  "purrfect-community": {
    summary:
      "Database-driven community site. PHP pages read from MySQL through PDO, with queries centralised in server/queries.php.",
    environment: "PHP · PDO · MySQL · InfinityFree deployment",
    columns: [
      {
        id: "interface",
        label: "Interface",
        components: [
          {
            id: "public-pages",
            label: "Public pages",
            summary:
              "Breed gallery, forum, favourites and contact flow. The project notes state that public pages read from MySQL instead of hard-coded HTML.",
            technologies: ["PHP", "JavaScript"],
            tone: "purple",
          },
          {
            id: "admin-area",
            label: "Admin area",
            summary:
              "An admin area is documented in the project notes alongside the public-facing community pages.",
            technologies: ["PHP"],
            tone: "blue",
          },
        ],
      },
      {
        id: "application",
        label: "Application",
        components: [
          {
            id: "query-layer",
            label: "Query layer",
            summary:
              "Queries are centralised in server/queries.php and executed through PDO.",
            technologies: ["PHP", "PDO"],
            tone: "yellow",
          },
        ],
      },
      {
        id: "data",
        label: "Data",
        components: [
          {
            id: "mysql-database",
            label: "MySQL database",
            summary:
              "Public pages read their content from MySQL. No table schema or relationship map is present in the current project record.",
            technologies: ["MySQL"],
            tone: "red",
          },
        ],
      },
    ],
    links: [
      { from: "interface", to: "application", label: "requests" },
      { from: "application", to: "data", label: "PDO / SQL" },
    ],
  },

  "tic-tac-toe": {
    summary:
      "Browser game with score tracking, win detection and reset. Plain HTML, CSS and JavaScript, deployed on GitHub Pages.",
    environment: "Static build · GitHub Pages · no backend documented",
    columns: [
      {
        id: "surface",
        label: "Surface",
        components: [
          {
            id: "board-interface",
            label: "Board interface",
            summary:
              "The playable browser surface: board, score readout and reset control, built with HTML and CSS.",
            technologies: ["HTML5", "CSS3"],
            tone: "blue",
          },
        ],
      },
      {
        id: "logic",
        label: "Logic",
        components: [
          {
            id: "game-logic",
            label: "Game logic",
            summary:
              "Win detection, score tracking and reset behaviour are implemented in JavaScript.",
            technologies: ["JavaScript"],
            tone: "yellow",
          },
        ],
      },
      {
        id: "delivery",
        label: "Delivery",
        components: [
          {
            id: "static-build",
            label: "Static build",
            summary:
              "Adapted into a plain HTML/CSS/JavaScript build and deployed on GitHub Pages.",
            technologies: ["GitHub Pages"],
            tone: "red",
          },
        ],
      },
    ],
    links: [
      { from: "surface", to: "logic", label: "input" },
      { from: "logic", to: "delivery", label: "ships" },
    ],
  },
};

/** Returns a documented blueprint, or null so the component can use its fallback. */
export function getProjectBlueprint(slug: string): ProjectBlueprint | null {
  return blueprints[slug] ?? null;
}
