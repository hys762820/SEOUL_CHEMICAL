import Link from "next/link";
import type { Applies } from "../_lib/applicability";
import { LAW_WATCH } from "../_lib/law-watch";

/** 모든 품목에 공통 적용되는 법(감시 목록의 "공통 적용", 시행령·시행규칙은 법률 이름 하나로) */
const COMMON_LAWS = [...new Set(LAW_WATCH.filter((w) => w.applies === "공통 적용").map((w) => w.name.replace(/ 시행(령|규칙)$/, "")))];
import type { ItemDetail } from "../_lib/screen-data";
import { fireStatus } from "../_lib/reg-status";
import { GridRow } from "./grid-row";
import { prettyDates, viewHref } from "./view";
import type { ViewState } from "./view";

// 현재 적용 규제 "한눈에 보기"(?tab=items&view=grid): 품목 × 법령 표. 새 규칙을 짓지 않는다 — 동그라미는 지금 세관장확인 기준 줄의 적용 여부 그대로.
// 줄 = 지금 품목 목록(번호 순, 검색어가 있으면 거른 품목만). 첫 칸 "번호 품명" + 아래 HS 10자리, 최근 7일 변경 내역이 있으면 "● 변경"(2026-12-04 "● 바뀜"에서 바꿈).
// 칸 = 세관장확인 지금 기준에 나오는 법령('해당 없음(다른 물질)' 줄은 뺌), 감시 목록(law-watch.ts) 순서(목록에 없는 법령은 뒤에 이름 순).
//   칸 이름은 짧게(아래 SHORT_NAME, 화면 이름표만). 맨 오른쪽 "위험물" 칸: 위험물(소방청) 품명이 '제N류'로 시작하면 "제N류".
// 제목 "품목별 세관장확인 요건 비교"(2026-12-03). 범례는 표 위 한 줄.
// 칸 안: 항상 = 채운 남색 동그라미, 확인 필요 = 두꺼운 남색 테두리, 용도에 따라 = 하늘색 테두리,
//   그 법령 줄이 다른 물질 대상뿐이면 "다른 물질" 글자(2026-12-12, 예전 "해당 없음"), 그 법령 줄이 아예 없으면 "–"(요건 없음). 빈칸이 여러 뜻을 갖지 않게(2026-12-03 팀원 피드백).
//   공통 적용 법(관세법 등 모든 수입에 적용, law-watch.ts)은 표에 넣지 않고 표 위 한 줄 "모든 품목에 공통 적용: …".
//   한 품목에 같은 법령 줄이 여러 개면 가장 센 것(항상 > 확인 필요 > 용도에 따라). title "법령 · 서류 · 적용 여부".
// 줄을 누르면 ?tab=items&item=번호(목록 보기로 그 품목 상세). 첫 칸은 가로 스크롤 때 고정.

/** 화면 칸 이름표(짧은 이름). 표에 없는 법령은 원래 이름. */
const SHORT_NAME: Record<string, string> = {
  "마약류 관리에 관한 법률": "마약류관리법",
  "수입식품안전관리 특별법": "수입식품법",
  "폐기물의 국가 간 이동 및 그 처리에 관한 법률": "폐기물국가간이동법",
  "화학물질의 등록 및 평가 등에 관한 법률": "화학물질등록평가법",
  "위험물안전관리법": "위험물안전법",
};
export const shortLawName = (name: string) => SHORT_NAME[name] ?? name;

/** 동그라미를 그리는 적용 여부와 세기(클수록 셈) */
const STRENGTH: Partial<Record<Applies, number>> = { 항상: 3, "확인 필요": 2, "용도에 따라": 1 };

/** 표 칸(법령) 목록: 세관장확인 기준 줄에 나오는 법령(해당 없음 줄 뺌), 감시 목록 순서 */
export function gridLaws(details: ItemDetail[]): string[] {
  const names = new Set<string>();
  for (const d of details) for (const r of d.customs) if (r.applies !== "해당 없음(다른 물질)") names.add(r.lawName);
  const order = (n: string) => {
    const i = LAW_WATCH.findIndex((w) => w.name === n);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...names].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
}

/** 한 칸: 그 품목·그 법령 줄 중 가장 센 것. 없으면 null */
export function gridCell(d: ItemDetail, law: string) {
  let best: ItemDetail["customs"][number] | null = null;
  for (const r of d.customs) {
    if (r.lawName !== law) continue;
    const s = STRENGTH[r.applies] ?? 0;
    if (s > 0 && (!best || s > (STRENGTH[best.applies] ?? 0))) best = r;
  }
  return best;
}

