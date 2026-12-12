import Link from "next/link";
import type { ReactNode } from "react";
import { isRealSendOn } from "../_adapters/email";
import { NOT_APPLICABLE } from "../_lib/chem-baseline";
import type { FailureKey } from "../_lib/failure-streak";
import { REG_STATUS_MEANING, designationPhaseText, isNoData, msdsHazard, type Judged, type RegStatus } from "../_lib/reg-status";
import { InfoTip } from "./info-tip";
import { KTC_INVEST_LABEL, KTC_INVEST_URL } from "../_lib/antidumping-view";
import { SOURCE_INFO } from "../_lib/change-words";
import { foodSpecView, ghsView, imdgLine } from "../_lib/chem-extra-view";
import { feedImportNote, ruleItemNames } from "../_lib/law-items";
import { lawPageUrl } from "../_adapters/law-go-kr";

/** 전략물자수출입고시 원문(국가법령정보센터, 82단계 원문 확인 안내) */
const STRATEGIC_LAW_URL = lawPageUrl("admrul", "전략물자수출입고시");
import type { ItemDetail } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { ItemSettingsPanel } from "./item-settings-panel";
import { OverseasNameLine } from "./overseas-name-line";
import { prettyDates, seoulDateTime, shortDateTime, viewHref } from "./view";
import type { ViewState } from "./view";
import {
  byUseNames,
  byUseRows,
  firstAndMore,
  foodGroups,
  hazKinds,
  hazmatCell,
  imdgCell,
  itemStatuses,
  mustRows,
  splitLawLines,
  whenText,
} from "./item-glance";

// "현재 적용 규제" 탭 오른쪽 품목 상세(2026-12-08, 71단계에 한눈에 보이게 다시 그림). 서버에서 그린다. 값은 ItemDetail·page.tsx 가 이미 읽은 것만.
// 위에서 아래로:
//  1. 이름 줄: 품목 이름 크게, 아래 작은 글씨 "다른 이름 · CAS · HS 10자리(/로)". 오른쪽 "최근 7일 변경 N건 ›"(0건이면 옅게), 그 아래 작은 링크
//     (관련 법령 N개 보기 · 전체 변경 내역), 메일 알림 상태(받음·끔, 읽기만)와 환경설정 안내 한 줄(110단계 3번). 예전 정보 4칸(CAS·HS·용도·마지막 확인)은 없앴다(마지막 확인은 맨 아래).
//  2. "지금 알아둘 것" 띠(있을 때만, 71단계 보완): 국내 덤핑방지관세 줄 · 관보 무역위원회·덤핑 공고 · 지정 고시 시행 예정 ·
//     미국 무역위원회 진행 중 사건, 오른쪽 끝 링크(↗). 그 밖의 해외 법령·관보 줄은 7번 해외 칸(item-glance.ts splitLawLines).
//  3. 한눈에 칸 5개(수입할 때 꼭 · 용도에 따라 · 유해화학물질 · 해상 운송 · 소방 위험물). 누르면 아래 해당 묶음으로.
//  4. 수입할 때 필요한 것(세관장확인): 언제 | 법령 | 할 일(서류) | 기관 | 적용 시작. 항상 먼저, 용도에 따라 다음.
//     "이번에 수입하는 ○○을 …로 쓰나요?"·"등록된 용도" 줄은 이 탭에서 뺐다(회사가 품목별 용도를 채울 수 없음).
//  5. 위험·유해성 | 안전보건 규제(MSDS) 두 카드. 6. 식품첨가물로 쓸 때 기준(공전에 있는 품목만). 7. 해외(해외 법령·관보 줄 3줄 + 펼침, 해외 문서 N건, 있을 때만).
// 색: 남색 = 해당, 채도 낮춘 하늘(#367fa1) = 조건부·용도에 따라, 점선 남색 = 확인 필요·수집 오류, 회색 = 비해당·정보 없음. 빨간색 없음.
// 상태 6가지는 reg-status.ts(2026-12-12): 값이 없는 것을 "해당 없음"이라고 쓰지 않는다.

export const ANCHOR = { customs: "item-customs", hazard: "item-hazard" } as const;

function SmallTag({ children, className }: { children: ReactNode; className: string }) {
  return <span className={`rounded-full px-1.5 py-px text-tag font-semibold ${className}`}>{children}</span>;
}

