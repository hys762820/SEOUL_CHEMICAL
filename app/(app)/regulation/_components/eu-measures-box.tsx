import type { EuMeasureGroup } from "../_lib/overseas-screen";
import { shortRate } from "../_lib/eu-measures-view";

// 해외 규제 탭 EU 칸 "EU 수입 조치(참고)" 묶음(2026-12-05, 44단계). 나라 "전체"나 "EU"를 골랐을 때 목록 위에 접어 둔다.
// 한 줄: 품목 | 조치 | 원산지 | 세율(회사별 범위) | 기간 | 근거 규정(CELEX 가 확인된 것만 EUR-Lex 원문 ↗, 아니면 번호만).
// 자료는 overseas-screen.ts loadEuMeasureGroups(켜진 줄만). 빨강 없음.

export function EuMeasuresBox({ groups }: { groups: EuMeasureGroup[] }) {
  return (
    <details className="group mb-3 rounded-xl border border-line bg-white px-4 py-2.5">
      <summary className="cursor-pointer list-none text-[13.5px] font-semibold text-brand-navy">
        <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        EU 수입 조치(참고) · {groups.length ? `조치 ${groups.length}건` : "지금 걸린 조치 없음"}
      </summary>
      <p className="mt-2 text-[12.5px] text-ink">
        EU가 우리 품목에 지금 걸어 둔 반덤핑·상계관세·세이프가드 같은 조치입니다(일반 관세는 뺌). 원산지 중국·인도·베트남, 매일 확인합니다.
      </p>
      {groups.length > 0 && (
        <div className="-mx-4 mt-2 overflow-x-auto px-4">
          <table className="w-full min-w-[640px] border-collapse text-[13px] text-ink">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="py-1.5 pr-3 font-semibold">품목</th>
                <th className="py-1.5 pr-3 font-semibold">조치</th>
                <th className="py-1.5 pr-3 font-semibold">원산지</th>
                <th className="py-1.5 pr-3 font-semibold">세율</th>
                <th className="py-1.5 pr-3 font-semibold">기간</th>
                <th className="py-1.5 font-semibold">근거 규정</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g, i) => (
                <tr key={i} className="border-b border-line-soft align-top last:border-0">
                  <td className="py-2 pr-3">
                    {g.items.join(", ") || "-"}
                    <span className="block text-[12px]">HS {g.hs6}</span>
                  </td>
                  <td className="py-2 pr-3 font-semibold">
                    {g.measure}
                    {g.goodsDesc && <span className="block text-[12px] font-normal" lang="en">{g.goodsDesc}</span>}
                  </td>
                  <td className="py-2 pr-3">{g.originsKo}산</td>
                  <td className="py-2 pr-3 tabular-nums">
                    <span className="font-semibold">{g.rate ? shortRate(g.rate) : "-"}</span>
                    {g.companyRates && (
                      <span className="block text-[12px]">
                        회사별 {shortRate(g.companyRates)} ({g.companyCount}곳)
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 tabular-nums whitespace-nowrap">
                    {g.startOn ?? ""}~{g.endOn ?? ""}
                  </td>
                  <td className="py-2 tabular-nums">
                    {g.url ? (
                      <a href={g.url} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-brand-sky hover:underline">
                        {g.celex} 원문 ↗<span className="sr-only"> (새 창에서 열림)</span>
                      </a>
                    ) : (
                      <span>{g.celex || g.regulationId || "-"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
