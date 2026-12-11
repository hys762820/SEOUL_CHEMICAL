// 베트남 정부 포털 법령 초안 의견수렴(www.chinhphu.vn) 수집 판단(2026-12-10, 11단계). 요청은 넘겨받은 어댑터로만, DB 는 읽기·(승인 뒤) 쓰기 함수만 둔다.
// 2026-12-11(105단계): 06:30 해외 확인(overseas-check.ts)이 runDraftCheck 를 사이트들과 동시에 부른다(SITES 에는 넣지 않음). 60초 상한(넘으면 그날 건너뛰고 실패로 기록).
// 손 실행은 run-vn-drafts.mjs(기본 dry-run)가 같은 함수를 부른다. 실행 기록 regulation-overseas-vn-chinhphu-draft(3일 연속 실패 알림 "베트남 정부 포털 법령 초안").
//
// 범위: 포털 공통 목록(부처 제한 없음, 각 부처 자체 사이트에만 올린 초안은 포함 여부 미확인)을 읽되, 저장·표시는 관련 초안만(2026-12-10 PM):
//   제목에 a) 우리 품목 이름(베트남어·영어, congbaoItemHits) b) 우리 품목 HS 4·6자리 c) 규제 단어(아래 DRAFT_CHEM_WORDS·DRAFT_TRADE_WORDS) 중 하나라도 있는 초안.
//   제목만 본다(첨부는 받지 않음). 관련 없는 초안은 저장하지 않고 상세 요청도 하지 않는다(dry-run 에 "빠짐"으로만 보인다).
// 저장 줄(source vn-chinhphu-draft, 문서 종류 "의견수렴 초안"):
//   제목·원문 링크(상세)·담당 부처(issuer: 상세 소개 문장 → 못 읽으면 제목·첨부 이름의 부처 이름·통지 약칭, 그래도 없으면 빈 값 = 화면 "부처 미확인")·
//   게시일(published_on, date_basis "게시일").
//   의견수렴 기간·포털 구분·첨부는 새 칸 comment_from·comment_to·comment_status·attachments(migration 초안). 시행일(effective_on)은 늘 비움.
//   시작일이 비면 비운 채(게시일로 채우지 않음). 마감일은 원문 값 그대로(7970 의 2027-12-11 처럼 이상하면 dry-run 에서 "날짜 확인").
// 초안 아닌 게시물: 제목이 "Bản tổng hợp …"(의견 종합본)·"Báo cáo tổng hợp …" 등 근거가 분명한 것만 뺀다. "Dự thảo …" 로 시작하지 않는 나머지는 저장하되 "확인 대상".
// 알림(기존 해외 알림 재사용): 저장한 관련 초안(우리 품목·규제 단어)의 새 초안과 마감일 변경만.
//   - 새 초안 → 처음 본 날 = 찾은 시각(카드·메일 한 번).
//   - HS 분류표 전체를 바꾸는 초안("danh mục hàng hóa"·"biểu thuế", 예: 7958 AHTN 2028)과 약전("Dược điển")은 걸린 말 "품목 확인 필요" → 화면 관련 품목 "확인 필요".
//   - 마감일 변경(관련 초안만) → 처음 본 날을 찾은 시각으로, 걸린 말 "마감일 변경" → 한 번. 첨부만 바뀜·기간이 지나 마감(구분만 바뀜)은 값만 고치고 알림 없음.
//   - 처음 기준 등록(이력 수집, 또는 이 출처 줄이 하나도 없는 첫 실행)은 걸린 말 "기준 등록" → 알림 없음. 같은 값으로 다시 돌리면 바뀌는 것 없음.
// 상세 요청은 새 문서 ID 만(부처·게시일). 실패하면 목록 값으로 저장하고 걸린 말 "상세 미확인" → 다음 실행에서 다시(하루 상한 DETAIL_RETRY_PER_RUN).

import type { SupabaseClient } from "@supabase/supabase-js";
import { viTitleHas } from "../_adapters/overseas/common";
import { agencyOfListItem } from "../_adapters/overseas/vn-chinhphu/parse";
import type { DraftAdapter, DraftAttachment, DraftDetail, DraftListItem, DraftListPage } from "../_adapters/overseas/vn-chinhphu/types";
import { broadJudgeVi } from "./chem-broad";
import type { ListItem } from "./item-list";
import { congbaoItemHits } from "./vn-congbao";

