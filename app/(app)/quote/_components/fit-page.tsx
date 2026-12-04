"use client";

// 견적서 한 장을 상자 안에 통째로 줄여 보여 준다. 내리지 않고 한눈에 본다.
// 넓은 화면(900px 이상)에서는 상자의 너비와 높이에 모두 맞추고, 좁은 화면에서는 너비에만 맞춘다(높이까지 맞추면 글자가 너무 작다).
// 상자 높이는 className 으로 정한다. 실제 크기보다 크게 늘리지는 않는다.

import { useEffect, useRef, useState } from "react";

/** 견적서를 그리는 너비(px). EstimateDocument 의 최대 너비와 같다. */
const DOC_WIDTH = 780;
/** 종이 안쪽 여백(p-4)과 상자 안쪽 여백 */
const PAPER_PAD = 16;

/** widthOnly: 화면 너비와 상관없이 너비에만 맞춘다(글자를 읽을 수 있는 크기, 길면 화면을 내려 본다). */
export function FitPage({ className = "", widthOnly = false, children }: { className?: string; widthOnly?: boolean; children: React.ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(1000);

  useEffect(() => {
    const box = frame.current;
    const doc = page.current;
    if (!box || !doc) return;
    const wide = window.matchMedia("(min-width: 900px)");
    const fit = () => {
      const style = getComputedStyle(box);
      const innerWidth = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const innerHeight = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const paper = { width: DOC_WIDTH + PAPER_PAD * 2, height: doc.offsetHeight };
      const byWidth = innerWidth / paper.width;
      const byHeight = wide.matches && !widthOnly ? innerHeight / paper.height : Infinity;
      setHeight(doc.offsetHeight);
      setScale(Math.max(0.2, Math.min(1, byWidth, byHeight)));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(doc);
    wide.addEventListener("change", fit);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", fit);
    };
  }, [widthOnly]);

  const width = DOC_WIDTH + PAPER_PAD * 2;
  return (
    <div ref={frame} className={`min-h-0 overflow-y-auto ${className}`}>
      <div className="mx-auto overflow-hidden bg-white shadow-sm" style={{ width: width * scale, height: height * scale }}>
        <div ref={page} className="origin-top-left" style={{ width, padding: PAPER_PAD, transform: `scale(${scale})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}
