// Wick Research – strategy research pages. No dependencies.
// 1) Strategy cards: any element with data-strategy-cards is filled from /research/strategies/strategies.json.
// 2) P&L chart: an element with data-pnl-chart="<url of data.json>" gets a two-panel chart
//    (cumulative line above, monthly bars below, shared months, one y-axis per panel) with hover values.
//    With data-series="years" it draws the settlement-based reconstruction by year instead.
// 3) Bar charts: an element with data-chart="<kind>" inside an element with data-src="<url of data.json>"
//    gets a bar chart (kinds: exposure, fees, groups, years) with hover values.

const NS = "http://www.w3.org/2000/svg";
const fmtUSD = (v) => (v < 0 ? "−$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-GB");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; };

function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
  }
  kids.flat().forEach((k) => k != null && n.append(k));
  return n;
}
function s(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
}

// ------------------------------------------------------------------ cards
async function renderCards() {
  const hosts = document.querySelectorAll("[data-strategy-cards]");
  if (!hosts.length) return;
  let data;
  try {
    const r = await fetch("/research/strategies/strategies.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch (e) {
    hosts.forEach((n) => n.replaceChildren(h("p", { class: "muted", text: "The strategy list could not be loaded. " },
      h("a", { href: "/research/strategies/", text: "Open the strategies index" }))));
    return;
  }
  const date = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const entry = (st, wide) => {
    const title = [h("h3", { text: st.title }), h("div", { class: "meta" }, h("span", { text: date(st.date) }), h("span", { text: st.instrument }))];
    const detail = [h("p", { text: st.line }),
      h("div", { class: "mini" }, st.figures.map((f) => h("div", {}, h("b", { text: f.value }), f.label))),
      h("div", { class: "basis-line", text: st.basis })];
    return h("a", { class: `row st-row${wide ? " wide" : ""}`, href: `/research/strategies/${st.slug}/` },
      ...(wide ? [h("div", {}, title), h("div", {}, detail)] : [title[0], ...detail, title[1]].flat()));
  };
  hosts.forEach((n) => n.replaceChildren(...data.strategies.map((st) => entry(st, n.dataset.strategyCards === "wide"))));
}

// ------------------------------------------------------------------ chart
// cfg describes the period axis: monthly (default) or yearly. d = { months | years, net, cumulative }.
const MONTHLY = {
  key: "months", cumStep: 10000, barStep: 2000, barTick: 4000, word: "Month", noun: "monthly",
  label: (p) => monthLabel(p), part: (i, n) => i === 0 || i === n - 1,
  ticks: (p, i, narrow) => { const [y, mo] = p.split("-").map(Number); return [!narrow || i % 2 === 0 ? MONTHS[mo - 1].slice(0, narrow ? 1 : 3) : "", i === 0 || mo === 1 ? String(y) : ""]; },
};
const YEARLY = {
  key: "years", cumStep: 100000, barStep: 20000, barTick: 40000, word: "Year", noun: "yearly",
  label: (p) => p, part: () => false,
  ticks: (p, i, narrow) => [!narrow ? p : i % 3 === 0 ? p : "", ""],
};
function drawChart(host, d, cfg = MONTHLY) {
  const per = d[cfg.key];
  const W = Math.max(300, host.clientWidth);
  const narrow = W < 520;
  const H1 = narrow ? 150 : 190, H2 = narrow ? 100 : 120, GAP = 46;
  const m = { l: narrow ? 46 : 54, r: 12, t: 22, b: 30 };
  const H = m.t + H1 + GAP + H2 + m.b;
  const n = per.length;
  const iw = W - m.l - m.r, step = iw / n;
  const xc = (i) => m.l + step * (i + 0.5);

  const cumMax = Math.ceil(Math.max(...d.cumulative) / cfg.cumStep) * cfg.cumStep;
  const y1 = (v) => m.t + H1 - (v / cumMax) * H1;
  const nMin = Math.min(0, ...d.net), nMax = Math.max(...d.net);
  const lo = Math.floor(nMin / cfg.barStep) * cfg.barStep, hi = Math.ceil(nMax / cfg.barStep) * cfg.barStep;
  const top2 = m.t + H1 + GAP;
  const y2 = (v) => top2 + H2 - ((v - lo) / (hi - lo)) * H2;

  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img",
    "aria-label": `Cumulative and ${cfg.noun} net P&L, ${cfg.label(per[0])} to ${cfg.label(per[n - 1])}. Final cumulative ${fmtUSD(d.cumulative[n - 1])}.` });

  // panel 1: cumulative
  const g1 = s("g", { class: "grid" }, svg), ax1 = s("g", { class: "axis" }, svg);
  for (let v = 0; v <= cumMax; v += cfg.cumStep) {
    s("line", { x1: m.l, x2: W - m.r, y1: y1(v), y2: y1(v) }, g1);
    s("text", { x: m.l - 8, y: y1(v) + 4, "text-anchor": "end" }, ax1).textContent = v === 0 ? "$0" : `$${v / 1000}k`;
  }
  s("text", { x: m.l, y: m.t - 8, class: "panel-label" }, svg).textContent = "Cumulative net P&L";
  const pts = d.cumulative.map((v, i) => `${xc(i).toFixed(1)},${y1(v).toFixed(1)}`).join(" ");
  s("polyline", { points: pts, class: "line" }, svg);
  const dots = d.cumulative.map((v, i) => s("circle", { cx: xc(i), cy: y1(v), r: 3.5, class: "dot", opacity: i === n - 1 ? 1 : 0 }, svg));

  // panel 2: monthly
  const g2 = s("g", { class: "grid" }, svg);
  for (let v = lo; v <= hi; v += cfg.barStep) {
    s("line", { x1: m.l, x2: W - m.r, y1: y2(v), y2: y2(v), class: v === 0 ? "zero" : "" }, g2);
    if (v % cfg.barTick === 0) s("text", { x: m.l - 8, y: y2(v) + 4, "text-anchor": "end" }, ax1).textContent = v === 0 ? "$0" : `${v < 0 ? "−" : ""}$${Math.abs(v) / 1000}k`;
  }
  s("text", { x: m.l, y: top2 - 8, class: "panel-label" }, svg).textContent = `${cfg.word === "Month" ? "Monthly" : "Yearly"} net P&L`;
  const bw = Math.min(26, step * 0.62);
  const cols = d.net.map((v, i) => {
    const g = s("g", { class: "col" }, svg);
    const y0 = y2(0), yv = y2(v), r = Math.min(4, Math.abs(yv - y0) / 2);
    // bar with 4px rounded data-end, anchored square at the baseline
    const x = xc(i) - bw / 2, top = Math.min(y0, yv), hgt = Math.max(1, Math.abs(yv - y0));
    const path = v >= 0
      ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y0} Z`
      : `M${x},${y0} V${top + hgt - r} Q${x},${top + hgt} ${x + r},${top + hgt} H${x + bw - r} Q${x + bw},${top + hgt} ${x + bw},${top + hgt - r} V${y0} Z`;
    s("path", { d: path, class: "bar" }, g);
    return g;
  });

  // x labels: monthly = every month (every other on narrow screens) with the year under Jan and the first month; yearly = every year
  per.forEach((p, i) => {
    const [a, b] = cfg.ticks(p, i, narrow);
    if (a) s("text", { x: xc(i), y: H - m.b + 16, "text-anchor": "middle" }, ax1).textContent = a;
    if (b) s("text", { x: xc(i), y: H - m.b + 29, "text-anchor": "middle" }, ax1).textContent = b;
  });

  // hover layer: crosshair spanning both panels and one hit column per month
  const cross = s("line", { class: "cross", x1: 0, x2: 0, y1: m.t, y2: top2 + H2, visibility: "hidden" }, svg);
  const tip = host.parentElement.querySelector(".tip") || host.parentElement.appendChild(h("div", { class: "tip", hidden: "" }));
  const show = (i) => {
    cross.setAttribute("x1", xc(i)); cross.setAttribute("x2", xc(i)); cross.setAttribute("visibility", "visible");
    dots.forEach((c, j) => c.setAttribute("opacity", j === i ? 1 : 0));
    cols.forEach((c, j) => c.classList.toggle("on", j === i));
    tip.replaceChildren(h("b", { text: cfg.label(per[i]) + (cfg.part(i, n) ? " (part month)" : "") }), h("br"),
      h("span", { class: "m", text: cfg.word + " " }), fmtUSD(d.net[i]), h("br"),
      h("span", { class: "m", text: "Cumulative " }), fmtUSD(d.cumulative[i]));
    tip.hidden = false;
    const box = host.getBoundingClientRect(), pbox = host.parentElement.getBoundingClientRect();
    const tx = box.left - pbox.left + xc(i);
    const tw = tip.offsetWidth;
    let left = tx + 12;
    if (left + tw > pbox.width - 8) left = tx - tw - 12;
    tip.style.left = Math.max(8, left) + "px";
    tip.style.top = box.top - pbox.top + y1(d.cumulative[i]) + 8 + "px";
  };
  const hide = () => {
    cross.setAttribute("visibility", "hidden"); tip.hidden = true;
    dots.forEach((c, j) => c.setAttribute("opacity", j === n - 1 ? 1 : 0));
    cols.forEach((c) => c.classList.remove("on"));
  };
  per.forEach((_, i) => {
    const r = s("rect", { x: m.l + step * i, y: m.t, width: step, height: top2 + H2 - m.t, class: "hit", tabindex: 0,
      "aria-label": `${cfg.label(per[i])}: ${cfg.word.toLowerCase()} ${fmtUSD(d.net[i])}, cumulative ${fmtUSD(d.cumulative[i])}` }, svg);
    r.addEventListener("pointerenter", () => show(i));
    r.addEventListener("pointerdown", () => show(i));
    r.addEventListener("focus", () => show(i));
    r.addEventListener("blur", hide);
  });
  svg.addEventListener("pointerleave", hide);
  host.replaceChildren(svg);
}

function renderTable(host, d) {
  const rows = d.months.map((ym, i) => h("tr", {}, h("td", { text: monthLabel(ym) }), h("td", { text: fmtUSD(d.net[i]) }), h("td", { text: fmtUSD(d.cumulative[i]) })));
  host.replaceChildren(h("table", { class: "dtable" },
    h("thead", {}, h("tr", {}, h("th", { text: "Month" }), h("th", { text: "Net" }), h("th", { text: "Cumulative" }))),
    h("tbody", {}, rows)));
}

async function renderCharts() {
  for (const host of document.querySelectorAll("[data-pnl-chart]")) {
    try {
      const r = await fetch(host.dataset.pnlChart, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const all = await r.json();
      // data-series="years": the settlement-based reconstruction by year (cumulative computed here); default: the 1-minute months
      const yearly = host.dataset.series === "years";
      const cfg = yearly ? YEARLY : MONTHLY;
      let d = all.monthly_backtest;
      if (yearly) {
        const y = all.reconstruction_years;
        let run = 0;
        d = { years: y.years, net: y.net, cumulative: y.net.map((v) => (run += v)) };
      }
      drawChart(host, d, cfg);
      const t = host.parentElement.querySelector("[data-pnl-table]");
      if (t && !yearly) renderTable(t, d);
      let w = host.clientWidth;
      new ResizeObserver(() => { if (Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; drawChart(host, d, cfg); } }).observe(host);
    } catch (e) {
      host.replaceChildren(h("p", { class: "muted", text: "Chart data could not be loaded." }));
    }
  }
}

// ------------------------------------------------------------------ bar charts
const kfmt = (v) => (v === 0 ? "$0" : (v < 0 ? "−" : "") + "$" + Math.abs(v / 1000).toLocaleString("en-GB") + "k");
const signed = (v, dp) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(dp);
function niceStep(range, target = 4) {
  const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
// cfg: { cats, series:[{name, values, cls}], fmt, axisFmt, labels:"all"|"hl"|"none", hl:[cat], ref:{value,label},
//        legend, under:(i)=>string, extra:(i)=>string, valueName, aria, height }
function drawBars(host, cfg) {
  const W = Math.max(280, host.clientWidth), narrow = (W - 60) / cfg.cats.length < 46 || W < 400;
  const H = cfg.height || (narrow ? 260 : 300);
  const legendH = cfg.legend ? 28 : 0, head = cfg.labels !== "none" ? 18 : 0;
  const cats = cfg.cats.map((c) => (narrow && cfg.shortCat ? cfg.shortCat(c) : c));
  const lines = Math.max(...cats.map((c) => String(c).split("\n").length)) + (cfg.under ? 1 : 0);
  const m = { l: 52, r: 8, t: 10 + legendH, b: 14 + lines * 15 };
  const all = cfg.series.flatMap((x) => x.values).concat(cfg.ref ? [cfg.ref.value] : []);
  let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  const st = niceStep(hi - lo, 4);
  lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
  const ih = H - m.t - m.b - head, y = (v) => m.t + head + ih - ((v - lo) / (hi - lo)) * ih;
  const n = cats.length, band = (W - m.l - m.r) / n, k = cfg.series.length;
  const grpW = Math.min(band * (k > 1 ? 0.8 : 0.62), k * 56), bw = grpW / k;
  const bx = (i, j) => m.l + band * i + (band - grpW) / 2 + j * bw;
  const fmt = cfg.fmt || fmtUSD, afmt = cfg.axisFmt || kfmt;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": cfg.aria || "" });
  if (cfg.legend) {
    let x = narrow ? 0 : m.l;
    const lg = s("g", { class: "legend" }, svg);
    cfg.series.forEach((se) => {
      s("rect", { x, y: 4, width: 12, height: 12, rx: 2, class: se.cls }, lg);
      s("text", { x: x + 18, y: 14 }, lg).textContent = se.name;
      x += 30 + se.name.length * 6.6;
    });
  }
  const ax = s("g", { class: "axis" }, svg);
  for (let v = lo; v <= hi + 1e-9; v += st) {
    s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? "zero" : "gridline" }, svg);
    s("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, ax).textContent = afmt(Math.abs(v) < 1e-9 ? 0 : v);
  }
  if (cfg.ref) {
    s("line", { class: "refline", x1: m.l, x2: W - m.r, y1: y(cfg.ref.value), y2: y(cfg.ref.value) }, svg);
    s("text", { x: W - m.r, y: y(cfg.ref.value) - 6, "text-anchor": "end", class: "panel-label" }, svg).textContent = cfg.ref.label;
  }
  const cols = cats.map((c, i) => {
    const g = s("g", { class: "col" }, svg);
    cfg.series.forEach((se, j) => {
      const v = se.values[i], hl = cfg.hl && cfg.hl.includes(cfg.cats[i]);
      const cls = cfg.hl ? (hl ? "s-cream" : "s-slate") : se.cls;
      s("rect", { class: "mark " + cls, x: bx(i, j) + 1, y: Math.min(y(0), y(v)), width: Math.max(1, bw - 2), height: Math.max(1, Math.abs(y(v) - y(0))), rx: 2 }, g);
      const show = (cfg.labels === "all" || (cfg.labels === "hl" && hl)) && Math.abs(v) > 1e-9 && bw >= 50;
      if (show) s("text", { x: bx(i, j) + bw / 2, y: v >= 0 ? y(v) - 6 : y(v) + 15, "text-anchor": "middle", class: "vlabel" }, g).textContent = fmt(v);
    });
    String(c).split("\n").forEach((ln, li) => { s("text", { x: m.l + band * (i + 0.5), y: H - m.b + 16 + li * 15, "text-anchor": "middle" }, ax).textContent = ln; });
    if (cfg.under) s("text", { x: m.l + band * (i + 0.5), y: H - m.b + 16 + String(c).split("\n").length * 15, "text-anchor": "middle", class: "under" }, ax).textContent = cfg.under(i);
    return g;
  });
  const tip = host.parentElement.querySelector(".tip") || host.parentElement.appendChild(h("div", { class: "tip", hidden: "" }));
  const hide = () => { tip.hidden = true; cols.forEach((c) => c.classList.remove("on")); };
  cfg.cats.forEach((c, i) => {
    const label = String(c).replace(/\n/g, " ");
    const r = s("rect", { class: "hit", x: m.l + band * i, y: m.t, width: band, height: H - m.t - m.b, tabindex: 0, "aria-label": label }, svg);
    const show = () => {
      cols.forEach((g, j) => g.classList.toggle("on", j === i));
      tip.replaceChildren(h("b", { text: label }),
        ...cfg.series.flatMap((se) => [h("br"), h("span", { class: "m", text: (k > 1 ? se.name : cfg.valueName || "Value") + " " }), fmt(se.values[i])]),
        ...(cfg.extra ? [h("br"), h("span", { class: "m", text: cfg.extra(i) })] : []));
      tip.hidden = false;
      const box = host.getBoundingClientRect(), pbox = host.parentElement.getBoundingClientRect();
      const tx = box.left - pbox.left + m.l + band * (i + 0.5), tw = tip.offsetWidth;
      let left = tx + 12;
      if (left + tw > pbox.width - 8) left = tx - tw - 12;
      tip.style.left = Math.max(8, left) + "px";
      tip.style.top = box.top - pbox.top + Math.min(...cfg.series.map((se) => y(Math.max(0, se.values[i])))) + "px";
    };
    r.addEventListener("pointerenter", show); r.addEventListener("pointerdown", show);
    r.addEventListener("focus", show); r.addEventListener("blur", hide);
  });
  svg.addEventListener("pointerleave", hide);
  host.replaceChildren(svg);
}

const BAR_CHARTS = {
  exposure: (host, d) => {
    const e = d.exposure_sep2026;
    drawBars(host, { cats: e.regimes, legend: true, labels: "all", valueName: "Lots",
      series: [{ name: e.series[0].name, values: e.series[0].values, cls: "s-dim" }, { name: e.series[1].name, values: e.series[1].values, cls: "s-cream" }],
      fmt: (v) => signed(v, 4), axisFmt: (v) => signed(v, 1),
      aria: "Exposure in lots to each rate regime: the Sep-2026 leg alone against the hedged basket" });
  },
  fees: (host, d) => {
    const f = d.fee_sensitivity;
    drawBars(host, { cats: f.fees, series: [{ name: "Net P&L", values: f.net, cls: "s-slate" }], labels: "all", hl: ["$2.75 (base)"],
      valueName: "Net P&L", under: (i) => `Sharpe ${f.sharpe[i].toFixed(2)}`, extra: (i) => `Sharpe ${f.sharpe[i].toFixed(2)}`,
      shortCat: (c) => c.replace(" (base)", "\n(base)"), aria: "Net P&L of the 1-minute backtest at four round-trip fees" });
  },
  groups: (host, d) => {
    const g = d.structure_groups;
    drawBars(host, { cats: g.groups.map((x, i) => `${x}\n${g.trades[i]} trades`), legend: true, labels: "all",
      series: [{ name: "Gross", values: g.gross, cls: "s-slate" }, { name: "Fees", values: g.fees, cls: "s-dim" }, { name: "Net", values: g.net, cls: "s-cream" }],
      extra: (i) => `Fees ${Math.round(100 * g.fees[i] / g.gross[i])}% of gross`,
      shortCat: (c) => c.replace(" contracts", "").replace("22 to 30", "22–30") ,
      aria: "Gross, fees and net P&L by contracts per unit" });
  },
  years: (host, d) => {
    const r = d.reconstruction_years, sorted = [...r.net].sort((a, b) => a - b), med = (sorted[7] + sorted[8]) / 2;
    drawBars(host, { cats: r.years, series: [{ name: "Net P&L", values: r.net, cls: "s-slate" }], labels: "hl", hl: r.highlight,
      valueName: "Net P&L (model)", ref: { value: med, label: `Median ${fmtUSD(med)}` }, shortCat: (c) => "’" + c.slice(2),
      aria: "Net P&L by year of structures, settlement-based reconstruction 2010 to 2025" });
  },
};

async function renderBarCharts() {
  const hosts = [...document.querySelectorAll("[data-chart]")];
  if (!hosts.length) return;
  const src = document.querySelector("[data-src]")?.dataset.src;
  let d;
  try {
    const r = await fetch(src, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    d = await r.json();
  } catch (e) {
    hosts.forEach((n) => n.replaceChildren(h("p", { class: "muted", text: "Chart data could not be loaded." })));
    return;
  }
  for (const host of hosts) {
    const f = BAR_CHARTS[host.dataset.chart];
    if (!f) continue;
    const draw = () => { try { f(host, d); } catch (e) { host.replaceChildren(h("p", { class: "muted", text: "This chart could not be drawn." })); } };
    draw();
    let w = host.clientWidth;
    new ResizeObserver(() => { if (Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; draw(); } }).observe(host);
  }
}

renderCards();
renderCharts();
renderBarCharts();
