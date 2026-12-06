import type { ItcCaseGroup } from "../_lib/overseas-screen";

// 해외 규제 탭 미국 칸 "미국 무역위원회 조사(참고)" 묶음(2026-12-06, 46단계). 나라 "전체"나 "미국"을 골랐을 때 목록 위에 접어 둔다.
// 한 줄 = 사건 하나의 최신 조사: 품목 | 조사(나라·조치·단계, 원문 제목) | 상태 | 날짜(시작·표결·결정) | 조사 번호(IDS 조사 화면 ↗). 진행 중 먼저.
// 자료는 overseas-screen.ts loadItcCaseGroups(켜진 줄만). 상무부 명령은 참고 글자만(부과 중 판단에 쓰지 않음). 빨강 없음.

export function ItcCasesBox({ groups }: { groups: ItcCaseGroup[] }) {
  const open = groups.filter((g) => g.inProgress).length;
  return (
    <details className="group mb-3 rounded-xl border border-line bg-white px-4 py-2.5">
      <summary className="cursor-pointer list-none text-[13.5px] font-semibold text-brand-navy">
        <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        미국 무역위원회 조사(참고) · {groups.length ? `사건 ${groups.length}건${open ? ` (진행 중 ${open})` : ""}` : "걸린 조사 없음"}
      </summary>
      <p className="mt-2 text-[12.5px] text-ink">
        미국 국제무역위원회(USITC)가 우리 품목 수입에 대해 진행했거나 진행 중인 반덤핑·상계관세 피해 조사입니다(사건마다 가장 최근 단계 한 줄). 매일 확인합니다. 관세가
        지금 부과 중인지는 상무부 명령 원문으로 확인하세요.
      </p>
      {groups.length > 0 && (
        <div className="-mx-4 mt-2 overflow-x-auto px-4">
          <table className="w-full min-w-[640px] border-collapse text-[13px] text-ink">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="py-1.5 pr-3 font-semibold">품목</th>
                <th className="py-1.5 pr-3 font-semibold">조사</th>
                <th className="py-1.5 pr-3 font-semibold">상태</th>
                <th className="py-1.5 pr-3 font-semibold">날짜</th>
                <th className="py-1.5 font-semibold">조사 번호</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.caseId} className="border-b border-line-soft align-top last:border-0">
                  <td className="py-2 pr-3">{g.items.join(", ") || "-"}</td>
                  <td className="py-2 pr-3">
                    <span className="font-semibold">
                      {g.countriesKo ? `${g.countriesKo}산 ` : ""}
                      {g.measureKo} {g.phaseKo}
                    </span>
                    <span className="block text-[12px]" lang="en">
                      {g.title}
                    </span>
                  </td>
                  <td className={`py-2 pr-3 whitespace-nowrap ${g.inProgress ? "font-semibold text-brand-sky" : ""}`}>{g.statusKo}</td>
                  <td className="py-2 pr-3 text-[12.5px] tabular-nums whitespace-nowrap">
                    {g.startOn && <span className="block">시작 {g.startOn}</span>}
                    {g.voteOn && <span className="block">표결 {g.voteOn}</span>}
                    {g.determinationOn && <span className="block">결정 {g.determinationOn}</span>}
                    {!g.startOn && !g.voteOn && !g.determinationOn && "-"}
                  </td>
                  <td className="py-2 tabular-nums">
                    <a href={g.url} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-brand-sky hover:underline">
                      {g.invNo || "조사 화면"} ↗<span className="sr-only"> (새 창에서 열림)</span>
                    </a>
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
