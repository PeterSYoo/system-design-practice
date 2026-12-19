import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const SVG_NS = "http://www.w3.org/2000/svg";

// Only Chromium can use SVG filters in backdrop-filter (the same check as design-library's liquid-glass.js).
const chromium =
  typeof navigator !== "undefined" &&
  Boolean(
    (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands?.some(
      (b) => b.brand === "Chromium",
    ),
  );

/** How much further green and blue bend than red: the spread that splits bent edges into color. */
const DISPERSION = [1, 1.1, 1.2];
/** Rim depth as a share of the capsule's height, and how hard it bends as a share of that depth. */
const BEZEL = 0.3;
const STRENGTH = 0.7;
const EASE_MS = 300;
/** How quickly the glass catches up with the pointer each frame (1 = no lag). */
const FOLLOW = 0.3;

let defs: SVGDefsElement | null = null;
let nextId = 0;

function filterHost() {
  if (!defs) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    defs = document.createElementNS(SVG_NS, "defs");
    svg.append(defs);
    document.body.append(svg);
  }
  return defs;
}

/**
 * Displacement map for a capsule, after design-library's liquid-glass.js. Red = x offset, green = y
 * offset, 128 = none. Inside the rim, each pixel samples the background toward the middle along the
 * edge normal, harder toward the edge: a thick glass rim with a rounded profile. The middle is
 * neutral, so what's under it stays undistorted.
 */
function capsuleMap(w: number, h: number, bezel: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const r = h / 2;
  const half = w / 2 - r; // half the length of the straight part
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - r;
      // Nearest point on the capsule's spine, then the distance in from the edge and the normal
      const sx = Math.max(-half, Math.min(half, px));
      const ox = px - sx;
      const len = Math.hypot(ox, py) || 1;
      const dist = r - len;
      let red = 128;
      let green = 128;
      if (dist >= 0 && dist < bezel) {
        const t = 1 - dist / bezel; // 0 at the inner edge of the rim, 1 at the outer edge
        const m = 1 - Math.sqrt(1 - t * t);
        red = 128 - (ox / len) * m * 127;
        green = 128 - (py / len) * m * 127;
      }
      const i = (y * w + x) * 4;
      img.data[i] = red;
      img.data[i + 1] = green;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** Each lens gets its own filter, so one fading out and the next fading in don't share a strength. */
function lensFilter(w: number, h: number) {
  const id = `sdp-lens-${nextId++}`;
  const filter = document.createElementNS(SVG_NS, "filter");
  filter.setAttribute("id", id);
  filter.setAttribute("filterUnits", "userSpaceOnUse");
  filter.setAttribute("primitiveUnits", "userSpaceOnUse");
  filter.setAttribute("color-interpolation-filters", "sRGB");
  filter.setAttribute("x", "0");
  filter.setAttribute("y", "0");
  filter.setAttribute("width", String(w));
  filter.setAttribute("height", String(h));
  // The backdrop is bent three times, a little more for green and more again for blue, and each
  // copy keeps one channel; added back together, edges bent by the rim split into color.
  const channel = (matrix: string, name: string) => `
    <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" result="${name}d" />
    <feColorMatrix in="${name}d" type="matrix" values="${matrix}" result="${name}" />`;
  filter.innerHTML = `
    <feImage href="${capsuleMap(w, h, h * BEZEL)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map" />
    ${channel("1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "r")}
    ${channel("0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "g")}
    ${channel("0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0", "b")}
    <feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="rg" />
    <feComposite in="rg" in2="b" operator="arithmetic" k2="1" k3="1" />`;
  filterHost().append(filter);
  return { id, filter, displace: [...filter.querySelectorAll("feDisplacementMap")] };
}

/** Presses here don't form the lens: on the drawing canvas it would follow, and bend, every stroke. */
const SKIP = ".excalidraw canvas";

/**
 * A capsule of thick glass that forms wherever you press in the app and follows the pointer while you
 * hold, then melts away when you let go: its rim bends what's under it, splits the bent edges
 * into color. The middle stays clear, and nothing is drawn on top. Mount it once; it sits
 * over everything and lets every click through. The bending is Chromium only; elsewhere only the rim
 * light shows. Styles: .sdp-glass-lens in index.css.
 */
export default function GlassLens() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const lens = ref.current;
    if (!lens) return;

    const w = lens.offsetWidth;
    const h = lens.offsetHeight;
    const filter = chromium && w && h ? lensFilter(w, h) : null;
    if (filter) lens.style.setProperty("--sdp-lens", `url(#${filter.id})`);

    // How far the glass has "formed": 0 at rest, 1 while pressed
    let amount = 0;
    const setAmount = (a: number) => {
      amount = a;
      const strength = h * BEZEL * STRENGTH * amount;
      filter?.displace.forEach((d, i) => d.setAttribute("scale", String(strength * 2 * DISPERSION[i])));
    };
    setAmount(0);

    const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let target = { x: 0, y: 0 };
    let pos = { x: 0, y: 0 };
    let form: { from: number; to: number; start: number } | null = null;

    const place = () => {
      lens.style.setProperty("--sdp-lens-x", `${pos.x}px`);
      lens.style.setProperty("--sdp-lens-y", `${pos.y}px`);
    };
    const tick = (now: number) => {
      const follow = reduced() ? 1 : FOLLOW;
      pos = { x: pos.x + (target.x - pos.x) * follow, y: pos.y + (target.y - pos.y) * follow };
      place();
      let moving = Math.hypot(target.x - pos.x, target.y - pos.y) > 0.2;
      if (form) {
        const t = reduced() ? 1 : Math.min(1, (now - form.start) / EASE_MS);
        setAmount(form.from + (form.to - form.from) * (1 - (1 - t) ** 3));
        if (t >= 1) form = null;
        else moving = true;
      }
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const run = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const formTo = (to: number) => {
      form = { from: amount, to, start: performance.now() };
      run();
    };

    let pressed = false;
    const press = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest(SKIP)) return;
      pressed = true;
      lens.dataset.active = "";
      target = pos = { x: e.clientX, y: e.clientY }; // form right under the pointer, not sliding in
      place();
      formTo(1);
    };
    const move = (e: PointerEvent) => {
      if (!pressed) return;
      target = { x: e.clientX, y: e.clientY };
      run();
    };
    // Letting go, or the window losing focus mid-press, melts the glass away
    const release = () => {
      if (!pressed) return;
      pressed = false;
      delete lens.dataset.active;
      formTo(0);
    };

    // Capture phase, so it sees presses that the page's own handlers stop
    const opts = { capture: true, passive: true };
    window.addEventListener("pointerdown", press, opts);
    window.addEventListener("pointermove", move, opts);
    window.addEventListener("pointerup", release, opts);
    window.addEventListener("pointercancel", release, opts);
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", press, opts);
      window.removeEventListener("pointermove", move, opts);
      window.removeEventListener("pointerup", release, opts);
      window.removeEventListener("pointercancel", release, opts);
      window.removeEventListener("blur", release);
      filter?.filter.remove();
    };
  }, []);

  // In <body> itself, so its backdrop is the whole page as drawn, glass panels included
  return createPortal(
    <span ref={ref} className="sdp-glass-lens" aria-hidden />,
    document.body,
  );
}
