import { isCalmMotion, onMotionChange } from "../core/motion";
import { q, qa } from "../core/utils";

type Disposer = () => void;
type Theme = "dark" | "light";

interface Star {
  x: number;
  y: number;
  depth: number;
  size: number;
  phase: number;
  speed: number;
  tone: number;
}

interface Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  tone: number;
  size: number;
}

interface Enemy {
  angle: number;
  ring: number;
  radius: number;
  speed: number;
  size: number;
  tone: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  radius: number;
}

interface Palette {
  ink: string;
  dim: string;
  accents: [string, string, string, string];
}

const TONE_LABEL = ["red", "yellow", "blue", "purple"] as const;

const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

/** Small deterministic generator so the same viewport always charts the same sky. */
const createRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const readPalette = (): Palette => {
  const styles = getComputedStyle(document.documentElement);
  const value = (name: string, fallback: string): string =>
    styles.getPropertyValue(name).trim() || fallback;

  return {
    ink: value("--color-foreground", "#ffffff"),
    dim: value("--color-dim", "#8d8998"),
    accents: [
      value("--color-accent-red", "#ff303f"),
      value("--color-accent-yellow", "#ffd83d"),
      value("--color-accent-blue", "#2864ff"),
      value("--color-accent-purple", "#873bff"),
    ],
  };
};

const padIndex = (index: number): string => String(index + 1).padStart(2, "0");

/**
 * SRA 3.0 — Pixel Particle Observatory.
 *
 * Canvas 2D owns only the deep field; the signal registry, readout and links
 * are HTML. The field pauses whenever it leaves the viewport or the tab is
 * hidden, renders one static frame under Calm Motion, and tears down every
 * observer/listener on page hide.
 */
