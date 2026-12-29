// Homepage first screen: 25 years of US Treasury curves, one line per quarter, lit by the flame in the logo.
// Decoration only. It never blocks the page, stops when out of sight and stays still under reduced motion.
const canvas = document.getElementById("curves"), mark = document.querySelector(".hero-logo"), hero = document.querySelector(".hero");
const BASE = document.documentElement.dataset.base || "/";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// The header carries the logo only once the large one has scrolled away.
new IntersectionObserver(([e]) => document.body.classList.toggle("past-hero", !e.isIntersecting), { rootMargin: "-60px 0px 0px" }).observe(mark);

const LINES = 58;          // quarters in view at once
const SWEEP = 150;         // seconds to travel from the newest quarters back to the oldest

async function start() {
  const { years, rows } = await (await fetch(BASE + "assets/img/curve-history.json")).json();
  const ctx = canvas.getContext("2d");
  const lx = years.map((y) => Math.log(y)), x01 = lx.map((v) => (v - lx[0]) / (lx.at(-1) - lx[0]));
  let W = 0, H = 0, flame = [0, 0];

  function size() {
    const dpr = Math.min(1.5, devicePixelRatio || 1), box = canvas.getBoundingClientRect(), m = mark.getBoundingClientRect();
    W = box.width; H = box.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flame = [m.left - box.left + m.width * 0.21, m.top - box.top + m.height * 0.25];
  }

  /** Yields for a fractional quarter, so lines glide between dates instead of jumping. */
  function curveAt(q) {
    const i = Math.min(rows.length - 2, Math.max(0, Math.floor(q))), f = q - i;
    return rows[i].map((v, k) => v + (rows[i + 1][k] - v) * f);
  }

  /** Smooth path through the tenors (Catmull-Rom, drawn as Beziers). */
  function trace(pts) {
    ctx.beginPath(); ctx.moveTo(...pts[0]);
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j - 1] || pts[j], b = pts[j], d = pts[j + 1], e = pts[j + 2] || d;
      ctx.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, ...d);
    }
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const lit = Math.min(1, t / 2.4), flicker = still ? 1 : 1 + 0.05 * Math.sin(t * 1.7) + 0.035 * Math.sin(t * 4.3 + 1);
    const travel = still ? 0 : ((1 - Math.cos((t / SWEEP) * Math.PI)) / 2) * (rows.length - 1 - LINES);
    const reach = Math.max(W * 0.62, H * 0.8), light = ctx.createRadialGradient(flame[0], flame[1], 0, flame[0], flame[1], reach);
    [[0, 0.7], [0.35, 0.46], [0.7, 0.2], [1, 0.06]].forEach(([s, a]) => light.addColorStop(s, `rgba(242, 238, 207, ${(a * flicker).toFixed(3)})`));
    ctx.strokeStyle = light; ctx.lineJoin = "round";
    const far = H * 0.7, near = H * 1.3, shift = travel % 1;
    for (let n = LINES; n >= 0; n -= 0.5) {       // two lines a quarter, far to near, so nearer curves cover the ones behind
      const z = (n + shift) / LINES;               // 0 at the front, 1 at the back
      const p = 1 / (1 + 2.6 * z), k = (p - 1 / 3.6) / (1 - 1 / 3.6);
      const y0 = far + (near - far) * k, spread = W * (1.04 + 0.4 * k), left = W / 2 - spread / 2, lift = H * 0.054 * (0.42 + 0.58 * k);
      const c = curveAt(rows.length - 1 - Math.floor(travel) - n - shift);
      const pts = c.map((v, j) => [left + x01[j] * spread, y0 - v * lift]);
      trace(pts); ctx.lineTo(pts.at(-1)[0], y0 + 1); ctx.lineTo(pts[0][0], y0 + 1); ctx.closePath();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "destination-out"; ctx.fill();   // hide what lies behind this curve (never below its own baseline)
      ctx.globalCompositeOperation = "source-over"; trace(pts);
      ctx.globalAlpha = lit * Math.min(1, (1 - z) * 5) * (0.45 + 0.55 * k); ctx.lineWidth = 0.7 + 0.6 * k; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  size();
  if (still) { draw(99); new ResizeObserver(() => { size(); draw(99); }).observe(hero); return; }
  let clock = 0, last = 0, visible = true, raf = 0;
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 32) return;                   // about 30 frames a second is enough for slow drift
    clock += Math.min(0.1, (now - last) / 1000); last = now; draw(clock);
  };
  const run = () => { cancelAnimationFrame(raf); if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  new ResizeObserver(() => { size(); draw(clock); }).observe(hero);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(hero);
  document.addEventListener("visibilitychange", run);
}
start().catch(() => canvas.remove());