// 문자열 형식: 06:30 해외 확인 출처(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const DRAFT_SOURCE: string = "vn-chinhphu-draft";
export const DRAFT_KIND = "의견수렴 초안";
const TABLE = "regulation_overseas_docs";
/** 걸린 말 표식 */
export const DRAFT_LABEL = {
  chem: "화학 규제 관련",
  trade: "수출입·관세 관련",
  itemCheck: "품목 확인 필요",
  baseline: "기준 등록",
  /** 옛 표식(관련 초안만 저장하기 전). 새로 쓰지 않지만 이 표식이 있는 줄은 계속 알림 대상이 아니다 */
  notRelevant: "알림 대상 아님",
  deadline: "마감일 변경",
  detailMissing: "상세 미확인",
  review: "초안 여부 확인",
} as const;

/**
 * c) 화학 규제 단어: 전자관보(vn-congbao) 베트남어 화학 단어 그대로(BROAD_VI_WORDS, 의약 제목은 뺌) + 식품첨가물·농약(2026-12-10 PM)·약전(2026-12-10 PM).
 * 약전은 의약이지만 PM 지시로 넣는다(broadJudgeVi 의 의약 제외와 별개로 본다).
 */
export const DRAFT_PHARMACOPOEIA_WORD = "dược điển";
export const DRAFT_CHEM_WORDS: readonly string[] = ["phụ gia thực phẩm", "thuốc bảo vệ thực vật", DRAFT_PHARMACOPOEIA_WORD];
/**
 * c) 수출입·관세·무역구제 단어(초안에만 씀, 전자관보 판단은 바꾸지 않음). "thuế" 하나만으로는 세금 일반이 걸려 쓰지 않는다(2026-12-10 PM).
 * "xuất khẩu"·"nhập khẩu" 는 혼자서는 걸지 않고 DRAFT_TRADE_COMPANIONS 와 같이 나올 때만(DRAFT_TRADE_PAIRED, 2026-12-10 PM: 세관·절차 초안이 많이 걸려서).
 */
export const DRAFT_TRADE_PAIRED: readonly string[] = ["xuất khẩu", "nhập khẩu"];
export const DRAFT_TRADE_COMPANIONS: readonly string[] = [
  "thuế",
  "biểu thuế",
  "danh mục hàng hóa",
  "cấm",
  "hạn chế",
  "hạn ngạch",
  "tạm ngừng",
  "giấy phép",
  "kiểm tra chuyên ngành",
];
/** 성조·글자를 그대로(대소문자만 무시) 단어 단위로 찾는다 */
export function viExactHas(title: string, word: string): boolean {
  const t = title.normalize("NFC").toLowerCase();
  const w = word.normalize("NFC").toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, "u").test(t);
}
export const DRAFT_TRADE_WORDS: readonly string[] = [
  "thuế xuất khẩu",
  "thuế nhập khẩu",
  "biểu thuế",
  "thuế chống bán phá giá",
  "thuế tự vệ",
  "thuế chống trợ cấp",
  "danh mục hàng hóa",
  "phòng vệ thương mại",
  "chống bán phá giá",
];
/** 걸리면 관련 품목 "확인 필요": HS 분류표 전체를 바꾸는 초안의 단어 + 약전(실린 품목은 원문을 봐야 앎) */
export const DRAFT_ITEM_CHECK_WORDS: readonly string[] = ["danh mục hàng hóa", "biểu thuế", DRAFT_PHARMACOPOEIA_WORD];
/** 한 번 실행에서 상세를 다시 묻는 옛 줄 수 상한 */
export const DETAIL_RETRY_PER_RUN = 5;

/** 제목으로 본 게시물 종류: 초안 / 초안 아님(근거 분명, 저장 안 함) / 확인 대상(저장하되 표시) */
export function classifyDraftTitle(title: string): "draft" | "summary" | "review" {
  if (/^\s*D[ựu]\s+th[ảa]o\b/i.test(title)) return "draft";
  if (/^\s*(Bản tổng hợp|Bảng tổng hợp|Báo cáo tổng hợp|Tổng hợp ý kiến|Báo cáo tiếp thu)/i.test(title)) return "summary";
  return "review";
}

