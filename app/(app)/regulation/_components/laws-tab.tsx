import { Panel } from "@/app/(app)/page-frame";
import type { LawRowView } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { AppliesInfo } from "./applies-info";
import { relatedItemsText } from "../_lib/change-words";
import { seoulDateTime } from "./view";

// 관련 법령 탭: 감시 법령 목록(이름, 종류, 최근 공포일·제개정구분, 시행일, 적용 여부, 관련 품목(law-items.ts), 원문 링크).
// 법령 이름을 누르면 바뀐 내역의 그 법령 개정 이력(공포일·번호·제개정구분·시행일)을 최신 순으로 펼친다.
// 시행일이 오늘부터 30일 안이면 "곧 시행", 오늘보다 뒤면 "시행 예정"으로 표시한다. 색은 globals.css 기존 색만.

export function LawsTab({ rows, lastCheckedAt, today }: { rows: LawRowView[]; lastCheckedAt: string | null; today: string }) {
  const soonLimit = addDays(today, 30);
  return (
    <Panel>
      <p className="mb-3 text-[12.5px] text-muted">
        국가법령정보(법제처)에서 매일 현행 판을 확인합니다. 마지막 확인:{" "}
        <b className="text-ink">{lastCheckedAt ? seoulDateTime(lastCheckedAt) : "기록 없음"}</b> · 감시 {rows.length}건
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[12px] text-faint">
              <th className="py-1.5 pr-3 font-semibold">법령</th>
              <th className="py-1.5 pr-3 font-semibold">종류</th>
              <th className="py-1.5 pr-3 font-semibold">최근 공포(발령)</th>
              <th className="py-1.5 pr-3 font-semibold">시행일</th>
              <th className="py-1.5 pr-3 font-semibold">
                <span className="inline-flex items-center">
                  적용 여부
                  <AppliesInfo />
                </span>
              </th>
              <th className="py-1.5 pr-3 font-semibold">관련 품목</th>
              <th className="py-1.5 font-semibold">원문</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ watch, version, url, pastHistory, appliesNote, related }) => {
              const eff = version?.effectiveOn ?? null;
              const upcoming = eff != null && eff > today;
              const soon = eff != null && eff >= today && eff <= soonLimit;
              const child = watch.name.endsWith(" 시행령") || watch.name.endsWith(" 시행규칙");
              return (
                <tr key={`${watch.kind}|${watch.name}`} className="border-b border-line-soft align-top">
                  <td className={`py-2 pr-3 ${child ? "pl-4 text-muted" : "font-semibold text-ink"}`}>
                    {/* 누르면 개정 이력(최신 순)을 펼친다 */}
                    <details className="group" data-law={watch.name}>
                      <summary className="cursor-pointer list-none">
                        <span className="mr-1 inline-block text-faint transition-transform group-open:rotate-90">›</span>
                        {watch.name}
                        <span className="ml-1.5 text-[11px] font-normal text-faint">
                          {pastHistory.length ? `개정 ${pastHistory.length}건(${firstYear(pastHistory)}년~)` : ""}
                        </span>
                        <div className="text-[11.5px] font-normal text-faint">{watch.why}</div>
                      </summary>
                      <div className="mt-1.5 ml-3 border-l-2 border-line pl-3 text-[12px] font-normal text-muted">
                        <p className="mb-0.5 font-semibold text-muted">개정 이력</p>
                        {pastHistory.length === 0 ? (
                          <p className="text-faint">불러온 개정 없음</p>
                        ) : (
                          <ul className="space-y-0.5">
                            {pastHistory.map((p, i) => (
                              <li key={i} className="tabular-nums">
                                {p.text}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </details>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted">
                    {watch.kind === "law" ? "법령" : "행정규칙"}
                    {version?.lawType ? ` · ${version.lawType}` : ""}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-ink tabular-nums">
                    {version ? (
                      <>
                        {version.promulgatedOn ?? "-"}
                        {version.promulgationNo ? ` 제${version.promulgationNo}호` : ""}
                        <div className="text-[11.5px] text-faint">{version.revisionType}</div>
                      </>
                    ) : (
                      <span className="text-faint">아직 확인 전</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                    <span className="text-ink">{eff ?? "-"}</span>
                    {soon && (
                      <span className="ml-1.5 rounded-full bg-brand-navy px-2 py-0.5 text-[11px] font-semibold text-white">곧 시행</span>
                    )}
                    {upcoming && !soon && (
                      <span className="ml-1.5 rounded-full border border-brand-sky px-2 py-0.5 text-[11px] font-semibold text-brand-sky">
                        시행 예정
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <AppliesBadge applies={watch.applies} />
                    {appliesNote && <div className="mt-0.5 max-w-[220px] text-[11.5px] text-muted">{appliesNote}</div>}
                  </td>
                  <td className="max-w-[220px] py-2 pr-3 text-[12px] text-muted">
                    {/* 목록과 같은 표시 규칙(3개까지 + 외 N개). 전부는 title에 */}
                    <span title={related && !related.all ? related.items.map((i) => `${i.no}. ${i.nameKo}`).join(", ") : undefined}>
                      {relatedItemsText(related).replace(/^관련 품목: /, "")}
                    </span>
                  </td>
                  <td className="py-2 whitespace-nowrap">
                    <a href={url} target="_blank" rel="noopener noreferrer" className="text-brand-sky hover:underline">
                      국가법령정보센터 ↗
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** 개정 이력 중 가장 이른 해(서울 날짜) */
function firstYear(list: { detectedAt: string }[]): string {
  const years = list.map((p) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date(p.detectedAt)));
  return years.sort()[0];
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
