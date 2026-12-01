import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { NOT_APPLICABLE } from "../_lib/chem-baseline";
import type { ItemDetail } from "../_lib/screen-data";
import { AddItemForm } from "./add-item-form";
import { AppliesBadge } from "./applies-badge";
import { RemoveItemButton } from "./remove-item-button";
import { ItemSettingsPanel } from "./item-settings-panel";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 품목별 현재 규제 탭. 지금 품목 목록(기본 28종 + 추가 품목)을 번호 순으로, 누르면 펼친다(<details>).
// 맨 위 [품목 추가](add-item-form.tsx). 추가 품목은 "추가 품목" 표시와 펼친 곳에 [빼기](remove-item-button.tsx). 기본 28종은 뺄 수 없다.
// 펼치면 조회 설정(알림 받기, HS 10자리 바꾸기·켜기/끄기, 원래대로, 바꾼 기록),
// 세관장확인(지금 조회할 코드, is_active) 법령·기관·서류와 적용 여부, A·B·C(is_active) 값을 보여 준다.

const SOURCE_TITLE = {
  A: "A 한국환경공단 화학물질 정보",
  B: "B 안전보건공단 MSDS",
  C: "C 소방청 위험물 정보",
} as const;

export function ItemsTab({
  details,
  view,
  uses,
}: {
  details: ItemDetail[];
  view: ViewState;
  uses: ("미확인" | "공업" | "식품" | "의약" | "사료")[]; // 용도 선택지(custom-items.ts ITEM_USES)
}) {
  return (
    <Panel>
      <div className="mb-3">
        <AddItemForm uses={uses} />
      </div>
      <form method="get" action="/regulation" className="mb-3 flex flex-wrap gap-2">
        <input type="hidden" name="tab" value="items" />
        <input
          name="q"
          defaultValue={view.q}
          placeholder="품명, CAS, HS 코드로 찾기"
          className="w-full max-w-[320px] rounded-md border border-line px-3 py-1.5 text-[13.5px] outline-none focus:border-brand-sky"
        />
        <button type="submit" className="rounded-md bg-brand-navy px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-brand-navy-hover">
          찾기
        </button>
        {view.q && (
          <Link href={viewHref(view, { q: "" })} className="self-center text-[12.5px] text-brand-sky hover:underline">
            검색 지우기
          </Link>
        )}
      </form>

      {view.hsIssues && (
        <p className="mb-2 text-[12.5px] text-muted">
          <b className="text-ink">HS 코드 확인 필요</b> 품목만 보는 중 ·{" "}
          <Link href={viewHref(view, { hsIssues: false })} className="text-brand-sky hover:underline">
            모두 보기
          </Link>
        </p>
      )}

      {details.length === 0 ? (
        <p className="py-10 text-center text-muted">
          {view.hsIssues ? "HS 코드 확인이 필요한 품목이 없습니다." : <>&ldquo;{view.q}&rdquo;에 맞는 품목이 없습니다.</>}
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {details.map((d) => (
            <li key={d.item.no}>
              <ItemRow
                d={d}
                open={view.hsIssues || (Boolean(view.q) && details.length === 1)}
                changesHref={viewHref(view, { tab: "changes", item: d.item.no, period: "all" })}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ItemRow({ d, open, changesHref }: { d: ItemDetail; open: boolean; changesHref: string }) {
  const { item } = d;
  const active = d.slots.filter((s) => s.enabled);
  const hsMissing = active.some((s) => !s.inHsList);
  return (
    <details open={open} className="group py-2" id={`item-${item.no}`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
        <span className="w-4 text-faint transition-transform group-open:rotate-90">›</span>
        <span className="w-[150px] font-semibold text-ink">
          {item.no}. {item.nameKo}
        </span>
        {item.custom && (
          <span className="rounded-full border border-brand-sky px-2 py-0.5 text-[11px] font-semibold text-brand-sky">추가 품목</span>
        )}
        {/* 이 품목의 바뀐 내역(바뀐 내역 탭 ?item=번호, 기간 전체) */}
        <Link href={changesHref} className="text-[11.5px] text-brand-sky hover:underline">
          바뀐 내역 보기
        </Link>
        <span className="text-[12.5px] text-muted tabular-nums">CAS {item.cas}</span>
        <span className="text-[12.5px] text-muted tabular-nums">HS {active.map((s) => s.code).join(", ")}</span>
        {d.codesChanged && <span className="text-[11.5px] text-brand-sky">코드 바꿈</span>}
        {hsMissing && (
          <span className="rounded-full border border-brand-navy px-2 py-0.5 text-[11px] font-semibold text-brand-navy">
            HS 코드 확인 필요
          </span>
        )}
        {!d.alertsEnabled && (
          <span className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] font-semibold text-faint">알림 꺼짐</span>
        )}
        <span className="ml-auto text-[12px] text-faint">세관장확인 {d.customs.length}건</span>
      </summary>

      <div className="mt-2 ml-7 space-y-3 text-[13px]">
        {item.custom && (
          <p className="text-[12.5px] text-muted">
            화면에서 더한 품목입니다{item.note ? ` · 메모: ${item.note}` : ""}. <RemoveItemButton itemNo={item.no} nameKo={item.nameKo} />
          </p>
        )}
        <ItemSettingsPanel
          itemNo={item.no}
          alertsEnabled={d.alertsEnabled}
          codesChanged={d.codesChanged}
          slots={d.slots}
          log={d.log}
        />
        <section>
          <h3 className="mb-1 text-[12.5px] font-bold text-brand-navy">세관장확인 (수입요건)</h3>
          {d.customs.length === 0 ? (
            <p className="text-muted">요건 없음</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] text-faint">
                    <th className="py-1 pr-3 font-semibold">HS 코드</th>
                    <th className="py-1 pr-3 font-semibold">법령</th>
                    <th className="py-1 pr-3 font-semibold">기관</th>
                    <th className="py-1 pr-3 font-semibold">서류</th>
                    <th className="py-1 pr-3 font-semibold">적용 시작</th>
                    <th className="py-1 font-semibold">적용 여부</th>
                  </tr>
                </thead>
                <tbody>
                  {d.customs.map((r, i) => (
                    <tr key={i} className="border-b border-line-soft align-top">
                      <td className="py-1 pr-3 text-muted tabular-nums">{r.hsCode}</td>
                      <td className="py-1 pr-3 text-ink">{r.lawName}</td>
                      <td className="py-1 pr-3 text-ink">{r.agencyName}</td>
                      <td className="py-1 pr-3 text-ink">{r.documentName}</td>
                      <td className="py-1 pr-3 text-muted tabular-nums">{r.startDate}</td>
                      <td className="py-1">
                        <AppliesBadge applies={r.applies} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {(["A", "B", "C"] as const).map((s) => (
          <ChemSection key={s} title={SOURCE_TITLE[s]} rows={d.chem.filter((r) => r.source === s)} />
        ))}
      </div>
    </details>
  );
}

function ChemSection({ title, rows }: { title: string; rows: ItemDetail["chem"] }) {
  // B(MSDS)는 외국 규제까지 '해당 없음' 줄이 많아서 해당하는 줄만 보이고 나머지는 개수만 적는다.
  const shown = rows.filter((r) => r.value !== NOT_APPLICABLE);
  const hidden = rows.length - shown.length;
  return (
    <section>
      <h3 className="mb-1 text-[12.5px] font-bold text-brand-navy">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-muted">저장된 값 없음</p>
      ) : (
        <ul className="space-y-0.5">
          {shown.map((r, i) => (
            <li key={i} className="text-ink">
              {r.category && <span className="text-muted">{r.category}: </span>}
              {r.value}
              {r.noticeInfo && <span className="text-[12px] text-faint"> ({r.noticeInfo})</span>}
            </li>
          ))}
          {hidden > 0 && <li className="text-[12px] text-faint">해당 없음 {hidden}개 항목은 생략</li>}
        </ul>
      )}
    </section>
  );
}