/** 목록 줄의 게시물 종류: 제목이 의견 종합본이어도 첨부에 초안 파일(du-thao…·duthao…)이 있으면 근거가 분명하지 않아 "확인 대상"(예: 7969) */
export function draftKindOf(it: Pick<DraftListItem, "title" | "attachments">): "draft" | "summary" | "review" {
  const k = classifyDraftTitle(it.title);
  return k === "summary" && it.attachments.some((a) => /(^|[^a-z])du-?thao/i.test(a.name)) ? "review" : k;
}

/** 마감일이 이상한지(시작일보다 앞, 또는 시작일보다 180일 넘게 뒤) */
export function oddCommentDates(from: string | null, to: string | null): string | null {
  if (!from || !to) return null;
  const d = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (d < 0) return `마감일이 시작일보다 앞(${from} ~ ${to})`;
  if (d > 180) return `의견수렴 기간이 ${Math.round(d)}일(${from} ~ ${to}, 원문 값 그대로)`;
  return null;
}

/** 저장된 초안 줄(읽기) */
export type DraftRow = {
  id: number;
  doc_key: string;
  title: string;
  issuer: string | null;
  published_on: string | null;
  item_nos: number[];
  matched_terms: string[];
  first_seen_at: string;
  is_active: boolean;
  comment_from: string | null;
  comment_to: string | null;
  comment_status: "open" | "closed" | null;
  attachments: DraftAttachment[];
};

/** 저장할 새 줄 */
export type DraftInsert = {
  source: string;
  country: "VN";
  doc_key: string;
  title: string;
  doc_type: string;
  issuer: string;
  published_on: string | null;
  date_basis: "게시일";
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  first_seen_at: string;
  last_seen_at: string;
  comment_from: string | null;
  comment_to: string | null;
  comment_status: "open" | "closed";
  attachments: DraftAttachment[];
};
export type DraftUpdate = { id: number; docKey: string; patch: Record<string, unknown>; why: string[] };
export type DraftAlert = { docKey: string; why: "새 초안" | "마감일 변경"; title: string };
export type DraftPlan = {
  inserts: DraftInsert[];
  updates: DraftUpdate[];
  alerts: DraftAlert[];
  excluded: { id: string; title: string; why: string }[];
  /** 관련 없어 저장하지 않는 새 초안(제목만 판단) */
  skipped: { id: string; title: string }[];
  /** 저장하는 새 초안과 걸린 이유 */
  saved: { id: string; title: string; reasons: DraftRelevance["reasons"]; itemCheck: boolean }[];
  review: { id: string; title: string; why: string }[];
  detailMissing: string[];
};

export type DraftRelevance = {
  itemNos: number[];
  /** 걸린 말(품목 이름·HS·단어 + 표식) */
  terms: string[];
  relevant: boolean;
  /** 걸린 이유(dry-run 표): 품목 이름 / HS / 단어 */
  reasons: { item: string[]; hs: string[]; words: string[] };
};

/** 저장 여부·관련 판단(제목만): a) 우리 품목 이름 b) HS 4·6자리 c) 화학·수출입·관세 단어 */
export function draftRelevance(title: string, items: readonly ListItem[]): DraftRelevance {
  const hits = congbaoItemHits(title, "", items);
  const itemNos = hits.map((h) => h.no);
  const itemTerms = [...new Set(hits.flatMap((h) => h.terms))];
  const terms = [...itemTerms];
  const b = broadJudgeVi(title);
  const chemWords = [...(b.keep ? b.words : []), ...DRAFT_CHEM_WORDS.filter((w) => viTitleHas(title, w))];
  if (chemWords.length) terms.push(DRAFT_LABEL.chem, ...chemWords);
  // 같이 나오는 말은 성조까지 그대로(성조를 지우면 "cấm"→"cam kết"(약속), "thuế"→"thuê"(임대)에도 걸린다)
  const companions = DRAFT_TRADE_COMPANIONS.filter((w) => viExactHas(title, w));
  const paired = companions.length ? DRAFT_TRADE_PAIRED.filter((w) => viTitleHas(title, w)) : [];
  const tradeWords = [
    ...new Set([...DRAFT_TRADE_WORDS.filter((w) => viTitleHas(title, w)), ...(paired.length ? [...paired.map((w) => `${w} + ${companions.join("·")}`)] : [])]),
  ];
  if (tradeWords.length) terms.push(DRAFT_LABEL.trade, ...tradeWords);
  if (DRAFT_ITEM_CHECK_WORDS.some((w) => viTitleHas(title, w))) terms.push(DRAFT_LABEL.itemCheck);
  return {
    itemNos,
    terms: [...new Set(terms)],
    relevant: itemNos.length > 0 || chemWords.length > 0 || tradeWords.length > 0,
    reasons: { item: itemTerms.filter((t) => !t.startsWith("HS ")), hs: itemTerms.filter((t) => t.startsWith("HS ")), words: [...chemWords, ...tradeWords] },
  };
}

