"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { projects } from "@/data/projects";
import { recordSort, type SortMethod } from "@/lib/sorting";
import { useReducedMotion } from "@/lib/useReducedMotion";
import BookDetail from "./BookDetail";
import { scrollToEl } from "./SmoothScroll";

// Sophie's hand-drawn spines share one scale, so they keep the sizes they were drawn at relative to each other.
const SPINE_SCALE = 0.395;
// The order the pages "landed" in, and their resting tilt.
const LANDED = [3, 7, 0, 5, 2, 6, 1, 4];
const TILT = [-4, 3, -2, 6, -5, 2, -3, 4];
const METHODS: { id: SortMethod; label: string }[] = [
  { id: "insertion", label: "Insertion" }, { id: "merge", label: "Merge" }, { id: "quick", label: "Quick" }, { id: "bubble", label: "Bubble" },
];
const N = projects.length;
const dims = (i: number) => [projects[i].spine.w * SPINE_SCALE, projects[i].spine.h * SPINE_SCALE];
const landed = LANDED.length === N ? LANDED : projects.map((_, i) => i);
const key = (i: number) => projects[i].sort * 100 + i;
// Sophie's hand-drawn lamp stands at the left end of the shelf (unscaled px; the art is 311 × 597).
const LAMP_H = 210;
const LAMP_W = Math.round((LAMP_H * 311) / 597);
const LAMP_GAP = 18;
// Room left above the shelf (nav included) when a link opens a book.
const SHELF_TOP = 100;

/** Act II: projects as books. Pick a sort; the shelf replays it once, then rests. */
export default function Library() {
  const reduce = useReducedMotion();
  const shelfRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  const [order, setOrder] = useState<number[]>(landed);
  const [hi, setHi] = useState<number[]>([]);
  const [sorted, setSorted] = useState(false);
  const [running, setRunning] = useState(false);
  const [method, setMethod] = useState<SortMethod>("insertion");
  const [status, setStatus] = useState(`unsorted · ${N} books`);
  const [sel, setSel] = useState(0);

  useLayoutEffect(() => {
    const el = shelfRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // #book-<id> links (contents page, experience list) open that book.
  const openHash = useCallback(() => {
    const m = location.hash.match(/^#book-(.+)$/);
    if (!m) return;
    const i = projects.findIndex((p) => p.id === m[1]);
    if (i < 0) return;
    setSel(i);
    // Stop at the shelf rather than the section heading, so the project's blurb below it is in view too.
    if (shelfRef.current) scrollToEl(shelfRef.current, -SHELF_TOP);
  }, []);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#book-"]');
      if (!a) return;
      e.preventDefault();
      history.replaceState(null, "", a.getAttribute("href"));
      openHash();
    };
    document.addEventListener("click", onClick);
    addEventListener("hashchange", openHash);
    if (location.hash.startsWith("#book-")) setTimeout(openHash, 120);
    return () => { document.removeEventListener("click", onClick); removeEventListener("hashchange", openHash); };
  }, [openHash]);

  const shelve = () => {
    if (running) return;
    setRunning(true);
    setSorted(true);
    setHi([]);
    setOrder(landed);
    const { frames, comparisons, sorted: final } = recordSort(method, landed, key);
    const step = reduce ? 0 : Math.max(70, Math.min(300, 3600 / frames.length));
    setStatus(`${method} sort · running…`);
    const t0 = performance.now();
    let k = 0;
    const tick = () => {
      if (k >= frames.length || reduce) {
        setOrder(final); setHi([]); setRunning(false);
        setStatus(`${method} sort · ${comparisons} comparisons · ${((performance.now() - t0) / 1000).toFixed(1)} s · at rest`);
        return;
      }
      const fr = frames[k++];
      setOrder(fr.order); setHi(fr.highlight);
      setTimeout(tick, step);
    };
    setTimeout(tick, reduce ? 0 : 500);
  };

  // Shelf geometry
  const gap = 4;
  const raw = order.reduce((a, i) => a + dims(i)[0] + gap, 0) + 30 + LAMP_W + LAMP_GAP;
  const sc = Math.min(1.25, width / raw);
  const maxH = Math.max(...projects.map((_, i) => dims(i)[1])) * sc;
  const pos: { left: number; slot: number }[] = [];
  const lampLeft = Math.max(0, (width - raw * sc) / 2);
  let x = lampLeft + (LAMP_W + LAMP_GAP) * sc;
  order.forEach((bi, slot) => { pos[bi] = { left: x, slot }; x += (dims(bi)[0] + gap) * sc; });

  return (
    <section className="act" id="library">
      <div className="in">
        <div className="libhead">
          <div data-reveal>
            <div className="eyebrow">Act II</div>
            <h2>The Project Library</h2>
            <p className="note" style={{ marginBottom: 0 }}>
              This library shelves projects and one reading list in no particular order. Choose a sorting algorithm and they will
              shelve themselves! Open any book to read it. The last one holds my favorite books and writing.
            </p>
          </div>
          <div className="sorter">
            <div className="seg" role="radiogroup" aria-label="Sorting method">
              {METHODS.map((m) => (
                <span key={m.id} style={{ display: "contents" }}>
                  <input type="radio" name="m" id={`m-${m.id}`} value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} />
                  <label htmlFor={`m-${m.id}`}>{m.label}</label>
                </span>
              ))}
            </div>
            <button className="go" type="button" onClick={shelve} disabled={running}>{sorted && !running ? "Shelve again" : "Shelve by year"}</button>
            <div className="tech status">{status}</div>
          </div>
        </div>

        <div className="shelf" ref={shelfRef} style={{ height: maxH + 40, scrollMarginTop: SHELF_TOP }}>
          <div className="board" />
          <img className="shelflamp" src="/assets/lamp.png" alt="" aria-hidden style={{ left: lampLeft, width: LAMP_W * sc, height: LAMP_H * sc }} />
          {projects.map((p, i) => {
            const [w, h] = dims(i);
            const { left, slot } = pos[i];
            const tilt = TILT[slot % TILT.length];
            const style = {
              width: w * sc, height: h * sc, left,
              transform: sorted ? "none" : `rotate(${tilt}deg) translateY(${Math.abs(tilt) * 0.6}px)`,
            };
            return (
              <button key={p.id} type="button" data-i={i} data-slot={slot} data-color={p.color} aria-label={`${p.title}, ${p.year}`}
                className={`book${hi.includes(i) ? " hi" : ""}${i === sel && sorted ? " sel" : ""}`} style={style} onClick={() => setSel(i)}>
                <img src={p.spine.src} alt="" draggable={false} />
              </button>
            );
          })}
          <div className="bookend" id="bookend" style={{ left: x, height: 70 * sc }} />
        </div>
        <p className="shelfnote">Library hand-drawn by me</p>

        <BookDetail key={sel} project={projects[sel]} number={sel + 1} />
      </div>
    </section>
  );
}
