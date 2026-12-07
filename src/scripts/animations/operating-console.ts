import { gsap } from "./core/gsap";
import { isCalmMotion } from "./core/motion";
import { q, qa } from "./core/utils";

type Disposer = () => void;

interface ConsoleSkill {
  name: string;
  group: string;
  button: HTMLButtonElement;
}

/**
 * SRA 3.7 — Player Manifesto operating console.
 *
 * One real control surface for the three authored skill groups. It never
 * duplicates skills data: it stages a record and hands the selected group and
 * skill to the existing Skill Matrix through the `sra:skill-group` event.
 */
export function initOperatingConsole(): Disposer | null {
  const host = q<HTMLElement>("[data-manifesto-console]");
  if (!host || host.dataset.consoleBound === "true") return null;

  const tabs = qa<HTMLButtonElement>("[data-console-tab]", host);
  const panels = qa<HTMLElement>("[data-console-panel]", host);
  const status = q<HTMLElement>("[data-console-status]", host);
  const hint = q<HTMLElement>("[data-console-hint]", host);
  if (tabs.length === 0 || panels.length === 0) return null;

  type SkillHandlers = { button: HTMLButtonElement; click: () => void };
  type TabHandlers = { tab: HTMLButtonElement; click: () => void; key: (event: KeyboardEvent) => void };

  const skillHandlers: SkillHandlers[] = [];
  const tabHandlers: TabHandlers[] = [];
  const launchHandlers: Array<{ launch: HTMLAnchorElement; click: () => void }> = [];
  const selectedSkill = new Map<string, string>();
  const panelSkills = new Map<string, ConsoleSkill[]>();
  let activeId = tabs[0]?.dataset.consoleTab ?? panels[0]?.dataset.consolePanel ?? "";
  let panelTransition: gsap.core.Tween | gsap.core.Timeline | null = null;
  let queueTransition: gsap.core.Tween | null = null;

  host.dataset.consoleBound = "true";
  host.toggleAttribute("data-console-ready", true);

  const panelFor = (id: string): HTMLElement | undefined =>
    panels.find((panel) => panel.dataset.consolePanel === id);

  const tabFor = (id: string): HTMLButtonElement | undefined =>
    tabs.find((tab) => tab.dataset.consoleTab === id);

  const indexFor = (id: string): number =>
    tabs.findIndex((tab) => tab.dataset.consoleTab === id);

  const setHint = (message: string): void => {
    if (hint) hint.textContent = message;
  };

  const setStatus = (id: string): void => {
    if (!status) return;
    const index = Math.max(0, indexFor(id));
    status.textContent = `MODE ${String(index + 1).padStart(2, "0")}/${String(tabs.length).padStart(2, "0")}`;
  };

  const updateQueue = (panel: HTMLElement, name: string): void => {
    const readout = panel.querySelector<HTMLElement>("[data-console-readout]");
    const launch = panel.querySelector<HTMLAnchorElement>("[data-console-launch]");
    if (readout) readout.textContent = name;
    if (launch) launch.dataset.consoleSkill = name;
    const groupId = panel.dataset.consolePanel ?? "";
    const group = tabFor(groupId)?.querySelector<HTMLElement>(".manifesto-console__tab-label");
    if (readout && !isCalmMotion()) {
      queueTransition?.kill();
      queueTransition = gsap.fromTo(
        readout,
        { autoAlpha: 0.35, x: -5 },
        { autoAlpha: 1, x: 0, duration: 0.2, ease: "steps(3)", clearProps: "all" },
      );
    }
    if (group) {
      setHint(`Queued: ${group.textContent?.trim() ?? "channel"} / ${name}. Launch to select it in the Skill Matrix.`);
    }
  };

  const stageSkill = (panel: HTMLElement, skill: ConsoleSkill, announce: boolean): void => {
    selectedSkill.set(skill.group, skill.name);
    for (const candidate of panelSkills.get(skill.group) ?? []) {
      candidate.button.setAttribute("aria-pressed", String(candidate.name === skill.name));
    }
    updateQueue(panel, skill.name);
    if (announce) setHint(`Staged ${skill.name}. Launch the circuit to hand it to the Skill Matrix.`);
  };

  const selectPanel = (id: string, focus: boolean, animate: boolean): void => {
    if (!panelFor(id)) return;
    activeId = id;

    for (const tab of tabs) {
      const active = tab.dataset.consoleTab === id;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active) host.dataset.tone = tab.dataset.tone ?? "blue";
      if (active && focus) tab.focus({ preventScroll: true });
    }

    for (const panel of panels) {
      panel.hidden = panel.dataset.consolePanel !== id;
    }

    setStatus(id);

    const panel = panelFor(id);
    panelTransition?.kill();
    panelTransition = null;
    if (panel && animate && !isCalmMotion()) {
      const elements = [
        panel.querySelector(".manifesto-console__hero"),
        ...qa<HTMLElement>(".manifesto-console__skill", panel),
      ].filter((element): element is HTMLElement => element instanceof HTMLElement);
      panelTransition = gsap
        .timeline()
        .fromTo(
          panel,
          { autoAlpha: 0, y: 12 },
          { autoAlpha: 1, y: 0, duration: 0.26, ease: "steps(4)", clearProps: "all" },
        )
        .fromTo(
          elements,
          { autoAlpha: 0, y: 8 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.2,
            stagger: 0.045,
            ease: "steps(3)",
            clearProps: "all",
          },
          0.04,
        );
    } else if (panel) {
      gsap.set(panel, { clearProps: "all" });
      gsap.set(qa<HTMLElement>(".manifesto-console__kicker, .manifesto-console__hero, .manifesto-console__skill", panel), { clearProps: "all" });
    }

    const label = tabFor(id)?.querySelector<HTMLElement>(".manifesto-console__tab-label")?.textContent?.trim();
    setHint(
      label
        ? `Channel ${label} armed. Stage a record, then load the circuit in the Skill Matrix.`
        : "Stage a record, then load the circuit in the Skill Matrix.",
    );
  };

  for (const panel of panels) {
    const group = panel.dataset.consolePanel;
    if (!group) continue;
    const skills: ConsoleSkill[] = [];
    for (const button of qa<HTMLButtonElement>("button[data-console-skill]", panel)) {
      const name = button.dataset.consoleSkill;
      if (!name) continue;
      const entry: ConsoleSkill = { name, group, button };
      skills.push(entry);
      const click = (): void => stageSkill(panel, entry, true);
      button.addEventListener("click", click);
      skillHandlers.push({ button, click });
    }
    panelSkills.set(group, skills);

    const readout = panel.querySelector<HTMLElement>("[data-console-readout]");
    const first = skills.find((entry) => entry.button.getAttribute("aria-pressed") === "true") ?? skills[0];
    if (first) {
      selectedSkill.set(group, first.name);
      if (readout) readout.textContent = first.name;
    }

    const launch = panel.querySelector<HTMLAnchorElement>("[data-console-launch]");
    if (launch) {
      const click = (): void => {
        const name = selectedSkill.get(group) ?? launch.dataset.consoleSkill ?? "";
        if (!name) return;
        window.dispatchEvent(
          new CustomEvent("sra:skill-group", { detail: { group, skill: name } }),
        );
        setHint(`Handoff sent: ${name} → Skill Matrix.`);
      };
      launch.addEventListener("click", click);
      launchHandlers.push({ launch, click });
    }
  }

  tabs.forEach((tab, index) => {
    const id = tab.dataset.consoleTab ?? "";
    const click = (): void => selectPanel(id, false, true);
    const key = (event: KeyboardEvent): void => {
      let next = -1;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
        next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next < 0) return;
      event.preventDefault();
      const target = tabs[next];
      if (target) selectPanel(target.dataset.consoleTab ?? id, true, true);
    };
    tab.addEventListener("click", click);
    tab.addEventListener("keydown", key);
    tabHandlers.push({ tab, click, key });
  });

  selectPanel(activeId, false, false);

  return () => {
    panelTransition?.kill();
    panelTransition = null;
    queueTransition?.kill();
    queueTransition = null;
    for (const { tab, click, key } of tabHandlers) {
      tab.removeEventListener("click", click);
      tab.removeEventListener("keydown", key);
    }
    for (const { button, click } of skillHandlers) button.removeEventListener("click", click);
    for (const { launch, click } of launchHandlers) launch.removeEventListener("click", click);
    delete host.dataset.consoleBound;
    host.removeAttribute("data-console-ready");
  };
}