/** 품목 없이 걸린 초안의 화면 관련 품목 칸: HS 분류표 전체 → "확인 필요", 화학 단어 → "화학 전반", 수출입·관세 단어 → "수출입·관세" */
export function draftItemWord(itemCount: number, terms: readonly string[]): string | null {
  if (itemCount > 0) return null;
  if (terms.includes(DRAFT_LABEL.itemCheck)) return "확인 필요";
  if (terms.includes(DRAFT_LABEL.chem)) return "화학 전반";
  if (terms.includes(DRAFT_LABEL.trade)) return "수출입·관세";
  return null;
}

/** 저장할 관련 초안인지(제목만, 상세 요청 전에 판단) */
export const draftWanted = (it: Pick<DraftListItem, "title">, items: readonly ListItem[]) => draftRelevance(it.title, items).relevant;

/** 알림 대상 초안인지(목록·카드·메일의 참고 판단과 같은 규칙, overseas-screen.ts isReferenceDoc) */
export function draftAlertable(itemCount: number, terms: readonly string[] | null | undefined): boolean {
  const t = terms ?? [];
  if (t.includes(DRAFT_LABEL.baseline) || t.includes(DRAFT_LABEL.notRelevant)) return false;
  return itemCount > 0 || t.includes(DRAFT_LABEL.chem) || t.includes(DRAFT_LABEL.trade);
}

const at9 = (day: string | null, fallback: string) => (day ? new Date(`${day}T09:00:00+09:00`).toISOString() : fallback);
const sameAttachments = (a: DraftAttachment[], b: DraftAttachment[]) => JSON.stringify(a.map((x) => x.url).sort()) === JSON.stringify(b.map((x) => x.url).sort());

/**
 * 목록 줄 + 상세 결과 + 저장된 줄 → 저장 계획(순수). baseline = 처음 기준 등록(알림 없음).
 * 같은 ID 는 한 줄(목록에 두 번 나오면 앞의 것). 같은 제목·다른 ID 는 별도 줄(재게시라고 정하지 않는다).
 */
