/**
 * RadarTree — motor do mapa vivo em Canvas 2D.
 * Árvore radial/dendrítica com núcleo luminoso (objetivo), 4 ramos principais
 * (melhor, equilibrado, arriscado, pior), 3 etapas por rota, folha de resultado,
 * desvios de risco, micro-ramos decorativos e partículas de pólen.
 */
import type { AiReport, AiRoute, RouteId, TreeSelection } from "./types";
import { QUALITY_LABEL, ROUTE_LABEL, ROUTE_ORDER } from "./types";
import { clamp, lerp, shorten } from "./format";

/* ------------------------------------------------------------------ */
/* Tipos internos                                                      */
/* ------------------------------------------------------------------ */

interface Pt {
  x: number;
  y: number;
}

interface Cubic {
  p0: Pt;
  c1: Pt;
  c2: Pt;
  p1: Pt;
}

interface Cam {
  scale: number;
  x: number;
  y: number;
}

type NodeKind = "root" | "step" | "outcome" | "risk";

interface TreeNode {
  id: string;
  kind: NodeKind;
  routeIndex: number;
  routeId: RouteId | null;
  stepIndex: number;
  riskIndex: number;
  attachStep: number;
  x: number;
  y: number;
  r: number;
  bloomStart: number;
  bloomDur: number;
}

interface TwigCurve {
  pts: number[];
  n: number;
  t: number;
  delay: number;
  dur: number;
  bucket: string;
}

interface TwigBucket {
  key: string;
  routeIndex: number;
  width: number;
  alpha: number;
  curves: TwigCurve[];
  path: Path2D | null;
}

interface RiskGeom {
  pts: number[];
  n: number;
  delay: number;
  dur: number;
  riskIndex: number;
  attachStep: number;
  end: Pt;
  outDir: Pt;
  label: string;
}

interface TrunkSeg {
  curve: Cubic;
  pts: number[];
  n: number;
  delay: number;
  dur: number;
  width: number;
}

interface RouteGeom {
  id: RouteId;
  index: number;
  route: AiRoute;
  colors: RouteColors;
  dir: Pt;
  perp: Pt;
  sign: number;
  steps: Pt[];
  leaf: Pt;
  stepNodes: TreeNode[];
  leafNode: TreeNode;
  riskNodes: TreeNode[];
  risks: RiskGeom[];
  segs: TrunkSeg[];
  buckets: TwigBucket[];
  grad: CanvasGradient | null;
  routeStart: number;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  colorIdx: number;
  phase: number;
  speed: number;
  amp: number;
  baseAlpha: number;
}

interface LabelHit {
  x: number;
  y: number;
  w: number;
  h: number;
  routeIndex: number;
}

interface Emphasis {
  routeIndex: number;
  maxStep: number;
  hover: boolean;
  nodeId: string;
}

interface FrameEnv {
  now: number;
  elapsed: number;
  time: number;
  cam: Cam;
  emph: Emphasis | null;
  hoverId: string | null;
  selectedId: string | null;
}

export interface RadarTreeOptions {
  canvas: HTMLCanvasElement;
  report: AiReport;
  /** Prévia compacta (landing): menos micro-ramos e textos secundários. */
  compact?: boolean;
  interactive?: boolean;
  animate?: boolean;
  /** Só inicia a animação de crescimento quando o canvas aparece na tela. */
  waitForVisible?: boolean;
  initialRoute?: RouteId | null;
  onSelect?: (selection: TreeSelection | null) => void;
  onEscape?: () => void;
  onAnnounce?: (message: string) => void;
}

interface RouteColors {
  base: string;
  bright: string;
  deep: string;
  ink: string;
  soft: string;
  rgb: [number, number, number];
}

const TREE_COLORS: Record<RouteId, RouteColors> = {
  best: { base: "#0FA47E", bright: "#2DD0A4", deep: "#075B4A", ink: "#065243", soft: "#DDF3EB", rgb: [15, 164, 126] },
  balanced: { base: "#3B74FF", bright: "#6E99FF", deep: "#1E47BC", ink: "#1B3FA8", soft: "#E1E9FF", rgb: [59, 116, 255] },
  risky: { base: "#F2A007", bright: "#FFC24D", deep: "#8A5300", ink: "#7A4900", soft: "#FCEFD3", rgb: [242, 160, 7] },
  worst: { base: "#EC5A44", bright: "#FF8672", deep: "#A53522", ink: "#99301F", soft: "#FBE1DA", rgb: [236, 90, 68] },
};

const CORE = {
  teal: "#12B8AA",
  bright: "#3CE6D6",
  deep: "#0A6A65",
  ink: "#07544F",
  rgb: [18, 184, 170] as [number, number, number],
};

const PAPER = "#FFFDF8";
const PAPER_HALO = "rgba(252,249,243,0.92)";
const INK = "#122320";
const INK_SOFT = "#4C5C57";

const FONT_DISPLAY = '"Fraunces Variable", Georgia, "Times New Roman", serif';
const FONT_UI = '"Manrope Variable", system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono Variable", ui-monospace, Consolas, monospace';

const DEG = Math.PI / 180;
const INTRO_END = 2950;
const TWIG_WIDTHS: Record<string, number> = { w0: 0.95, w1: 1.45, w2: 2.2 };
const TWIG_ALPHAS: Record<string, number> = { a0: 0.15, a1: 0.27 };

/* ------------------------------------------------------------------ */
/* Helpers geométricos e matemáticos                                   */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Raio sempre válido para CanvasRenderingContext2D.arc/ellipse (nunca negativo/NaN). */
function safeR(value: number): number {
  return Number.isFinite(value) && value > 0.01 ? value : 0.01;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = clamp01(t);
  const v = u - 1;
  return 1 + c3 * v * v * v + c1 * v * v;
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function cubicAt(c: Cubic, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const cc = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * c.p0.x + b * c.c1.x + cc * c.c2.x + d * c.p1.x,
    y: a * c.p0.y + b * c.c1.y + cc * c.c2.y + d * c.p1.y,
  };
}

function cubicTan(c: Cubic, t: number): Pt {
  const u = 1 - t;
  const x = 3 * u * u * (c.c1.x - c.p0.x) + 6 * u * t * (c.c2.x - c.c1.x) + 3 * t * t * (c.p1.x - c.c2.x);
  const y = 3 * u * u * (c.c1.y - c.p0.y) + 6 * u * t * (c.c2.y - c.c1.y) + 3 * t * t * (c.p1.y - c.c2.y);
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

function sampleCubic(c: Cubic, segments: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const p = cubicAt(c, i / segments);
    pts.push(p.x, p.y);
  }
  return pts;
}

interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
}