/** 구역 상자: 흰 상자 + 옅은 테두리, 제목 줄은 옅은 바탕 + 남색 굵은 글씨(오른쪽 작은 글자 right) */
function Box({ id, title, right, children }: { id?: string; title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-2 overflow-hidden rounded-card border border-line bg-white">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 bg-canvas px-4 py-2.5">
        <h3 className="text-body font-semibold text-brand-navy">{title}</h3>
        {right && <span className="text-sub text-muted">{right}</span>}
      </div>
      <div className="px-4 py-3 text-body">{children}</div>
    </section>
  );
}

type Tone = "must" | "byUse" | "none" | "check";
/** 상태 → 색: 남색 = 해당, 하늘 = 조건부·용도에 따라, 굵은 남색 글씨 + 점선 = 확인 필요·수집 오류, 회색 = 비해당·정보 없음 */
const TONE: Record<RegStatus, Tone> = { 해당: "must", "조건부 해당": "byUse", "확인 필요": "check", "수집 오류": "check", 비해당: "none", "정보 없음": "none" };
/** 오늘 조회는 실패했고 지난 값을 보이는 칸: 마지막으로 정상 확인한 시각을 같이 */
const staleNote = (j: Judged) => (j.stale ? `최근 수집 실패 · ${j.checkedAt ? `${shortDateTime(j.checkedAt)}에 확인한 값` : "지난 값"}` : "");

/**
 * 한눈에 칸 하나. 해당·조건부면 big(값), 그 밖은 상태 이름("비해당"·"정보 없음"·"확인 필요"·"수집 오류")을 크게 쓴다.
 * 값이 없다고 "해당 없음"으로 쓰지 않는다(2026-12-12, reg-status.ts). 마우스를 올리면 까닭
 */
function Glance({ label, j, big, small, href }: { label: string; j: Judged; big: ReactNode; small?: ReactNode; href: string }) {
  const tone = TONE[j.status];
  const yes = j.status === "해당" || j.status === "조건부 해당";
  const border = tone === "must" ? "border-brand-navy" : tone === "byUse" ? "border-[#367fa1]" : tone === "check" ? "border-dashed border-brand-navy" : "border-line";
  const color = tone === "must" || tone === "check" ? "text-brand-navy" : tone === "byUse" ? "text-[#367fa1]" : "text-muted";
  return (
    <a
      href={href}
      title={j.basis}
      className={`flex min-w-0 flex-col rounded-card border-2 bg-white px-3 py-2.5 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand-sky ${border}`}
    >
      <span className="text-body font-semibold text-ink">{label}</span>
      <span className={`mt-1 text-card leading-snug font-bold break-words ${color}`}>{yes ? big : j.status}</span>
      <span className="mt-0.5 min-h-[1.25em] text-sub leading-snug break-words text-muted">{[yes ? small : "", staleNote(j)].filter(Boolean).join(" · ")}</span>
    </a>
  );
}

/** "항목 — 값" 두 칸 줄(왼쪽 회색, 오른쪽 굵게 오른쪽 맞춤) */
function Row({ name, value, note }: { name: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line-soft py-1.5 last:border-0">
      {/* 긴 이름(MSDS 법적 규제 항목)은 자르지 않고 줄바꿈. 짧은 이름은 예전처럼 한 줄 */}
      <dt className="max-w-[62%] min-w-0 shrink-0 text-body break-words text-muted">{name}</dt>
      <dd className="min-w-0 flex-1 text-right text-body font-semibold break-words text-ink">
        {value}
        {note && <span className="block text-sub font-normal text-muted">{note}</span>}
      </dd>
    </div>
  );
}

/** 상태가 있는 줄: 해당이면 값, 아니면 상태 이름 + 까닭 한 줄 */
function StatusRow({ name, j, value, note }: { name: string; j: Judged; value?: ReactNode; note?: ReactNode }) {
  const yes = (j.status === "해당" || j.status === "조건부 해당") && value;
  return (
    <Row
      name={name}
      value={yes ? value : <span className={TONE[j.status] === "check" ? "font-bold text-brand-navy" : "font-normal text-muted"}>{j.status}</span>}
      note={[yes ? note : j.basis, staleNote(j)].filter(Boolean).map((t, i) => (
        <span key={i} className="block">
          {t}
        </span>
      ))}
    />
  );
}

