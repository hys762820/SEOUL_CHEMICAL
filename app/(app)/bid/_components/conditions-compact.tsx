import type { ConditionGroup } from "../_lib/conditions";

type Line = { text: string; source: "official" | "read" | null; tone: "strong" | "plain" | "faint"; quote?: string | null };

function SourceTag({ kind }: { kind: "official" | "read" }) {
  return kind === "official" ? (
    <span className="rounded border border-brand-navy/30 bg-brand-sky-pale px-1 py-px text-[10.5px] font-bold text-brand-navy">조달청</span>
  ) : (
    <span className="rounded border border-line bg-white px-1 py-px text-[10.5px] font-bold text-muted">AI</span>
  );
}

/**
 * 좁은 자리에 쓰는 조건 표. 조건, 내용, 출처 세 칸이다.
 * 한 조건에 조달청 값과 AI가 읽은 값이 함께 있으면 줄을 나눠 줄마다 출처를 적는다.
 * 보여 주는 값과 문구는 ConditionsTable 과 같다.
 */
export function ConditionsCompact({ groups, emptyText }: { groups: ConditionGroup[]; emptyText: string }) {
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.key}>
          <div className="mb-1 text-[12.5px] font-bold text-ink">{group.label}</div>
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full table-fixed border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line bg-canvas text-left text-[11.5px] text-faint">
                  <th scope="col" className="w-[92px] px-2.5 py-1 font-semibold">
                    조건
                  </th>
                  <th scope="col" className="px-2.5 py-1 font-semibold">
                    내용
                  </th>
                  <th scope="col" className="w-[58px] border-l border-line-soft px-1 py-1 text-center font-semibold">
                    출처
                  </th>
                </tr>
              </thead>
              <tbody>
                {group.cells.map((cell, cellIndex) => {
                  const lines: Line[] = [];
                  if (cell.official) lines.push({ text: cell.official, source: "official", tone: "strong" });
                  if (cell.read) lines.push({ text: cell.read, source: "read", tone: cell.official ? "plain" : "strong", quote: cell.quote });
                  if (cell.officialEmpty)
                    lines.push({ text: cell.read ? "조달청에는 등록된 제한이 없습니다. 공고서 내용을 따르세요." : "조달청에 등록된 제한 없음 · 공고서에서 확인하세요", source: "official", tone: "plain" });
                  if (lines.length === 0) lines.push({ text: emptyText, source: null, tone: "faint" });
                  const lastCell = cellIndex === group.cells.length - 1;
                  return lines.map((line, index) => {
                    const lastLine = index === lines.length - 1;
                    const border = lastLine ? (lastCell ? "" : "border-b border-line") : "border-b border-line-soft";
                    return (
                      <tr key={`${cell.key}-${index}`} className="align-top">
                        {index === 0 && (
                          <th scope="row" rowSpan={lines.length} className={`border-r border-line-soft bg-canvas px-2.5 py-1.5 text-left font-medium break-words text-muted ${lastCell ? "" : "border-b border-line"}`}>
                            {cell.label}
                          </th>
                        )}
                        <td className={`px-2.5 py-1.5 break-words ${border} ${line.tone === "strong" ? "font-bold text-ink" : line.tone === "faint" ? "text-faint" : "text-muted"}`}>
                          {line.text}
                          {line.quote && (
                            <details className="mt-0.5 font-normal">
                              <summary className="cursor-pointer text-[12px] text-faint hover:text-muted">공고서 문장 보기</summary>
                              <div className="mt-1 border-l-2 border-line pl-2 text-[12.5px] text-muted">{line.quote}</div>
                            </details>
                          )}
                        </td>
                        <td className={`border-l border-line-soft px-1 py-1.5 text-center ${border}`}>{line.source ? <SourceTag kind={line.source} /> : <span className="text-faint">-</span>}</td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