export function ItemsGrid({ details, view, recentCounts }: { details: ItemDetail[]; view: ViewState; recentCounts: Map<number, number> }) {
  const laws = gridLaws(details);
  const rows = details.slice().sort((a, b) => a.item.no - b.item.no);
  return (
    <div>
      <h3 className="mb-1.5 text-card font-bold text-ink">품목별 세관장확인 요건 비교</h3>
      {COMMON_LAWS.length > 0 && <p className="mb-1 text-body text-ink">모든 품목에 공통 적용: {COMMON_LAWS.join(", ")}</p>}
      {/* 범례(표 위 한 줄) */}
      <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink">
        <span className="inline-flex items-center gap-1.5">
          <Dot applies="항상" /> 항상
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot applies="확인 필요" /> 확인 필요
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot applies="용도에 따라" /> 용도에 따라
        </span>
        <span className="inline-flex items-center gap-1.5">
          <HazmatBox text="제N류" /> 위험물 품명
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-bold">–</span> 요건 없음
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="text-body font-semibold">다른 물질</span> 같은 HS 코드의 다른 물질 대상(비해당)
        </span>
      </p>
      <div className="overflow-x-auto rounded-card shadow-card border border-line">
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="bg-canvas text-body font-bold text-brand-navy">
              <th scope="col" className="sticky left-0 z-10 min-w-[200px] bg-canvas px-3 py-2 text-left">
                품목
              </th>
              {laws.map((l) => (
                <th key={l} scope="col" title={l} className="px-2 py-2 text-center whitespace-nowrap">
                  {shortLawName(l)}
                </th>
              ))}
              <th scope="col" className="px-2 py-2 text-center whitespace-nowrap">
                위험물
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d, i) => {
              const href = viewHref(view, { itemsView: "list", item: d.item.no });
              const stripe = i % 2 === 1 ? "bg-canvas/60" : "bg-white";
              const hz = d.chem.find((r) => r.source === "C" && r.category === "위험물안전관리법 품명")?.value.match(/^제\d+류/)?.[0];
              const fire = fireStatus(d.chem);
              return (
                <GridRow key={d.item.no} href={href} className={`border-t border-line-soft ${stripe} hover:bg-brand-sky-pale`}>
                  <th scope="row" className={`sticky left-0 z-10 px-3 py-2 text-left font-normal ${stripe}`}>
                    <Link href={href} className="font-bold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky">
                      {d.item.no} {d.item.nameKo}
                    </Link>
                    {(recentCounts.get(d.item.no) ?? 0) > 0 && (
                      <span className="ml-1.5 text-body font-semibold whitespace-nowrap text-brand-sky">● 변경</span>
                    )}
                    <span className="block text-body text-ink tabular-nums">
                      {d.slots
                        .filter((s) => s.enabled)
                        .map((s) => s.code)
                        .join(", ")}
                    </span>
                  </th>
                  {laws.map((l) => {
                    const c = gridCell(d, l);
                    const otherOnly = !c && d.customs.some((r) => r.lawName === l && r.applies === "해당 없음(다른 물질)");
                    return (
                      <td key={l} className="px-2 py-2 text-center">
                        {c ? (
                          <span title={`${c.lawName} · ${c.documentName} · ${c.applies}${c.startDate ? ` · 적용 ${prettyDates(c.startDate)}` : ""}`}>
                            <Dot applies={c.applies} />
                            <span className="sr-only">{c.applies}</span>
                          </span>
                        ) : otherOnly ? (
                          <span className="text-body font-semibold whitespace-nowrap text-ink" title={`${l} · 같은 HS 코드의 다른 물질 대상`}>
                            다른 물질
                          </span>
                        ) : (
                          <span className="font-bold text-ink" title={`${l} · 요건 없음`}>
                            –<span className="sr-only">요건 없음</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 py-2 text-center">
                    {hz ? (
                      <HazmatBox text={hz} />
                    ) : (
                      <span className={fire.status === "비해당" ? "font-bold text-ink" : "text-body font-semibold whitespace-nowrap text-ink"} title={`${fire.status}: ${fire.basis}`}>
                        {fire.status === "비해당" ? "–" : fire.status}
                        <span className="sr-only">{fire.status}</span>
                      </span>
                    )}
                  </td>
                </GridRow>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Dot({ applies }: { applies: Applies }) {
  const cls =
    applies === "항상"
      ? "bg-brand-navy"
      : applies === "확인 필요"
        ? "border-[3px] border-brand-navy bg-white"
        : "border-2 border-brand-sky bg-white";
  return <span aria-hidden className={`inline-block size-3.5 rounded-full align-middle ${cls}`} />;
}

function HazmatBox({ text }: { text: string }) {
  return <span className="inline-block rounded bg-brand-navy px-1.5 py-px text-body font-bold whitespace-nowrap text-white">{text}</span>;
}
