import type { ConditionGroup } from "../_lib/conditions";

function SourceTag({ kind }: { kind: "official" | "read" }) {
  return kind === "official" ? (
    <span className="rounded border border-brand-navy/30 bg-brand-sky-pale px-1 py-px text-[11px] font-bold text-brand-navy">조달청</span>
  ) : (
    <span className="rounded border border-line bg-canvas px-1 py-px text-[11px] font-bold text-muted">AI</span>
  );
}

/**
 * 조건 표. 묶음마다 칸 이름, 값, 출처를 보여 준다.
 * 조달청이 준 값이 있으면 그것을 먼저 보여 주고, AI가 공고서에서 읽은 값은 그 아래에 적는다.
 * 조달청에 등록된 제한이 없는 칸(지역 제한, 인허가)은 '제한 없음'으로 단정하지 않고 공고서를 확인하라고 적는다.
 * emptyText 는 조달청 값도 AI 값도 없는 칸에 적는 말이다. 요약이 아직 없으면 '요약 전', 요약이 있으면 '공고서에 없음'처럼 부르는 쪽이 정한다.
 */
export function ConditionsTable({ groups, emptyText }: { groups: ConditionGroup[]; emptyText: string }) {
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.key}>
          <h3 className="mb-1 flex flex-wrap items-baseline gap-2 text-[13.5px] font-extrabold text-ink">
            {group.label}
            <span className="text-[12px] font-normal text-muted">{group.note}</span>
          </h3>
          <div className="overflow-x-auto rounded-lg border border-line-soft">
            <table className="w-full min-w-[420px] border-collapse text-[13.5px]">
              <tbody>
                {group.cells.map((cell) => {
                  const empty = !cell.official && !cell.read && !cell.officialEmpty;
                  return (
                    <tr key={cell.key} className="border-b border-line-soft align-top last:border-b-0">
                      <th scope="row" className="w-36 bg-canvas px-3 py-2 text-left font-semibold text-muted">
                        {cell.label}
                      </th>
                      <td className="px-3 py-2 text-ink">
                        {empty && <span className="text-faint">{emptyText}</span>}
                        {cell.official && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <b>{cell.official}</b>
                            <SourceTag kind="official" />
                          </div>
                        )}
                        {cell.read && (
                          <div className={`flex flex-wrap items-center gap-1.5 ${cell.official ? "mt-1 text-[13px] text-muted" : ""}`}>
                            {cell.official ? <span>공고서: {cell.read}</span> : <b>{cell.read}</b>}
                            <SourceTag kind="read" />
                          </div>
                        )}
                        {cell.officialEmpty && (
                          <div className={`flex flex-wrap items-center gap-1.5 text-[13px] text-muted ${cell.read ? "mt-1" : ""}`}>
                            <span>{cell.read ? "조달청에는 등록된 제한이 없습니다. 공고서 내용을 따르세요." : "조달청에 등록된 제한 없음 · 공고서에서 확인하세요"}</span>
                            <SourceTag kind="official" />
                          </div>
                        )}
                        {cell.quote && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-[12px] text-faint hover:text-muted">공고서 문장 보기</summary>
                            <div className="mt-1 border-l-2 border-line pl-2 text-[12.5px] text-muted">{cell.quote}</div>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