/** 저장된 값 그대로의 줄. "해당 없음"은 자료에 그렇게 적힌 것(MSDS 원문 "해당없음"), 자료없음·빈칸은 정보 없음 */
const plainValue = (v: string) =>
  isNoData(v) ? <span className="font-normal text-muted">정보 없음</span> : v === NOT_APPLICABLE ? <span className="font-normal text-muted">비해당(자료에 &ldquo;해당없음&rdquo;)</span> : v;

/** 펼침(지금 접힘 동작: details/summary) */
function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mt-1">
      <summary className="cursor-pointer list-none text-body font-semibold text-brand-sky hover:underline">
        {label} <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="mt-1.5">{children}</div>
    </details>
  );
}

export function ItemDetailView({
  d,
  view,
  recent,
  laws,
  adLines,
  adGazette,
  lawLines,
  overseasCount,
  strategicLine = null,
  supplyLines = [],
  failures = [],
}: {
  failures?: readonly FailureKey[]; // 지금 이어지는 조회 실패(failure-streak.ts failureStreaks): 값이 없으면 "수집 오류", 있으면 "예전 값"
  supplyLines?: { text: string; ended: boolean }[]; // 84단계: 매점매석 금지 고시(끝난 고시는 "적용 끝남", 지금 적용 중으로 보이지 않게)
  strategicLine?: { text: string; note: string | null } | null; // 82단계: 전략물자 별표(마지막 결과 또는 11/26 수동 값 + 원문 확인)
  d: ItemDetail;
  view: ViewState;
  recent: number;
  laws: number;
  adLines: string[];
  adGazette: { text: string; url: string } | null;
  lawLines: { text: string; url: string; more?: string[] }[];
  overseasCount: number;
}) {
  const { item } = d;
  const codes = d.slots.filter((s) => s.enabled).map((s) => s.code);
  // 다른 이름(고시에서 확인한 이름 + 70단계 다른 이름), 짧은 것부터("수산화나트륨 · 수산화나트륨액")
  const otherNames = (ruleItemNames().get(item.no) ?? []).filter((n) => n !== item.nameKo).sort((a, b) => a.length - b.length);
  const hsMissing = d.slots.some((s) => s.enabled && !s.inHsList);
  const feedNote = feedImportNote(item.no);
  const recentHref = viewHref(view, { tab: "changes", item: item.no, period: 7, from: null, to: null, kind: null, type: null, applies: null, sort: "new" });
  const allHref = viewHref(view, { tab: "changes", item: item.no, period: "all", from: null, to: null, kind: null, type: null, applies: null, sort: "new" });

  const must = mustRows(d);
  const byUse = byUseRows(d);
  const kinds = hazKinds(d);
  const imdg = imdgCell(d);
  const hazmat = hazmatCell(d);
  const ghs = ghsView(d.chem);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const st = itemStatuses(d, today, failures);
  const desig = st.designation;
  const msdsClass = msdsHazard(d.chem);
  const imdgText = imdgLine(d.chem)?.replace(/^해상 운송\(IMDG\):\s*/, "") ?? null;
  const food = foodSpecView(d.chem);
  const msds = d.chem.filter((r) => r.source === "B");
  const msdsShown = msds.filter((r) => r.value !== NOT_APPLICABLE);
  const msdsHidden = msds.filter((r) => r.value === NOT_APPLICABLE);
  // 화학물질 정보(A)의 나머지 줄: 유해화학물질 지정에 쓴 줄은 빼고
  const aRest = d.chem.filter((r) => r.source === "A" && !["유독물질", "사고대비물질", "인체등유해성물질", "제한물질", "금지물질", "허가물질"].includes(r.category));
  // 세관장확인 표: 항상 → 용도에 따라 → 그 밖
  const customs = [...must, ...byUse, ...d.customs.filter((r) => r.applies !== "항상" && r.applies !== "용도에 따라")];
  const showHs = codes.length > 1;
  // 71단계 보완: 띠 = 국내 덤핑방지관세·관보 공고 + 지정 고시 시행 예정 + 미국 무역위원회 진행 중 사건. 그 밖의 해외 줄은 아래 해외 칸
  const { band: bandLines, overseas: overseasLines } = splitLawLines(lawLines, today);
  const band = adLines.length > 0 || adGazette !== null || bandLines.length > 0;

  return (
    <div className="min-w-0 space-y-4">
      {/* 1. 이름 줄 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-title leading-tight font-extrabold tracking-[-0.02em] text-ink">
            {item.no}. {item.nameKo}
          </h2>
          <p className="mt-1 text-body break-words text-muted tabular-nums">
            {otherNames.length > 0 && <b className="font-bold text-ink">{otherNames.join(" · ")}</b>}
            {otherNames.length > 0 && " · "}CAS {item.cas}
            {codes.length > 0 && ` · HS ${codes.join(" / ")}`}
          </p>
          {(item.custom || hsMissing || (item.custom && item.note)) && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {item.custom && <SmallTag className="border border-brand-sky text-brand-sky">추가 품목</SmallTag>}
              {hsMissing && <SmallTag className="border border-brand-navy text-brand-navy">HS 코드 확인 필요</SmallTag>}
              {item.custom && item.note && <span className="text-body text-ink">메모: {item.note}</span>}
            </div>
          )}
          {/* 추가 품목의 해외 검색 이름(2026-12-04). 근거 글자(항목 번호)는 넘기지 않는다 */}
          {item.custom && item.overseasNames && (
            <div className="mt-1">
              <OverseasNameLine
                d={{
                  en: item.overseasNames.en,
                  zh: item.overseasNames.zh,
                  ja: item.overseasNames.ja,
                  vi: item.overseasNames.vi,
                  de: item.overseasNames.de,
                  sv: item.overseasNames.sv,
                  enAlt: item.overseasNames.enAlt,
                  viAlt: item.overseasNames.viAlt,
                  status: item.overseasNames.status,
                  checkedAt: item.overseasNames.checkedAt,
                }}
              />
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Link
            href={recentHref}
            className={`rounded-md border px-3 py-1.5 text-body font-bold whitespace-nowrap ${
              recent > 0 ? "border-brand-navy text-brand-navy hover:bg-brand-navy hover:text-white" : "border-line text-muted hover:bg-canvas"
            }`}
          >
            {recent > 0 ? `최근 7일 변경 ${recent}건 ›` : "최근 7일 변경 없음"}
          </Link>
          <p className="flex flex-wrap justify-end gap-x-2 text-body">
            {laws > 0 ? (
              <Link href={viewHref(view, { tab: "laws", itemList: [item.no], item: item.no })} className="font-semibold text-brand-sky hover:underline">
                관련 법령 {laws}개 보기
              </Link>
            ) : (
              <span className="text-muted">관련 법령 없음</span>
            )}
            <Link href={allHref} className="font-semibold text-brand-sky hover:underline">
              전체 변경 내역
            </Link>
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            {/* 알림 상태는 읽기만(110단계 3번). 켜고 끄기·품목 빼기는 환경설정 톱니 › 규제 */}
            <span className="inline-flex items-center rounded-md border border-line bg-white px-2.5 py-1 text-body font-semibold text-ink">
              {`메일 알림 · ${d.alertsEnabled ? "받음" : "끔"}${d.alertsEnabled && !isRealSendOn() ? " · 현재 모의 발송" : ""}`}
            </span>
          </div>
        </div>
      </div>

      {/* 2. 지금 진행 중 띠(있을 때만) */}
      {band && (
        <section aria-label="지금 알아둘 것" className="rounded-r-lg border-l-4 border-brand-navy bg-brand-sky-pale px-4 py-2.5 text-body text-ink">
          <p className="mb-1 text-body font-bold text-brand-navy">지금 알아둘 것</p>
          <ul className="space-y-1">
            {adLines.map((line) => (
              <li key={line} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link href={viewHref(view, { tab: "laws", item: item.no, page: 1, soon: false })} className="font-semibold text-brand-navy hover:underline">
                  {line}
                </Link>
                <a href={KTC_INVEST_URL} target="_blank" rel="noopener noreferrer" className="text-body font-semibold whitespace-nowrap text-brand-sky hover:underline">
                  {KTC_INVEST_LABEL} ↗<span className="sr-only"> (새 창에서 열림)</span>
                </a>
              </li>
            ))}
            {adGazette && (
              <li className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>{adGazette.text}</span>
                <a href={adGazette.url} target="_blank" rel="noopener noreferrer" className="text-body font-semibold whitespace-nowrap text-brand-sky hover:underline">
                  관보 ↗<span className="sr-only"> (새 창에서 열림)</span>
                </a>
              </li>
            )}
            {bandLines.map((l) => (
              <li key={l.text} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 break-words">{l.text}</span>
                {l.url && (
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-body font-semibold whitespace-nowrap text-brand-sky hover:underline">
                    원문 ↗<span className="sr-only"> (새 창에서 열림)</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. 한눈에 칸 5개 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        <Glance label="수입할 때 꼭" j={st.must} big={`${must.length}건`} small={firstAndMore(must.map((r) => r.lawName))} href={`#${ANCHOR.customs}`} />
        <Glance label="용도에 따라" j={st.byUse} big={`${byUse.length}건`} small={byUseNames(d)} href={`#${ANCHOR.customs}`} />
        <Glance
          label="유해화학물질"
          j={desig}
          big={desig.upcomingOn ? "지정 예정" : desig.status}
          small={[firstAndMore(kinds), desig.upcomingOn && `${desig.upcomingOn} 시행(아직 효력 없음)`, desig.status === "조건부 해당" && "함량 조건"].filter(Boolean).join(" · ")}
          href={`#${ANCHOR.hazard}`}
        />
        <Glance label="해상 운송" j={st.sea} big={imdg?.un ? `UN ${imdg.un}` : "UN 번호 확인 전"} small={imdg ? `${imdg.cls}등급` : ""} href={`#${ANCHOR.hazard}`} />
        <Glance
          label="소방 위험물"
          j={st.fire}
          big={hazmat?.kind ?? "해당"}
          small={hazmat ? [hazmat.name, hazmat.qty && `지정수량 ${hazmat.qty}`].filter(Boolean).join(" · ") : st.fire.basis}
          href={`#${ANCHOR.hazard}`}
        />
      </div>

      {/* 4. 수입할 때 필요한 것(세관장확인) */}
      <Box id={ANCHOR.customs} title="수입할 때 필요한 것" right={SOURCE_INFO.customs.label}>
        {customs.length === 0 ? (
          <p className="text-ink">{st.must.basis}</p>
        ) : (
          <>
            {/* 휴대폰 폭: 줄마다 세로로 */}
            <ul className="md:hidden">
              {customs.map((r, i) => (
                <li key={i} className="border-b border-line-soft py-2.5 last:border-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-semibold break-words text-ink">{r.lawName}</span>
                    <When applies={r.applies} lawName={r.lawName} />
                  </div>
                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-body text-ink">
                    {showHs && (
                      <>
                        <dt className="text-muted">HS 코드</dt>
                        <dd className="tabular-nums">{r.hsCode}</dd>
                      </>
                    )}
                    <dt className="text-muted">할 일</dt>
                    <dd className="break-words">{r.documentName}</dd>
                    <dt className="text-muted">기관</dt>
                    <dd className="break-words">{r.agencyName}</dd>
                    <dt className="text-muted">적용 시작</dt>
                    <dd className="tabular-nums">{prettyDates(r.startDate)}</dd>
                  </dl>
                </li>
              ))}
            </ul>
            <div className="-mx-4 hidden overflow-x-auto px-4 md:block">
              <table className={`w-full border-collapse text-body ${showHs ? "min-w-[680px]" : "min-w-[560px]"}`}>
                <thead>
                  <tr className="border-b border-line text-left text-sub text-muted">
                    <th className="py-1.5 pr-3 font-semibold">언제</th>
                    {showHs && <th className="py-1.5 pr-3 font-semibold">HS 코드</th>}
                    <th className="py-1.5 pr-3 font-semibold">법령</th>
                    <th className="py-1.5 pr-3 font-semibold">할 일(서류)</th>
                    <th className="py-1.5 pr-3 font-semibold">기관</th>
                    <th className="py-1.5 font-semibold">적용 시작</th>
                  </tr>
                </thead>
                <tbody>
                  {customs.map((r, i) => (
                    <tr key={i} className="border-b border-line-soft align-top last:border-0">
                      <td className="py-2.5 pr-3">
                        <When applies={r.applies} lawName={r.lawName} />
                      </td>
                      {showHs && <td className="py-2.5 pr-3 text-ink tabular-nums">{r.hsCode}</td>}
                      <td className="py-2.5 pr-3 font-semibold text-ink">{r.lawName}</td>
                      <td className="py-2.5 pr-3 text-ink">{r.documentName}</td>
                      <td className="py-2.5 pr-3 text-ink">{r.agencyName}</td>
                      <td className="py-2.5 whitespace-nowrap text-ink tabular-nums">{prettyDates(r.startDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {/* 84단계: 매점매석 금지 고시. 적용시한이 지난 고시는 회색 "적용 끝남"(지금 적용 중으로 보이지 않게) */}
        {supplyLines.map((l) => (
          <p key={l.text} className="mt-2 flex flex-wrap items-baseline gap-x-2 border-t border-line-soft pt-2 text-body">
            <span
              className={`rounded border px-1.5 py-px text-tag font-semibold whitespace-nowrap ${l.ended ? "border-line text-muted" : "border-[#367fa1] text-[#367fa1]"}`}
            >
              {l.ended ? "적용 끝남" : "적용 중"}
            </span>
            <span className={`min-w-0 break-words ${l.ended ? "text-muted" : "text-ink"}`}>{l.text}</span>
          </p>
        ))}
        {/* 82단계: 전략물자수출입고시 별표(수출할 때). 통제번호·해당/조건부. 못 읽은 판이면 수동 값 + 원문 확인 */}
        {strategicLine && (
          <div className="mt-2 border-t border-line-soft pt-2 text-body text-ink">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="rounded border border-[#367fa1] px-1.5 py-px text-tag font-semibold whitespace-nowrap text-[#367fa1]">
                {/조건부/.test(strategicLine.text) ? "확인 필요" : "용도에 따라"}
              </span>
              <span className="min-w-0 break-words">{strategicLine.text}</span>
            </p>
            {strategicLine.note && (
              <p className="mt-1 text-sub break-words text-muted">
                {strategicLine.note}{" "}
                <a href={STRATEGIC_LAW_URL} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-brand-sky hover:underline">
                  원문 ↗<span className="sr-only"> (새 창에서 열림)</span>
                </a>
              </p>
            )}
          </div>
        )}
        {/* 80단계: 사료검사기준 별표 5 수입신고 대상(세관장확인 표와 따로, 사료로 수입할 때만) */}
        {feedNote && (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 border-t border-line-soft pt-2 text-body text-ink">
            <span className="rounded border border-[#367fa1] px-1.5 py-px text-tag font-semibold whitespace-nowrap text-[#367fa1]">용도에 따라</span>
            <span className="min-w-0 break-words">{feedNote}</span>
          </p>
        )}
      </Box>

      {/* 5. 위험·유해성 | 안전보건 규제 */}
      <div id={ANCHOR.hazard} className="grid scroll-mt-2 gap-4 lg:grid-cols-2">
        <Box
          title="위험·유해성"
          right={
            <span className="inline-flex items-center">
              상태 뜻
              <InfoTip label="상태" text={(Object.keys(REG_STATUS_MEANING) as RegStatus[]).map((k) => `${k}: ${REG_STATUS_MEANING[k]}`).join("\n")} />
            </span>
          }
        >
          <p className="mb-1 text-sub text-muted">제도마다 기준과 담당 기관이 달라 결과가 서로 다를 수 있어요.</p>
          <dl>
            <StatusRow
              name="유해화학물질 지정"
              j={desig}
              value={
                <>
                  {desig.upcomingOn ? `지정 예정(${desig.upcomingOn} 시행)` : desig.status}
                </>
              }
              note={`${desig.upcomingOn ? `지금은 이 지정의 효력이 없습니다. 시행되면 ${desig.status === "해당" ? "해당합니다" : "함량 조건에 따라 달라집니다"}.` : desig.basis} 화학물질관리법 · ${SOURCE_INFO.A.label}`}
            />
            {/* 지정마다: 무엇으로·함량 조건·시행일·고시. 우리 제품 적용은 함량 정보가 없어 정하지 않는다(모든 품목 같은 규칙) */}
            {desig.list.map((g) => (
              <Row
                key={g.category}
                name={g.category}
                value={g.content ?? "함량 조건 없음"}
                note={[designationPhaseText(g.effectiveOn, today), g.exception && `예외 ${g.exception}`, g.notice].filter(Boolean).join(" · ")}
              />
            ))}
            {desig.status === "조건부 해당" && (
              <StatusRow name="우리 제품 적용" j={{ status: "확인 필요", basis: "제품 함량 정보가 없어 정하지 않았습니다. 제품 시험성적서·MSDS 의 함량을 위 조건과 비교해 주세요." }} />
            )}
            <StatusRow name="GHS 분류(환경부)" j={st.ghs} value={ghs?.headline} />
            {ghs && (
              <More label={`공식 분류 ${ghs.hazards.length}개`}>
                <dl>
                  {ghs.hazards.map(([name, value]) => (
                    <Row key={name} name={name} value={value} />
                  ))}
                </dl>
              </More>
            )}
            <Row name="유해성 분류(MSDS)" value={msdsClass ?? <span className="font-normal text-muted">정보 없음</span>} note={SOURCE_INFO.B.label} />
            <StatusRow name="해상 운송(IMDG)" j={st.sea} value={imdgText} note={imdg?.un ? `UN ${imdg.un} · ${SOURCE_INFO.E.label}` : SOURCE_INFO.E.label} />
            <StatusRow
              name="소방 위험물"
              j={st.fire}
              value={hazmat ? [hazmat.kind, hazmat.name].filter(Boolean).join(" ") : "해당"}
              note={[hazmat?.qty && `지정수량 ${hazmat.qty}`, hazmat ? `위험물안전관리법 · ${SOURCE_INFO.C.label}` : st.fire.basis].filter(Boolean).join(" · ")}
            />
            {aRest.map((r, i) => (
              <Row key={i} name={r.category || "-"} value={plainValue(r.value)} note={r.noticeInfo || undefined} />
            ))}
          </dl>
        </Box>
        <Box title="안전보건 규제" right={SOURCE_INFO.B.label}>
          {msds.length === 0 ? (
            <p className="text-muted">정보 없음(받은 값이 없습니다)</p>
          ) : (
            <>
              <dl>
                {msdsShown.map((r, i) => (
                  <Row key={i} name={r.category || "-"} value={plainValue(r.value)} note={r.noticeInfo || undefined} />
                ))}
              </dl>
              {msdsShown.length === 0 && <p className="text-body text-muted">모든 항목이 자료에 &ldquo;해당없음&rdquo;으로 적혀 있습니다.</p>}
              {msdsHidden.length > 0 && (
                <More label={`자료에 "해당없음"으로 적힌 항목 ${msdsHidden.length}개 보기`}>
                  <dl>
                    {msdsHidden.map((r, i) => (
                      <Row key={i} name={r.category || "-"} value={plainValue(r.value)} />
                    ))}
                  </dl>
                </More>
              )}
            </>
          )}
        </Box>
      </div>

      {/* 6. 식품첨가물로 쓸 때 기준(공전에 있는 품목만): 처음 4줄 두 칸, 나머지는 펼침. 이름이 둘이면 이름별 작은 머리줄 */}
      {food && <FoodBox names={food.names} rows={food.rows} />}

      {/* 7. 해외(있을 때만): 해외 법령·관보 줄(원문 링크와 한 줄씩, 3줄까지 + 나머지 펼침) + 해외 규제 탭 이 품목 문서 수 */}
      {(overseasLines.length > 0 || overseasCount > 0) && (
        <Box title="해외">
          {overseasLines.length > 0 && (
            <>
              <ul>
                {overseasLines.slice(0, 3).map((l) => (
                  <OverseasLine key={l.text} l={l} />
                ))}
              </ul>
              {overseasLines.length > 3 && (
                <More label={`${overseasLines.length - 3}건 더 보기`}>
                  <ul>
                    {overseasLines.slice(3).map((l) => (
                      <OverseasLine key={l.text} l={l} />
                    ))}
                  </ul>
                </More>
              )}
            </>
          )}
          {overseasCount > 0 && (
            <Link
              href={viewHref(view, { tab: "overseas", itemList: [item.no], item: item.no, period: 90, from: null, to: null, countries: [], docKind: null, page: 1, sel: null })}
              className={`flex items-center justify-between gap-3 text-body text-ink hover:text-brand-navy ${overseasLines.length ? "mt-2 border-t border-line-soft pt-2" : ""}`}
            >
              <span>
                해외 규제 탭에 이 품목 문서 <b className="font-bold text-brand-navy">{overseasCount}건</b> <span className="text-muted">(최근 90일)</span>
              </span>
              <span className="font-semibold whitespace-nowrap text-brand-sky">보기 ›</span>
            </Link>
          )}
        </Box>
      )}

      <ItemSettingsPanel slots={d.slots} log={d.log} />
      {/* 출처 줄: 마지막 확인(예전 정보 4칸에서 옮김) */}
      <p className="text-sub text-muted">
        마지막 수집 {d.lastSeenAt ? seoulDateTime(d.lastSeenAt) : "아직 수집 전"} · 출처: {SOURCE_INFO.customs.label}, {SOURCE_INFO.A.label}, {SOURCE_INFO.B.label},{" "}
        {SOURCE_INFO.C.label}, {SOURCE_INFO.D.label}, {SOURCE_INFO.E.label}
        {food ? `, ${SOURCE_INFO.F.name}` : ""}
      </p>
    </div>
  );
}

/** 해외 칸 한 줄: 글자 + 원문 ↗(주소가 있을 때만) */
function OverseasLine({ l }: { l: { text: string; url: string; more?: string[] } }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-line-soft py-1.5 text-body text-ink last:border-0">
      <span className="min-w-0 break-words">
        {l.text}
        {/* 98단계 EU 식품첨가물: 요약 줄은 앞 2개 분류만, 전체 분류 이름은 펼쳐서 */}
        {l.more && l.more.length > 0 && (
          <More label={`식품 분류 전체 ${l.more.length}개 보기`}>
            <ul lang="en" className="list-disc pl-5 text-sub text-muted">
              {l.more.map((m, i) => (
                <li key={`${i}-${m}`}>{m}</li>
              ))}
            </ul>
          </More>
        )}
      </span>
      {l.url && (
        <a href={l.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-body font-semibold whitespace-nowrap text-brand-sky hover:underline">
          원문 ↗<span className="sr-only"> (새 창에서 열림)</span>
        </a>
      )}
    </li>
  );
}

/** 언제 칸: 항상 = 남색 채운 알약, 용도에 따라 = 하늘 테두리 알약 "식품용이면" 등, 그 밖은 지금 표시 그대로 */
function When({ applies, lawName }: { applies: string; lawName: string }) {
  if (applies === "항상") return <span className="inline-block rounded-full bg-brand-navy px-2 py-0.5 text-body font-semibold whitespace-nowrap text-white">항상</span>;
  if (applies === "용도에 따라")
    return (
      <span className="inline-block rounded-full border border-[#367fa1] px-2 py-0.5 text-body font-semibold whitespace-nowrap text-[#367fa1]" title="쓰는 용도에 따라 필요">
        {whenText(lawName)}
      </span>
    );
  return <AppliesBadge applies={applies as Parameters<typeof AppliesBadge>[0]["applies"]} />;
}

function FoodBox({ names, rows }: { names: string; rows: [string, string][] }) {
  const groups = foodGroups(names, rows);
  const multi = groups.length > 1;
  const firstFour: { name: string; rows: [string, string][] }[] = [];
  let left = 4;
  for (const g of groups) {
    if (left <= 0) break;
    firstFour.push({ name: g.name, rows: g.rows.slice(0, left) });
    left -= Math.min(left, g.rows.length);
  }
  const grid = (list: [string, string][]) => (
    <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {list.map(([k, v]) => (
        <Row key={k} name={k} value={v} />
      ))}
    </dl>
  );
  return (
    <Box title="식품첨가물로 쓸 때 기준" right={SOURCE_INFO.F.name}>
      {firstFour.map((g) => (
        <div key={g.name}>
          {multi && <p className="mt-1 text-body font-bold text-brand-navy">{g.name}</p>}
          {grid(g.rows)}
        </div>
      ))}
      {rows.length > 4 && (
        <More label={`전체 기준 ${rows.length}줄 보기`}>
          {groups.map((g) => (
            <div key={g.name}>
              {multi && <p className="mt-1 text-body font-bold text-brand-navy">{g.name}</p>}
              {grid(g.rows)}
            </div>
          ))}
        </More>
      )}
    </Box>
  );
}
