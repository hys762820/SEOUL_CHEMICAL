import type { OverseasRow } from "../_lib/overseas-screen";
import { ALL_CHEM_DETAIL, ALL_CHEM_NOTE, isAllChemRow } from "../_lib/all-chem-view";
import { BodyMatchInfo } from "./body-match-info";
import { RelatedList } from "./change-item";
import { EffectiveMultiInfo } from "./effective-multi-info";
import { InfoTip } from "./info-tip";
import { Fold } from "./fold";
import { DetailLinks, DetailSection, DetailSource, DetailTags, DetailTitle, SummaryBoxes } from "./master-detail";
import { OverseasLicense } from "./site-sources";
import { dotDate } from "./view";
import { isHs6Only } from "../_lib/match-labels";
import { itemEvidence, matchEvidence } from "../_lib/match-evidence";
import { NATURE_NOTE } from "../_lib/overseas-dates";
import { inAltNotesOf } from "../_lib/overseas-names";
import { isVisibleRuleOnly, ruleNotesOf } from "../_lib/india-rules";
import { DRAFT_LABEL, DRAFT_PHARMACOPOEIA_WORD, draftItemWord } from "../_lib/vn-drafts";
import { VBPL_SOURCE_LINE, vbplStatusText } from "../_lib/vn-vbpl-view";
import { CUSTOMS_SOURCE } from "../_lib/jp-customs-view";
import { MAFF_SOURCE } from "../_lib/jp-maff-view";
import { MHLW_SOURCE, mhlwSummaryText } from "../_lib/jp-mhlw-view";
import { NITE_SOURCE } from "../_lib/jp-nite-view";
import { TW_TRADE_SOURCE } from "../_lib/tw-trade-view";
import { TW_CUSTOMS_SOURCE } from "../_lib/tw-customs-view";
import { TW_CHA_SOURCE } from "../_lib/tw-cha-view";
import { JP_CAA_SOURCE } from "../_lib/jp-caa-view";
import { EUFA_SOURCE } from "../_lib/eu-food-additives-view";
import { UK_HSE_SOURCE } from "../_lib/uk-hse-view";
import { FSANZ_SOURCE, fsanzSummaryText } from "../_lib/au-fsanz-view";
import type { OverseasSort, ViewState } from "./view";

// 해외 규제 고른 문서의 오른쪽 상세(2026-12-05 왼쪽 표 + 오른쪽 상세). 예전 한 줄에 있던 것을 모두 옮겼다:
// 태그 줄(나라 · 문서 종류 + 시행 예정 D-N · 새 문서) → 번역 제목 · 원문 제목 · 원문 링크(AI 번역 안내는 맨 아래 출처 줄에만) → 발행 기관(문서 번호·처음 제정)
// → 날짜 상자(공포(또는 개정·공개) / 시행 + 여러 시행일 (i) · 소급) → 관련 품목(확인 필요 (i), 본문에서 찾은 곳 (i), 인도 QCO (i)) → KOTRA 원문 요약 → 그 나라 출처·라이선스.
// 2026-12-12: 순서를 국내 상세와 맞춤 — 태그·제목 → 날짜 칸 → 관련 품목 → 원문 링크까지 펼치고, 자료 내용(KOTRA 는 원문 요약)·첨부·문서 정보는 접는다.
// 우리가 요약하지 않는다(번역 제목은 저장된 AI 번역, 요약은 KOTRA 원문 그대로).

/** summary 글을 상세에 보이는 출처("자료 내용" 접는 칸) */
const SUMMARY_SOURCES: string[] = [CUSTOMS_SOURCE, MAFF_SOURCE, MHLW_SOURCE, NITE_SOURCE, JP_CAA_SOURCE, TW_TRADE_SOURCE, TW_CUSTOMS_SOURCE, FSANZ_SOURCE, UK_HSE_SOURCE, EUFA_SOURCE, TW_CHA_SOURCE];

/** 원문 제목의 언어(화면 읽기 프로그램용 lang) */
export const COUNTRY_LANG: Record<string, string> = { CN: "zh", VN: "vi", JP: "ja", AU: "en", US: "en", GB: "en", AT: "de", SE: "sv", IN: "en", EU: "en", CA: "en", TW: "zh-Hant" };

