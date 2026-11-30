// 이 파일은 "품목·키워드" 화면(/news/settings) 역할을 한다.
// 뉴스를 어떤 품목·검색어·제외어로 모으는지 한눈에 보여 준다. 지금은 보기 전용이다.
// 바꾸려면 개발 담당자가 app/(app)/news/_lib/keywords.ts 를 고친다. (화면에서 고치는 기능은 다음 단계)

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import {
  DOMESTIC_CATEGORIES,
  DOMESTIC_COMMON_EXCLUDE,
  DOMESTIC_DAYS,
  KOTRA_COUNTRIES,
  KOTRA_DAYS,
  OVERSEAS_EXCLUDE_WORDS,
  PRODUCTS,
} from "../_lib/keywords";

export default function NewsSettingsPage() {
  return (
    <>
      <PageHead title="품목·키워드" note="보기 전용 · 바꾸려면 개발 담당자에게 요청" />
      <Suspense>
        <Screen />
      </Suspense>
    </>
  );
}

async function Screen() {
  await requireAllowedUser();
  const active = PRODUCTS.filter((p) => p.enabled).length;

  return (
    <>
      <Panel>
        <SectionTitle title="품목" note={`전체 ${PRODUCTS.length}종 · 사용 ${active}종 · 꺼 둔 품목은 수집하지 않음`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-muted">
                <th className="py-2 pr-3 font-semibold">품목</th>
                <th className="py-2 pr-3 font-semibold">사용</th>
                <th className="py-2 pr-3 font-semibold">해외 검색어 (영어)</th>
                <th className="py-2 pr-3 font-semibold">국내 검색어 (네이버)</th>
                <th className="py-2 font-semibold">국내 제외어</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTS.map((p) => (
                <tr key={p.ko} className={`border-b border-line-soft align-top ${p.enabled ? "" : "text-faint"}`}>
                  <td className="py-2 pr-3 font-semibold whitespace-nowrap text-ink">{p.ko}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {p.enabled ? (
                      <span className="rounded bg-[#eaf5ee] px-1.5 py-px text-[11.5px] font-bold text-[#1f7a43]">사용</span>
                    ) : (
                      <span className="rounded bg-canvas px-1.5 py-px text-[11.5px] font-bold text-faint">꺼 둠</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{p.enTerms.join(", ")}</td>
                  <td className="py-2 pr-3">{p.koQueries.join(", ")}</td>
                  <td className="py-2 text-muted">{p.koExclude?.join(", ") ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <SectionTitle title="국내 무역 이슈 (네이버)" note={`최근 ${DOMESTIC_DAYS}일`} />
        <div className="grid gap-3 md:grid-cols-2">
          {DOMESTIC_CATEGORIES.map((c) => (
            <div key={c.key} className="rounded-lg border border-line-soft px-3 py-2.5">
              <p className="mb-1 font-bold text-ink">{c.label}</p>
              <Row label="검색어" value={c.queries.join(", ")} />
              <Row label="제목에 있어야 할 말" value={c.mustInclude.join(", ")} />
              {c.alsoInclude && <Row label="함께 있어야 할 말" value={c.alsoInclude.join(", ")} />}
              {c.exclude.length > 0 && <Row label="제외어" value={c.exclude.join(", ")} />}
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12.5px] text-muted">모든 국내 기사 공통 제외어: {DOMESTIC_COMMON_EXCLUDE.join(", ")}</p>
      </Panel>

      <Panel>
        <SectionTitle title="해외 · KOTRA" />
        <Row label="해외 제목 제외어" value={OVERSEAS_EXCLUDE_WORDS.join(", ")} />
        <Row label="해외 뉴스가 아닌 것" value="학술지 논문, 주식 매매 자동 기사, 쇼핑 할인 글은 빼고 수집" />
        <Row label="KOTRA 나라" value={`${KOTRA_COUNTRIES.join(", ")} (최근 ${KOTRA_DAYS}일)`} />
      </Panel>
    </>
  );
}

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-2">
      <h2 className="text-[16px] font-bold text-ink">{title}</h2>
      {note && <span className="text-[12.5px] text-faint">{note}</span>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-[12.5px] leading-[1.6]">
      <span className="font-semibold text-muted">{label}: </span>
      <span className="text-ink">{value}</span>
    </p>
  );
}
