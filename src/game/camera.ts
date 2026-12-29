import type { Flat } from "./art/geometry.ts";

/** Grossissements permis, en pixels d'écran par pixel de dessin : des nombres ronds, pour garder les pixels nets. */
const LEVELS = [0.5, 1, 2, 3, 4, 5, 6, 8];
const TAP_DISTANCE = 10;

/** Où l'on regarde, et les gestes pour s'y déplacer : glisser, pincer, molette, toucher. */
export class Viewpoint {
  x = 0;
  y = 0;
  zoom: number;
  width = 1;
  height = 1;
  readonly #ratio: number;
  readonly #bounds: { left: number; right: number; top: number; bottom: number };
  #goal: { x: number; y: number } | null = null;
  readonly #fingers = new Map<number, { x: number; y: number }>();
  #moved = 0;

  /** `ratio` : pixels d'écran par pixel CSS. */
  constructor(ratio: number, bounds: Viewpoint["bounds"]) {
    this.#ratio = ratio;
    this.#bounds = bounds;
    this.zoom = this.#nearest(ratio);
  }

  get bounds(): { left: number; right: number; top: number; bottom: number } {
    return this.#bounds;
  }

  #nearest(zoom: number): number {
    return LEVELS.reduce((best, level) => (Math.abs(Math.log(level / zoom)) < Math.abs(Math.log(best / zoom)) ? level : best));
  }

  resize(width: number, height: number): void {
    this.width = width * this.#ratio;
    this.height = height * this.#ratio;
    this.#clamp();
  }

  /** Coin haut gauche visible, aligné sur les pixels de l'écran. */
  get corner(): Flat {
    const snap = (value: number) => Math.round(value * this.zoom) / this.zoom;
    return [snap(this.x - this.width / this.zoom / 2), snap(this.y - this.height / this.zoom / 2)];
  }

  /** Point du dessin sous un point de l'écran, en pixels CSS. */
  toWorld(cx: number, cy: number): Flat {
    const [left, top] = this.corner;
    return [left + (cx * this.#ratio) / this.zoom, top + (cy * this.#ratio) / this.zoom];
  }

  /** Va doucement vers un point. `shift` décale le regard, pour ce que l'interface recouvre (pixels CSS). */
  goTo([x, y]: Flat, shift: Flat = [0, 0], now = false): void {
    this.#goal = { x: x + (shift[0] * this.#ratio) / this.zoom, y: y + (shift[1] * this.#ratio) / this.zoom };
    if (!now) return;
    Object.assign(this, this.#goal);
    this.#goal = null;
    this.#clamp();
  }

  step(seconds: number): void {
    if (!this.#goal) return;
    const share = 1 - Math.exp(-seconds * 7);
    this.x += (this.#goal.x - this.x) * share;
    this.y += (this.#goal.y - this.y) * share;
    if (Math.hypot(this.#goal.x - this.x, this.#goal.y - this.y) < 0.5) this.#goal = null;
    this.#clamp();
  }

  zoomBy(direction: 1 | -1, cx = this.width / this.#ratio / 2, cy = this.height / this.#ratio / 2): void {
    const at = LEVELS.indexOf(this.#nearest(this.zoom));
    this.#zoomTo(LEVELS[Math.min(LEVELS.length - 1, Math.max(this.#lowest(), at + direction))]!, cx, cy);
  }

  /** Plus loin que « tout le parc à l'écran », il n'y a rien à voir. */
  #lowest(): number {
    const whole = Math.min(this.width / (this.#bounds.right - this.#bounds.left), this.height / (this.#bounds.bottom - this.#bounds.top));
    const index = LEVELS.findIndex((level) => level > whole);
    return Math.max(0, index - 1);
  }

  #zoomTo(zoom: number, cx: number, cy: number): void {
    const before = this.toWorld(cx, cy);
    this.zoom = zoom;
    const after = this.toWorld(cx, cy);
    this.x += before[0] - after[0];
    this.y += before[1] - after[1];
    this.#goal = null;
    this.#clamp();
  }

  #clamp(): void {
    const { left, right, top, bottom } = this.#bounds;
    this.x = Math.min(right, Math.max(left, this.x));
    this.y = Math.min(bottom, Math.max(top, this.y));
  }

  listen(node: HTMLElement, onTap: (cx: number, cy: number) => void): void {
    const place = (event: PointerEvent | WheelEvent) => {
      const { left, top } = node.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };
    const middle = () => {
      const all = [...this.#fingers.values()];
      const mean = (key: "x" | "y") => all.reduce((sum, finger) => sum + finger[key], 0) / all.length;
      const spread = all.length < 2 ? 0 : Math.hypot(all[0]!.x - all[1]!.x, all[0]!.y - all[1]!.y);
      return { x: mean("x"), y: mean("y"), spread };
    };
    node.addEventListener("pointerdown", (event) => {
      node.setPointerCapture(event.pointerId);
      if (this.#fingers.size === 0) this.#moved = 0;
      this.#fingers.set(event.pointerId, place(event));
      if (this.#fingers.size > 1) this.#moved = Infinity;
    });
    node.addEventListener("pointermove", (event) => {
      if (!this.#fingers.has(event.pointerId)) return;
      const before = middle();
      this.#fingers.set(event.pointerId, place(event));
      const after = middle();
      this.#moved += Math.hypot(after.x - before.x, after.y - before.y);
      if (this.#moved < TAP_DISTANCE) return;
      this.#goal = null;
      this.x -= ((after.x - before.x) * this.#ratio) / this.zoom;
      this.y -= ((after.y - before.y) * this.#ratio) / this.zoom;
      if (before.spread > 0 && after.spread > 0) {
        const zoom = Math.min(LEVELS.at(-1)!, Math.max(LEVELS[this.#lowest()]!, (this.zoom * after.spread) / before.spread));
        this.#zoomTo(zoom, after.x, after.y);
      }
      this.#clamp();
    });
    const lift = (event: PointerEvent) => {
      if (!this.#fingers.has(event.pointerId)) return;
      const at = middle();
      this.#fingers.delete(event.pointerId);
      // Après un pincement, on retombe sur le grossissement net le plus proche.
      if (this.#fingers.size === 1) this.#zoomTo(this.#nearest(this.zoom), at.x, at.y);
      if (event.type === "pointerup" && this.#fingers.size === 0 && this.#moved < TAP_DISTANCE) onTap(at.x, at.y);
    };
    node.addEventListener("pointerup", lift);
    node.addEventListener("pointercancel", lift);
    let wheel = 0;
    node.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        // Un pavé tactile envoie beaucoup de petits crans.
        wheel += event.deltaY;
        if (Math.abs(wheel) < 60) return;
        const { x, y } = place(event);
        this.zoomBy(wheel < 0 ? 1 : -1, x, y);
        wheel = 0;
      },
      { passive: false },
    );
    node.addEventListener("keydown", ({ key }) => {
      const step = 90 / this.zoom;
      if (key === "ArrowLeft") this.x -= step * this.#ratio;
      else if (key === "ArrowRight") this.x += step * this.#ratio;
      else if (key === "ArrowUp") this.y -= step * this.#ratio;
      else if (key === "ArrowDown") this.y += step * this.#ratio;
      else if (key === "+" || key === "=") this.zoomBy(1);
      else if (key === "-") this.zoomBy(-1);
      this.#clamp();
    });
  }
}