/** Traça uma curva parcial (0..1) em um Path2D ou contexto. */
function tracePartial(sink: PathSink, pts: number[], n: number, p: number): void {
  if (p <= 0 || n < 2) return;
  const total = n - 1;
  const exact = clamp01(p) * total;
  const full = Math.floor(exact);
  const frac = exact - full;
  sink.moveTo(pts[0], pts[1]);
  for (let i = 1; i <= full && i <= total; i++) sink.lineTo(pts[i * 2], pts[i * 2 + 1]);
  if (full < total && frac > 0.0001) {
    const x = lerp(pts[full * 2], pts[(full + 1) * 2], frac);
    const y = lerp(pts[full * 2 + 1], pts[(full + 1) * 2 + 1], frac);
    sink.lineTo(x, y);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    let line = words[i++];
    while (i < words.length) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
        i++;
      } else break;
    }
    lines.push(line);
  }
  if (i < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.replace(/[\s,.;:]+$/, "")}…`;
  }
  // Palavra única maior que a largura: corta com reticências.
  return lines.map((line) => {
    if (ctx.measureText(line).width <= maxWidth) return line;
    let cut = line;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
    return `${cut.replace(/[\s,.;:]+$/, "")}…`;
  });
}

function groupBy<T, K>(items: T[], keyFn: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  }
  return map;
}

/* ------------------------------------------------------------------ */
/* RadarTree                                                           */
/* ------------------------------------------------------------------ */

export class RadarTree {
  private opts: RadarTreeOptions;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private report: AiReport;
  private compact: boolean;
  private interactive: boolean;

  private dpr = 1;
  private cssW = 0;
  private cssH = 0;

  private routes: RouteGeom[] = [];
  private rootNode!: TreeNode;
  private particles: Particle[] = [];
  private bbox = { minX: -100, maxX: 100, minY: -100, maxY: 100 };
  private fitScale = 1;
  private fitCam: Cam = { scale: 1, x: 0, y: 0 };
  private cam: Cam = { scale: 1, x: 0, y: 0 };
  private camAnim: { from: Cam; to: Cam; start: number; dur: number } | null = null;
  private rootGlow: CanvasGradient | null = null;
  private orbGrad: CanvasGradient | null = null;

  private sel: TreeSelection | null = null;
  private hover: TreeNode | null = null;
  private navNode: TreeNode | null = null;
  private navRouteIndex = 0;
  private labelHits: LabelHit[] = [];

  private introHasStarted = false;
  private introStart = 0;
  private introDone = false;
  private animateIntro = true;
  private waitForVisible = false;
  private reduced = false;

  private raf = 0;
  private dirty = true;
  private destroyed = false;
  private visible = true;

  private pointers = new Map<number, { x: number; y: number }>();
  private drag: { startX: number; startY: number; cam: Cam; id: number; moved: boolean; time: number } | null = null;
  private pinch: { dist: number; cx: number; cy: number; cam: Cam } | null = null;
  private lastTap = { time: 0, x: 0, y: 0 };

  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;
  private mq: MediaQueryList | null = null;
  private cleanups: Array<() => void> = [];

  constructor(opts: RadarTreeOptions) {
    this.opts = opts;
    this.canvas = opts.canvas;
    this.report = opts.report;
    this.compact = opts.compact === true;
    this.interactive = opts.interactive !== false;
    this.waitForVisible = opts.waitForVisible === true;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D não disponível neste navegador.");
    this.ctx = ctx;

    this.mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = this.mq.matches;
    this.animateIntro = opts.animate !== false && !this.reduced;
    this.introDone = this.reduced || !this.animateIntro;

    if (opts.initialRoute) {
      const idx = ROUTE_ORDER.indexOf(opts.initialRoute);
      if (idx >= 0) {
        this.sel = { routeId: opts.initialRoute, kind: "route" };
        this.navRouteIndex = idx;
      }
    }

    this.bindEvents();
    this.resize();
    this.start();
  }

  /* ---------------------------- ciclo de vida --------------------------- */

  private start(): void {
    if (this.reduced || !this.animateIntro) {
      this.introHasStarted = true;
      this.introDone = true;
      this.introStart = performance.now() - 100000;
    } else if (!this.waitForVisible) {
      this.introHasStarted = true;
      this.introStart = performance.now();
    }
    if (this.reduced) this.draw(performance.now());
    this.raf = requestAnimationFrame(this.tick);
  }

  replay(): void {
    if (this.reduced || !this.animateIntro) return;
    this.introHasStarted = true;
    this.introDone = false;
    this.introStart = performance.now();
    this.dirty = true;
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.io?.disconnect();
    this.mq?.removeEventListener("change", this.onMotionChange);
    for (const off of this.cleanups) off();
    this.cleanups = [];
  }

  private onMotionChange = (event: MediaQueryListEvent): void => {
    this.reduced = event.matches;
    if (this.reduced) {
      this.introHasStarted = true;
      this.introDone = true;
      this.camAnim = null;
      this.dirty = true;
      this.draw(performance.now());
    } else {
      this.dirty = true;
    }
  };

  /* ------------------------------- API pública -------------------------- */

  setSelection(sel: TreeSelection | null): void {
    this.sel = sel;
    const node = this.nodeForSelection(sel);
    if (node) {
      this.navNode = node;
      if (node.kind !== "root") this.navRouteIndex = node.routeIndex;
    } else {
      this.navNode = null;
    }
    this.dirty = true;
  }

  selectRoute(routeId: RouteId): void {
    this.setSelection({ routeId, kind: "route" });
  }

  zoomIn(): void {
    this.animateToCam(this.zoomedCam(1.34), 240);
  }

  zoomOut(): void {
    this.animateToCam(this.zoomedCam(1 / 1.34), 240);
  }

  resetView(animated = true): void {
    this.fitCam = this.computeFitCam();
    if (!animated || this.reduced) {
      this.camAnim = null;
      this.cam = { ...this.fitCam };
      this.dirty = true;
    } else {
      this.animateToCam({ ...this.fitCam }, 460);
    }
  }

  /** Recalcula o tamanho do canvas (ex.: ao voltar do modo lista) e redesenha. */
  refresh(): void {
    if (this.destroyed) return;
    this.resize();
    this.dirty = true;
    if (this.reduced) this.draw(performance.now());
  }

  getZoomRatio(): number {
    return this.fitScale > 0 ? this.cam.scale / this.fitScale : 1;
  }

  /* ------------------------------- eventos ------------------------------ */

  private listen<K extends keyof HTMLElementEventMap>(
    target: EventTarget,
    type: K | string,
    handler: (event: never) => void,
    options?: AddEventListenerOptions | boolean,
  ): void {
    const fn = handler as EventListener;
    target.addEventListener(type, fn, options);
    this.cleanups.push(() => target.removeEventListener(type, fn, options));
  }

  private bindEvents(): void {
    const c = this.canvas;

    this.ro = new ResizeObserver(() => {
      this.resize();
    });
    this.ro.observe(c);

    if (typeof IntersectionObserver !== "undefined") {
      this.io = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          if (entry.isIntersecting) {
            this.visible = true;
            this.dirty = true;
            if (!this.introHasStarted && this.animateIntro && !this.reduced) {
              this.introHasStarted = true;
              this.introStart = performance.now();
            }
          } else {
            this.visible = false;
          }
        },
        { threshold: 0.12 },
      );
      this.io.observe(c);
    }

    this.mq?.addEventListener("change", this.onMotionChange);

    const onVisibility = (): void => {
      if (!document.hidden) this.dirty = true;
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));

    if (this.interactive) {
      this.listen(c, "pointerdown", (e: PointerEvent) => this.onPointerDown(e));
      this.listen(c, "pointermove", (e: PointerEvent) => this.onPointerMove(e));
      this.listen(c, "pointerup", (e: PointerEvent) => this.onPointerUp(e));
      this.listen(c, "pointercancel", (e: PointerEvent) => this.onPointerCancel(e));
      this.listen(c, "pointerleave", () => {
        if (!this.drag) {
          this.hover = null;
          c.style.cursor = "grab";
          this.dirty = true;
        }
      });
      this.listen(c, "wheel", (e: WheelEvent) => this.onWheel(e), { passive: false });
      this.listen(c, "keydown", (e: KeyboardEvent) => this.onKeydown(e));
      this.listen(c, "dblclick", (e: MouseEvent) => {
        e.preventDefault();
        this.resetView(true);
      });
      c.style.cursor = "grab";
    }

    const onFonts = (): void => {
      this.dirty = true;
    };
    document.fonts?.addEventListener?.("loadingdone", onFonts);
    this.cleanups.push(() => document.fonts?.removeEventListener?.("loadingdone", onFonts));
    document.fonts?.ready
      .then(() => {
        if (!this.destroyed) this.dirty = true;
      })
      .catch(() => undefined);
  }

  private canvasPoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* alguns navegadores podem negar; o fluxo continua */
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.camAnim = null;
    if (this.pointers.size === 1) {
      this.pinch = null;
      this.drag = {
        startX: e.clientX,
        startY: e.clientY,
        cam: { ...this.cam },
        id: e.pointerId,
        moved: false,
        time: performance.now(),
      };
      this.canvas.style.cursor = "grabbing";
    } else if (this.pointers.size === 2) {
      this.drag = null;
      const pts = Array.from(this.pointers.values());
      const a = pts[0];
      const b = pts[1];
      const rect = this.canvas.getBoundingClientRect();
      this.pinch = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        cx: (a.x + b.x) / 2 - rect.left,
        cy: (a.y + b.y) / 2 - rect.top,
        cam: { ...this.cam },
      };
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.pointers.has(e.pointerId)) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (this.pinch && this.pointers.size >= 2) {
      const pts = Array.from(this.pointers.values());
      const a = pts[0];
      const b = pts[1];
      const rect = this.canvas.getBoundingClientRect();
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const cx = (a.x + b.x) / 2 - rect.left;
      const cy = (a.y + b.y) / 2 - rect.top;
      const pc = this.pinch;
      const factor = dist / pc.dist;
      const newScale = clamp(pc.cam.scale * factor, this.fitScale * 0.62, this.fitScale * 5.4);
      const worldX = (pc.cx - pc.cam.x) / pc.cam.scale;
      const worldY = (pc.cy - pc.cam.y) / pc.cam.scale;
      this.cam = {
        scale: newScale,
        x: cx - worldX * newScale,
        y: cy - worldY * newScale,
      };
      this.clampCam();
      this.dirty = true;
      return;
    }

    if (this.drag && this.drag.id === e.pointerId) {
      const dx = e.clientX - this.drag.startX;
      const dy = e.clientY - this.drag.startY;
      if (!this.drag.moved && Math.hypot(dx, dy) > 5) {
        this.drag.moved = true;
        if (this.hover) {
          this.hover = null;
        }
      }
      if (this.drag.moved) {
        this.cam = { scale: this.drag.cam.scale, x: this.drag.cam.x + dx, y: this.drag.cam.y + dy };
        this.clampCam();
        this.dirty = true;
      }
      return;
    }

    if (e.pointerType === "mouse") {
      const p = this.canvasPoint(e.clientX, e.clientY);
      const node = this.pickNode(p.x, p.y);
      if (node !== this.hover) {
        this.hover = node;
        this.canvas.style.cursor = node ? "pointer" : "grab";
        this.dirty = true;
      }
    }
  }

  private onPointerUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignorado */
    }

    if (this.pinch) {
      if (this.pointers.size < 2) {
        this.pinch = null;
        this.drag = null;
        this.canvas.style.cursor = "grab";
      }
      return;
    }

    const drag = this.drag;
    if (drag && drag.id === e.pointerId) {
      this.drag = null;
      this.canvas.style.cursor = "auto";
      if (!drag.moved && e.type === "pointerup" && performance.now() - drag.time < 800) {
        this.handleTap(e.clientX, e.clientY, e.pointerType);
        this.canvas.style.cursor = "grab";
      }
    }
  }

  private onPointerCancel(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    this.pinch = null;
    this.drag = null;
    this.canvas.style.cursor = "grab";
  }

  private handleTap(clientX: number, clientY: number, pointerType: string): void {
    const now = performance.now();
    if (pointerType !== "mouse") {
      const isDouble = now - this.lastTap.time < 330 && Math.hypot(clientX - this.lastTap.x, clientY - this.lastTap.y) < 28;
      if (isDouble) {
        this.lastTap.time = 0;
        this.resetView(true);
        return;
      }
      this.lastTap = { time: now, x: clientX, y: clientY };
    }
    const p = this.canvasPoint(clientX, clientY);
    const node = this.pickNode(p.x, p.y);
    if (node) {
      this.activateNode(node);
    } else {
      const label = this.pickLabel(p.x, p.y);
      if (label) {
        const route = this.routes[label.routeIndex];
        if (route) this.emitSelection({ routeId: route.id, kind: "route" });
      }
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
    const raw = e.ctrlKey ? -e.deltaY * 0.01 : -e.deltaY * unit * 0.0016;
    const factor = clamp(Math.exp(raw), 0.78, 1.28);
    this.zoomAt(px, py, factor);
  }

  private onKeydown(e: KeyboardEvent): void {
    const key = e.key;
    if (key === "Escape") {
      e.preventDefault();
      if (this.opts.onEscape) this.opts.onEscape();
      else this.emitSelection(null);
      return;
    }
    if (key === "ArrowRight" || key === "ArrowLeft" || key === "ArrowUp" || key === "ArrowDown") {
      e.preventDefault();
      if (key === "ArrowRight") this.moveNav("out");
      else if (key === "ArrowLeft") this.moveNav("in");
      else if (key === "ArrowUp") this.moveNav("prevRoute");
      else this.moveNav("nextRoute");
      return;
    }
    if (key === "Enter" || key === " ") {
      e.preventDefault();
      this.activateNode(this.navNode ?? this.rootNode, true);
      return;
    }
    if (key === "+" || key === "=") {
      e.preventDefault();
      this.zoomIn();
      return;
    }
    if (key === "-" || key === "_") {
      e.preventDefault();
      this.zoomOut();
      return;
    }
    if (key === "0" || key === "Home") {
      e.preventDefault();
      this.resetView(true);
    }
  }

  /* ------------------------- navegação e seleção ------------------------ */

  private nodeForSelection(sel: TreeSelection | null): TreeNode | null {
    if (!sel) return null;
    const rIdx = ROUTE_ORDER.indexOf(sel.routeId);
    const route = this.routes[rIdx];
    if (!route) return null;
    if (sel.kind === "step") {
      const idx = clamp(Math.round(sel.stepIndex ?? 0), 0, 2);
      return route.stepNodes[idx] ?? route.leafNode;
    }
    if (sel.kind === "risk") {
      const idx = clamp(Math.round(sel.riskIndex ?? 0), 0, Math.max(0, route.riskNodes.length - 1));
      return route.riskNodes[idx] ?? route.leafNode;
    }
    return route.leafNode;
  }

  private selectionFromNode(node: TreeNode): TreeSelection | null {
    if (node.kind === "root" || !node.routeId) return null;
    if (node.kind === "step") return { routeId: node.routeId, kind: "step", stepIndex: node.stepIndex };
    if (node.kind === "risk") return { routeId: node.routeId, kind: "risk", riskIndex: node.riskIndex };
    return { routeId: node.routeId, kind: "outcome" };
  }

  private emitSelection(sel: TreeSelection | null): void {
    this.setSelection(sel);
    this.opts.onSelect?.(sel);
    this.announceSelection(sel);
  }

  private activateNode(node: TreeNode, viaKeyboard = false): void {
    if (node.kind === "root") {
      this.emitSelection(null);
      return;
    }
    const sel = this.selectionFromNode(node);
    if (!sel) return;
    if (viaKeyboard) {
      this.navNode = node;
      this.navRouteIndex = node.routeIndex;
    }
    this.emitSelection(sel);
  }

  private announceSelection(sel: TreeSelection | null): void {
    if (!this.opts.onAnnounce) return;
    if (!sel) {
      this.opts.onAnnounce(`Objetivo: ${this.report.goal.centerLabel}.`);
      return;
    }
    this.opts.onAnnounce(this.describeNode(this.nodeForSelection(sel), false));
  }

  private describeNode(node: TreeNode | null, withHint: boolean): string {
    if (!node || node.kind === "root") return `Objetivo: ${this.report.goal.centerLabel}.`;
    const route = this.routes[node.routeIndex];
    if (!route) return "";
    const label = ROUTE_LABEL[route.id];
    const hint = withHint ? ". Enter para abrir os detalhes." : ".";
    if (node.kind === "step") {
      const step = route.route.steps[node.stepIndex];
      return `${label}, etapa ${node.stepIndex + 1} de 3: ${step?.title ?? ""}${hint}`;
    }
    if (node.kind === "risk") {
      const risk = route.route.risks[node.riskIndex] ?? "risco";
      return `${label}, risco: ${risk}${hint}`;
    }
    return `${label}, resultado: ${route.route.outcome}${hint}`;
  }

  private moveNav(dir: "in" | "out" | "prevRoute" | "nextRoute"): void {
    const cur = this.navNode ?? this.rootNode;
    let next: TreeNode = cur;
    if (dir === "prevRoute" || dir === "nextRoute") {
      const currentRoute = cur.kind === "root" ? this.navRouteIndex : cur.routeIndex;
      const delta = dir === "nextRoute" ? 1 : -1;
      const nr = (currentRoute + delta + 4) % 4;
      this.navRouteIndex = nr;
      if (cur.kind === "root") next = this.rootNode;
      else {
        const target = this.routes[nr];
        if (!target) next = cur;
        else if (cur.kind === "step") next = target.stepNodes[cur.stepIndex];
        else if (cur.kind === "risk") next = target.riskNodes[Math.min(cur.riskIndex, target.riskNodes.length - 1)] ?? target.leafNode;
        else next = target.leafNode;
      }
    } else if (dir === "out") {
      const route = this.routes[cur.kind === "root" ? this.navRouteIndex : cur.routeIndex];
      if (!route) return;
      if (cur.kind === "root") next = route.stepNodes[0];
      else if (cur.kind === "step") next = cur.stepIndex < 2 ? route.stepNodes[cur.stepIndex + 1] : route.leafNode;
      else if (cur.kind === "risk") next = route.leafNode;
    } else {
      if (cur.kind !== "root") {
        const route = this.routes[cur.routeIndex];
        if (route) {
          if (cur.kind === "step") next = cur.stepIndex > 0 ? route.stepNodes[cur.stepIndex - 1] : this.rootNode;
          else if (cur.kind === "risk") next = route.stepNodes[clamp(cur.attachStep, 0, 2)];
          else next = route.stepNodes[2];
        }
      }
    }
    if (!next) next = cur;
    this.navNode = next;
    if (next.kind !== "root") this.navRouteIndex = next.routeIndex;
    this.ensureVisible(next);
    this.dirty = true;
    this.opts.onAnnounce?.(this.describeNode(next, true));
  }

  private ensureVisible(node: TreeNode): void {
    const sx = this.cam.x + node.x * this.cam.scale;
    const sy = this.cam.y + node.y * this.cam.scale;
    const mx = 56;
    const my = 70;
    let dx = 0;
    let dy = 0;
    if (sx < mx) dx = mx - sx;
    else if (sx > this.cssW - mx) dx = this.cssW - mx - sx;
    if (sy < my) dy = my - sy;
    else if (sy > this.cssH - my) dy = this.cssH - my - sy;
    if (dx !== 0 || dy !== 0) {
      const target = { scale: this.cam.scale, x: this.cam.x + dx, y: this.cam.y + dy };
      this.clampCamTo(target);
      if (this.reduced) {
        this.cam = target;
      } else {
        this.animateToCam(target, 220);
      }
    }
  }

  /* ------------------------------- câmera ------------------------------- */

  private animateToCam(to: Cam, dur: number): void {
    if (this.reduced || dur <= 0) {
      this.camAnim = null;
      this.cam = { ...to };
      this.dirty = true;
      return;
    }
    this.camAnim = { from: { ...this.cam }, to: { ...to }, start: performance.now(), dur };
    this.dirty = true;
  }

  private zoomedCam(factor: number): Cam {
    const cx = this.cssW / 2;
    const cy = this.cssH / 2;
    const newScale = clamp(this.cam.scale * factor, this.fitScale * 0.62, this.fitScale * 5.4);
    const worldX = (cx - this.cam.x) / this.cam.scale;
    const worldY = (cy - this.cam.y) / this.cam.scale;
    const target: Cam = { scale: newScale, x: cx - worldX * newScale, y: cy - worldY * newScale };
    this.clampCamTo(target);
    return target;
  }

  private zoomAt(px: number, py: number, factor: number): void {
    this.camAnim = null;
    const newScale = clamp(this.cam.scale * factor, this.fitScale * 0.62, this.fitScale * 5.4);
    const worldX = (px - this.cam.x) / this.cam.scale;
    const worldY = (py - this.cam.y) / this.cam.scale;
    this.cam = { scale: newScale, x: px - worldX * newScale, y: py - worldY * newScale };
    this.clampCam();
    this.dirty = true;
  }

  private clampCam(): void {
    this.clampCamTo(this.cam);
  }

  private clampCamTo(cam: Cam): void {
    const W = this.cssW;
    const H = this.cssH;
    const minSX = cam.x + this.bbox.minX * cam.scale;
    const maxSX = cam.x + this.bbox.maxX * cam.scale;
    if (maxSX < W * 0.18) cam.x += W * 0.18 - maxSX;
    if (minSX > W * 0.82) cam.x -= minSX - W * 0.82;
    const minSY = cam.y + this.bbox.minY * cam.scale;
    const maxSY = cam.y + this.bbox.maxY * cam.scale;
    if (maxSY < H * 0.18) cam.y += H * 0.18 - maxSY;
    if (minSY > H * 0.82) cam.y -= minSY - H * 0.82;
  }

  private computeFitCam(): Cam {
    const W = this.cssW;
    const H = this.cssH;
    const bw = Math.max(1, this.bbox.maxX - this.bbox.minX);
    const bh = Math.max(1, this.bbox.maxY - this.bbox.minY);
    const narrow = W < 560;
    const padX = this.compact ? 12 : narrow ? 10 : 18;
    const padY = this.compact ? 8 : narrow ? 8 : 12;
    // Espaço em px para os rótulos acima/abaixo das folhas (qualidade + nota + resultado).
    const labelAllowance = this.compact ? 56 : narrow ? 56 : W >= 620 ? 86 : 54;
    const availW = Math.max(40, W - padX * 2);
    const availH = Math.max(40, H - padY * 2 - labelAllowance * 2);
    const scale = Math.max(0.05, Math.min(availW / bw, availH / bh));
    const cx = (this.bbox.minX + this.bbox.maxX) / 2;
    const cy = (this.bbox.minY + this.bbox.maxY) / 2;
    return { scale, x: W / 2 - cx * scale, y: H / 2 - cy * scale };
  }

  /* ------------------------- layout e geometria ------------------------- */

  private resize(): void {
    if (this.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 4 || h < 4) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === this.cssW && h === this.cssH && dpr === this.dpr) return;
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.camAnim = null;
    this.buildGeometry();
    this.cam = { ...this.fitCam };
    this.dirty = true;
    if (this.reduced || !this.animateIntro) this.draw(performance.now());
  }

  private maskRoute(id: RouteId): AiRoute {
    return this.report.routes.find((r) => r.id === id) ?? this.report.routes[0];
  }

  private buildGeometry(): void {
    const W = this.cssW;
    const H = this.cssH;
    if (W < 4 || H < 4) return;
    const ctx = this.ctx;
    const aspect = W / H;
    const wideT = clamp((aspect - 0.72) / (1.42 - 0.72), 0, 1);
    const outer = lerp(128, 149, wideT) * DEG;
    const inner = lerp(52, 31, wideT) * DEG;
    const angles = [-outer, -inner, inner, outer];

    this.routes = [];
    this.labelHits = [];
    this.nodesCache = [];

    const rootR = 62;
    this.rootNode = {
      id: "root",
      kind: "root",
      routeIndex: -1,
      routeId: null,
      stepIndex: -1,
      riskIndex: -1,
      attachStep: -1,
      x: 0,
      y: 0,
      r: rootR,
      bloomStart: 60,
      bloomDur: 560,
    };

    let minX = -rootR;
    let maxX = rootR;
    let minY = -rootR;
    let maxY = rootR;

    ROUTE_ORDER.forEach((id, r) => {
      const routeData = this.maskRoute(id);
      const colors = TREE_COLORS[id];
      const ang = angles[r];
      const dir: Pt = { x: Math.cos(ang), y: Math.sin(ang) };
      const perp: Pt = { x: -dir.y, y: dir.x };
      // Rotas de cima abrem o ziguezague para fora do eixo central (evita que a placa do objetivo cubra a 1ª etapa).
      const sign = r === 0 || r === 3 ? -1 : 1;
      const dists = [252, 452, 652];
      const lats = [56, -46, 42];
      const routeStart = 160 + r * 80;

      const stepPts: Pt[] = [];
      const stepNodes: TreeNode[] = [];
      for (let k = 0; k < 3; k++) {
        const p: Pt = {
          x: dir.x * dists[k] + perp.x * lats[k] * sign,
          y: dir.y * dists[k] + perp.y * lats[k] * sign,
        };
        stepPts.push(p);
        const segEnd = k === 0 ? 400 : k === 1 ? 670 : 980;
        stepNodes.push({
          id: `r${r}_s${k}`,
          kind: "step",
          routeIndex: r,
          routeId: id,
          stepIndex: k,
          riskIndex: -1,
          attachStep: -1,
          x: p.x,
          y: p.y,
          r: 20,
          bloomStart: routeStart + segEnd - 70,
          bloomDur: 430,
        });
      }
      const leafPt: Pt = { x: dir.x * 842 - perp.x * 22 * sign, y: dir.y * 842 - perp.y * 22 * sign };
      const leafNode: TreeNode = {
        id: `r${r}_leaf`,
        kind: "outcome",
        routeIndex: r,
        routeId: id,
        stepIndex: -1,
        riskIndex: -1,
        attachStep: -1,
        x: leafPt.x,
        y: leafPt.y,
        r: 31,
        bloomStart: routeStart + 1330 - 70,
        bloomDur: 480,
      };

      // Tronco em 4 segmentos orgânicos: raiz -> etapa 1 -> 2 -> 3 -> resultado.
      const chain: Pt[] = [{ x: dir.x * 58, y: dir.y * 58 }, ...stepPts, leafPt];
      const bends = [20, -16, 14, -9];
      const segDelay = [0, 310, 620, 930];
      const segDur = [400, 360, 360, 400];
      const segWidth = [8.4, 7.0, 5.8, 4.8];
      const segs: TrunkSeg[] = [];
      for (let s = 0; s < 4; s++) {
        const p0 = chain[s];
        const p1 = chain[s + 1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const bend = bends[s] * sign;
        const curve: Cubic = {
          p0,
          c1: { x: p0.x + dx * 0.4 + perp.x * bend, y: p0.y + dy * 0.4 + perp.y * bend },
          c2: { x: p0.x + dx * 0.74 - perp.x * bend * 0.5, y: p0.y + dy * 0.74 - perp.y * bend * 0.5 },
          p1,
        };
        segs.push({
          curve,
          pts: sampleCubic(curve, 18),
          n: 19,
          delay: routeStart + segDelay[s],
          dur: segDur[s],
          width: segWidth[s],
        });
      }

      // Desvios de risco ligados às etapas.
      const riskTexts = (routeData.risks ?? []).slice(0, 3);
      const attachOrder = [1, 2, 0];
      const risks: RiskGeom[] = [];
      const riskNodes: TreeNode[] = [];
      riskTexts.forEach((txt, i) => {
        const attachStep = attachOrder[i % 3];
        const base = stepPts[attachStep];
        const sideY = dir.y < 0 ? -1 : 1;
        let ox = dir.x * 0.9 + perp.x * 0.28;
        let oy = dir.y * 0.9 + sideY * 0.52;
        const olen = Math.hypot(ox, oy) || 1;
        ox /= olen;
        oy /= olen;
        const len = 146 + (i === 1 ? 14 : 0) - (r % 2) * 8;
        const end: Pt = { x: base.x + ox * len, y: base.y + oy * len };
        const c1: Pt = { x: base.x + dir.x * len * 0.5 + ox * len * 0.05, y: base.y + dir.y * len * 0.5 + sideY * len * 0.12 };
        const c2: Pt = { x: end.x - ox * len * 0.35 - dir.x * 14, y: end.y - oy * len * 0.35 };
        const attachSegEnd = attachStep === 0 ? 400 : attachStep === 1 ? 670 : 980;
        const delay = routeStart + attachSegEnd - 20 + i * 40;
        const dur = 380;
        const curve: Cubic = { p0: base, c1, c2, p1: end };
        risks.push({
          pts: sampleCubic(curve, 14),
          n: 15,
          delay,
          dur,
          riskIndex: i,
          attachStep,
          end,
          outDir: { x: ox, y: oy },
          label: txt,
        });
        const node: TreeNode = {
          id: `r${r}_risk${i}`,
          kind: "risk",
          routeIndex: r,
          routeId: id,
          stepIndex: -1,
          riskIndex: i,
          attachStep,
          x: end.x,
          y: end.y,
          r: 11,
          bloomStart: delay + dur - 50,
          bloomDur: 360,
        };
        riskNodes.push(node);
      });

      // Extensão da bbox com os nós.
      const ext = (p: Pt, radius: number): void => {
        minX = Math.min(minX, p.x - radius);
        maxX = Math.max(maxX, p.x + radius);
        minY = Math.min(minY, p.y - radius);
        maxY = Math.max(maxY, p.y + radius);
      };
      stepPts.forEach((p) => ext(p, 22));
      ext(leafPt, 34);

      // Micro-ramos decorativos (sampler do tronco completo).
      const sampler = makeTrunkSampler(segs.map((s) => s.curve));

      const grad = ctx.createLinearGradient(0, 0, leafPt.x, leafPt.y);
      grad.addColorStop(0, "#103F3C");
      grad.addColorStop(0.3, colors.deep);
      grad.addColorStop(0.68, colors.base);
      grad.addColorStop(1, colors.bright);

      const routeGeom: RouteGeom = {
        id,
        index: r,
        route: routeData,
        colors,
        dir,
        perp,
        sign,
        steps: stepPts,
        leaf: leafPt,
        stepNodes,
        leafNode,
        riskNodes,
        risks,
        segs,
        buckets: [],
        grad,
        routeStart,
      };
      routeGeom.buckets = this.buildTwigs(routeGeom, sampler);
      this.routes.push(routeGeom);
      this.nodesCache.push(...stepNodes, leafNode, ...riskNodes);
    });

    // Bounding box dos riscos também entra no cálculo final.
    for (const route of this.routes) {
      for (const node of route.riskNodes) {
        minX = Math.min(minX, node.x - 14);
        maxX = Math.max(maxX, node.x + 14);
        minY = Math.min(minY, node.y - 14);
        maxY = Math.max(maxY, node.y + 14);
      }
    }
    this.bbox = { minX, maxX, minY, maxY };
    this.fitCam = this.computeFitCam();
    this.fitScale = this.fitCam.scale;

    // Gradientes do núcleo.
    this.rootGlow = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
    this.rootGlow.addColorStop(0, rgba(CORE.rgb, 0.24));
    this.rootGlow.addColorStop(0.38, rgba(CORE.rgb, 0.1));
    this.rootGlow.addColorStop(0.72, rgba(CORE.rgb, 0.03));
    this.rootGlow.addColorStop(1, rgba(CORE.rgb, 0));

    this.orbGrad = ctx.createRadialGradient(-rootR * 0.34, -rootR * 0.4, rootR * 0.08, rootR * 0.12, rootR * 0.16, rootR * 1.08);
    this.orbGrad.addColorStop(0, "#F1FFFC");
    this.orbGrad.addColorStop(0.3, "#9AF4EA");
    this.orbGrad.addColorStop(0.62, "#22CBBC");
    this.orbGrad.addColorStop(0.88, "#0E918A");
    this.orbGrad.addColorStop(1, "#0A6E69");

    this.buildParticles();
    this.buildBatches();
  }

  private nodesCache: TreeNode[] = [];

  private buildTwigs(route: RouteGeom, sampler: (d: number) => { p: Pt; tan: Pt }): TwigBucket[] {
    const W = this.cssW;
    const rng = mulberry32(1337 + route.index * 977);
    const density = this.compact ? 0.36 : W >= 900 ? 1 : W >= 600 ? 0.8 : W >= 420 ? 0.58 : 0.46;
    const nTwigs = Math.round(this.compact ? 74 : 150 * density);
    const nBoughs = this.compact ? 3 : W < 520 ? 4 : 7;
    const curves: TwigCurve[] = [];

    const pickWeight = (biasThick: boolean): { w: string; a: string } => {
      const rw = rng();
      const w = biasThick ? (rw < 0.55 ? "w2" : "w1") : rw < 0.5 ? "w0" : rw < 0.82 ? "w1" : "w2";
      const a = rng() < 0.56 ? "a0" : "a1";
      return { w, a };
    };

    const pushCurve = (
      start: Pt,
      ang: number,
      len: number,
      t: number,
      delayBase: number,
      bucket: string,
      bendSign: number,
    ): { end: Pt; ang: number } => {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const nx = -dy * bendSign;
      const ny = dx * bendSign;
      const end: Pt = { x: start.x + dx * len, y: start.y + dy * len };
      const curve: Cubic = {
        p0: start,
        c1: { x: start.x + dx * len * 0.36 + nx * len * 0.14, y: start.y + dy * len * 0.36 + ny * len * 0.14 },
        c2: { x: start.x + dx * len * 0.74 - nx * len * 0.06, y: start.y + dy * len * 0.74 - ny * len * 0.06 },
        p1: end,
      };
      curves.push({
        pts: sampleCubic(curve, 7),
        n: 8,
        t,
        delay: delayBase + rng() * 150,
        dur: 260 + rng() * 190,
        bucket,
      });
      return { end, ang };
    };

    // Galhos finos ao longo do tronco.
    for (let i = 0; i < nTwigs; i++) {
      const t = 0.13 + rng() * 0.86;
      const base = sampler(t);
      const side = rng() < 0.5 ? -1 : 1;
      const tanAng = Math.atan2(base.tan.y, base.tan.x);
      const ang = tanAng + side * (0.48 + rng() * 0.78);
      const len = (22 + rng() * 60) * (1 - 0.28 * t);
      const delayBase = route.routeStart + t * 1300;
      const bw = pickWeight(false);
      const childAngleOffset = ang;
      const { end } = pushCurve(base.p, ang, len, t, delayBase, `${route.index}:${bw.w}:${bw.a}`, side);

      const nChildren = rng() < 0.64 ? (rng() < 0.36 ? 2 : 1) : 0;
      for (let c = 0; c < nChildren; c++) {
        const cAng = childAngleOffset + (rng() < 0.5 ? -1 : 1) * (0.3 + rng() * 0.45);
        const cLen = len * (0.46 + rng() * 0.24);
        const cw = pickWeight(false);
        const childStart = rng() < 0.35 ? cubicAt({ p0: base.p, c1: base.p, c2: end, p1: end }, 0.62 + rng() * 0.3) : end;
        const { end: cEnd } = pushCurve(childStart, cAng, cLen, t, delayBase + 40, `${route.index}:${cw.w}:${cw.a}`, -side);
        if (rng() < 0.34) {
          const gAng = cAng + (rng() < 0.5 ? -1 : 1) * (0.32 + rng() * 0.4);
          const gLen = cLen * (0.5 + rng() * 0.2);
          const gw = pickWeight(false);
          pushCurve(cEnd, gAng, gLen, t, delayBase + 70, `${route.index}:${gw.w}:${gw.a}`, side);
        }
      }
    }

    // Galhos estruturais maiores (dão volume à copa).
    for (let i = 0; i < nBoughs; i++) {
      const t = 0.2 + rng() * 0.62;
      const base = sampler(t);
      const side = i % 2 === 0 ? 1 : -1;
      const tanAng = Math.atan2(base.tan.y, base.tan.x);
      const ang = tanAng + side * (0.56 + rng() * 0.45);
      const len = 124 + rng() * 92;
      const delayBase = route.routeStart + t * 1300;
      const bw = pickWeight(true);
      const { end } = pushCurve(base.p, ang, len, t, delayBase, `${route.index}:${bw.w}:${bw.a}`, side);
      const nChildren = 2 + (rng() < 0.5 ? 1 : 0);
      for (let c = 0; c < nChildren; c++) {
        const along = cubicAt(
          { p0: base.p, c1: { x: lerp(base.p.x, end.x, 0.4), y: lerp(base.p.y, end.y, 0.4) }, c2: end, p1: end },
          0.45 + rng() * 0.5,
        );
        const cAng = ang + (rng() < 0.5 ? -1 : 1) * (0.26 + rng() * 0.42);
        const cLen = (46 + rng() * 58) * (0.6 + 0.4 * (1 - t));
        const cw = pickWeight(false);
        const { end: cEnd } = pushCurve(along, cAng, cLen, t, delayBase + 50, `${route.index}:${cw.w}:${cw.a}`, -side);
        if (rng() < 0.42) {
          const gAng = cAng + (rng() < 0.5 ? -1 : 1) * (0.3 + rng() * 0.4);
          const gw = pickWeight(false);
          pushCurve(cEnd, gAng, cLen * (0.5 + rng() * 0.2), t, delayBase + 80, `${route.index}:${gw.w}:${gw.a}`, side);
        }
      }
    }

    const grouped = groupBy(curves, (c) => c.bucket);
    const buckets: TwigBucket[] = [];
    grouped.forEach((list, key) => {
      const [, wKey, aKey] = key.split(":");
      buckets.push({
        key,
        routeIndex: route.index,
        width: TWIG_WIDTHS[wKey] ?? 1,
        alpha: TWIG_ALPHAS[aKey] ?? 0.2,
        curves: list,
        path: null,
      });
    });
    return buckets;
  }

  private buildBatches(): void {
    for (const route of this.routes) {
      for (const bucket of route.buckets) {
        const path = new Path2D();
        for (const curve of bucket.curves) tracePartial(path, curve.pts, curve.n, 1);
        bucket.path = path;
      }
    }
  }

  private buildParticles(): void {
    const rng = mulberry32(90210 + this.report.routes.length);
    const count = this.compact ? 26 : this.cssW < 520 ? 24 : 52;
    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 170 + rng() * 700;
      particles.push({
        x: Math.cos(ang) * rad * 0.95,
        y: Math.sin(ang) * rad * 0.72,
        r: 2.2 + rng() * 2.6,
        colorIdx: Math.floor(rng() * 4),
        phase: rng() * Math.PI * 2,
        speed: 0.25 + rng() * 0.45,
        amp: 0.5 + rng() * 0.9,
        baseAlpha: 0.35 + rng() * 0.4,
      });
    }
    this.particles = particles;
  }

  /* --------------------------- loop de renderização --------------------- */

  private tick = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.visible || document.hidden) return;

    if (this.camAnim) {
      const a = this.camAnim;
      const p = clamp01((now - a.start) / a.dur);
      const e = easeInOutCubic(p);
      this.cam = {
        scale: lerp(a.from.scale, a.to.scale, e),
        x: lerp(a.from.x, a.to.x, e),
        y: lerp(a.from.y, a.to.y, e),
      };
      if (p >= 1) this.camAnim = null;
      this.dirty = true;
    }

    if (!this.introDone && this.introHasStarted && this.animateIntro && now - this.introStart >= INTRO_END) {
      this.introDone = true;
      this.dirty = true;
    }

    const continuous = !this.reduced;
    if (!continuous && !this.dirty) return;
    if (!this.cssW || !this.cssH) return;

    this.draw(now);
    this.dirty = false;
  };

  private rawProg(delay: number, dur: number, env: FrameEnv): number {
    if (this.introDone || !this.animateIntro || this.reduced) return 1;
    return clamp01((env.elapsed - delay) / dur);
  }

  private prog(delay: number, dur: number, env: FrameEnv): number {
    return easeOutCubic(this.rawProg(delay, dur, env));
  }

  private getEmphasis(): Emphasis | null {
    if (this.hover && this.hover.kind !== "root") {
      const n = this.hover;
      const maxStep = n.kind === "step" ? n.stepIndex : n.kind === "risk" ? n.attachStep : 3;
      return { routeIndex: n.routeIndex, maxStep, hover: true, nodeId: n.id };
    }
    if (this.sel) {
      const rIdx = ROUTE_ORDER.indexOf(this.sel.routeId);
      const node = this.nodeForSelection(this.sel);
      if (rIdx >= 0 && node) {
        const maxStep = node.kind === "step" ? node.stepIndex : node.kind === "risk" ? node.attachStep : 3;
        return { routeIndex: rIdx, maxStep, hover: false, nodeId: node.id };
      }
    }
    return null;
  }

  private routeAlpha(rIdx: number, emph: Emphasis | null): number {
    if (!emph) return 1;
    if (rIdx === emph.routeIndex) return 1;
    return emph.hover ? 0.36 : 0.84;
  }

  private segAlpha(rIdx: number, segIdx: number, emph: Emphasis | null): number {
    const base = this.routeAlpha(rIdx, emph);
    if (emph && rIdx === emph.routeIndex && segIdx > emph.maxStep) {
      return base * (emph.hover ? 0.4 : 0.46);
    }
    return base;
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const W = this.cssW;
    const H = this.cssH;
    if (!this.rootNode || this.routes.length === 0) return;
    const elapsed = this.introHasStarted ? now - this.introStart : 0;
    if (this.animateIntro && !this.reduced && !this.introHasStarted) return;

    const selNode = this.nodeForSelection(this.sel);
    const env: FrameEnv = {
      now,
      elapsed,
      time: this.reduced ? 0 : now / 1000,
      cam: this.cam,
      emph: this.getEmphasis(),
      hoverId: this.hover?.id ?? null,
      selectedId: selNode?.id ?? null,
    };
    this.labelHits = [];

    // 1. Fundo: lavagens de cor muito suaves (espaço de tela).
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    this.drawWashes(ctx, env);

    // 2. Mundo.
    ctx.setTransform(dpr * env.cam.scale, 0, 0, dpr * env.cam.scale, dpr * env.cam.x, dpr * env.cam.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    this.drawTwigs(ctx, env);
    this.drawRiskCurves(ctx, env);
    this.drawTrunks(ctx, env);
    this.drawRoot(ctx, env);
    this.drawParticles(ctx, env);
    this.drawRiskNodes(ctx, env);
    this.drawMainNodes(ctx, env);

    // 3. Textos e anéis em espaço de tela (nítidos em qualquer zoom/DPR).
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawRings(ctx, env);
    this.drawLabels(ctx, env);
  }

  private drawWashes(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const W = this.cssW;
    const H = this.cssH;
    const cam = env.cam;
    const fade = this.reduced ? 1 : easeOutCubic(clamp01(env.elapsed / 1400));
    const baseR = Math.max(W, H) * 0.62;
    // Núcleo.
    const core = ctx.createRadialGradient(cam.x, cam.y, 10, cam.x, cam.y, baseR * 1.05);
    core.addColorStop(0, `rgba(56, 226, 210, ${0.1 * fade})`);
    core.addColorStop(0.55, `rgba(56, 226, 210, ${0.03 * fade})`);
    core.addColorStop(1, "rgba(56, 226, 210, 0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);
    // Lagoas de cor nas pontas de cada rota.
    for (const route of this.routes) {
      const sx = cam.x + route.leaf.x * cam.scale;
      const sy = cam.y + route.leaf.y * cam.scale;
      const r = Math.min(Math.max(W, H) * 0.46, 430);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, rgba(route.colors.rgb, 0.085 * fade));
      g.addColorStop(1, rgba(route.colors.rgb, 0));
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
  }

  private drawTwigs(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const emph = env.emph;
    for (const route of this.routes) {
      const rAlpha = this.routeAlpha(route.index, emph);
      const focused = emph !== null && emph.routeIndex === route.index;
      const cutoffT = focused ? (emph.maxStep + 1) / 4 + 0.06 : 1.2;
      const lateFactor = emph && emph.hover ? 0.22 : 0.42;

      for (const bucket of route.buckets) {
        const baseAlpha = bucket.alpha * rAlpha;
        ctx.strokeStyle = rgba(route.colors.rgb, baseAlpha);
        ctx.lineWidth = bucket.width;

        if (this.introDone) {
          // Caminho completo em lote; sob ênfase, divide entre antes/depois do corte.
          if (!focused || cutoffT >= 1.02) {
            if (bucket.path) ctx.stroke(bucket.path);
            continue;
          }
          const early = new Path2D();
          const late = new Path2D();
          let hasLate = false;
          for (const curve of bucket.curves) {
            if (curve.t <= cutoffT) tracePartial(early, curve.pts, curve.n, 1);
            else {
              tracePartial(late, curve.pts, curve.n, 1);
              hasLate = true;
            }
          }
          ctx.stroke(early);
          if (hasLate) {
            ctx.globalAlpha = lateFactor;
            ctx.stroke(late);
            ctx.globalAlpha = 1;
          }
          continue;
        }

        // Durante a intro, cresce cada micro-ramo conforme o tempo.
        const path = new Path2D();
        for (const curve of bucket.curves) {
          const p = this.prog(curve.delay, curve.dur, env);
          if (p > 0) tracePartial(path, curve.pts, curve.n, p);
        }
        ctx.stroke(path);
      }
    }
  }

  private drawTrunks(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const emph = env.emph;
    for (const route of this.routes) {
      const focused = emph !== null && emph.routeIndex === route.index;
      route.segs.forEach((seg, segIdx) => {
        const p = this.prog(seg.delay, seg.dur, env);
        if (p <= 0) return;
        const alpha = this.segAlpha(route.index, segIdx, emph);
        if (alpha <= 0.01) return;
        const inPath = focused && segIdx <= emph.maxStep;

        // Brilho de base (dá volume de aquarela ao tronco).
        const glowW = seg.width * (inPath && emph.hover ? 3.6 : 2.6);
        const glowPath = new Path2D();
        tracePartial(glowPath, seg.pts, seg.n, p);
        ctx.lineWidth = glowW;
        ctx.strokeStyle = rgba(route.colors.rgb, (inPath ? 0.17 : 0.11) * alpha);
        ctx.stroke(glowPath);

        if (inPath) {
          // Halo de papel + brilho para o caminho em destaque.
          ctx.lineWidth = seg.width + 7.5;
          ctx.strokeStyle = `rgba(255, 253, 248, ${0.82 * alpha})`;
          ctx.stroke(glowPath);
        }

        ctx.lineWidth = seg.width * (inPath && emph.hover ? 1.1 : 1);
        ctx.strokeStyle = route.grad ?? route.colors.base;
        ctx.globalAlpha = alpha;
        ctx.stroke(glowPath);
        ctx.globalAlpha = 1;

        // Fio de luz central no caminho destacado.
        if (inPath) {
          ctx.lineWidth = Math.max(1.2, seg.width * 0.24);
          ctx.strokeStyle = `rgba(255, 253, 248, ${(emph.hover ? 0.5 : 0.32) * alpha})`;
          ctx.stroke(glowPath);
        }
      });
    }
  }

  private drawRiskCurves(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const emph = env.emph;
    for (const route of this.routes) {
      const rAlpha = this.routeAlpha(route.index, emph);
      for (const risk of route.risks) {
        const p = this.prog(risk.delay, risk.dur, env);
        if (p <= 0) continue;
        const focused =
          emph !== null &&
          emph.routeIndex === route.index &&
          (emph.maxStep > risk.attachStep || (emph.maxStep === risk.attachStep && this.isRiskFocused(route, risk)));
        const path = new Path2D();
        tracePartial(path, risk.pts, risk.n, p);
        let alpha = rAlpha;
        if (emph && emph.routeIndex === route.index && emph.maxStep < risk.attachStep) alpha *= 0.4;
        if (focused) {
          ctx.lineWidth = 7;
          ctx.strokeStyle = `rgba(255, 253, 248, ${0.78 * alpha})`;
          ctx.stroke(path);
        }
        ctx.lineWidth = focused ? 3 : 2.3;
        ctx.strokeStyle = `rgba(224, 80, 58, ${0.82 * alpha})`;
        ctx.stroke(path);
      }
    }
  }

  private isRiskFocused(route: RouteGeom, risk: RiskGeom): boolean {
    const id = this.hover?.kind === "risk" ? this.hover.id : this.sel?.kind === "risk" ? this.nodeForSelection(this.sel)?.id : null;
    return id === `r${route.index}_risk${risk.riskIndex}`;
  }

  private drawRoot(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const root = this.rootNode;
    const p = this.rawProg(root.bloomStart, root.bloomDur, env);
    if (p <= 0) return;
    const bloom = Math.max(0.05, easeOutBack(p));
    const t = env.time;
    const r = Math.max(3, root.r * bloom * (1 + (this.reduced ? 0 : Math.sin(t * 1.05) * 0.028)));
    const fadeIn = this.reduced ? 1 : easeOutCubic(clamp01(p));

    // Brilho externo.
    if (this.rootGlow) {
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = this.rootGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 260, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Anéis de radar.
    if (this.reduced) {
      ctx.strokeStyle = rgba(CORE.rgb, 0.22);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, safeR(r + 24), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.2 + i / 3) % 1;
        const ringR = safeR(r + 10 + ph * 130);
        const a = (1 - ph) * (1 - ph) * 0.34 * fadeIn;
        if (a <= 0.005) continue;
        ctx.strokeStyle = rgba(CORE.rgb, a);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Orbe.
    ctx.save();
    ctx.shadowColor = rgba(CORE.rgb, 0.45);
    ctx.shadowBlur = 34;
    ctx.fillStyle = this.orbGrad ?? CORE.teal;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Aro de porcelana.
    ctx.strokeStyle = "rgba(255,253,248,0.92)";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(r - 1.8), 0, Math.PI * 2);
    ctx.stroke();

    // Reflexo superior.
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(r * 0.74), -2.5, -1.2);
    ctx.stroke();

    // Glifo de radar (traço branco).
    const g = r / root.r;
    ctx.strokeStyle = "rgba(255,253,248,0.92)";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(17 * g), -1.38, 0.38);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,253,248,0.6)";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(29 * g), -1.05, 0.18);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,253,248,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34 * g * Math.cos(-0.5), 34 * g * Math.sin(-0.5));
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(0, 0, safeR(5.2 * g), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const t = env.time;
    const fade = this.reduced ? 1 : easeOutCubic(clamp01((env.elapsed - 900) / 1200));
    if (fade <= 0) return;
    for (const part of this.particles) {
      const route = this.routes[part.colorIdx % this.routes.length];
      if (!route) continue;
      const rAlpha = this.routeAlpha(part.colorIdx % 4, env.emph);
      const x = part.x + Math.sin(t * part.speed + part.phase) * part.amp * 16;
      const y = part.y + Math.cos(t * part.speed * 0.82 + part.phase * 1.31) * part.amp * 12;
      const twinkle = this.reduced ? 0.8 : 0.58 + 0.42 * Math.sin(t * 0.75 + part.phase);
      const a = part.baseAlpha * twinkle * fade * rAlpha;
      if (a <= 0.01) continue;
      ctx.fillStyle = rgba(route.colors.rgb, a * 0.22);
      ctx.beginPath();
      ctx.arc(x, y, safeR(part.r * 2.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(route.colors.rgb, Math.min(1, a * 1.5));
      ctx.beginPath();
      ctx.arc(x, y, safeR(part.r), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawMainNodes(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const emph = env.emph;
    for (const route of this.routes) {
      const rAlpha = this.routeAlpha(route.index, emph);
      const colors = route.colors;

      // Etapas.
      route.stepNodes.forEach((node, k) => {
        const p = this.rawProg(node.bloomStart, node.bloomDur, env);
        if (p <= 0) return;
        const scale = Math.max(0, easeOutBack(p));
        let alpha = rAlpha;
        if (emph && emph.routeIndex === route.index && k > emph.maxStep) alpha *= emph.hover ? 0.46 : 0.6;
        const r = node.r * scale;
        if (r <= 2.4) return;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = rgba(colors.rgb, 0.5);
        ctx.shadowBlur = 14;
        const g = ctx.createRadialGradient(node.x - r * 0.35, node.y - r * 0.4, r * 0.1, node.x, node.y, r * 1.05);
        g.addColorStop(0, colors.bright);
        g.addColorStop(0.55, colors.base);
        g.addColorStop(1, colors.deep);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, safeR(r), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "rgba(255,253,248,0.95)";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, safeR(r - 1.2), 0, Math.PI * 2);
        ctx.stroke();
        // Brilho interno.
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.beginPath();
        ctx.ellipse(node.x - r * 0.28, node.y - r * 0.34, safeR(r * 0.36), safeR(r * 0.2), -0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Folha de resultado.
      const leaf = route.leafNode;
      const lp = this.rawProg(leaf.bloomStart, leaf.bloomDur, env);
      if (lp > 0) {
        const scale = Math.max(0, easeOutBack(lp));
        const r = leaf.r * scale;
        if (r <= 3) return;
        ctx.save();
        ctx.globalAlpha = rAlpha;
        ctx.shadowColor = rgba(colors.rgb, 0.55);
        ctx.shadowBlur = 22;
        const g = ctx.createRadialGradient(leaf.x - r * 0.3, leaf.y - r * 0.35, r * 0.08, leaf.x, leaf.y, r * 1.05);
        g.addColorStop(0, colors.bright);
        g.addColorStop(0.5, colors.base);
        g.addColorStop(1, colors.deep);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(leaf.x, leaf.y, safeR(r), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = rAlpha;
        ctx.strokeStyle = "rgba(255,253,248,0.96)";
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(leaf.x, leaf.y, safeR(r - 1.6), 0, Math.PI * 2);
        ctx.stroke();
        // Aro interno + miolo (símbolo de "resultado/bandeira").
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = "rgba(255,253,248,0.85)";
        ctx.beginPath();
        ctx.arc(leaf.x, leaf.y, safeR(r * 0.56), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.arc(leaf.x, leaf.y, safeR(r * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawRiskNodes(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const emph = env.emph;
    for (const route of this.routes) {
      const rAlpha = this.routeAlpha(route.index, emph);
      for (const node of route.riskNodes) {
        const p = this.rawProg(node.bloomStart, node.bloomDur, env);
        if (p <= 0) continue;
        const scale = Math.max(0, easeOutBack(p));
        let alpha = rAlpha;
        if (emph && emph.routeIndex === route.index && node.attachStep > emph.maxStep) alpha *= emph.hover ? 0.4 : 0.55;
        const r = node.r * scale;
        if (r <= 1.8) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = "rgba(224, 80, 58, 0.5)";
        ctx.shadowBlur = 10;
        const g = ctx.createRadialGradient(node.x - r * 0.3, node.y - r * 0.35, r * 0.1, node.x, node.y, r * 1.05);
        g.addColorStop(0, "#FF9C8A");
        g.addColorStop(0.6, "#E85A42");
        g.addColorStop(1, "#A53522");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, safeR(r), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "rgba(255,253,248,0.95)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, safeR(r - 1), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private toScreen(p: Pt, cam: Cam): { x: number; y: number } {
    return { x: cam.x + p.x * cam.scale, y: cam.y + p.y * cam.scale };
  }

  private drawRings(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const cam = env.cam;
    const t = env.time;
    const pulse = this.reduced ? 0 : Math.sin(t * 3.2) * 1.6;
    const drawRing = (node: TreeNode | null, kind: "selected" | "hover" | "nav"): void => {
      if (!node || node.kind === "root") return;
      const route = this.routes[node.routeIndex];
      if (!route) return;
      const pos = this.toScreen(node, cam);
      const rpx = node.r * cam.scale;
      ctx.save();
      ctx.lineWidth = kind === "selected" ? 2.4 : kind === "hover" ? 2 : 1.6;
      ctx.strokeStyle = kind === "nav" ? rgba(route.colors.rgb, 0.55) : rgba(route.colors.rgb, kind === "selected" ? 0.95 : 0.7);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, safeR(rpx + (kind === "selected" ? 6 + pulse : kind === "hover" ? 5 : 4)), 0, Math.PI * 2);
      ctx.stroke();
      if (kind === "selected") {
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = rgba(route.colors.rgb, 0.28);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, safeR(rpx + 12 + pulse), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    // Anel de navegação por teclado (quando diferente de seleção/hover).
    if (this.navNode && this.navNode.id !== env.selectedId && this.navNode.id !== env.hoverId) {
      drawRing(this.navNode, "nav");
    }
    drawRing(this.nodeForSelection(this.sel), "selected");
    drawRing(this.hover, "hover");
  }

  private bloomAlpha(node: TreeNode, env: FrameEnv): number {
    if (this.reduced || !this.animateIntro) return 1;
    if (this.introDone) return 1;
    return easeOutCubic(clamp01((env.elapsed - (node.bloomStart + node.bloomDur - 30)) / 280));
  }

  private drawLabels(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    if (!env.cam) return;
    const cam = env.cam;
    const W = this.cssW;
    const narrow = W < 560;
    const labelScale = cam.scale / Math.max(0.0001, this.fitScale);
    const stepThreshold = this.compact ? 1.15 : W >= 560 ? 0.86 : 1.55;
    const riskThreshold = W >= 560 ? 1.3 : 2.15;
    const showSteps = labelScale >= stepThreshold;
    const showRisks = labelScale >= riskThreshold;
    const showOutcome = !this.compact && !narrow && W >= 620;
    const emph = env.emph;

    // Passo 1: rótulos das etapas e dos riscos (ficam por baixo dos rótulos das rotas).
    if (showSteps || showRisks) {
      for (const route of this.routes) {
        const rAlpha = this.routeAlpha(route.index, emph);
        if (!showSteps) continue;
        for (const node of route.stepNodes) {
          const p = this.rawProg(node.bloomStart + 100, 300, env);
          if (p <= 0) continue;
          let alpha = easeOutCubic(p) * rAlpha;
          if (emph && emph.routeIndex === route.index && node.stepIndex > emph.maxStep) alpha *= emph.hover ? 0.32 : 0.5;
          if (alpha <= 0.02) continue;
          const step = route.route.steps[node.stepIndex];
          if (!step) continue;
          const pos = this.toScreen(node, cam);
          const rpx = node.r * cam.scale;
          // Rótulos ficam ao lado do nó, nunca entre a etapa 3 e a folha; nas rotas de baixo o lado é espelhado.
          const sideFlip = route.index >= 2 ? -1 : 1;
          const sideFactor = (node.stepIndex === 1 ? -1 : 1) * route.sign * sideFlip;
          const side = route.perp.x * sideFactor;
          const sideY = route.perp.y * sideFactor;
          const ax = pos.x + side * (rpx + 11);
          const ay = pos.y + sideY * (rpx + 11);
          const align: CanvasTextAlign = side > 0.3 ? "left" : side < -0.3 ? "right" : "center";
          const baseline: CanvasTextBaseline = sideY > 0.3 ? "top" : sideY < -0.3 ? "bottom" : "middle";
          const fontSize = narrow ? 11.5 : 12;
          ctx.font = `750 ${fontSize}px ${FONT_UI}`;
          ctx.textAlign = align;
          ctx.textBaseline = baseline;
          const maxW = narrow ? 96 : 124;
          const lines = wrapLines(ctx, step.title, maxW, 2);
          const lineH = fontSize * 1.24;
          // Bloco alinhado a partir da âncora.
          let startY = ay;
          if (baseline === "bottom") startY = ay - (lines.length - 1) * lineH;
          else if (baseline === "top") startY = ay;
          else startY = ay - ((lines.length - 1) * lineH) / 2;
          ctx.lineJoin = "round";
          lines.forEach((line, i) => {
            const ly = startY + i * lineH;
            ctx.lineWidth = 3.6;
            ctx.strokeStyle = `rgba(252,249,243,${0.9 * alpha})`;
            ctx.strokeText(line, ax, ly);
            ctx.fillStyle = rgbaHexMixed(route.colors.ink, 0.94 * alpha);
            ctx.fillText(line, ax, ly);
          });
        }

        if (showRisks) {
          for (const risk of route.risks) {
            const node = route.riskNodes[risk.riskIndex];
            if (!node) continue;
            const p = this.rawProg(node.bloomStart + 60, 300, env);
            if (p <= 0) continue;
            let alpha = easeOutCubic(p) * rAlpha;
            if (emph && emph.routeIndex === route.index && risk.attachStep > emph.maxStep) alpha *= emph.hover ? 0.3 : 0.45;
            if (alpha <= 0.02) continue;
            const pos = this.toScreen(risk.end, cam);
            const rpx = node.r * cam.scale;
            const ax = pos.x + risk.outDir.x * (rpx + 6);
            const ay = pos.y + risk.outDir.y * (rpx + 6);
            const align: CanvasTextAlign = risk.outDir.x > 0.25 ? "left" : risk.outDir.x < -0.25 ? "right" : "center";
            const baseline: CanvasTextBaseline = risk.outDir.y > 0.25 ? "top" : risk.outDir.y < -0.25 ? "bottom" : "middle";
            const fontSize = narrow ? 10.5 : 11;
            ctx.font = `650 ${fontSize}px ${FONT_UI}`;
            ctx.textAlign = align;
            ctx.textBaseline = baseline;
            const lines = wrapLines(ctx, shorten(risk.label, 64), narrow ? 92 : 132, 2);
            const lineH = fontSize * 1.26;
            let startY = ay;
            if (baseline === "bottom") startY = ay - (lines.length - 1) * lineH;
            else if (baseline === "middle") startY = ay - ((lines.length - 1) * lineH) / 2;
            lines.forEach((line, i) => {
              const ly = startY + i * lineH;
              ctx.lineWidth = 3.4;
              ctx.strokeStyle = `rgba(252,249,243,${0.88 * alpha})`;
              ctx.strokeText(line, ax, ly);
              ctx.fillStyle = rgbaHexMixed("#99301F", 0.95 * alpha);
              ctx.fillText(line, ax, ly);
            });
          }
        }
      }
    }

    // Passo 2: rótulos das rotas junto às folhas de resultado.
    for (const route of this.routes) {
      const node = route.leafNode;
      const alpha = this.bloomAlpha(node, env) * this.routeAlpha(route.index, emph);
      if (alpha <= 0.02) continue;
      const pos = this.toScreen(node, cam);
      const rpx = node.r * cam.scale;
      const upper = route.dir.y < 0;
      const qFont = this.compact ? (W < 300 ? 12 : W < 480 ? 13 : 14.5) : narrow ? (W < 340 ? 12.2 : 13.8) : 16.2;
      const qualityText = QUALITY_LABEL[route.route.quality] ?? ROUTE_LABEL[route.id];
      const scoreText = `${Math.round(route.route.score)}/100`;

      ctx.font = `650 ${qFont}px ${FONT_DISPLAY}`;
      const qW = ctx.measureText(qualityText).width;
      ctx.font = `600 11px ${FONT_MONO}`;
      const pillW = ctx.measureText(scoreText).width + 20;
      const pillH = 20;

      let outcomeLines: string[] = [];
      const outcomeMaxW = 176;
      if (showOutcome) {
        ctx.font = `650 11.5px ${FONT_UI}`;
        outcomeLines = wrapLines(ctx, route.route.outcome, outcomeMaxW, 2);
      }
      let outcomeW = 0;
      for (const line of outcomeLines) outcomeW = Math.max(outcomeW, ctx.measureText(line).width);

      const blockW = Math.max(qW, pillW, outcomeW);
      const lineH1 = qFont * 1.08;
      const outcomeH = outcomeLines.length ? 5 + outcomeLines.length * 14.5 : 0;
      const blockH = lineH1 + 6 + pillH + outcomeH;

      const edge = 12;
      const bx = clamp(pos.x, edge + blockW / 2, W - edge - blockW / 2);
      const by = upper ? pos.y - rpx - 9 - blockH : pos.y + rpx + 9;

      // Área clicável do rótulo.
      this.labelHits.push({
        x: bx - blockW / 2 - 6,
        y: by - 4,
        w: blockW + 12,
        h: blockH + 8,
        routeIndex: route.index,
      });

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.font = `650 ${qFont}px ${FONT_DISPLAY}`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = PAPER_HALO;
      ctx.strokeText(qualityText, bx, by);
      ctx.fillStyle = route.colors.ink;
      ctx.fillText(qualityText, bx, by);

      // Pílula de pontuação.
      const pillX = bx - pillW / 2;
      const pillY = by + lineH1 + 6;
      ctx.save();
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = "rgba(255,253,248,0.94)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(route.colors.rgb, 0.4);
      ctx.stroke();
      ctx.restore();
      ctx.font = `650 11px ${FONT_MONO}`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = route.colors.ink;
      ctx.fillText(scoreText, bx, pillY + pillH / 2 + 0.5);

      if (outcomeLines.length) {
        ctx.font = `650 11.5px ${FONT_UI}`;
        ctx.textBaseline = "top";
        let oy = pillY + pillH + 5;
        for (const line of outcomeLines) {
          ctx.lineWidth = 3.6;
          ctx.strokeStyle = PAPER_HALO;
          ctx.strokeText(line, bx, oy);
          ctx.fillStyle = INK_SOFT;
          ctx.fillText(line, bx, oy);
          oy += 14.5;
        }
      }
      ctx.restore();
    }

    // Passo 3: placa do objetivo acima do núcleo.
    this.drawRootPlate(ctx, env);

    // Números das etapas (quando o nó tem tamanho suficiente).
    for (const route of this.routes) {
      const rAlpha = this.routeAlpha(route.index, emph);
      for (const node of route.stepNodes) {
        const p = this.rawProg(node.bloomStart, node.bloomDur, env);
        if (p <= 0) continue;
        const pos = this.toScreen(node, cam);
        const rpx = node.r * cam.scale * easeOutBack(p);
        if (rpx < 9.5) continue;
        let alpha = rAlpha;
        if (emph && emph.routeIndex === route.index && node.stepIndex > emph.maxStep) alpha *= emph.hover ? 0.5 : 0.65;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${clamp(rpx * 1.05, 10, 15)}px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(255,253,248,0.97)";
        ctx.fillText(String(node.stepIndex + 1), pos.x, pos.y + 0.5);
        ctx.restore();
      }
    }
  }

  private drawRootPlate(ctx: CanvasRenderingContext2D, env: FrameEnv): void {
    const cam = env.cam;
    const W = this.cssW;
    const narrow = W < 560;
    const pos = this.toScreen({ x: 0, y: 0 }, cam);
    const orbPx = this.rootNode.r * cam.scale;
    const alpha = this.bloomAlpha({ ...this.rootNode, bloomStart: 160, bloomDur: 480 }, env);
    if (alpha <= 0.02) return;

    const maxW = this.compact ? Math.min(210, W * 0.56) : narrow ? Math.min(168, W * 0.5) : Math.min(246, W * 0.42);
    const titleFont = this.compact ? 13.5 : narrow ? 12.4 : 15.4;
    const eyebrowFont = narrow ? 8.4 : 9.2;
    const padX = narrow ? 12 : 16;
    const padTop = narrow ? 8 : 10;
    const padBottom = narrow ? 8 : 10;

    ctx.save();
    ctx.font = `620 ${titleFont}px ${FONT_DISPLAY}`;
    const text = this.report.goal.centerLabel || this.report.goal.title || "Seu objetivo";
    const lines = wrapLines(ctx, text, maxW - padX * 2, 3);
    const lineH = titleFont * 1.17;
    ctx.font = `750 ${eyebrowFont}px ${FONT_MONO}`;
    const eyebrow = "SEU OBJETIVO";
    const spacingCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    const prevSpacing = spacingCtx.letterSpacing;
    spacingCtx.letterSpacing = "0.14em";
    const eyebrowW = ctx.measureText(eyebrow).width;
    spacingCtx.letterSpacing = prevSpacing ?? "0px";

    let contentW = eyebrowW;
    ctx.font = `620 ${titleFont}px ${FONT_DISPLAY}`;
    for (const line of lines) contentW = Math.max(contentW, ctx.measureText(line).width);
    const boxW = Math.min(maxW, contentW + padX * 2);
    const boxH = padTop + eyebrowFont + 6 + lines.length * lineH + padBottom;
    const bx = clamp(pos.x - boxW / 2, 6, Math.max(6, W - boxW - 6));
    const gap = narrow ? 14 : 20;
    const by = pos.y - orbPx - gap - boxH;

    ctx.globalAlpha = alpha;
    // Sombra suave.
    ctx.save();
    ctx.shadowColor = "rgba(14, 43, 42, 0.16)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, bx, by, boxW, boxH, 16);
    ctx.fillStyle = "rgba(255,253,248,0.95)";
    ctx.fill();
    ctx.restore();
    roundRect(ctx, bx, by, boxW, boxH, 16);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(14, 43, 42, 0.12)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `750 ${eyebrowFont}px ${FONT_MONO}`;
    spacingCtx.letterSpacing = "0.14em";
    ctx.fillStyle = CORE.ink;
    ctx.fillText(eyebrow, pos.x, by + padTop);
    spacingCtx.letterSpacing = "0px";

    ctx.font = `620 ${titleFont}px ${FONT_DISPLAY}`;
    ctx.fillStyle = INK;
    let ty = by + padTop + eyebrowFont + 6;
    for (const line of lines) {
      ctx.fillText(line, pos.x, ty);
      ty += lineH;
    }
    ctx.restore();
  }

  /* ---------------------------- hit testing ----------------------------- */

  private pickNode(px: number, py: number): TreeNode | null {
    const cam = this.cam;
    let best: TreeNode | null = null;
    let bestDist = Infinity;
    const consider = (node: TreeNode, pad: number): void => {
      const sx = cam.x + node.x * cam.scale;
      const sy = cam.y + node.y * cam.scale;
      const rpx = Math.max(11, node.r * cam.scale + pad);
      const d = Math.hypot(px - sx, py - sy);
      if (d <= rpx && d < bestDist) {
        best = node;
        bestDist = d;
      }
    };
    for (const node of this.nodesCache) consider(node, 6);
    if (!best) consider(this.rootNode, 2);
    return best;
  }

  private pickLabel(px: number, py: number): LabelHit | null {
    for (let i = this.labelHits.length - 1; i >= 0; i--) {
      const hit = this.labelHits[i];
      if (px >= hit.x && px <= hit.x + hit.w && py >= hit.y && py <= hit.y + hit.h) return hit;
    }
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Funções auxiliares livres                                           */
/* ------------------------------------------------------------------ */

function makeTrunkSampler(segs: Cubic[]): (d: number) => { p: Pt; tan: Pt } {
  const samples: Array<{ p: Pt; tan: Pt; len: number }> = [];
  let total = 0;
  for (const seg of segs) {
    const N = 40;
    let prev = cubicAt(seg, 0);
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const p = cubicAt(seg, t);
      const tan = cubicTan(seg, t);
      total += Math.hypot(p.x - prev.x, p.y - prev.y);
      samples.push({ p, tan, len: total });
      prev = p;
    }
  }
  return (d: number) => {
    const target = clamp01(d) * total;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].len < target) lo = mid + 1;
      else hi = mid;
    }
    const s = samples[lo];
    return { p: s.p, tan: s.tan };
  };
}

function rgbaHexMixed(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp01(alpha).toFixed(3)})`;
}