/** 인도 QCO 줄의 관련 품목 (i)(2026-12-04). 예외 조항은 PDF 를 봐야 해서 단정하지 않는다 */
const INDIA_QCO_NOTE =
  "인도에서 팔리는 제품에 인도 표준(BIS) 인증을 의무로 거는 명령입니다. 한국으로 수입하는 물건에 바로 적용되는 규제는 아닙니다.";

/** 철회된 인도 표준국 명령(86단계): 회색 "철회됨 (YYYY-MM-DD)". 84단계 "적용 끝남"과 같은 모양 */
/** 법령 초안 의견수렴 구분(11단계): 포털 목록 구분 우선. 의견수렴 중이면 마감일까지 D-N(마감 시각은 추정하지 않음) */
export function DraftStatusBadge({ status, to, today }: { status: "open" | "closed" | null; to: string | null; today: string }) {
  const base = "inline-block w-fit rounded-full px-2 py-0.5 text-body font-semibold whitespace-nowrap";
  if (status === "closed") return <span className={`${base} bg-line-soft text-muted`}>마감</span>;
  if (status !== "open") return null;
  const d = to ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
  return <span className={`${base} bg-brand-navy text-white`}>의견수렴 중{d != null && d >= 0 ? ` D-${d}` : ""}</span>;
}

/** 법령 초안 관련 품목 칸 (i) */
function draftItemNote(terms: readonly string[]): string {
  const why = terms.includes(DRAFT_PHARMACOPOEIA_WORD)
    ? "약전(Dược điển) 관련 초안입니다. 우리 품목이 실리거나 바뀌는지는 원문을 직접 확인해야 압니다."
    : terms.includes(DRAFT_LABEL.itemCheck)
    ? "HS 품목 분류표 전체를 바꾸는 초안입니다. 우리 품목이 바뀌는지는 첨부 부록을 직접 확인해야 압니다."
    : terms.includes(DRAFT_LABEL.chem)
      ? "제목에 화학 규제 단어가 있어 관련 초안으로 봅니다. 우리 품목 이름은 제목에 없습니다."
      : terms.includes(DRAFT_LABEL.trade)
        ? "제목에 수출입·관세 단어가 있어 관련 초안으로 봅니다. 우리 품목 이름은 제목에 없습니다."
        : "제목에서 우리 품목·규제 단어를 찾지 못한 초안입니다.";
  return terms.includes(DRAFT_LABEL.baseline) ? `${why} 처음 기준으로 등록한 초안이라 알림에 넣지 않았습니다. 마감일이 바뀌면 알립니다.` : why;
}

export function WithdrawnBadge({ on }: { on: string }) {
  return <span className="inline-block rounded-full bg-line-soft px-2 py-0.5 text-sub font-semibold whitespace-nowrap text-muted">철회됨 ({on})</span>;
}

/**
 * 같은 QCO 의 Scheme-I 명령 줄과 시행 예정 줄을 한 줄로 합쳤을 때(86단계, india-bis.ts mergeUpcoming): 두 표의 사실과 링크.
 * 시행일이 바뀌었으면 이전 시행일과 종류(늦춰지면 시행일 연기, 앞당겨지면 시행일 변경)
 */