export function planDrafts(opts: {
  list: readonly DraftListItem[];
  details: ReadonlyMap<string, DraftDetail | null | Error>;
  existing: ReadonlyMap<string, DraftRow>;
  items: readonly ListItem[];
  now: string;
  baseline: boolean;
}): DraftPlan {
  const { list, details, existing, items, now, baseline } = opts;
  const plan: DraftPlan = { inserts: [], updates: [], alerts: [], excluded: [], skipped: [], saved: [], review: [], detailMissing: [] };
  const seen = new Set<string>();
  for (const it of list) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const kind = draftKindOf(it);
    const odd = oddCommentDates(it.commentFrom, it.commentTo);
    const row = existing.get(it.id);
    if (!row) {
      if (kind === "summary") {
        plan.excluded.push({ id: it.id, title: it.title, why: "의견 종합본(초안 아님)" });
        continue;
      }
      const rel = draftRelevance(it.title, items);
      if (!rel.relevant) {
        plan.skipped.push({ id: it.id, title: it.title });
        continue;
      }
      plan.saved.push({ id: it.id, title: it.title, reasons: rel.reasons, itemCheck: rel.terms.includes(DRAFT_LABEL.itemCheck) });
      if (odd) plan.review.push({ id: it.id, title: it.title, why: `날짜 확인: ${odd}` });
      if (kind === "review")
        plan.review.push({
          id: it.id,
          title: it.title,
          why: classifyDraftTitle(it.title) === "summary" ? "제목은 의견 종합본이나 첨부에 초안 파일이 있음(초안 여부 확인)" : "제목이 'Dự thảo'로 시작하지 않음(초안 여부 확인)",
        });
      const d = details.get(it.id);
      const detail = d && !(d instanceof Error) ? d : null;
      if (!detail) plan.detailMissing.push(it.id);
      const terms = [...rel.terms];
      if (baseline) terms.push(DRAFT_LABEL.baseline);
      if (!detail) terms.push(DRAFT_LABEL.detailMissing);
      if (kind === "review") terms.push(DRAFT_LABEL.review);
      plan.inserts.push({
        source: DRAFT_SOURCE,
        country: "VN",
        doc_key: it.id,
        title: it.title,
        doc_type: DRAFT_KIND,
        issuer: detail?.agency ?? agencyOfListItem(it.title, it.attachments) ?? "",
        published_on: detail?.postedOn ?? null,
        date_basis: "게시일",
        effective_on: null,
        url: it.url,
        item_nos: rel.itemNos,
        matched_terms: [...new Set(terms)],
        // 기준 등록은 게시일(없으면 시작일) 09:00, 매일 새 초안은 찾은 시각
        first_seen_at: baseline ? at9(detail?.postedOn ?? it.commentFrom, now) : now,
        last_seen_at: now,
        comment_from: it.commentFrom,
        comment_to: it.commentTo,
        comment_status: it.status,
        attachments: it.attachments,
      });
      if (!baseline) plan.alerts.push({ docKey: it.id, why: "새 초안", title: it.title });
      continue;
    }
    if (odd) plan.review.push({ id: it.id, title: it.title, why: `날짜 확인: ${odd}` });
    // 같은 ID: 바뀐 값만 고친다
    const patch: Record<string, unknown> = {};
    const why: string[] = [];
    if ((row.comment_to ?? null) !== it.commentTo && it.commentTo) {
      patch.comment_to = it.commentTo;
      why.push(`마감일 ${row.comment_to ?? "-"} → ${it.commentTo}`);
      if (draftAlertable(row.item_nos.length, row.matched_terms.filter((t) => t !== DRAFT_LABEL.baseline)) && !baseline) {
        patch.first_seen_at = now;
        patch.matched_terms = [...new Set([...row.matched_terms.filter((t) => t !== DRAFT_LABEL.baseline), DRAFT_LABEL.deadline])];
        plan.alerts.push({ docKey: it.id, why: "마감일 변경", title: it.title });
      }
    }
    if ((row.comment_from ?? null) !== it.commentFrom && it.commentFrom) {
      patch.comment_from = it.commentFrom;
      why.push(`시작일 ${row.comment_from ?? "-"} → ${it.commentFrom}`);
    }
    if (row.comment_status !== it.status) {
      patch.comment_status = it.status;
      why.push(`구분 ${row.comment_status ?? "-"} → ${it.status === "open" ? "의견수렴 중" : "마감"}`);
    }
    if (!sameAttachments(row.attachments ?? [], it.attachments)) {
      patch.attachments = it.attachments;
      why.push(`첨부 ${row.attachments?.length ?? 0} → ${it.attachments.length}개`);
    }
    const d = details.get(it.id);
    if (d && !(d instanceof Error) && row.matched_terms.includes(DRAFT_LABEL.detailMissing)) {
      patch.issuer = d.agency ?? agencyOfListItem(it.title, it.attachments) ?? row.issuer ?? "";
      patch.published_on = d.postedOn;
      const base = (patch.matched_terms as string[] | undefined) ?? row.matched_terms;
      patch.matched_terms = base.filter((t) => t !== DRAFT_LABEL.detailMissing);
      why.push("상세 다시 읽음(부처·게시일)");
    }
    if (why.length) plan.updates.push({ id: row.id, docKey: it.id, patch: { ...patch, last_seen_at: now }, why });
  }
  return plan;
}

/** 목록 모으기: 매일 = 첫 화면 1번, 이력 = 마감 표를 since 까지 쪽 넘김(maxPages 상한) */
export async function collectDraftList(adapter: DraftAdapter, opts: { history: boolean; since?: string; maxPages?: number }): Promise<{ list: DraftListItem[]; pages: number; stopReason: string }> {
  let page: DraftListPage = await adapter.firstPage();
  const list: DraftListItem[] = [...page.open, ...page.closed];
  let pages = 1;
  let stopReason = "매일: 첫 화면만";
  if (opts.history) {
    const since = opts.since ?? "2026-01-01";
    const max = opts.maxPages ?? 40;
    stopReason = `쪽 상한 ${max}`;
    while (pages < max) {
      const oldest = page.closed.map((x) => x.commentFrom ?? x.commentTo ?? "").filter(Boolean).sort()[0];
      if (oldest && oldest < since) {
        stopReason = `마감 표의 시작일이 ${since} 앞에 닿음`;
        break;
      }
      if (!page.hasNextPage) {
        stopReason = "마감 표 끝";
        break;
      }
      page = await adapter.nextClosedPage(page);
      pages += 1;
      list.push(...page.closed);
    }
    // 마지막 쪽에는 since 앞 줄이 섞인다(쪽 단위로 받으므로): 시작일(없으면 마감일)이 since 앞인 마감 줄은 뺀다(2026-12-10, 7717 2025-12-18 시작)
    return { list: list.filter((x) => x.status === "open" || (x.commentFrom ?? x.commentTo ?? since) >= since), pages, stopReason };
  }
  return { list, pages, stopReason };
}

