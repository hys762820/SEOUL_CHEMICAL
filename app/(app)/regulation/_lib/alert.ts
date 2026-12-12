// 규제 변경 알림 메일 만들기(2026-12-09, 75단계: 규제 화면 맨 위 카드 4개와 같은 틀, 줄마다 [자세히 보기]).
// - 고르는 줄: 이번 실행(오늘 아침 국내 확인)에서 새로 생긴 변경 내역 줄 + 새 입법·행정예고 + 지난 메일 뒤 새로 본 해외 문서. 화면 카드는 최근 7일이라
//   숫자가 다를 수 있어 메일 맨 위에 기준을 한 줄로 적는다. 바뀐 게 없으면 null.
// - 칸 순서(화면 카드 이름 그대로): 1. 국내 변경 · 2. 위험물·유해화학물질 지정 · 3. HS 코드 변경 · 4. 새 해외 문서. 0건 칸도 "변경 0건"으로 남긴다.
//   한 줄은 한 칸에만 넣는다(화면 카드는 2·3번 줄도 국내 변경에 함께 센다). 칸마다 우선순위순 10줄(긴급은 모두 표시), 나머지는 "외 N건은 규제 화면에서 보기".
// - 문장은 DB 칸 값을 정해진 틀에 끼운다(AI 를 쓰지 않음). 해외 원문 제목은 넣지 않는다(번역 제목도 넣지 않음).
// - [자세히 보기] = 규제 화면의 그 줄(?sel=)을 그 줄의 구분·날짜 하루로 좁힌 주소(view.ts viewHref). 줄 번호를 모르면(dry-run) 그 구분 목록.
//   사이트 주소: REGULATION_SITE_URL → VERCEL_PROJECT_PRODUCTION_URL(https://) → http://localhost:3000(alertSiteUrl).
// - 오래 불러오지 못한 출처(3일 이상)와 확인할 것은 4칸 뒤에. 요청 주소, 키, DB 주소, 오류 원문, 메일 주소는 넣지 않는다.

import { isBroadChangeField } from "./chem-broad";
import { comparePriority, priority, type Priority } from "./review-priority";
import type { EmailMessage } from "../_adapters/email";
import type { Applies } from "./applicability";
import { LAW_EFFECTIVE_FIELD, LAW_ENDED_FIELD, SOURCE_INFO, parseLawVersionText } from "./change-words";
import type { LawItems } from "./change-words";
import { HS_TABLE_RULE } from "./law-watch";
import { GAZETTE_AD_FIELD, GAZETTE_SUPPLY_FIELD, isGazetteField } from "./gazette-view";
import { SUPPLY_NEW_FIELD, isSupplyField } from "./supply-view";
import { IMPFOOD_SITE, MFDS_ORG, isImpfoodField, isMfdsField, mfdsBoardWord } from "./mfds-view";
import { isFeedImportField } from "./feed-view";
import { isStrategicField } from "./strategic-view";
import { BILL_PASSED_FIELD } from "./law-bills";
import { STREAK_HINT, streakSentence } from "./failure-streak";
import { isLong, shorten } from "./line-diff";
import { hazmatTitle, isHazmatField } from "./hazmat-view";
import { revisionCauseText, type RevisionCause } from "./law-check";
import { designationBasisPair, designationBasisText, designationShort, isDesignationBasisField, isDesignationField } from "./designation-view";
import { HS_CODE_FIELD } from "./hs-check";
import { splitLawNote } from "./law-note";
import type { Change } from "./regulation-check";
import { SCREEN_CARD_LINKS, parseView, viewHref } from "../_components/view";
import type { ListKind, ViewState } from "../_components/view";

/** 과거 이력 줄의 field 앞 표시(customs-history.ts·screen-data.ts 와 같다) */
const PAST_PREFIX = "[과거 이력] ";

/** 해당 여부 순서(화면 정렬도 같다). 공통 적용은 확인 필요 다음. */
export const APPLIES_ORDER: readonly Applies[] = ["항상", "확인 필요", "공통 적용", "용도에 따라", "해당 없음(다른 물질)"];

/** 새로 본 입법예고·행정예고(감시 법령에 걸린 것). id·day = 규제 화면 예고 줄 번호와 처음 본 날(있으면 [자세히 보기]가 그 줄로) */
export type AlertLawNotice = { kind: "입법" | "행정"; title: string; endsOn: string | null; url: string; lawName?: string; id?: number; day?: string; /** 2026-12-12: 이미 알린 예고의 마감일 정정·취소 한 줄 */ note?: string };