export function initPixelObservatory(): Disposer | null {
  const host = q<HTMLElement>("[data-observatory]");
  if (!host || host.dataset.observatoryBound === "true") return null;

  const stage = q<HTMLElement>("[data-observatory-stage]", host);
  const canvas = q<HTMLCanvasElement>("[data-observatory-canvas]", host);
  const readout = q<HTMLElement>("[data-observatory-readout]", host);
  const links = qa<HTMLAnchorElement>("[data-observatory-link]", host);
  if (!stage || !canvas) return null;

  const context = canvas.getContext("2d", { alpha: true });
  if (!context) {
    host.dataset.observatoryFallback = "true";
    return null;
  }

  const ctx = context;
  host.dataset.observatoryBound = "true";

  let width = 0;
  let height = 0;
  let dpr = 1;
  let theme = currentTheme();
  let palette = readPalette();
  let stars: Star[] = [];
  let bursts: Burst[] = [];
  let enemies: Enemy[] = [];
  let bullets: Bullet[] = [];
  let nodePositions: Array<{ x: number; y: number }> = [];
  let activeIndex = -1;
  let inView = false;
  let score = 0;
  let wave = 1;
  let killsInWave = 0;
  let nextSpawnAt = 0;
  let calm = isCalmMotion();
  let running = false;
  let frameId = 0;
  let lastFrame = 0;
  let ready = false;

  const pointer = {
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    active: false,
  };

  const center = (): { x: number; y: number } => ({
    x: width * 0.5,
    y: height * 0.47,
  });

  const setReadout = (message: string, live = false): void => {
    if (!readout) return;
    readout.textContent = message;
    readout.dataset.live = String(live);
  };

  const defaultReadout = (): void => {
    setReadout(
      calm ? "STATIC FIELD // CALM MOTION" : "ORBIT IDLE // HOVER A SIGNAL TO TRACE",
      false,
    );
  };

  const buildStars = (): void => {
    const random = createRandom(0x51a3 + Math.round(width) * 17 + Math.round(height));
    const target = Math.round((width * height) / 5400);
    const total = Math.min(190, Math.max(58, target));

    stars = Array.from({ length: total }, () => {
      const toneRoll = random();
      return {
        x: random(),
        y: random(),
        depth: 0.28 + random() * 0.72,
        size: 1 + Math.floor(random() * 3),
        phase: random() * Math.PI * 2,
        speed: 0.00035 + random() * 0.0011,
        tone: toneRoll > 0.68 ? 1 + Math.floor(random() * 4) : 0,
      };
    });
  };

  const placeNodes = (time: number): void => {
    const { x: cx, y: cy } = center();
    const rx = Math.min(width * 0.37, 360);
    const ry = Math.min(height * 0.32, 150);
    const total = Math.max(links.length, 1);

    nodePositions = links.map((_, index) => {
      const base = -Math.PI / 2 + (index / total) * Math.PI * 2;
      const drift = time * 0.000018 * (index % 2 === 0 ? 1 : -1);
      const angle = base + drift;
      return {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      };
    });
  };

  const spawnBurst = (x: number, y: number, amount = 22): void => {
    if (calm) return;
    const random = createRandom(Math.round(x * 31 + y * 17 + performance.now()));
    for (let index = 0; index < amount; index += 1) {
      if (bursts.length >= 96) break;
      const angle = random() * Math.PI * 2;
      const speed = 0.18 + random() * 0.6;
      const life = 420 + random() * 620;
      bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        max: life,
        tone: Math.floor(random() * 4),
        size: 2 + Math.floor(random() * 3),
      });
    }
  };

  const drawGrid = (): void => {
    const { x: cx, y: cy } = center();
    ctx.save();
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = theme === "light" ? 0.08 : 0.11;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 8]);
    for (let x = 24; x < width; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (let y = 22; y < height; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = theme === "light" ? 0.16 : 0.2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 0.5);
    ctx.lineTo(cx + 9, cy + 0.5);
    ctx.moveTo(cx + 0.5, cy - 9);
    ctx.lineTo(cx + 0.5, cy + 9);
    ctx.stroke();
    ctx.restore();
  };

  const drawOrbit = (time: number): void => {
    const { x: cx, y: cy } = center();
    const rings = [
      { rx: Math.min(width * 0.4, 390), ry: Math.min(height * 0.34, 170), alpha: 0.22 },
      { rx: Math.min(width * 0.28, 270), ry: Math.min(height * 0.24, 118), alpha: 0.16 },
      { rx: Math.min(width * 0.15, 145), ry: Math.min(height * 0.13, 64), alpha: 0.12 },
    ];

    ctx.save();
    ctx.strokeStyle = palette.accents[2];
    for (const [index, ring] of rings.entries()) {
      ctx.globalAlpha = ring.alpha;
      ctx.lineWidth = index === 0 ? 2 : 1;
      ctx.setLineDash(index === 0 ? [3, 9] : [2, 12]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, ring.rx, ring.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* Slow survey arc: the one bright moving element in the field. */
    const sweep = (time * 0.00023) % (Math.PI * 2);
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.accents[3];
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rings[0]?.rx ?? 0, rings[0]?.ry ?? 0, 0, sweep, sweep + 0.42);
    ctx.stroke();
    ctx.restore();

    /* Cardinal tick marks make the orbit read as an instrument, not a blob. */
    ctx.save();
    ctx.fillStyle = palette.dim;
    ctx.globalAlpha = 0.55;
    for (let index = 0; index < 12; index += 1) {
      const angle = (index / 12) * Math.PI * 2;
      const x = cx + Math.cos(angle) * Math.min(width * 0.4, 390);
      const y = cy + Math.sin(angle) * Math.min(height * 0.34, 170);
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    }
    ctx.restore();
  };

  const drawStars = (time: number): void => {
    const parallaxX = pointer.active ? (pointer.x / width - 0.5) * 14 : 0;
    const parallaxY = pointer.active ? (pointer.y / height - 0.5) * 10 : 0;
    const drift = time * 0.0016;

    ctx.save();
    for (const star of stars) {
      const x = (((star.x * width + drift * star.depth + parallaxX * star.depth) % width) + width) % width;
      const y =
        (((star.y * height + parallaxY * star.depth) % height) + height) % height;
      const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
      ctx.globalAlpha = (0.28 + star.depth * 0.58) * twinkle;
      ctx.fillStyle = star.tone === 0 ? palette.ink : palette.accents[(star.tone - 1) % 4] ?? palette.ink;
      const size = Math.max(1, Math.round(star.size * star.depth));
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
    }
    ctx.restore();
  };

  const drawCore = (time: number): void => {
    const { x: cx, y: cy } = center();
    const pulse = 0.65 + 0.35 * Math.sin(time * 0.0022);

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = palette.accents[1];
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(cx) - 24, Math.round(cy) - 24, 48, 48);
    ctx.globalAlpha = 0.16 + pulse * 0.1;
    ctx.setLineDash([2, 5]);
    ctx.strokeRect(Math.round(cx) - 18, Math.round(cy) - 18, 36, 36);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.accents[1];
    ctx.fillRect(Math.round(cx) - 3, Math.round(cy) - 3, 6, 6);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = palette.accents[0];
    ctx.fillRect(Math.round(cx) - 8 - Math.round(pulse * 4), Math.round(cy) - 1, 4, 2);
    ctx.fillStyle = palette.accents[1];
    ctx.fillRect(Math.round(cx) + 4 + Math.round(pulse * 4), Math.round(cy) - 1, 4, 2);
    ctx.fillStyle = palette.accents[2];
    ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 8 - Math.round(pulse * 4), 2, 4);
    ctx.fillStyle = palette.accents[3];
    ctx.fillRect(Math.round(cx) - 1, Math.round(cy) + 4 + Math.round(pulse * 4), 2, 4);
    ctx.restore();
  };

  const drawSignals = (time: number): void => {
    const { x: cx, y: cy } = center();
    placeNodes(time);

    links.forEach((_, index) => {
      const position = nodePositions[index];
      if (!position) return;
      const tone = palette.accents[index % 4] ?? palette.accents[2];
      const active = index === activeIndex;

      ctx.save();
      ctx.strokeStyle = tone;
      ctx.globalAlpha = active ? 0.55 : 0.13;
      ctx.lineWidth = active ? 2 : 1;
      ctx.setLineDash(active ? [] : [2, 7]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(position.x, position.y);
      ctx.stroke();
      ctx.restore();

      const size = active ? 7 : 4;
      ctx.save();
      ctx.globalAlpha = active ? 0.95 : 0.72;
      ctx.fillStyle = tone;
      ctx.fillRect(
        Math.round(position.x) - Math.round(size / 2),
        Math.round(position.y) - Math.round(size / 2),
        size,
        size,
      );

      ctx.globalAlpha = active ? 0.9 : 0.28;
      ctx.strokeStyle = tone;
      ctx.lineWidth = 1;
      const ping = active ? 17 + Math.sin(time * 0.006) * 4 : 12;
      ctx.strokeRect(
        Math.round(position.x - ping),
        Math.round(position.y - ping),
        Math.round(ping * 2),
        Math.round(ping * 2),
      );
      ctx.restore();

      if (active) {
        ctx.save();
        ctx.fillStyle = palette.ink;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(Math.round(position.x) + 13, Math.round(position.y) - 9, 10, 1);
        ctx.fillRect(Math.round(position.x) + 13, Math.round(position.y) - 9, 1, 6);
        ctx.restore();
      }
    });
  };

  const drawBursts = (dt: number): void => {
    if (bursts.length === 0) return;
    const step = dt / 16.67;
    const next: Burst[] = [];

    ctx.save();
    for (const particle of bursts) {
      particle.life -= dt;
      if (particle.life <= 0) continue;
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.vy += 0.012 * step;

      const alpha = Math.max(0, particle.life / particle.max);
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = palette.accents[particle.tone] ?? palette.ink;
      ctx.fillRect(
        Math.round(particle.x),
        Math.round(particle.y),
        particle.size,
        particle.size,
      );
      next.push(particle);
    }
    ctx.restore();
    bursts = next;
  };

  const drawPointer = (): void => {
    if (!pointer.active) return;
    ctx.save();
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1;
    const x = Math.round(pointer.x);
    const y = Math.round(pointer.y);
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 0.5);
    ctx.lineTo(x - 3, y + 0.5);
    ctx.moveTo(x + 3, y + 0.5);
    ctx.lineTo(x + 10, y + 0.5);
    ctx.moveTo(x + 0.5, y - 10);
    ctx.lineTo(x + 0.5, y - 3);
    ctx.moveTo(x + 0.5, y + 3);
    ctx.lineTo(x + 0.5, y + 10);
    ctx.stroke();
    ctx.restore();
  };

  const drawEnemies = (): void => {
    for (const enemy of enemies) {
      const position = enemyPosition(enemy);
      const tone = palette.accents[enemy.tone] ?? palette.accents[2];
      const half = Math.round(enemy.size / 2);
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = tone;
      ctx.fillRect(Math.round(position.x - half), Math.round(position.y - half), enemy.size, enemy.size);
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = palette.ink;
      ctx.fillRect(Math.round(position.x - half + 1), Math.round(position.y - half + 1), enemy.size - 2, enemy.size - 2);
      ctx.restore();
    }
  };

  const drawBullets = (): void => {
    for (const bullet of bullets) {
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = palette.accents[1] ?? palette.ink;
      ctx.fillRect(Math.round(bullet.x) - 2, Math.round(bullet.y) - 2, 4, 4);
      ctx.restore();
    }
  };

  const draw = (time: number, dt: number): void => {
    if (width < 2 || height < 2) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawGrid();
    drawOrbit(time);
    drawStars(time);
    drawCore(time);
    drawEnemies();
    drawBullets();
    drawSignals(time);
    drawBursts(dt);
    drawPointer();

    if (!ready) {
      ready = true;
      host.dataset.observatoryReady = "true";
    }
  };

  const easePointer = (dt: number): void => {
    const amount = Math.min(1, dt / 90);
    pointer.x += (pointer.targetX - pointer.x) * amount;
    pointer.y += (pointer.targetY - pointer.y) * amount;
  };

  const enemyPosition = (enemy: Enemy): { x: number; y: number } => {
    const centre = center();
    return {
      x: centre.x + Math.cos(enemy.angle) * enemy.radius,
      y: centre.y + Math.sin(enemy.angle) * enemy.radius,
    };
  };

  const spawnEnemy = (): void => {
    const rings = [
      { rx: Math.min(width * 0.4, 390), ry: Math.min(height * 0.34, 170) },
      { rx: Math.min(width * 0.28, 270), ry: Math.min(height * 0.24, 118) },
      { rx: Math.min(width * 0.15, 145), ry: Math.min(height * 0.13, 64) },
    ];
    const ring = Math.floor(Math.random() * rings.length);
    enemies.push({
      angle: Math.random() * Math.PI * 2,
      ring,
      radius: Math.max(40, Math.min(rings[ring]?.rx ?? 100, rings[ring]?.ry ?? 100)),
      speed: 0.00035 + Math.random() * 0.0009,
      size: 4 + Math.floor(Math.random() * 3),
      tone: Math.floor(Math.random() * 4),
    });
  };

  const killEnemy = (index: number): void => {
    const enemy = enemies[index];
    if (!enemy) return;
    enemies.splice(index, 1);
    score += 1;
    if (killsInWave >= 3) {
      wave = Math.min(99, wave + 1);
      killsInWave = 0;
    } else {
      killsInWave += 1;
    }
    const position = enemyPosition(enemy);
    spawnBurst(position.x, position.y, 10);
    setReadout(
      `MINIGAME // WAVE ${String(wave).padStart(2, "0")} // SCORE ${String(score).padStart(3, "0")}`,
      true,
    );
  };

  const fireBullet = (targetX: number, targetY: number): void => {
    if (calm) return;
    const distance = Math.hypot(targetX - pointer.x, targetY - pointer.y);
    if (distance < 1) return;
    const speed = 0.5;
    bullets.push({
      x: pointer.x,
      y: pointer.y,
      vx: ((targetX - pointer.x) / distance) * speed,
      vy: ((targetY - pointer.y) / distance) * speed,
      life: 1100,
      max: 1100,
      radius: 3,
    });
  };

  const update = (dt: number): void => {
    if (calm) {
      bullets = bullets.filter((bullet) => bullet.life > 0);
      return;
    }

    const now = performance.now();
    const spawnInterval = Math.max(420, 1300 - (wave - 1) * 160);
    if (enemies.length < 6 + Math.min(3, wave - 1) && now >= nextSpawnAt) {
      spawnEnemy();
      nextSpawnAt = now + spawnInterval;
    }

    for (let index = bullets.length - 1; index >= 0; index -= 1) {
      const bullet = bullets[index];
      if (!bullet) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0) {
        bullets.splice(index, 1);
        continue;
      }
      for (let enemyIndex = enemies.length - 1; enemyIndex >= 0; enemyIndex -= 1) {
        const enemy = enemies[enemyIndex];
        if (!enemy) continue;
        const position = enemyPosition(enemy);
        const distance = Math.hypot(bullet.x - position.x, bullet.y - position.y);
        if (distance > bullet.radius + enemy.size) continue;
        killEnemy(enemyIndex);
        bullets.splice(index, 1);
        break;
      }
    }

    for (const enemy of enemies) {
      enemy.angle += enemy.speed * (dt / 1000);
    }
  };

  const frame = (time: number): void => {
    if (!running) return;
    const dt = Math.min(64, Math.max(0, time - lastFrame || 16));
    lastFrame = time;
    easePointer(dt);
    update(dt);
    draw(time, dt);
    frameId = window.requestAnimationFrame(frame);
  };

  const start = (): void => {
    if (running || calm || !inView || document.hidden) return;
    running = true;
    lastFrame = performance.now();
    frameId = window.requestAnimationFrame(frame);
  };

  const stop = (): void => {
    running = false;
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
  };

  const resize = (): void => {
    const rect = stage.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    buildStars();
    placeNodes(performance.now());
    draw(performance.now(), 0);
  };

  const activateLink = (index: number): void => {
    activeIndex = index;
    const label = links[index]?.querySelector<HTMLElement>(".observatory-link-label")?.textContent?.trim();
    const tone = TONE_LABEL[index % TONE_LABEL.length] ?? "signal";
    setReadout(
      `SIGNAL ${padIndex(index)} // ${(label ?? tone).toUpperCase()} // LOCKED`,
      true,
    );
    if (calm) draw(performance.now(), 0);
  };

  const deactivateLink = (): void => {
    activeIndex = -1;
    defaultReadout();
    if (calm) draw(performance.now(), 0);
  };

  const onPointerMove = (event: PointerEvent): void => {
    const rect = stage.getBoundingClientRect();
    pointer.targetX = event.clientX - rect.left;
    pointer.targetY = event.clientY - rect.top;
    pointer.active = true;
    if (calm) {
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
      draw(performance.now(), 0);
    }
  };

  const onPointerLeave = (): void => {
    pointer.active = false;
    if (calm) draw(performance.now(), 0);
  };

  const onPointerDown = (event: PointerEvent): void => {
    const rect = stage.getBoundingClientRect();
    const targetX = event.clientX - rect.left;
    const targetY = event.clientY - rect.top;
    fireBullet(targetX, targetY);
    if (calm) draw(performance.now(), 0);
  };

  const linkHandlers: Array<{ link: HTMLAnchorElement; enter: () => void; leave: () => void; focus: () => void; blur: () => void; click: () => void }> = [];

  links.forEach((link, index) => {
    const enter = (): void => activateLink(index);
    const leave = (): void => {
      if (document.activeElement !== link) deactivateLink();
    };
    const focus = (): void => activateLink(index);
    const blur = (): void => deactivateLink();
    const click = (): void => {
      const position = nodePositions[index];
      if (position) spawnBurst(position.x, position.y, 26);
    };

    link.addEventListener("pointerenter", enter);
    link.addEventListener("pointerleave", leave);
    link.addEventListener("focus", focus);
    link.addEventListener("blur", blur);
    link.addEventListener("click", click);
    linkHandlers.push({ link, enter, leave, focus, blur, click });
  });

  const onJourney = (event: Event): void => {
    const detail = (event as CustomEvent<{ id?: string }>).detail;
    if (detail?.id !== "footer") return;
    setReadout("FINALE ORBIT // ALL SIGNALS ONLINE", true);
    if (!calm) {
      const { x, y } = center();
      spawnBurst(x, y, 20);
    }
  };

  const themeObserver = new MutationObserver(() => {
    const next = currentTheme();
    if (next === theme) return;
    theme = next;
    palette = readPalette();
    if (!running) draw(performance.now(), 0);
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);

  const intersection = new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) start();
      else stop();
    },
    { threshold: 0.01 },
  );
  intersection.observe(stage);

  const onVisibility = (): void => {
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("sra:journey-state", onJourney);

  const motionDisposer = onMotionChange((mode) => {
    calm = mode === "calm";
    if (calm) {
      stop();
      enemies.length = 0;
      bullets.length = 0;
      defaultReadout();
      draw(performance.now(), 0);
    } else {
      defaultReadout();
      start();
    }
  });

  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerleave", onPointerLeave);
  stage.addEventListener("pointerdown", onPointerDown);

  defaultReadout();
  resize();

  return () => {
    stop();
    motionDisposer();
    themeObserver.disconnect();
    resizeObserver.disconnect();
    intersection.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("sra:journey-state", onJourney);
    stage.removeEventListener("pointermove", onPointerMove);
    stage.removeEventListener("pointerleave", onPointerLeave);
    stage.removeEventListener("pointerdown", onPointerDown);
    for (const { link, enter, leave, focus, blur, click } of linkHandlers) {
      link.removeEventListener("pointerenter", enter);
      link.removeEventListener("pointerleave", leave);
      link.removeEventListener("focus", focus);
      link.removeEventListener("blur", blur);
      link.removeEventListener("click", click);
    }
    delete host.dataset.observatoryBound;
  };
}
