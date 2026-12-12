"use client";

import { useState } from "react";
import { actionFor, filterSchedule, stages, type Schedule } from "../_lib/deadlines";

const ranges = ["오늘", "내일", "2~7일", "8~14일", "15~30일", "31일 이상", "지난 30일"];
const control = "rounded border border-line bg-white px-2 py-1 text-sub text-ink";

export function DeadlinePanel({ rows, items, missing, today }: {
  rows: Schedule[];
  items: { no: number; nameKo: string }[];
  missing: string[];
  today: string;
}) {
  const [item, setItem] = useState("");
  const [stage, setStage] = useState("");
  const [kind, setKind] = useState("");
  const names = new Map(items.map((i) => [i.no, i.nameKo]));
  const matches = filterSchedule(rows, item, kind);
  const selected = matches.filter((r) => !stage || r.stage === stage);
  const count = (end: number) => rows.filter((r) => r.days >= 0 && r.days <= end).length;
  return (
    <details className="my-3 rounded-lg border border-line bg-white text-sub text-ink">
      <summary className="cursor-pointer px-4 py-3 font-semibold text-brand-navy">
        시행·대응 일정 <span className="ml-2 inline-block">오늘 {count(0)}건 · 7일 이내 {count(7)}건 · 30일 이내 {count(30)}건</span>
        {missing.length > 0 && <span className="ml-2 text-ink">{missing.join("·")} 조회 실패</span>}
      </summary>
      <div className="border-t border-line-soft px-4 py-3">
        <p className="text-muted">{today} 서울 기준 · 위 건수는 오늘을 포함합니다. 변경 내역의 조회 기간과 별도로 날짜가 확인된 일정만 표시합니다.</p>
        <div className="my-3 flex flex-wrap gap-2">
          <select className={control} aria-label="일정 품목" value={item} onChange={(e) => setItem(e.target.value)}>
            <option value="">전체 품목</option>
            {items.map((i) => <option key={i.no} value={i.no}>{i.nameKo}</option>)}
          </select>
          <select className={control} aria-label="일정 종류" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">전체 일정</option>
            {[...new Set(rows.map((r) => r.kind))].map((k) => <option key={k}>{k}</option>)}
          </select>
          <button type="button" className={control} onClick={() => { setKind(""); setItem(""); setStage(""); }}>초기화</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {["", ...stages].map((s, i) => (
            <button type="button" key={s} aria-pressed={stage === s} onClick={() => setStage(s)}
              className={stage === s ? "rounded bg-brand-navy px-2 py-1 text-white" : control}>
              {i ? ranges[i - 1] : "전체"} {s ? matches.filter((r) => r.stage === s).length : matches.length}
            </button>
          ))}
        </div>
        <ul className="mt-3 max-h-96 divide-y divide-line-soft overflow-auto" key={[item, kind, stage].join(":")}>
          {selected.map((r) => (
            <li key={r.id} className="grid gap-2 py-3 md:grid-cols-[8rem_1fr_14rem]">
              <div><strong className="text-brand-navy">{r.days === 0 ? "오늘" : r.days > 0 ? "D-" + r.days : -r.days + "일 경과"}</strong>
                <time className="block" dateTime={r.date}>{r.date}</time>{r.kind}</div>
              <div className="min-w-0 break-words">
                <span className="text-muted">{r.source} · {r.detail || "품목별 확인"}</span>
                <div className="font-semibold">{r.title}</div>
                <p>{r.all ? "모든 품목" : r.items.map((no) => names.get(no) ?? "품목 " + no).join(", ") || "관련 품목 확인 필요"}</p>
              </div>
              <div>{actionFor(r)}
                {(/^https?:[/][/]/i.test(r.href) || r.href?.startsWith("/regulation?")) &&
                  <a className="block text-brand-navy underline" href={r.href} target="_blank" rel="noopener noreferrer">
                    {r.href.startsWith("/") ? "변경 상세" : "원문"} ↗
                  </a>}
              </div>
            </li>
          ))}
        </ul>
        {!selected.length && <p className="py-3">선택한 조건에 해당하는 일정이 없습니다.</p>}
        <p className="text-muted">경과는 기준일이 지난 일정입니다. 실제 대응 완료 여부와 품목별 적용 조건은 별도로 확인하세요.</p>
      </div>
    </details>
  );
}