/** 새 해외 문서. country = 나라 이름, items = "5. 가성소다" 같은 품목 글자, kind = 화면 문서 종류 한국어 이름, id·day = 해외 규제 줄 번호·처음 본 날 */
export type AlertOverseasDoc = { due?: string | null; comment?: boolean; withdrawn?: boolean; country: string; items: string[]; title: string; kind: string; url: string; id?: number; day?: string; /** 111단계: 화학물질 전반 줄(all-chem-view.ts) */ allChem?: boolean };

/** 매일 확인에서 FAILURE_STREAK_ALERT번 이상 이어진 조회 실패(화면 팝업과 같은 것) */
export type AlertFailure = { label: string; itemLabel: string; days: number; firstDay: string };

/** 변경 내역 줄의 규제 화면 줄 번호와 감지한 날(서울). 저장 뒤 run-check.ts 가 DB 에서 읽어 넘긴다 */
export type ChangeRef = { id: number; day: string };

/** REGULATION_ALERT_TO(쉼표로 여러 명)를 받는 사람 목록으로. 없으면 빈 목록. */
export function getAlertRecipients(): string[] {
  return (process.env.REGULATION_ALERT_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 서울 날짜 YYYY-MM-DD */
export function seoulDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * 메일 링크 앞부분(75단계): REGULATION_SITE_URL → Vercel 이 주는 VERCEL_PROJECT_PRODUCTION_URL(앞에 https://) → http://localhost:3000.
 * 내 컴퓨터 주소로 떨어지면 log 에 경고 한 줄.
 */
export function alertSiteUrl(log?: (line: string) => void): string {
  const own = process.env.REGULATION_SITE_URL?.trim();
  if (own) return own.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  log?.("경고: 메일 링크가 내 컴퓨터 주소입니다(http://localhost:3000). 배포에서는 REGULATION_SITE_URL 을 넣으세요.");
  return "http://localhost:3000";
}

/** 타법개정 원인 지도(revisionCauses)의 열쇠: 법령 이름 | 바뀐 뒤 판 글자 */
export function lawCauseKey(c: Pick<Change, "name_ko" | "after_value">): string {
  return `${c.name_ko ?? ""}|${c.after_value ?? ""}`;
}

type Section = 1 | 2 | 3 | 4;
/** 한 줄: 칸, 문장, [자세히 보기] 주소, 제목에 쓸 짧은 말과 우선순위(작을수록 먼저) */
type MailLine = { priority: Priority; section: Section; text: string; href: string; short: string; rank: number };

const SECTION_TITLE: Record<Section, string> = {
  1: SCREEN_CARD_LINKS.find((c) => c.key === "domestic")!.title,
  2: SCREEN_CARD_LINKS.find((c) => c.key === "hazmat")!.title,
  3: SCREEN_CARD_LINKS.find((c) => c.key === "hs")!.title,
  4: SCREEN_CARD_LINKS.find((c) => c.key === "overseas")!.title,
};
const SECTION_KEY: Record<Section, "domestic" | "hazmat" | "hs" | "overseas"> = { 1: "domestic", 2: "hazmat", 3: "hs", 4: "overseas" };
const MAX_LINES = 10;
const NAVY = "#1f2a61";
const SKY = "#367fa1";

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** "2026-12-19 시행 (D-10)" / 지난 날이면 "2026-12-01 시행". 시행일이 없으면 빈 글자 */
function effText(eff: string | null | undefined, today: string): string {
  if (!eff) return "";
  const d = daysBetween(today, eff);
  return `${eff} 시행${d > 0 ? ` (D-${d})` : d === 0 ? " (오늘)" : ""}`;
}
/** "12월 9일" */
const koDay = (ymd: string) => `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일`;
const bareField = (f: string) => (f.startsWith(PAST_PREFIX) ? f.slice(PAST_PREFIX.length) : f);

/** 품목 칸 글자(화면 목록 품목 칸과 같은 모양): "모든 품목", "4. 인산", "2. 요소 외 1개". 없으면 null */
function itemsShort(li: LawItems | null | undefined): string | null {
  if (!li) return null;
  if (li.all) return "모든 품목";
  if (li.items.length === 0) return li.note ? "확인 필요" : null;
  const f = li.items[0];
  return `${f.no}. ${f.nameKo}${li.items.length > 1 ? ` 외 ${li.items.length - 1}개` : ""}`;
}
/** 해외 문서 품목 글자 */
const docItemsShort = (items: string[]) => (items.length ? `${items[0]}${items.length > 1 ? ` 외 ${items.length - 1}개` : ""}` : null);

/** 바뀐 종류 쉬운 말 */
function kindWord(c: Change): string {
  const f = bareField(c.field);
  if (f === BILL_PASSED_FIELD) return "국회 본회의 가결";
  if (f === "덤핑방지관세 신설") return "새로 생김";
  if (isGazetteField(c.field)) return c.field === GAZETTE_AD_FIELD ? "무역위원회·덤핑 공고" : c.field === GAZETTE_SUPPLY_FIELD ? "매점매석·긴급수급조정 공고" : "정정 공고";
  if (f === LAW_EFFECTIVE_FIELD) return "시행일 바뀜";
  if (f === LAW_ENDED_FIELD) return "폐지 또는 이름 변경, 원문 확인";
  if (c.change_type === "추가") return "새로 생김";
  if (c.change_type === "삭제") return c.source === "law" ? "없어짐(현행 목록에서 빠짐)" : "없어짐";
  return "내용 바뀜";
}

export function buildRegulationAlert(opts: {
  changes: Change[];
  failures: AlertFailure[];
  date: string; // YYYY-MM-DD
  to: string[];
  notices?: string[]; // 맨 아래 "확인할 것"(HS 코드 확인 필요, 새 HS부호 파일 등)
  lawItems?: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts). 화면 품목 칸과 같은 글자로 쓴다
  lawNotices?: AlertLawNotice[]; // 새 입법·행정예고
  overseasDocs?: AlertOverseasDoc[]; // 새 해외 문서
  /** 타법개정 판을 바뀌게 한 법령(53단계). 열쇠 = lawCauseKey(c). 없으면 "다른 법 개정에 따라 바뀜"만 */
  revisionCauses?: Map<string, RevisionCause | null>;
  /** 75단계: 링크 앞부분(alertSiteUrl)과 줄 번호(저장 뒤에만 있음) */
  siteUrl?: string;
  changeRefs?: Map<Change, ChangeRef>;
}): EmailMessage | null {
  const { failures, date, to } = opts;
  // 58단계: 화학 전반 줄(관보 화학 원료 공고·지정 고시 새 판 요약)은 DB 에만 두고 메일에 넣지 않는다
  const changes = opts.changes.filter((c) => !isBroadChangeField(c.field));
  const lawNotices = opts.lawNotices ?? [];
  const overseas = opts.overseasDocs ?? [];
  const notices = opts.notices ?? [];
  if (changes.length === 0 && lawNotices.length === 0 && overseas.length === 0) return null;
  const site = (opts.siteUrl ?? "http://localhost:3000").replace(/\/+$/, "");
  const base: ViewState = parseView({});
  const link = (change: Partial<ViewState>) => `${site}${viewHref(base, { q: "", itemList: [], ...change })}`;
  /** 줄 하나의 [자세히 보기]: 줄 번호가 있으면 그 구분·그날 하루로 좁혀 그 줄을 고른다. 없으면 그 구분 목록(전체 기간) */
  const changeLink = (tab: "changes" | "overseas", kind: ListKind | null, ref: { id?: number; day?: string } | null | undefined) =>
    ref?.id != null && ref.day
      ? link({ tab, kind, period: "range", from: ref.day, to: ref.day, sel: String(ref.id), page: 1 })
      : link({ tab, kind, period: "all", from: null, to: null, page: 1 });

  const lines: MailLine[] = [];
  // 품목 줄(법령 아닌 줄)의 name_ko 는 품명. 품목이 없으면 열쇠(HS·CAS)
  const itemOf = (c: Change) => (c.item_no != null ? `${c.item_no}. ${c.name_ko ?? ""}` : c.key);
  const itemNameOnly = (c: Change) => itemOf(c).replace(/^\d+\.\s*/, "");

  for (const c of changes) {
    const assessment = priority({
      target: "change", field: c.field, excluded: c.applies === "해당 없음(다른 물질)",
      due: c.effective_on ?? (c.source === "customs" ? c.revised_on : null),
      direct: c.source === "law" ? splitLawNote(c.after_value).note?.startsWith("품목 직접 관련") : c.item_no != null,
    }, date);
    const add = (line: Omit<MailLine, "priority">) => lines.push({ ...line, priority: assessment });
    const ref = opts.changeRefs?.get(c);
    const f = bareField(c.field);
    // 2. 위험물·유해화학물질 지정: 지정 고시 줄(지정·해제·기준 변경)
    if (c.source === "law" && isDesignationField(c.field)) {
      const short = designationShort(c.name_ko);
      const item = (c.after_value ?? c.before_value ?? "").match(/^(\d+\.\s*[^—]+?)\s*—/)?.[1] ?? (c.item_no != null ? `${c.item_no}번` : "");
      const what = isDesignationBasisField(c.field)
        ? `기준 변경 ${designationBasisPair(c.before_value, c.after_value)}`
        : c.change_type === "삭제"
          ? `지정 해제(${designationBasisText(c.before_value)})`
          : `지정 ${designationBasisText(c.after_value)}`;
      const eff = effText(c.effective_on, date);
      const word = isDesignationBasisField(c.field) ? "기준 변경" : c.change_type === "삭제" ? "지정 해제" : "지정";
      add({
        section: 2,
        text: `${short} 지정고시: ${item} ${what}.${eff ? ` ${eff}` : ""}`,
        href: changeLink("changes", "hazmat", ref),
        short: `${item.replace(/^\d+\.\s*/, "")} 유해화학물질 ${word}`,
        rank: 0,
      });
      continue;
    }
    // 2. 위험물 지정·해제·종류·등급 변경(49·53단계, 국내 화학물질 출처 줄)
    if (c.source !== "law" && isHazmatField(c.field)) {
      const title = hazmatTitle(c.field, c.before_value, c.after_value) ?? f;
      add({
        section: 2,
        text: `${itemOf(c)}: ${title} — ${c.before_value ?? "없음"} → ${c.after_value ?? "없음"}.`,
        href: changeLink("changes", "hazmat", ref),
        short: `${itemNameOnly(c)} ${title}`,
        rank: 0,
      });
      continue;
    }
    // 3. HS 코드 변경: HS부호 파일에서 우리 코드가 없어지거나 나뉨(53단계) / 품목분류표 고시 개정(40단계)
    if (c.field === HS_CODE_FIELD) {
      add({
        section: 3,
        text: `${itemOf(c)}: HS 코드 변경 ${c.before_value ?? ""} → ${c.after_value ?? ""}.`,
        href: changeLink("changes", "hs", ref),
        short: `${itemNameOnly(c)} HS 코드 변경`,
        rank: 2,
      });
      continue;
    }
    // 1. 매점매석·긴급수급조정 고시(84단계): 새 고시 / 감시 고시 별표의 우리 품목 추가·해제
    if (c.source === "law" && isSupplyField(c.field)) {
      const isNew = c.field.replace(/^\[과거 이력\] /, "") === SUPPLY_NEW_FIELD;
      const item = c.item_no != null ? ` '${c.item_no}번 품목'에 관련된 고시입니다.` : "";
      add({
        section: 1,
        text: isNew
          ? `새 매점매석·긴급수급조정 고시: ${c.name_ko ?? ""}.${item} ${c.after_value ?? ""}.`
          : `${c.name_ko ?? ""} 별표: ${c.change_type === "삭제" ? `${c.before_value ?? ""} → 대상에서 빠짐` : (c.after_value ?? "")}.`,
        href: changeLink("changes", "law", ref),
        short: isNew ? `새 매점매석 고시${c.item_no != null ? `(${c.item_no}번 품목)` : ""}` : `매점매석 대상 ${c.change_type === "삭제" ? "해제" : "추가"}`,
        rank: 1,
      });
      continue;
    }
    // 1. 전략물자수출입고시 별표 비교 줄(82단계): 통제번호·해당/조건부를 같이
    if (c.source === "law" && isStrategicField(c.field)) {
      const word = c.change_type === "삭제" ? "해제" : c.change_type === "값 변경" ? "조건 변경" : "해당 추가";
      const now = (c.after_value ?? "").replace(/ · 전략물자수출입고시 제.*$/, "");
      const what = c.change_type === "추가" ? now : c.change_type === "삭제" ? `${c.before_value ?? ""} → 별표에서 빠짐` : `${c.before_value ?? ""} → ${now}`;
      add({
        section: 1,
        text: `전략물자수출입고시 ${word}: ${what}. 수출할 때 확인하세요.${c.revised_on ? ` 발령 ${c.revised_on}.` : ""}`,
        href: changeLink("changes", "law", ref),
        short: `${c.item_no != null ? `${c.item_no}번 품목 ` : ""}전략물자 ${word}`,
        rank: 1,
      });
      continue;
    }
    // 1. 사료검사기준 별표 5 비교 줄(80단계): 우리 품목 HS 가 수입신고 대상에 새로 들어오거나 빠짐
    if (c.source === "law" && isFeedImportField(c.field)) {
      const removed = c.change_type === "삭제";
      const what = removed ? `${(c.before_value ?? "").replace(/ · 사료로 수입하면 수입신고 대상$/, "")} — 수입신고 대상에서 빠짐` : (c.after_value ?? "").split(" · ")[0];
      add({
        section: 1,
        text: `사료검사기준 별표 5(수입신고대상 사료의 품목): ${what}.${removed ? "" : " 사료로 수입하면 수입신고 대상입니다."}${c.revised_on ? ` 발령 ${c.revised_on}.` : ""}`,
        href: changeLink("changes", "law", ref),
        short: `${c.item_no != null ? `${c.item_no}번 품목 ` : ""}사료 수입신고 대상 ${removed ? "제외" : "추가"}`,
        rank: 1,
      });
      continue;
    }
    // 1. 식약처 공지·공고(77단계)·수입식품정보마루(78단계): 우리 품목이 나온 글. 제목 원문 그대로
    if (c.source === "law" && isMfdsField(c.field)) {
      const item = c.item_no != null ? `${c.item_no}번 품목` : "관련 품목 없음";
      const impfood = isImpfoodField(c.field);
      // 78단계: 저장한 한 줄의 "제조국 … · 제조회사 … · 위반 …" 부분(앞의 게시판·날짜는 빼고)
      const extra = impfood ? (c.after_value ?? "").split(" · ").filter((p) => /^(제조국|제조회사|위반) /.test(p)).join(", ") : "";
      add({
        section: 1,
        text: impfood
          ? `${IMPFOOD_SITE} ${mfdsBoardWord(c.field)} "${c.name_ko ?? ""}"에 '${item}'이 나옵니다.${extra ? ` ${extra}.` : ""}${c.revised_on ? ` 등록 ${c.revised_on}.` : ""}`
          : `${MFDS_ORG} ${mfdsBoardWord(c.field)} "${c.name_ko ?? ""}"에 '${item}'이 나옵니다.${c.revised_on ? ` 게시 ${c.revised_on}.` : ""}`,
        href: changeLink("changes", "law", ref),
        short: impfood ? `${mfdsBoardWord(c.field)} ${c.name_ko ?? ""}` : `식약처 ${mfdsBoardWord(c.field)} ${c.name_ko ?? ""}`,
        rank: 1,
      });
      continue;
    }
    if (c.source === "law") {
      // 법령·고시 줄(1번, 품목분류표 고시는 3번)
      const hsRule = c.name_ko === HS_TABLE_RULE;
      const note = splitLawNote(c.after_value).note; // 70단계: 품목 직접 관련 / 법령 전체 개정
      const li = opts.lawItems?.get(c.name_ko ?? "");
      const items = c.item_no != null && !li ? `${c.item_no}번 품목` : (itemsShort(li) ?? "관련 품목 없음");
      const cause =
        c.source === "law" && /^타법/.test(parseLawVersionText(c.after_value)?.revisionType ?? "")
          ? ` ${revisionCauseText(opts.revisionCauses?.get(lawCauseKey(c)) ?? null)}.`
          : "";
      const eff = effText(c.effective_on, date);
      const word = kindWord(c);
      const kind: ListKind = hsRule ? "hs" : f === BILL_PASSED_FIELD ? "bill" : "law";
      add({
        section: hsRule ? 3 : 1,
        text: `${c.name_ko ?? c.key}에 변경된 내용이 있습니다(${word}). '${items}'에 관련된 변경입니다${note ? `(${note})` : ""}.${cause}${eff ? ` ${eff}` : ""}`,
        href: changeLink("changes", kind, ref),
        short: `${c.name_ko ?? c.key} ${f === "개정" ? "개정" : word}`,
        rank: hsRule ? 2 : note?.startsWith("품목 직접 관련") ? 1 : 3,
      });
      continue;
    }
    // 1. 국내 규제(세관장확인·화학물질 정보·MSDS·식품첨가물 등) 품목 줄
    const head = f.split(" > ")[0];
    const value = c.change_type === "값 변경" ? `${c.before_value ?? ""} → ${c.after_value ?? ""}` : ((c.change_type === "추가" ? c.after_value : c.before_value) ?? "");
    const shortValue = isLong(value) ? shorten(value) : value;
    add({
      section: 1,
      text: `${itemOf(c)}: ${SOURCE_INFO[c.source].short}${head && c.source !== "customs" ? ` '${head}'` : ""}에 변경된 내용이 있습니다(${kindWord(c)}).${shortValue ? ` ${shortValue}` : ""}${c.revised_on && !/적용/.test(shortValue) ? ` 적용 ${c.revised_on}` : ""}`,
      href: changeLink("changes", "regulation", ref),
      short: `${itemNameOnly(c)} ${SOURCE_INFO[c.source].short} 변경`,
      rank: 3,
    });
  }
  // 1번 칸 끝: 새 입법·행정예고(화면 변경 내역 구분 "입법·행정예고")
  for (const n of lawNotices) {
    const items = n.lawName ? itemsShort(opts.lawItems?.get(n.lawName)) : null;
    const d = n.endsOn ? daysBetween(date, n.endsOn) : null;
    // 83단계: 마감일을 모르는 예고(관보로만 받은 것 등)는 "(의견 마감 원문 확인)"
    const due = n.note === "취소됨" ? "" : n.endsOn ? `의견 마감 ${n.endsOn}${d != null && d > 0 ? ` (D-${d})` : d === 0 ? " (오늘)" : ""}` : "(의견 마감 원문 확인)";
    lines.push({
      priority: priority({ target: "notice", due: n.endsOn, canceled: n.note === "취소됨", corrected: Boolean(n.note) }, date),
      section: 1,
      text: `${n.kind}예고${n.note ? ` ${n.note}` : ""}: ${n.title}.${items ? ` '${items}'에 관련된 예고입니다.` : ""}${due ? ` ${due}` : ""}`,
      href: changeLink("changes", "notice", n),
      short: `${n.kind}예고${n.note ? ` ${n.note}` : ""}`,
      rank: 5,
    });
  }
  // 4. 새 해외 문서
  for (const o of overseas) {
    const items = docItemsShort(o.items);
    lines.push({
      priority: priority({ target: "overseas", due: o.due, comment: o.comment, canceled: o.withdrawn }, date),
      section: 4,
      // 111단계: 화학물질 전반 줄은 화면과 같은 말로
      text: `${o.country} - ${o.kind || "문서"} · ${o.title}${o.due && !o.withdrawn ? ` (${o.comment ? "의견 마감" : "시행"} ${o.due})` : ""}: ${items ? `${items} 관련 문서가 새로 나왔습니다.` : o.allChem ? "화학물질 전반에 적용되는 문서가 새로 나왔습니다(우리 품목 이름은 없음, 참고)." : "우리 품목 없이 규제 단어로 걸린 문서가 새로 나왔습니다."}`,
      href: changeLink("overseas", null, o),
      short: `${o.country} 새 해외 문서`,
      rank: 4,
    });
  }

  // 검토 등급과 가까운 기한 우선. 동률이면 기존 문서 종류별 순서를 유지한다.
  lines.sort((a, b) => comparePriority(a.priority, b.priority) || a.rank - b.rank);
  for (const l of lines) l.text = `[${l.priority.level} · ${l.priority.reason}] ${l.text}`;
  const top = lines[0];
  const subject = `[규제 알림] ${koDay(date)} · [${top.priority.level}] ${top.short}${lines.length > 1 ? ` 외 ${lines.length - 1}건` : ""}`;

  const sections = ([1, 2, 3, 4] as Section[]).map((s) => {
    const list = lines.filter((l) => l.section === s);
    const changeCount = s === 1 ? list.length - lawNotices.length : list.length;
    const head =
      s === 1 && lawNotices.length ? `변경 ${changeCount}건 · 예고 ${lawNotices.length}건` : `변경 ${list.length}건`;
    const more = SCREEN_CARD_LINKS.find((c) => c.key === SECTION_KEY[s])!;
    const limit = Math.max(MAX_LINES, list.filter((l) => l.priority.level === "긴급").length);
    return { s, title: SECTION_TITLE[s], head, shown: list.slice(0, limit), rest: list.length - limit, moreHref: link(more.link) };
  });
  const urgent = lines.filter((l) => l.priority.level === "긴급").length;
  const basis = `${urgent ? "긴급 " + urgent + "건 · " : ""}이번 수집에서 확인한 변경입니다. 등급은 검토 우선순위입니다.`;
  const failureLines = failures.map((f) => `${streakSentence(f.label, f.itemLabel, f.days)} (처음 실패 ${f.firstDay})`);
  const home = `${site}/regulation`;

  // ---- 글자 본문 ----
  const text: string[] = [`규제 변경 알림 (${koDay(date)})`, basis];
  for (const sec of sections) {
    text.push("");
    text.push(`${sec.s}. ${sec.title} - ${sec.head}`);
    for (const l of sec.shown) text.push(` · ${l.text}  [자세히 보기] ${l.href}`);
    if (sec.rest > 0) text.push(` 외 ${sec.rest}건은 규제 화면에서 보기: ${sec.moreHref}`);
  }
  if (failureLines.length > 0) {
    text.push("", "오래 불러오지 못한 출처");
    for (const f of failureLines) text.push(` · ${f}`);
    text.push(` ${STREAK_HINT} 불러오지 못한 동안 이 출처의 기준은 그대로 둡니다.`);
  }
  if (notices.length > 0) {
    text.push("", "확인할 것");
    for (const n of notices) text.push(` · ${n}`);
  }
  text.push("", "공식 원문 기준이며 참고용입니다.", `[규제 화면 열기] ${home}`);

  // ---- HTML 본문(남색·하늘색만, 빨간색 없음) ----
  const a = (href: string, label: string) => `<a href="${esc(href)}" style="color:${SKY};font-weight:600;text-decoration:none;white-space:nowrap">${esc(label)}</a>`;
  const html: string[] = [];
  html.push(`<div style="font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:14px;line-height:1.6;color:#1b1f2a;max-width:720px">`);
  html.push(`<h2 style="margin:0 0 4px;color:${NAVY};font-size:20px">규제 변경 알림 (${esc(koDay(date))})</h2>`);
  html.push(`<p style="margin:0 0 12px;color:#5f6783;font-size:13px">${esc(basis)}</p>`);
  for (const sec of sections) {
    html.push(
      `<h3 style="margin:16px 0 6px;padding:6px 10px;border-left:4px solid ${NAVY};background:#eef3f8;color:${NAVY};font-size:15px">${sec.s}. ${esc(sec.title)} <span style="font-weight:600">- ${esc(sec.head)}</span></h3>`,
    );
    if (sec.shown.length) {
      html.push(`<ul style="margin:0;padding-left:20px">`);
      for (const l of sec.shown) html.push(`<li style="margin:4px 0">${esc(l.text)} ${a(l.href, "[자세히 보기]")}</li>`);
      html.push("</ul>");
    }
    if (sec.rest > 0) html.push(`<p style="margin:4px 0 0 20px">외 ${sec.rest}건은 ${a(sec.moreHref, "규제 화면에서 보기")}</p>`);
  }
  if (failureLines.length > 0) {
    html.push(`<h3 style="margin:16px 0 6px;color:${NAVY};font-size:15px">오래 불러오지 못한 출처</h3><ul style="margin:0;padding-left:20px">`);
    for (const f of failureLines) html.push(`<li>${esc(f)}</li>`);
    html.push(`</ul><p style="margin:4px 0 0">${esc(STREAK_HINT)} 불러오지 못한 동안 이 출처의 기준은 그대로 둡니다.</p>`);
  }
  if (notices.length > 0) {
    html.push(`<h3 style="margin:16px 0 6px;color:${NAVY};font-size:15px">확인할 것</h3><ul style="margin:0;padding-left:20px">`);
    for (const n of notices) html.push(`<li>${esc(n)}</li>`);
    html.push("</ul>");
  }
  html.push(`<p style="margin:20px 0 8px;color:#5f6783;font-size:13px">공식 원문 기준이며 참고용입니다.</p>`);
  html.push(
    `<p style="margin:0"><a href="${esc(home)}" style="display:inline-block;padding:8px 16px;border-radius:6px;background:${NAVY};color:#ffffff;font-weight:700;text-decoration:none">규제 화면 열기</a></p>`,
  );
  html.push("</div>");

  return { to, subject, text: text.join("\n"), html: html.join("\n") };
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
