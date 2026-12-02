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
 * hasSummary 가 false 이면 AI 요약이 아직 없다는 뜻이라, 빈 칸을 '공고서에 없음'이라고 하지 않는다.
 */
export function ConditionsTable({ groups, hasSummary }: { groups: ConditionGroup[]; hasSummary: boolean }) {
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
                  const empty = !cell.official && !cell.read;
                  return (
                    <tr key={cell.key} className="border-b border-line-soft align-top last:border-b-0">
                      <th scope="row" className="w-36 bg-canvas px-3 py-2 text-left font-semibold text-muted">
                        {cell.label}
                      </th>
                      <td className="px-3 py-2 text-ink">
                        {empty && <span className="text-faint">{hasSummary ? "공고서에 없음" : "요약 전"}</span>}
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
