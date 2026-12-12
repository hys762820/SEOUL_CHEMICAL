// 규제 동향 카드(2026-12-06 홈 전체 다시 디자인. 바뀐 규제는 드물어 '없음'이 보통인 화면이라는 점을 반영).
//   요약 한 줄: '최근 7일 바뀐 규제' + 오른쪽 큰 건수
//     - 없으면 숫자를 옅게, 설명 '✓ 바뀐 규제가 없습니다'(초록 글자)
//     - 있으면 설명에 바뀐 종류만 '국내 변경 3 · 새 해외 문서 2'(누르면 그 탭). 큰 건수는 규제의 total(겹치지 않는 합계)
//   아래: '다가오는 기한'(30일 안, 가까운 순, 화면 높이에 따라 2~4줄): D-N · 이름 · 날짜와 종류. 없으면 한 줄 안내.
//   자동 확인이 3일 넘게 실패하면 맨 위 경고 한 줄.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { formatDate } from "@/lib/shared/date-format";
import { attempt } from "../_lib/attempt";
import { Card, CHIP_GRID, Due, Empty, KindChip, LAST_ROW_SHORT, LIST_ITEM, LoadFailed, Metric, ROW, ROW_SIDE, ROW_TITLE, Section, TONE } from "./card";

/** 기한 목록 최대 건수(화면이 낮으면 card.tsx LAST_ROW_SHORT 로 줄인다) */
const DEADLINE_LIMIT = 4;

export async function RegulationCard({ delay = 0 }: { delay?: number }) {
  const [summary, deadlines] = await Promise.all([
    attempt<RegulationSummary>("규제 요약", () => getRegulationSummary()),
    attempt<RegulationDeadline[]>("규제 기한", () => getRegulationDeadlines(30)),
  ]);
  return (
    <Card icon="regulation" title="규제 동향" meta="최근 7일" href="/regulation" linkLabel="규제" delay={delay}>
      {summary.ok ? (
        <>
          {summary.value.checkFailing && (
            <p role="alert" className={`mb-2 truncate text-body font-semibold ${TONE.warn}`} title={summary.value.failingSources.join(", ")}>
              ⚠ 자동 확인 3일 넘게 실패: {summary.value.failingSources.join(", ")}
            </p>
          )}
          <Changes summary={summary.value} />
        </>
      ) : (
        <LoadFailed>규제 요약을 불러오지 못했습니다.</LoadFailed>
      )}

      {/* '다가오는 기한 · 30일 안' 작은 제목은 뺐다(2026-12-08 담당자 요청) */}
      <Section>
        {!deadlines.ok ? (
          <LoadFailed>다가오는 기한을 불러오지 못했습니다.</LoadFailed>
        ) : deadlines.value.length === 0 ? (
          <Empty className="text-left">30일 안에 다가오는 기한이 없습니다.</Empty>
        ) : (
          // 목록은 좁게(남는 높이는 위 요약 칸이 채운다, 2026-12-09 담당자 요청)
          <ul>
            {deadlines.value.slice(0, DEADLINE_LIMIT).map((d) => (
              <li key={`${d.kind}-${d.name}-${d.date}`} className={`${LIST_ITEM} ${LAST_ROW_SHORT}`}>
                <Link href={d.href} className={ROW} title={`${d.name} · ${d.items}`}>
                  <Due days={d.dDay} />
                  <span className={ROW_TITLE}>{d.name}</span>
                  <span className={ROW_SIDE}>
                    {formatDate(d.date)} {d.kind}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Card>
  );
}

/** 규제 종류별 표시 색 */
// 2026-12-09 담당자 요청: 규제 변경 주황 · 법령 변경 분홍(환경설정 '사용 중' 표시와 같은 색) · 새 해외 문서 청록.
//   글자는 검정(text-ink), 바탕 없이 점 색으로만 종류를 나눈다(사이는 세로선).
// 점 색: 규제 변경 노랑 · 법령 변경 분홍 · 새 해외 문서 연두(2026-12-09 담당자 요청: 짙은 녹색 → 연두). 바탕 없이 한 줄
// 2026-12-11 규제 담당 요청: 종류가 규제 화면과 같은 4개(국내 변경 · 위험물·유해화학물질 지정 · HS 코드 변경 · 새 해외 문서)로 바뀜.
//   국내 변경은 예전 '규제 변경' 노랑, 지정은 예전 '법령 변경' 분홍, HS 코드는 하늘색, 새 해외 문서는 연두 그대로.
const KIND_COLOR: Record<string, { dot: string }> = {
  domestic: { dot: "bg-[#e6bb12]" }, // 입찰 '어제'와 같은 노랑(2026-12-09 담당자 요청)
  hazmat: { dot: "bg-[#e0457b]" },
  hs: { dot: "bg-[#3a9ad9]" },
  overseas: { dot: "bg-[#7cbf2f]" },
  default: { dot: "bg-[#e0457b]" },
};

// 홈 요약 칸에서만 짧게 쓰는 종류 이름(2026-12-11 담당자 결정: 좁은 폭에서도 두 칸 줄맞춤이 넘치지 않게). 마우스를 올리면 원래 이름
const SHORT_TITLE: Record<string, string> = {
  hazmat: "위험물 지정",
};

/** 요약 한 줄: 최근 7일 바뀐 규제 건수 */
function Changes({ summary }: { summary: RegulationSummary }) {
  // 합계는 규제가 내놓는 total(겹치지 않게 센 값). 지정 · HS 는 국내 변경 안의 일부라 카드 건수를 다 더하면 두 번 센다.
  //   규제 변경(total 추가)이 아직 병합되기 전이면 카드 건수를 더한다(어느 쪽이 먼저 병합되어도 빌드가 되게).
  const total = (summary as RegulationSummary & { total?: number }).total ?? summary.cards.reduce((n, c) => n + c.count, 0);
  return (
    <Metric
      grow
      label="최근 7일 바뀐 규제"
      value={total}
      unit="건"
      muted={total === 0}
      detail={
        total === 0 ? (
          <span className={`font-semibold ${TONE.good}`}>✓ 바뀐 규제가 없습니다</span>
        ) : (
          // 바뀐 종류를 색 표시로(2026-12-08 담당자 요청: 더 잘 보이게). 누르면 그 탭
          // 종류 4개를 두 칸으로 줄맞춤(2026-12-11 UI 통일 세부: 둘째 칸 시작 위치를 위·아래 같게, 구분 막대 없음)
          <span className={CHIP_GRID}>
            {summary.cards.map((c) => {
              const color = KIND_COLOR[c.key] ?? KIND_COLOR.default;
              return <KindChip key={c.key} label={SHORT_TITLE[c.key] ?? c.title} title={SHORT_TITLE[c.key] ? c.title : undefined} count={c.count} dot={color.dot} href={c.href} />;
            })}
          </span>
        )
      }
    />
  );
}