/** 상세 요청: 저장할 새 ID(관련 초안만) + "상세 미확인" 옛 줄(상한). 실패는 Error 로 담아 목록 값으로 저장하게 한다 */
export async function collectDraftDetails(
  adapter: DraftAdapter,
  list: readonly DraftListItem[],
  existing: ReadonlyMap<string, DraftRow>,
  items: readonly ListItem[],
  opts: { skip?: boolean; /** 이 시각(ms)이 지나면 남은 상세는 묻지 않는다(105단계 60초 상한) */ stopAt?: number | null } = {},
): Promise<Map<string, DraftDetail | null | Error>> {
  const out = new Map<string, DraftDetail | null | Error>();
  if (opts.skip) return out;
  let retries = 0;
  for (const it of list) {
    if (opts.stopAt && Date.now() >= opts.stopAt) break;
    if (out.has(it.id) || draftKindOf(it) === "summary") continue;
    const row = existing.get(it.id);
    if (!row && !draftWanted(it, items)) continue;
    const retry = row?.matched_terms.includes(DRAFT_LABEL.detailMissing);
    if (row && !retry) continue;
    if (retry && retries >= DETAIL_RETRY_PER_RUN) continue;
    if (retry) retries += 1;
    try {
      out.set(it.id, await adapter.detail(it.id, it.url));
    } catch (e) {
      out.set(it.id, e instanceof Error ? e : new Error(String(e)));
    }
  }
  return out;
}

/** 저장된 초안 줄 읽기. migration 전이라 새 칸이 없으면 빈 목록과 알림(이 출처 줄은 아직 저장할 수 없음) */
export async function loadDraftRows(db: SupabaseClient): Promise<{ rows: Map<string, DraftRow>; note: string | null }> {
  const { data, error } = await db
    .from(TABLE)
    .select("id, doc_key, title, issuer, published_on, item_nos, matched_terms, first_seen_at, is_active, comment_from, comment_to, comment_status, attachments")
    .eq("source", DRAFT_SOURCE)
    .limit(10_000);
  if (error) return { rows: new Map(), note: `표에 의견수렴 칸이 없음(migration 전): ${error.message}` };
  return {
    rows: new Map(
      (data ?? []).map((r) => [
        String(r.doc_key),
        {
          ...(r as unknown as DraftRow),
          item_nos: Array.isArray(r.item_nos) ? (r.item_nos as number[]) : [],
          matched_terms: Array.isArray(r.matched_terms) ? (r.matched_terms as string[]) : [],
          attachments: Array.isArray(r.attachments) ? (r.attachments as DraftAttachment[]) : [],
        },
      ]),
    ),
    note: null,
  };
}

/** 계획 저장(migration 과 별도 승인 뒤에만 run-vn-drafts.mjs --write 로). 실행 기록은 부르는 쪽이 남긴다 */
export async function saveDraftPlan(db: SupabaseClient, plan: DraftPlan): Promise<void> {
  for (let i = 0; i < plan.inserts.length; i += 200) {
    const { error } = await db.from(TABLE).insert(plan.inserts.slice(i, i + 200));
    if (error) throw new Error(`초안 저장 실패: ${error.message}`);
  }
  for (const u of plan.updates) {
    const { error } = await db.from(TABLE).update(u.patch).eq("id", u.id);
    if (error) throw new Error(`초안 고치기 실패: ${error.message}`);
  }
}

// ---------- 실행(105단계: 06:30 해외 확인과 손 실행이 같이 쓴다) ----------

/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + vn-chinhphu-draft). 3일 연속 실패면 화면 팝업·메일 "베트남 정부 포털 법령 초안" */
export const DRAFT_RUN_SOURCE = "regulation-overseas-vn-chinhphu-draft";
/** 06:30 에서 초안 작업 시간 상한(담당자 결정 2026-12-11). 넘으면 그날 저장하지 않고 실패로 기록 → 다음 날 다시 */
export const DRAFT_TIME_LIMIT_MS = 60_000;