function BisMateSection({ m }: { m: NonNullable<OverseasRow["bisMate"]> }) {
  const link = (url: string, label: string) => (
    <a href={url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
      {label} ↗
    </a>
  );
  const changed = m.upcoming.kind && m.upcoming.kind !== "시행 예정";
  return (
    <DetailSection title="같은 품질관리명령의 두 표">
      <ul className="space-y-1">
        <li>
          <span className="mr-1.5 text-sub text-muted">의무 인증 제품 표</span>
          <span lang="en">{m.qco.title}</span>
          {" · "}
          {[m.qco.soNo, m.qco.date ? `공포 ${dotDate(m.qco.date)}` : null].filter(Boolean).join(" · ")} {link(m.qco.url, "표 화면")}
        </li>
        <li>
          <span className="mr-1.5 text-sub text-muted">시행 예정 QCO 표</span>
          시행 {dotDate(m.upcoming.effectiveOn)}
          {changed && m.upcoming.previous ? ` (${m.upcoming.kind}, 이전 ${dotDate(m.upcoming.previous)})` : changed ? ` (${m.upcoming.kind})` : ""} {link(m.upcoming.url, "표 화면")}
        </li>
      </ul>
    </DetailSection>
  );
}

/** 인도 표준국 표 한 줄의 사실(86단계): IS 번호 · 제품 / QCO 이름 / S.O. 번호 · 날짜. isProduct = summary "IS 6100:1984 · 제품" */
function BisFacts({ isProduct, qco, soNo, date, bare = false }: { isProduct: string | null; qco: string; soNo: string | null; date: string | null; bare?: boolean }) {
  const [isNo, ...rest] = (isProduct ?? "").split(" · ");
  const lines: [string, string][] = [
    ["IS 번호", isNo || "-"],
    ["제품", rest.join(" · ") || "-"],
    ["QCO 이름", qco || "-"],
    ["S.O. 번호·날짜", [soNo, date ? dotDate(date) : null].filter(Boolean).join(" · ") || "-"],
  ];
  const body = (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
      {lines.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-sub text-muted">{k}</dt>
          <dd lang={k === "IS 번호" || k === "S.O. 번호·날짜" ? undefined : "en"} className="break-words">
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
  return bare ? body : <DetailSection title="인도 표준국(BIS) 표">{body}</DetailSection>;
}

/** 문서 종류 짧은 이름: "공고 (Notice)" → "공고". KOTRA "KOTRA 동향(참고)"는 자르지 않는다. 종류가 없으면 null */
export function kindShort(r: Pick<OverseasRow, "kindLabel" | "isKotra">): string | null {
  // 끝의 "(원문 종류)"만 뗀다(영문이 든 괄호). "의견수렴(마감)" 같은 한국어 괄호는 둔다(2026-12-07)
  return r.kindLabel === "종류 없음" ? null : r.isKotra ? r.kindLabel : r.kindLabel.replace(/\s*\([^()]*[A-Za-z][^()]*\)\s*$/, "");
}

/** 시행 예정이면 D-N(관련 법령 탭과 같은 모양): 30일 안 채운 남색, 그 뒤 하늘색 테두리. 오늘이거나 지났으면 없음 */
const SOON_DAYS = 30;
export function EffectiveBadge({ day, today }: { day: string; today: string }) {
  const dDay = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (!(dDay > 0)) return null;
  const base = "inline-block w-fit rounded-full px-2 py-0.5 text-body font-semibold whitespace-nowrap";
  return dDay <= SOON_DAYS ? <span className={`${base} bg-brand-navy text-white`}>D-{dDay}</span> : <span className={`${base} border border-brand-sky text-brand-sky`}>D-{dDay}</span>;
}

/**
 * 목록 날짜 칸(2026-12-05: 날짜 칸 = 정렬 기준 날짜). 앞에 작은 글자로 어떤 날짜인지.
 * 문서 날짜 정렬(pub·pub_old): 출처마다 무슨 날인지(overseas-dates.ts: 공포·게재·수정·게시·확인 …). 시행일 정렬(eff·eff_old): 시행일. 없으면 "-".
 */
export function overseasDate(r: OverseasRow, sort: OverseasSort): { label: string; value: string } {
  if (sort === "eff" || sort === "eff_old") return { label: "시행", value: dotDate(r.effectiveOn) };
  return { label: r.dateInfo.short, value: dotDate(r.publishedOn) };
}

export function OverseasDetail({
  r,
  today,
  view,
  nameOf,
  auAccessedOn,
}: {
  r: OverseasRow;
  today: string;
  view: ViewState;
  nameOf: Map<number, string>;
  auAccessedOn: string; // 호주 CC BY 표기 날짜
}) {
  // EU(2026-12-04): 시행일이 공포일보다 앞선 문서(소급 적용)는 "(소급)", 상태 배지 없음
  const retro = r.source === "eu-cellar" && Boolean(r.effectiveOn && r.publishedOn && r.effectiveOn < r.publishedOn);
  const lang = r.titleKo || r.isKotra || r.source === "eu-a2m" || r.source === "us-itc" ? "ko" : COUNTRY_LANG[r.country];
  const kind = kindShort(r);
  // 11단계: 베트남 정부 포털 법령 초안은 게시일 + 의견수렴 기간(시행일 상자 없음, 확정 법령과 헷갈리지 않게)
  const draftBoxes = r.draft
    ? [
        {
          label: "게시",
          value: (
            <span className="inline-flex items-center">
              {dotDate(r.publishedOn)}
              <InfoTip label={r.dateInfo.name} text={r.dateInfo.note} />
            </span>
          ),
        },
        {
          label: "의견수렴",
          value: (
            <span className="inline-flex items-center">
              {r.draft.commentFrom ? dotDate(r.draft.commentFrom) : "시작일 없음"} ~ {dotDate(r.draft.commentTo)}
              <InfoTip label="의견수렴 기간" text="포털 목록의 시작일·마감일 그대로입니다(시각·시간대 표시 없음). 마감 여부는 포털의 목록 구분을 따릅니다." />
            </span>
          ),
          badge: <DraftStatusBadge status={r.draft.status} to={r.draft.commentTo} today={today} />,
        },
      ]
    : null;
  const boxes = draftBoxes
    ? draftBoxes
    : [
        // 영국 정부 안내: 최초 게시일과 최종 수정일을 나눠 보인다. 최초 게시일은 매일 확인이 채운다(overseas-check.ts askFirstPublished)
        ...(r.source === "uk-govuk" ? [{ label: "최초 게시", value: r.enactedOn ? dotDate(r.enactedOn) : <span className="font-normal text-muted">확인 전</span> }] : []),
        {
          label: r.dateInfo.name,
          value: (
            <span className="inline-flex items-center">
              {dotDate(r.publishedOn)}
              <InfoTip label={r.dateInfo.name} text={r.dateInfo.note} />
            </span>
          ),
        },
        // 참고 자료는 시행일이 없다(안내문·동향·조사 진행). 시행일을 아는 줄만 보인다
        ...(r.dateInfo.nature === "참고 자료" && !r.effectiveOn
          ? []
          : [
              {
                label: "시행",
                value: (
                  <span className="inline-flex items-center">
                    {r.effectiveOn ? dotDate(r.effectiveOn) : <span className="font-normal text-muted">정보 없음</span>}
                    {retro && <span className="ml-1">(소급)</span>}
                    {r.effectiveOn && r.effectiveMulti && <EffectiveMultiInfo source={r.effectiveSource} lang={COUNTRY_LANG[r.country]} />}
                  </span>
                ),
                badge: r.effectiveOn && !retro ? <EffectiveBadge day={r.effectiveOn} today={today} /> : undefined,
              },
            ]),
      ];
  const related = r.itemNos.length > 0 ? { all: false, reason: "", items: r.itemNos.map((no) => ({ no, nameKo: nameOf.get(no) ?? "", reason: "" })) } : null;

  const links = [{ label: r.isKotra ? "첨부 보고서" : r.source === "in-bis" ? "인도 표준국(BIS) 표 화면" : `${r.siteKo} 원문`, url: r.url }];
  const evidence = matchEvidence(r);
  // 출처가 준 자료 글이 있는 줄(아래 "자료 내용" 접는 칸의 조건과 같은 출처들)
  const hasSummary = Boolean(r.summary) && (r.isKotra || SUMMARY_SOURCES.includes(r.source));

  return (
    <article className="text-body text-ink">
      <DetailTags
        kind={r.countryKo}
        detail={
          <span className="inline-flex items-center">
            {kind && <span title={r.kindLabel}>{kind} ·&nbsp;</span>}
            {r.dateInfo.nature}
            <InfoTip label="문서 성격" text={NATURE_NOTE[r.dateInfo.nature]} />
          </span>
        }
        badges={
          r.isNew || r.withdrawnOn ? (
            <>
              {r.isNew && <span className="rounded bg-brand-navy px-1.5 py-px text-tag font-semibold whitespace-nowrap text-white">새 문서</span>}
              {r.withdrawnOn && <WithdrawnBadge on={r.withdrawnOn} />}
            </>
          ) : null
        }
      />
      <DetailTitle
        title={r.titleKo ?? r.title}
        lang={lang}
        note={
          r.titleKo ? (
            <div className="mt-1 space-y-0.5">
              {/* AI 번역 안내는 화면 맨 아래 출처 줄에 있어 상세에서는 쓰지 않는다(2026-12-05) */}
              <p lang={COUNTRY_LANG[r.country]} className="text-body break-words text-ink">
                <span className="mr-1.5 text-sub font-semibold text-muted">원문 제목</span>
                {r.title}
              </p>
            </div>
          ) : null
        }
      />
      <SummaryBoxes boxes={boxes} />
      <DetailSection title="관련 품목">
        {isVisibleRuleOnly(r.itemNos, r.matchedTerms) ? (
          // 87단계: 인도 관보 MSIHC·화학사고 규칙 개정(규칙 이름으로만 걸림, 다루는 품목 미확인). MSIHC 2000 개정 목록 등재는 (i)의 참고 근거
          <p className="inline-flex items-center">
            화학 전반
            {ruleNotesOf(r.matchedTerms).map((n) => (
              <InfoTip key={n.label} label={n.label} text={n.note} />
            ))}
          </p>
        ) : inAltNotesOf(r.matchedTerms).some((n) => n.check) ? (
          // 86단계: 인도 IN_ALT 이름 중 용도가 다른 것(사료용 Common salt)으로 걸린 줄
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center">
              확인 필요
              {inAltNotesOf(r.matchedTerms)
                .filter((n) => n.check)
                .map((n) => (
                  <InfoTip key={n.term} label={n.term} text={n.note} />
                ))}
            </span>
            <RelatedList related={related} view={view} />
          </div>
        ) : isHs6Only(r.matchedTerms) ? (
          // 70단계: 이름·CAS 없이 HS 코드로만 걸린 줄
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center">
              확인 필요
              <InfoTip
                label="HS 코드로만 걸림"
                text="이름이나 CAS 번호는 없고 HS 코드 앞 6자리만 우리 품목과 같습니다. 같은 6자리에 다른 물질도 들어 있을 수 있어 원문에서 품목을 확인해야 합니다. 아래는 HS 코드가 같은 우리 품목입니다."
              />
            </span>
            <RelatedList related={related} view={view} />
          </div>
        ) : r.itemNos.length === 0 && r.bodyMatch?.kind === "rule" ? (
          <p className="inline-flex items-center">
            확인 필요
            <BodyMatchInfo kind="rule" hits={r.bodyMatch.hits} lang={r.bodyMatch.lang} titleOnly={r.bodyMatch.titleOnly} />
          </p>
        ) : r.source === "tw-moj" && r.itemNos.length === 0 ? (
          // 대만 법령 개정(2026-12-05): 관련 품목은 附表 PDF 를 사람이 봐야 알 수 있다
          <p className="inline-flex items-center">
            확인 필요
            <InfoTip label="대만 법령" text="관련 품목은 법령의 附表(첨부 PDF)를 직접 확인해야 알 수 있습니다." />
          </p>
        ) : isAllChemRow({ source: r.source, itemNos: r.itemNos, matchedTerms: r.matchedTerms, draft: Boolean(r.draft) }) ? (
          // 111단계: 화학물질 전반 줄(후생성·대만 화학물질관리서·영국 HSE·캐나다 품목 없는 줄, 화학 규제 초안, 인도 규칙 이름 줄)은 한 가지 말로
          <p className="inline-flex items-center">
            {ALL_CHEM_DETAIL}
            <InfoTip label="화학물질 전반" text={ALL_CHEM_NOTE} />
          </p>
        ) : r.draft && r.itemNos.length === 0 ? (
          // 11단계: 법령 초안. 품목이 없으면 무엇으로 걸렸는지("확인 필요"·"화학 전반"·"수출입·관세")
          <p className="inline-flex items-center">
            {draftItemWord(0, r.matchedTerms) ?? "-"}
            <InfoTip label="법령 초안" text={draftItemNote(r.matchedTerms)} />
          </p>
        ) : r.isReference && !evidence.confirmed && related ? (
          <p>검색 후보 · {related.items.map(it => it.nameKo || it.no).join(", ")} (알림 제외)</p>
        ) : r.isReference ? (
          <p className="inline-flex items-center">
            없음(참고 동향)
            {/* 111단계: KOTRA 글이 아닌 참고 줄(기준 등록 등)에 KOTRA 설명이 붙던 것을 고침 */}
            <InfoTip
              label="참고 동향"
              text={
                r.isKotra
                  ? `KOTRA 무역관의 동향 글입니다(법령 원문이 아닙니다).${r.matchedTerms.length ? ` 걸린 단어: ${r.matchedTerms.join(", ")}` : ""}`
                  : "처음 기준으로 남겨 둔 줄이거나 같은 소식을 다른 출처에서 이미 알린 줄이라, 참고로만 보여 드려요(카드·메일에는 넣지 않아요)."
              }
            />
          </p>
        ) : (
          <div className="flex flex-wrap items-start gap-1">
            <RelatedList related={related} view={view} />
            {r.bodyMatch?.kind === "name" && <BodyMatchInfo kind="name" hits={r.bodyMatch.hits} />}
            {(r.source === "in-dcpc" || r.source === "in-bis") && <InfoTip label="인도 품질관리명령" text={INDIA_QCO_NOTE} />}
            {/* 87단계: 인도 관보 MSIHC·화학사고 규칙 개정(품목 이름과 함께 걸림) */}
            {ruleNotesOf(r.matchedTerms).map((n) => (
              <InfoTip key={n.label} label={n.label} text={n.note} />
            ))}
            {/* 86단계: IN_ALT 이름 설명(AUS 32 = 요소수) */}
            {inAltNotesOf(r.matchedTerms)
              .filter((n) => !n.check)
              .map((n) => (
                <InfoTip key={n.term} label={n.term} text={n.note} />
              ))}
          </div>
        )}
      </DetailSection>
      {/* 왜 이 품목에 걸렸는지(2026-12-12): 본문에만 나온 이름은 관련성이 낮을 수 있어 그대로 알린다 */}
      {r.itemNos.length > 1 && itemEvidence(r, r.itemNos[0]) && (
        <p className="mb-3 text-sub text-muted">
          {r.itemNos.map(no => `${nameOf.get(no) ?? no} · ${itemEvidence(r, no)}`).join(" / ")}
        </p>
      )}
      {evidence.text && <p className="-mt-2 mb-3 text-sub text-muted">{evidence.text}</p>}
      <DetailLinks links={links} />
      {/* 나머지는 모두 접어 둔다(2026-12-12). 자료 글 → 첨부 → 문서 정보(발행 기관·효력 상태·나라별 표·같은 건) */}
      {hasSummary && (
        <Fold label={r.isKotra ? "원문 요약" : "자료 내용"}>
          {r.isKotra && r.summary && (
            <DetailSection title="원문 요약(KOTRA)">
              <p className="text-body leading-relaxed whitespace-pre-line">{r.summary}</p>
            </DetailSection>
          )}
          {/* 88단계 일본 세관: 세번·세율·기간·근거 정령(특수관세), 세번·관세율·분류 이유·다른 법령(사전교시), 공지 분류. 원문은 일본어 그대로 */}
          {(r.source === CUSTOMS_SOURCE || r.source === MAFF_SOURCE || r.source === MHLW_SOURCE || r.source === NITE_SOURCE || r.source === JP_CAA_SOURCE) && r.summary && (
            <DetailSection title={r.source === MAFF_SOURCE ? "농림수산성 목록 정보" : r.source === MHLW_SOURCE ? "후생노동성 안내" : r.source === NITE_SOURCE ? "NITE-CHRIP 업데이트 이력" : r.source === JP_CAA_SOURCE ? "소비자청 식품첨가물 고시" : "세관 자료"}>
              <p lang="ja" className="text-body leading-relaxed whitespace-pre-line break-words">
                {r.source === MHLW_SOURCE ? mhlwSummaryText(r.summary, today) : r.summary}
              </p>
            </DetailSection>
          )}
          {/* 93단계 대만 국제무역서: 공고 날짜·발문 번호·CCC 코드(우리 품목 HS 와 맞은 것)·규정 코드·"等N項" 안내·같은 법령(tw-moj) 연결 */}
          {r.source === TW_TRADE_SOURCE && r.summary && (
            <DetailSection title="국제무역서 공고 정보">
              <p lang="zh-Hant" className="text-body leading-relaxed whitespace-pre-line break-words">
                {r.summary}
              </p>
            </DetailSection>
          )}
          {/* 94단계 대만 세관: 사건 물품·대상국·상태·최근 공고·세율·기간(HS 는 원문 공고에서), 업무 공고·규칙 회신 */}
          {r.source === TW_CUSTOMS_SOURCE && r.summary && (
            <DetailSection title="대만 세관 자료">
              <p lang="zh-Hant" className="text-body leading-relaxed whitespace-pre-line break-words">
                {r.summary}
              </p>
            </DetailSection>
          )}
          {/* 102단계 호주·뉴질랜드 식품기준청: 번호(신청·제안)·단계·날짜(회람·관보 이름)·의견 마감(지나면 "마감 지남")·걸린 품목. 업체·직원 이름은 저장하지 않음 */}
          {r.source === FSANZ_SOURCE && r.summary && (
            <DetailSection title="호주·뉴질랜드 식품기준 진행">
              <p className="text-body leading-relaxed whitespace-pre-line break-words">{fsanzSummaryText(r.summary, today)}</p>
            </DetailSection>
          )}
          {/* 99단계 영국 HSE 화학물질 목록: 목록 이름·화면 수정일·본문 날짜·바뀐 것(새로 생긴 글·빠진 글 / 화면 수정일만 바뀜)·본문에 나온 우리 품목·목록 파일 이름 */}
          {r.source === UK_HSE_SOURCE && r.summary && (
            <DetailSection title="영국 HSE 목록 갱신">
              <p className="text-body leading-relaxed whitespace-pre-line break-words">{r.summary}</p>
            </DetailSection>
          )}
          {/* 98단계 EU 식품첨가물 DB: E번호·첨가물 이름·구분(그룹 조건)·빠진/새 사용 조건·근거 규정·같은 개정(EU 관보) */}
          {r.source === EUFA_SOURCE && r.summary && (
            <DetailSection title="EU 식품첨가물 사용 조건">
              <p lang="en" className="text-body leading-relaxed whitespace-pre-line break-words">
                {r.summary}
              </p>
            </DetailSection>
          )}
          {/* 96단계 대만 화학물질관리서: 공고·발표 날짜, 대상 물질 안내(첨부), 57종 목록 줄 내용 */}
          {r.source === TW_CHA_SOURCE && r.summary && (
            <DetailSection title="화학물질관리서 자료">
              <p lang="zh-Hant" className="text-body leading-relaxed whitespace-pre-line break-words">
                {r.summary}
              </p>
            </DetailSection>
          )}
        </Fold>
      )}
      {/* 11단계: 법령 초안 첨부(공식 파일 이름·링크만, 받지 않음) */}
      {r.draft && (
        <Fold label={`첨부 파일 ${r.draft.attachments.length}개`}>
          {r.draft.attachments.length === 0 ? (
            <p className="text-muted">없음</p>
          ) : (
            <ul className="space-y-0.5">
              {r.draft.attachments.map((a) => (
                <li key={a.url} className="break-all">
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                    {a.name} ↗
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      )}
      <Fold label="문서 정보">
        <DetailSection title="발행 기관">
          <p>
            {r.issuer || (r.draft ? "부처 미확인" : r.siteKo)}
            {r.docNumber && <span className="ml-2 text-muted">{r.source === "in-egazette" ? `관보 번호 ${r.docNumber}` : r.docNumber}</span>}
            {r.enactedOn && r.source !== "uk-govuk" && <span className="ml-2 text-muted">처음 제정 {dotDate(r.enactedOn)}</span>}
          </p>
          {/* 인도 관보(48단계): 관보마다 고정 주소가 없어 원문 링크는 관보 첫 화면 */}
          {r.source === "in-egazette" && r.docNumber && (
            <p className="mt-1 text-sub text-muted">원문은 관보 화면의 Search Gazette → Search by Gazette ID 에 관보 번호를 넣어 찾을 수 있습니다.</p>
          )}
        </DetailSection>
        {/* 12단계: 베트남 문서의 효력 상태(베트남 국가 법률 DB 기준). 짝을 지은 문서만, 통합본이 있으면 링크도 */}
        {r.vbpl && (
          <DetailSection title="효력 상태(베트남 국가 법률 DB 기준)">
            {r.vbpl.url ? (
              <>
                <p>
                  {vbplStatusText(r.vbpl.status)}
                  {r.vbpl.effFrom && <span className="ml-2 text-muted">시행일 {dotDate(r.vbpl.effFrom)}</span>}
                </p>
                <p className="mt-1 text-sub text-muted">
                  {r.vbpl.checkedAt && <>{dotDate(r.vbpl.checkedAt)} 확인 · </>}
                  <a href={r.vbpl.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                    vbpl.vn 에서 보기 ↗
                  </a>
                </p>
              </>
            ) : (
              <p className="text-muted">vbpl.vn 에서 이 문서를 아직 찾지 못했습니다.</p>
            )}
            {r.vbpl.vbhnUrl && (
              <p className="mt-1 text-body">
                통합본{" "}
                <a href={r.vbpl.vbhnUrl} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                  {r.vbpl.vbhnNo ?? "보기"} ↗
                </a>
                <span className="ml-1 text-muted">(개정됐을 수 있음, 원문 확인)</span>
              </p>
            )}
            <p className="mt-1 text-sub text-muted">{VBPL_SOURCE_LINE}</p>
          </DetailSection>
        )}
        {/* 인도 표준국(86단계): IS 번호·제품 이름·QCO 이름·S.O. 번호·날짜(표 화면 그대로) */}
        {/* 시행 예정 줄이 보이는 줄이면 명령 이름·S.O. 는 합친 명령 줄의 것 */}
        {r.source === "in-bis" && (
          <BisFacts
            isProduct={r.summary}
            qco={r.bisMate?.qco.title ?? r.title}
            soNo={r.bisMate ? r.bisMate.qco.soNo : r.docNumber}
            date={r.bisMate ? r.bisMate.qco.date : r.publishedOn}
          />
        )}
        {r.bisMate && <BisMateSection m={r.bisMate} />}
        {/* 인도 화학부 줄과 같은 명령인 BIS 줄(86단계, india-bis.ts): 출처 두 곳을 같이 */}
        {r.bisTwin && (
          <DetailSection title="인도 표준국(BIS) 표에도 있음">
            <BisFacts isProduct={r.bisTwin.isProduct} qco={r.bisTwin.title} soNo={r.bisTwin.soNo} date={r.bisTwin.date} bare />
            <p className="mt-1">
              <a href={r.bisTwin.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                인도 표준국(BIS) 표 화면 ↗
              </a>
            </p>
          </DetailSection>
        )}
        {/* 93·94단계: 대만 출처끼리 같은 건(법령 ↔ 개정 공고, 국제무역서 ↔ 세관 같은 반덤핑 사건) */}
        {(r.twLinked?.length ?? 0) > 0 && (
          <DetailSection title="같은 건(대만 다른 출처)">
            {r.twLinked!.map((t) => (
              <p key={t.url} className="text-body">
                <span className="text-muted">{t.siteKo} · </span>
                <a href={t.url} target="_blank" rel="noopener noreferrer" className="text-brand-sky underline underline-offset-2">
                  {t.titleKo ?? t.title} ↗
                </a>
              </p>
            ))}
          </DetailSection>
        )}
      </Fold>
      <DetailSource>
        <OverseasLicense source={r.source} auAccessedOn={auAccessedOn} />
      </DetailSource>
    </article>
  );
}
