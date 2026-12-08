// 규제 동향 카드(2026-12-06 홈 전체 다시 디자인. 바뀐 규제는 드물어 '없음'이 보통인 화면이라는 점을 반영).
//   요약 한 줄: '최근 7일 바뀐 규제' + 오른쪽 큰 건수
//     - 없으면 숫자를 옅게, 설명 '✓ 바뀐 규제가 없습니다'(초록 글자)
//     - 있으면 설명에 바뀐 종류만 '법령 변경 3 · 새 해외 문서 2'(누르면 그 탭)
//   아래: '다가오는 기한'(30일 안, 가까운 순, 화면 높이에 따라 2~4줄): D-N · 이름 · 날짜와 종류. 없으면 한 줄 안내.
//   자동 확인이 3일 넘게 실패하면 맨 위 경고 한 줄.
// 값은 규제의 public.ts(getRegulationSummary·getRegulationDeadlines)만 부른다. 한쪽을 못 불러와도 다른 쪽은 보인다.

import Link from "next/link";
import { getRegulationDeadlines, getRegulationSummary, type RegulationDeadline, type RegulationSummary } from "../../regulation/_lib/public";
import { attempt } from "../_lib/attempt";
import { Card, Due, Empty, LAST_ROW_SHORT, LIST_ITEM, LoadFailed, Metric, ROW, ROW_SIDE, ROW_TITLE, Section, TONE } from "./card";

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
            <p role="alert" className={`mb-2 truncate text-[12px] font-semibold ${TONE.warn}`} title={summary.value.failingSources.join(", ")}>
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
          <ul>
            {deadlines.value.slice(0, DEADLINE_LIMIT).map((d) => (
              <li key={`${d.kind}-${d.name}-${d.date}`} className={`${LIST_ITEM} ${LAST_ROW_SHORT}`}>
                <Link href={d.href} className={ROW} title={`${d.name} · ${d.items}`}>
                  <Due days={d.dDay} />
                  <span className={ROW_TITLE}>{d.name}</span>
                  <span className={ROW_SIDE}>
                    {Number(d.date.slice(5, 7))}.{Number(d.date.slice(8, 10))} {d.kind}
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

/** 요약 한 줄: 최근 7일 바뀐 규제 건수 */
function Changes({ summary }: { summary: RegulationSummary }) {
  const total = summary.cards.reduce((n, c) => n + c.count, 0);
  const changed = summary.cards.filter((c) => c.count > 0);
  return (
    <Metric
      label="최근 7일 바뀐 규제"
      value={total}
      unit="건"
      muted={total === 0}
      detail={
        total === 0 ? (
          <span className={`font-semibold ${TONE.good}`}>✓ 바뀐 규제가 없습니다</span>
        ) : (
          changed.map((c, i) => (
            <span key={c.key}>
              {i > 0 && " · "}
              <Link href={c.href} className="font-semibold text-muted hover:text-brand-navy hover:underline">
                {c.title} {c.count}
              </Link>
            </span>
          ))
        )
      }
    />
  );
}