export class DraftTimeLimitError extends Error {}

export type DraftRunResult = {
  skipped: string | null;
  baseline: boolean;
  calls: number;
  seconds: number;
  list: { pages: number; stopReason: string; total: number; open: number; listCalls: number } | null;
  plan: DraftPlan | null;
  errors: string[];
};
const errOf = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/**
 * 한 번 실행: 저장된 줄 읽기 → 목록(매일 첫 화면 1번, 이력은 쪽 넘김) → 관련 초안 상세 → 계획 → (dry-run 이 아니면) 저장 + 실행 기록.
 * timeLimitMs 가 있으면 목록·상세가 그 시간 안에 끝나야 한다. 넘으면 남은 요청을 하지 않고 저장 없이 "60초 상한을 넘어 오늘은 건너뜀"(실패 기록).
 * 첫 실행 기준: 이 출처 줄이 하나도 없거나 이력이면 "기준 등록"(알림 없음, planDrafts).
 */
export async function runDraftCheck(opts: {
  db: SupabaseClient | null;
  adapter: DraftAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  history?: boolean;
  since?: string;
  maxPages?: number;
  noDetails?: boolean;
  timeLimitMs?: number | null;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
}): Promise<DraftRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  const stopAt = opts.timeLimitMs ? t0 + opts.timeLimitMs : null;
  const result: DraftRunResult = { skipped: null, baseline: false, calls: 0, seconds: 0, list: null, plan: null, errors: [] };
  try {
    const loaded = opts.db ? await loadDraftRows(opts.db) : { rows: new Map<string, DraftRow>(), note: "DB 설정 없음" };
    if (loaded.note && !opts.dryRun) throw new Error(`쓰지 않음: ${loaded.note}`);
    result.baseline = Boolean(opts.history) || loaded.rows.size === 0;
    const work = (async () => {
      const { list, pages, stopReason } = await collectDraftList(opts.adapter, { history: Boolean(opts.history), since: opts.since, maxPages: opts.maxPages });
      const listCalls = opts.adapter.calls;
      const details = await collectDraftDetails(opts.adapter, list, loaded.rows, opts.items, { skip: opts.noDetails, stopAt });
      return { list, pages, stopReason, listCalls, details };
    })();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const limit = stopAt
      ? new Promise<never>((_, rej) => {
          timer = setTimeout(() => rej(new DraftTimeLimitError(`${Math.round((opts.timeLimitMs ?? 0) / 1000)}초 상한을 넘어 오늘은 건너뜀(다음 날 다시)`)), opts.timeLimitMs ?? 0);
        })
      : null;
    let got: Awaited<typeof work>;
    try {
      got = limit ? await Promise.race([work, limit]) : await work;
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (stopAt && Date.now() >= stopAt) throw new DraftTimeLimitError(`${Math.round((opts.timeLimitMs ?? 0) / 1000)}초 상한을 넘어 오늘은 건너뜀(다음 날 다시)`);
    result.list = { pages: got.pages, stopReason: got.stopReason, total: got.list.length, open: got.list.filter((x) => x.status === "open").length, listCalls: got.listCalls };
    result.plan = planDrafts({ list: got.list, details: got.details, existing: loaded.rows, items: opts.items, now, baseline: result.baseline });
    if (!opts.dryRun) {
      if (!opts.db) throw new Error("DB 설정이 없어 쓸 수 없습니다.");
      await saveDraftPlan(opts.db, result.plan);
    }
  } catch (e) {
    if (e instanceof DraftTimeLimitError) result.skipped = e.message;
    result.errors.push(errOf(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const note = p
    ? `${opts.history ? "이력" : "매일"}${result.baseline ? "(기준 등록)" : ""}, 요청 ${result.calls}번, ${result.seconds}초, 목록 ${result.list?.total ?? 0}줄, 새 줄 ${p.inserts.length}, 고칠 줄 ${p.updates.length}, 알림 후보 ${p.alerts.length}`
    : `${opts.history ? "이력" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, 계획 없음`;
  if (!opts.dryRun && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.inserts.length ?? 0, note, startedAt });
  opts.log(`베트남 정부 포털 법령 초안 [${DRAFT_SOURCE}] ${note}${result.errors.length ? ` / 실패: ${result.errors.join("; ")}` : ""}`);
  return result;
}
