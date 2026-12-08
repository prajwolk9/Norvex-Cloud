"use client";

import { useRef, useState } from "react";
import { boxTargets, type Box } from "./lab-content";

const W = 480, H = 300, MIN = 8, HIT = 12;
type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
type Drag = { mode: "draw" | "move" | "resize"; handle?: Handle; orig: Box; from: { x: number; y: number } };
const CURSORS: Record<Handle, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function handlePoints(b: Box): [Handle, number, number][] {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.x + b.w, d = b.y + b.h;
  return [["nw", b.x, b.y], ["n", cx, b.y], ["ne", r, b.y], ["e", r, cy], ["se", r, d], ["s", cx, d], ["sw", b.x, d], ["w", b.x, cy]];
}
function hitHandle(b: Box, p: { x: number; y: number }): Handle | null {
  for (const [h, x, y] of handlePoints(b)) if (Math.abs(p.x - x) <= HIT && Math.abs(p.y - y) <= HIT) return h;
  return null;
}
function inside(b: Box, p: { x: number; y: number }) {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

function iou(a: Box, b: Box) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

export default function BoxDraw({ zh }: { zh: boolean }) {
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [round, setRound] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [cursor, setCursor] = useState("crosshair");
  const [score, setScore] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [finished, setFinished] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const target = boxTargets[round];

  function pos(e: React.PointerEvent) {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.min(W, Math.max(0, ((e.clientX - r.left) / r.width) * W)), y: Math.min(H, Math.max(0, ((e.clientY - r.top) / r.height) * H)) };
  }
  function down(e: React.PointerEvent) {
    if (score !== null) return;
    svg.current?.setPointerCapture(e.pointerId);
    const p = pos(e);
    if (box) {
      const h = hitHandle(box, p);
      if (h) { setDrag({ mode: "resize", handle: h, orig: box, from: p }); return; }
      if (inside(box, p)) { setDrag({ mode: "move", orig: box, from: p }); return; }
    }
    setDrag({ mode: "draw", orig: { x: p.x, y: p.y, w: 0, h: 0 }, from: p });
    setBox({ x: p.x, y: p.y, w: 0, h: 0 });
  }
  function move(e: React.PointerEvent) {
    const p = pos(e);
    if (!drag) {
      if (score !== null || !box) { setCursor("crosshair"); return; }
      const h = hitHandle(box, p);
      setCursor(h ? CURSORS[h] : inside(box, p) ? "move" : "crosshair");
      return;
    }
    const dx = p.x - drag.from.x, dy = p.y - drag.from.y, o = drag.orig;
    if (drag.mode === "draw") {
      setBox({ x: Math.min(drag.from.x, p.x), y: Math.min(drag.from.y, p.y), w: Math.abs(p.x - drag.from.x), h: Math.abs(p.y - drag.from.y) });
    } else if (drag.mode === "move") {
      setBox({ ...o, x: clamp(o.x + dx, 0, W - o.w), y: clamp(o.y + dy, 0, H - o.h) });
    } else {
      const hd = drag.handle!;
      let l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h;
      if (hd.includes("w")) l = clamp(o.x + dx, 0, W);
      if (hd.includes("e")) r = clamp(o.x + o.w + dx, 0, W);
      if (hd.includes("n")) t = clamp(o.y + dy, 0, H);
      if (hd.includes("s")) b = clamp(o.y + o.h + dy, 0, H);
      setBox({ x: Math.min(l, r), y: Math.min(t, b), w: Math.abs(r - l), h: Math.abs(b - t) });
    }
  }
  function up() {
    setDrag(null);
    setBox(b => (b && (b.w < MIN || b.h < MIN) ? null : b));
  }
  function check() {
    if (!box) return;
    const s = iou(box, target.box);
    setScore(s);
    if (s >= 0.5) setTotal(n => n + 1);
  }
  function next() {
    if (round + 1 >= boxTargets.length) { setFinished(true); return; }
    setRound(round + 1); setBox(null); setScore(null);
  }
  function again() { setBox(null); setScore(null); }
  function restart() { setRound(0); setBox(null); setScore(null); setTotal(0); setFinished(false); }

  const pct = score === null ? 0 : Math.round(score * 100);
  const verdict = score === null ? "" : score >= 0.7 ? t("Excellent box!", "框得很好！") : score >= 0.5 ? t("Good, close enough.", "不错，已经很接近了。") : t("Not tight enough.", "框得不够准。");

  return (
    <div className="lb-act">
      <p className="lb-lead">{t("A bounding box is a rectangle that tightly surrounds an object. Click and drag on the picture to draw one, then drag the box to move it or drag its handles to resize it.", "边界框是紧紧围住物体的矩形。在图片上按住并拖动即可绘制，然后可拖动方框移动位置，或拖动边角和边缘的手柄调整大小。")}</p>
      {finished ? (
        <div className="ln-result" role="status">
          <p className="ln-score"><strong>{total}</strong> / {boxTargets.length}</p>
          <p>{t("Tight boxes matter: a box that is too big teaches the AI to include background, and one that is too small cuts parts of the object off.", "框要贴合：太大会让 AI 把背景也算进去，太小又会切掉物体的一部分。")}</p>
          <div className="ln-actions"><button className="ln-btn" type="button" onClick={restart}>{t("Play again", "再玩一次")}</button></div>
        </div>
      ) : (
        <>
          <h3 className="lb-task">{t("Task", "任务")} {round + 1}/{boxTargets.length}: {t("draw a box around", "给下面的物体画框：")} <em>{target.label[i]}</em></h3>
          <svg ref={svg} className="lb-scene" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("A scene with a car, a red ball and a tree", "一个有汽车、红球和树的场景")}
            style={{ cursor: score === null ? cursor : "default" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <rect width={W} height={H} fill="#cfe9fb" />
            <circle cx="60" cy="52" r="26" fill="#ffd54a" />
            <ellipse cx="230" cy="60" rx="46" ry="18" fill="#fff" /><ellipse cx="258" cy="52" rx="30" ry="16" fill="#fff" />
            <rect y="232" width={W} height="68" fill="#7bc47f" />
            <rect x="30" y="180" width="150" height="42" rx="8" fill="#e5484d" /><rect x="55" y="150" width="100" height="34" rx="10" fill="#e5484d" />
            <rect x="66" y="158" width="36" height="22" fill="#cfe9fb" /><rect x="108" y="158" width="36" height="22" fill="#cfe9fb" />
            <circle cx="62" cy="224" r="16" fill="#26324d" /><circle cx="148" cy="224" r="16" fill="#26324d" />
            <circle cx="250" cy="214" r="26" fill="#d62828" /><circle cx="241" cy="205" r="7" fill="#ff8f8f" />
            <rect x="376" y="170" width="20" height="70" fill="#8a5a2b" /><circle cx="386" cy="130" r="54" fill="#2f9e44" />
            {score !== null && <rect x={target.box.x} y={target.box.y} width={target.box.w} height={target.box.h} fill="rgba(11,122,87,.12)" stroke="#0b7a57" strokeWidth="3" strokeDasharray="7 5" />}
            {box && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="rgba(17,121,190,.15)" stroke="#1179be" strokeWidth="3" />}
            {box && score === null && !(drag?.mode === "draw") && box.w >= MIN && box.h >= MIN && handlePoints(box).map(([h, x, y]) => (
              <rect key={h} x={x - 5} y={y - 5} width="10" height="10" rx="2" fill="#fff" stroke="#1179be" strokeWidth="2.5" />
            ))}
          </svg>
          <div aria-live="polite">
            {score !== null && (
              <div className={`ln-feedback ${score >= 0.5 ? "ok" : "no"}`}>
                <strong>{verdict}</strong> {t(`Your box overlaps the ideal box by ${pct}%. The dashed green box shows the ideal one.`, `你的框与理想框重合度为 ${pct}%。绿色虚线框是理想的框。`)}
              </div>
            )}
          </div>
          <div className="ln-actions">
            {score === null && <button className="ln-btn" type="button" disabled={!box} onClick={check}>{t("Check my box", "检查我的框")}</button>}
            {score !== null && score < 0.5 && <button className="ln-btn" type="button" onClick={again}>{t("Try again", "再试一次")}</button>}
            {score !== null && <button className={`ln-btn ${score < 0.5 ? "ln-btn-ghost" : ""}`} type="button" onClick={next}>{round + 1 >= boxTargets.length ? t("See result", "查看结果") : t("Next task", "下一个任务")}</button>}
            {score === null && box && <button className="ln-btn ln-btn-ghost" type="button" onClick={() => setBox(null)}>{t("Clear", "清除")}</button>}
          </div>
        </>
      )}
    </div>
  );
}