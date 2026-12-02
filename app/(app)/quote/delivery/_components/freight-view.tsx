"use client";

// 운반비 (제작 중).
// 노선마다 운반비 칸과 견적번호별로 나눌 표의 틀만 보여 준다. 나누는 비율(한 차에 실린 물량 비율)은 확정이라 지금 보인다.
// 차 한 대 운반비 기준(정액 / 권역별 / 톤수별 / 매번 다름)이 회사에서 오면 칸을 열고 금액을 나눈다 (`_lib/freight.ts` 의 splitByWeight).

import { useMemo } from "react";
import { tripQuoteShares } from "../_lib/freight";
import { formatKg } from "../_lib/stops";
import type { RoutedVehicle, Stop } from "../_lib/types";
import { badge, input, sectionTitle } from "./ui";

export function FreightView({ vehicles, stopById }: { vehicles: RoutedVehicle[]; stopById: Record<string, Stop> }) {
  const rows = useMemo(() => vehicles.map((v) => ({ v, shares: tripQuoteShares(v, stopById) })), [vehicles, stopById]);
  return (
    <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
      <h2 className={sectionTitle}>
        운반비
        <span className={badge.differ}>제작 중 · 회사 답변 대기</span>
      </h2>
      <p className="mb-3 text-[12.5px] text-muted">
        노선(차 한 대가 한 번 나가는 것)마다 운반비를 넣으면, 한 차에 실린 물량 비율로 견적번호별 원 단위까지 나눕니다 (2차 미팅 기준). 차 한 대 운반비를 어떻게 정하는지(정액 · 권역별 ·
        톤수별 · 매번 다름) 회사에 확인 중이라 금액 칸은 아직 막아 두었습니다. 출고지시서에는 넣지 않습니다.
      </p>
      <details className="rounded-lg border border-line-soft">
        <summary className="cursor-pointer px-3 py-2 text-[13px] font-semibold text-ink">노선 {vehicles.length}개 · 견적번호별 비율 보기</summary>
        <div className="flex flex-col gap-3 px-3 pb-3">
          {rows.map(({ v, shares }) => {
            const total = shares.reduce((s, x) => s + x.kg, 0);
            return (
              <div key={v.id} className="rounded-md bg-canvas px-3 py-2">
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[13px]">
                  <b>{v.id}</b>
                  <span className="text-muted">{formatKg(v.loadKg)}</span>
                  <label className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted">
                    운반비
                    <input className={`${input} w-32 text-right`} disabled placeholder="기준 확인 후 입력" aria-label={`${v.id} 운반비 (제작 중)`} />
                    원
                  </label>
                </div>
                <table className="w-full text-[12.5px]">
                  <thead className="text-left text-faint">
                    <tr>
                      <th className="py-0.5 font-semibold">견적번호</th>
                      <th className="py-0.5 font-semibold">아파트</th>
                      <th className="py-0.5 text-right font-semibold">무게</th>
                      <th className="py-0.5 text-right font-semibold">비율</th>
                      <th className="py-0.5 text-right font-semibold">운반비</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shares.map((x) => (
                      <tr key={x.quoteNo} className="border-t border-line-soft">
                        <td className="py-0.5">{x.quoteNo}</td>
                        <td className="max-w-[220px] truncate py-0.5">{x.apartment}</td>
                        <td className="py-0.5 text-right">{formatKg(Math.round(x.kg))}</td>
                        <td className="py-0.5 text-right">{total > 0 ? `${((x.kg / total) * 100).toFixed(1)}%` : "-"}</td>
                        <td className="py-0.5 text-right text-faint">—</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
