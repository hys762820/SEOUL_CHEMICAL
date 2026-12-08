import type { ReactNode } from "react";
import { highlightSegments } from "../_lib/list-search";

// 검색창(2026-12-08, 61단계): 목록 줄에서 검색 단어에 걸린 글자만 굵게(색은 바꾸지 않는다). 서버에서 그린다.
// 이미 굵은 글자(이름 칸)도 구분되게 가장 굵은 글자(font-black)로 한다.

export function Marked({ text, terms }: { text: string; terms: readonly string[] }) {
  if (terms.length === 0) return <>{text}</>;
  return (
    <>
      {highlightSegments(text, terms).map((s, i) =>
        s.hit ? (
          <b key={i} className="font-black">
            {s.text}
          </b>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

/** 글자면 굵게 표시, 글자가 아니면(이미 그린 조각) 그대로 */
export function markNode(node: ReactNode, terms: readonly string[]): ReactNode {
  return typeof node === "string" && terms.length > 0 ? <Marked text={node} terms={terms} /> : node;
}
