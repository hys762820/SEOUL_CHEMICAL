"use server";

// 변경 내역 한 줄을 펼칠 때 서버에서 부르는 동작(읽기만). requireAllowedUser()를 먼저 한다.
// 국가법령정보 OC는 서버에서만 쓰고, 돌려주는 것은 원문 글 몇 줄과 OC 없는 공개 주소뿐이다(오류 원문도 돌려주지 않는다).
// Next.js 16 Server Action: 브라우저에서 startTransition 안에서 부른다(app/02-guides/server-actions.md).

import { inForceText, inForceVersion } from "./law-in-force";
import { DESIGNATION_BROAD_FIELD } from "./chem-broad";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getLawAdapter, lawPageUrl, lawVersionUrls } from "../_adapters/law-go-kr";
import type { LawKind } from "../_adapters/law-go-kr";
import { SOURCE_INFO, parseLawVersionText } from "./change-words";
import { HS_TABLE_RULE, HS_TABLE_RULE_NOTICE, LAW_WATCH } from "./law-watch";
import { TARIFF_QUOTA_LAW, loadQuotaHits, quotaNotice } from "./tariff-quota";
import { loadDesignationAddendum } from "./designation-addendum";
import { designationVersionOf, isDesignationBasisField, isDesignationField } from "./designation-view";
import { loadItemList } from "./item-list";
import { findRevisionCause, revisionCauseText } from "./law-check";
import { BILL_PASSED_FIELD, BILLS_TABLE } from "./law-bills";
import { isGazetteField } from "./gazette-view";
import { FEED_RULE, isFeedImportField } from "./feed-view";
import { STRATEGIC_OPEN_FAIL_NOTE, STRATEGIC_RULE, isStrategicField } from "./strategic-view";
import { isSupplyField } from "./supply-view";
import { IMPFOOD_FAIL_FIELD, IMPFOOD_SITE, MFDS_ORG, isImpfoodField, isMfdsField, mfdsBoardWord } from "./mfds-view";
import { billPageUrl } from "../_adapters/assembly";
import { HS_CODE_DATASET_ID } from "../_adapters/data-go-kr-catalog";
import { HS_CODE_FIELD } from "./hs-check";
import { appliesNoteText, loadChangeById, loadCommonAppliesItems } from "./screen-data";

export type DetailLink = { label: string; url: string };

export type ChangeDetail = {
  ok: boolean; // false: 줄을 못 읽음
  sourceName: string;
  links: DetailLink[];
  appliesNote: string | null; // 공통 적용 법령 설명
  notice: string | null; // 세관장확인: 고시 이름·번호
  hint: string | null; // 법령 줄 안내 한 줄(관세ㆍ통계통합품목분류표: HS부호 목록 갱신 안내, 2026-12-05 40단계)
  reason: { title: string; lines: string[] } | null; // 법령: 제개정 이유 원문 앞부분(최대 5줄). 없으면 null
  reasonFailed: boolean; // 원문을 불러오지 못함
  /**
   * 국회 본회의 가결 줄(95단계): 그 법률안의 공포일(regulation_law_bills, 모르면 null)과,
   * 공포일·법률 이름이 공포 판(regulation_law_versions 또는 변경 내역 "개정" 줄)과 같으면 그 "개정" 줄 번호(변경 내역에서 바로 열기)
   */
  bill?: { promulgatedOn: string | null; matched: boolean; changeId: number | null } | null;
  /** 법령 "개정" 줄(95단계): 공포일·법률 이름이 같은 국회 법률안(의안명, 가결 줄 번호·의안 상세 주소) */
  lawBills?: { billName: string; changeId: number | null; url: string }[];
  /** 107단계: 국내 법령 판 줄의 "지금 시행 중: 공포 … 제…호 / 시행 …"(같은 법령 판 줄들 중 시행일이 오늘 이전인 가장 늦은 판). 못 고르면 null */
  inForce?: string | null;
  /** 유해화학물질 지정 고시 줄: 그 판 부칙(시행일·경과조치) 원문. null = 원문에서 찾지 못함(화면이 원문 확인을 안내) */
  addendum?: string[] | null;
};

const REASON_LINES = 5;
const ADMRUL_WATCH = LAW_WATCH.find((w) => w.kind === "admrul")!;

/** 법령 판이 바뀐 줄의 field(law-check.ts "개정", 올해 이력으로 넣은 줄 "[과거 이력] 개정") */
const LAW_VERSION_FIELDS = ["개정", "[과거 이력] 개정"];
const day10 = (v: unknown) => (v == null ? null : String(v).slice(0, 10));

/**
 * 가결 줄 → 그 법률안의 공포일, 그리고 공포 판과 같은지(95단계). 같음 = 그 법률의 regulation_law_versions 공포일이 같거나,
 * 변경 내역에 같은 법률·같은 공포일의 "개정" 줄이 있음(지금 판이 그 뒤 다시 바뀌었어도 찾게). 읽기 실패는 연결 없이
 */
async function billPromulgation(db: ReturnType<typeof createSupabaseAdminClient>, billId: string, lawName: string): Promise<ChangeDetail["bill"]> {
  const b = await db.from(BILLS_TABLE).select("promulgated_on, law_name").eq("bill_id", billId).maybeSingle();
  if (b.error || !b.data) return { promulgatedOn: null, matched: false, changeId: null };
  const on = day10(b.data.promulgated_on);
  const law = String(b.data.law_name ?? lawName);
  if (!on) return { promulgatedOn: null, matched: false, changeId: null };
  const [v, c] = await Promise.all([
    db.from("regulation_law_versions").select("name").eq("kind", "law").eq("name", law).eq("promulgated_on", on).limit(1),
    db.from("regulation_changes").select("id, after_value").eq("source", "law").in("field", LAW_VERSION_FIELDS).eq("name_ko", law).eq("revised_on", on).order("id", { ascending: false }).limit(10),
  ]);
  // 같은 날 같은 법률의 판이 여럿이면(타법개정이 같이 나온 날) 타법개정이 아닌 판을 먼저
  const rows = c.error ? [] : (c.data ?? []);
  const pick = rows.find((r) => !/\(타법/.test(String(r.after_value ?? ""))) ?? rows[0];
  const changeId = pick ? Number(pick.id) : null;
  return { promulgatedOn: on, matched: Boolean((!v.error && v.data?.length) || changeId), changeId };
}

/** 법률 "개정" 줄 → 공포일·법률 이름이 같은 국회 법률안(가결 줄 번호가 있으면 함께). 없거나 읽기 실패면 빈 목록 */
async function billsOfVersion(db: ReturnType<typeof createSupabaseAdminClient>, lawName: string, promulgatedOn: string | null): Promise<NonNullable<ChangeDetail["lawBills"]>> {
  if (!lawName || !promulgatedOn) return [];
  const b = await db.from(BILLS_TABLE).select("bill_id, bill_name").eq("law_name", lawName).eq("promulgated_on", promulgatedOn).limit(20);
  if (b.error || !b.data?.length) return [];
  const ids = b.data.map((r) => String(r.bill_id));
  const c = await db.from("regulation_changes").select("id, key").eq("source", "law").eq("field", BILL_PASSED_FIELD).in("key", ids);
  const idOf = new Map((c.error ? [] : (c.data ?? [])).map((r) => [String(r.key), Number(r.id)]));
  return b.data.map((r) => ({ billName: String(r.bill_name), changeId: idOf.get(String(r.bill_id)) ?? null, url: billPageUrl(String(r.bill_id)) }));
}

function toId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error("잘못된 요청입니다.");
  return id;
}

/** 107단계: 같은 법령의 판 글자(변경 내역 판 줄의 전·후 값, regulation_law_versions 지금 판)에서 오늘 시행 중인 판 글자 */
async function inForceOfLaw(db: ReturnType<typeof createSupabaseAdminClient>, lawName: string): Promise<string | null> {
  const [ch, lv] = await Promise.all([
    db.from("regulation_changes").select("before_value, after_value").eq("source", "law").in("field", LAW_VERSION_FIELDS).eq("name_ko", lawName).limit(500),
    db.from("regulation_law_versions").select("kind, promulgated_on, promulgation_no, revision_type, effective_on").eq("name", lawName).eq("is_active", true).limit(5),
  ]);
  const texts = (ch.data ?? []).flatMap((r) => [r.before_value as string | null, r.after_value as string | null]);
  for (const v of lv.data ?? [])
    texts.push(`${v.kind === "admrul" ? "발령" : "공포"} ${day10(v.promulgated_on) ?? "날짜 없음"}${v.promulgation_no ? ` 제${v.promulgation_no}호` : ""}${v.revision_type ? ` (${v.revision_type})` : ""}${v.effective_on ? ` / 시행 ${day10(v.effective_on)}` : ""}`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const v = inForceVersion(texts, today);
  return v ? inForceText(v) : null;
}

export async function loadChangeDetail(id: number): Promise<ChangeDetail> {
  await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const empty: ChangeDetail = { ok: false, sourceName: "", links: [], appliesNote: null, notice: null, hint: null, reason: null, reasonFailed: false };
  const row = await loadChangeById(db, toId(id)).catch(() => null);
  if (!row) return empty;
  const info = SOURCE_INFO[row.source];
  const out: ChangeDetail = { ...empty, ok: true, sourceName: info.name };

  // ---- HS 코드 변경(53단계): 출처 공공데이터포털 관세청 HS부호 파일 ----
  if (row.field === HS_CODE_FIELD) {
    out.sourceName = "관세청 HS부호(공공데이터포털 파일)";
    out.links.push({ label: "HS부호 파일 (공공데이터포털)", url: `https://www.data.go.kr/data/${HS_CODE_DATASET_ID}/fileData.do` });
    out.hint = "우리 품목이 지금 조회하는 HS 코드가 새 HS부호 파일에서 없어지거나 나뉘었습니다. 관세사·회사 담당자와 새 번호를 확인한 뒤 품목 설정의 HS 코드를 바꿔 주세요.";
    return out;
  }

  if (row.source === "customs") {
    // 세관장확인 고시: 지금 판(regulation_law_versions)의 이름·번호와 그 판 공개 주소.
    const { data } = await db
      .from("regulation_law_versions")
      .select("name, promulgation_no, promulgated_on")
      .eq("kind", "admrul")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    const name = data?.name ? String(data.name) : ADMRUL_WATCH.name;
    const no = data?.promulgation_no ? String(data.promulgation_no) : "";
    const on = data?.promulgated_on ? String(data.promulgated_on).slice(0, 10) : "";
    out.notice = no ? `${name} (고시 제${no}호, ${on} 발령)` : name;
    out.links.push({
      label: "세관장확인 고시 원문 (국가법령정보센터)",
      url: no && on ? lawVersionUrls("admrul", name, no, on).page : lawPageUrl("admrul", name),
    });
    return out;
  }

  if (row.source !== "law") {
    if (info.url) out.links.push({ label: `${info.short} 공개 조회 (${info.name})`, url: info.url });
    return out;
  }

  // ---- 관보 공고(2026-12-05, 37단계): 출처 전자관보, 관보 PDF 화면(열쇠에 주소) ----
  if (isGazetteField(row.field)) {
    out.sourceName = "행정안전부 전자관보(관보 목록 정보, 공공데이터포털)";
    out.links.push({ label: "관보 원문 (전자관보)", url: row.key });
    return out;
  }

  // ---- 식약처 공지·공고(2026-12-09, 77단계)·수입식품정보마루(78단계): 글 화면(열쇠에 주소) ----
  if (isMfdsField(row.field)) {
    const impfood = isImpfoodField(row.field);
    out.sourceName = impfood ? `${IMPFOOD_SITE} ${mfdsBoardWord(row.field)}` : `${MFDS_ORG} 누리집 ${mfdsBoardWord(row.field)} 게시판`;
    out.links.push({ label: `${mfdsBoardWord(row.field)} 원문 (${impfood ? IMPFOOD_SITE : MFDS_ORG})`, url: row.key });
    out.hint = impfood
      ? row.field === IMPFOOD_FAIL_FIELD
        ? "식품첨가물로 수입된 이 제품이 검사에서 부적합 판정을 받았습니다. 해당 해외 회사 제품에 한정된 조치입니다."
        : "제목이나 대상 품목에 이 품목 이름이 나온 글입니다. 해당 국가·해외 회사 제품에 한정된 조치인지 원문을 확인하세요."
      : "제목·요약에 이 품목 이름(또는 CAS·HS)이 나온 글입니다. 내용은 원문을 확인하세요.";
    return out;
  }

  // ---- 유해화학물질 지정 고시(2026-12-07, 50단계 3): 그 판의 행정규칙 화면 ----
  if (isDesignationField(row.field) || row.field.endsWith(DESIGNATION_BROAD_FIELD)) {
    out.sourceName = "국가법령정보 행정규칙(환경부·화학물질안전원 지정 고시)";
    const v = designationVersionOf(row.afterValue ?? row.beforeValue);
    const name = row.nameKo ?? "";
    out.links.push({ label: "이 판 고시 원문 (국가법령정보센터)", url: v ? lawVersionUrls("admrul", name, v.no, v.promulgatedOn).page : lawPageUrl("admrul", name) });
    out.hint = row.field.endsWith(DESIGNATION_BROAD_FIELD)
      ? "우리 품목이 아닌 물질이 이 판에서 새로 지정되거나 해제된 수입니다(화학 전반). 물질 목록은 원문 별표를 확인하세요."
      : isDesignationBasisField(row.field)
        ? "고시 별표(물질 목록)에서 이 품목 CAS 의 함량·제한 기준이 바뀐 것입니다."
        : "고시 별표(물질 목록)에서 이 품목 CAS 가 새로 들어오거나 빠진 것입니다.";
    // 부칙(경과조치): 지정·기준 변경 줄만. 실패하거나 못 찾으면 null(원문 확인 안내)
    const adapter = getLawAdapter();
    if (isDesignationField(row.field) && row.changeType !== "삭제" && v && adapter.source === "real")
      out.addendum = await loadDesignationAddendum(adapter, name, v.no, v.promulgatedOn).catch((e) => {
        console.error("[규제] 지정 고시 부칙 읽기 실패:", e instanceof Error ? e.message : e);
        return null;
      });
    return out;
  }

  // ---- 매점매석·긴급수급조정 고시(2026-12-09, 84단계): 그 고시 원문 ----
  if (isSupplyField(row.field)) {
    out.sourceName = "국가법령정보 행정규칙(매점매석·긴급수급조정 고시)";
    out.links.push({ label: "고시 원문 (국가법령정보센터)", url: lawPageUrl("admrul", row.nameKo ?? "") });
    out.hint = /자동으로 확인하지 못했어요/.test(row.afterValue ?? "")
      ? STRATEGIC_OPEN_FAIL_NOTE
      : "국가법령정보 행정규칙 검색에서 제목에 매점매석·긴급수급조정이 든 고시입니다. 적용 대상 물품과 적용시한은 원문을 확인하세요.";
    return out;
  }

  // ---- 전략물자수출입고시 별표 비교 줄(2026-12-09, 82단계): 지금 고시 원문 ----
  if (isStrategicField(row.field)) {
    out.sourceName = "국가법령정보 행정규칙(산업통상부 전략물자수출입고시 별표 2 이중용도·별표 2의2 상황허가·별표 3 군용물자)";
    out.links.push({ label: "전략물자수출입고시 원문 (국가법령정보센터)", url: lawPageUrl("admrul", STRATEGIC_RULE) });
    out.hint = /번호 확인 못 함/.test(`${row.afterValue ?? ""}${row.beforeValue ?? ""}`)
      ? STRATEGIC_OPEN_FAIL_NOTE
      : "별표에서 이 품목(CAS·이름)이 새로 나오거나 빠지거나, 통제 목록(해당)과 주석의 통제 제외 조건(조건부) 사이에서 바뀐 것입니다. 수출할 때만 해당합니다.";
    return out;
  }

  // ---- 사료검사기준 별표 5 비교 줄(2026-12-09, 80단계): 지금 고시 원문 ----
  if (isFeedImportField(row.field)) {
    out.sourceName = "국가법령정보 행정규칙(농림축산식품부 사료검사기준 [별표 5] 수입신고대상 사료의 품목)";
    out.links.push({ label: "사료검사기준 원문 (국가법령정보센터)", url: lawPageUrl("admrul", FEED_RULE) });
    out.hint = "고시 별표 5(수입신고대상 사료의 품목)에서 이 품목 HS 가 새로 들어오거나 빠진 것입니다. 사료로 수입할 때만 해당합니다.";
    return out;
  }

  // ---- 국회 법률안 본회의 가결(2026-12-04, 30단계): 출처 열린국회정보, 의안 상세와 그 법률 원문 ----
  if (row.field === BILL_PASSED_FIELD) {
    out.sourceName = "국회사무처 열린국회정보(법률안 심사 및 처리(의안검색))";
    out.links.push({ label: "의안 상세 (의안정보시스템)", url: billPageUrl(row.key) });
    if (row.nameKo) out.links.push({ label: "지금 법률 원문 (국가법령정보센터)", url: lawPageUrl("law", row.nameKo) });
    out.bill = await billPromulgation(db, row.key, row.nameKo ?? "");
    return out;
  }

  // ---- 법령 ----
  const watch = LAW_WATCH.find((w) => w.name === row.nameKo);
  const kind: LawKind = watch?.kind ?? "law";
  const name = row.nameKo ?? "";
  const parts = parseLawVersionText(row.afterValue);
  // 95단계: 법률 "개정" 줄이면 공포일·법률 이름이 같은 국회 법률안(가결 줄과 서로 연결). 타법개정 판은 다른 법 때문이라 붙이지 않는다
  if (LAW_VERSION_FIELDS.includes(row.field) && kind === "law" && !/^타법/.test(parts?.revisionType ?? "")) out.lawBills = await billsOfVersion(db, name, parts?.promulgatedOn ?? row.revisedOn);
  // 107단계: 지금 시행 중인 판(같은 법령의 판 줄 전·후 값 + 지금 판 표). 읽기 실패는 줄 없이
  if (LAW_VERSION_FIELDS.includes(row.field) && name) out.inForce = await inForceOfLaw(db, name).catch(() => null);
  if (watch?.appliesNote) out.appliesNote = appliesNoteText(watch.appliesNote, await loadCommonAppliesItems(db));
  if (name === HS_TABLE_RULE) out.hint = HS_TABLE_RULE_NOTICE;
  if (parts?.no && parts.promulgatedOn) {
    const u = lawVersionUrls(kind, name, parts.no, parts.promulgatedOn);
    out.links.push({ label: "이 판 원문 (국가법령정보센터)", url: u.page });
    if (u.compare) out.links.push({ label: "신구법 비교", url: u.compare });
  } else {
    out.links.push({ label: "원문 (국가법령정보센터)", url: lawPageUrl(kind, name) });
  }

  // 제개정 이유: 그 판의 일련번호를 찾아 본문 조회. 키가 없으면(샘플) 보여주지 않는다.
  const adapter = getLawAdapter();
  if (adapter.source !== "real" || !parts?.no || !parts.promulgatedOn) return out;
  // 타법개정·타법폐지 판(53단계): 다른 법의 제정·개정 이유를 그대로 붙이지 않고 "다른 법 개정에 따라 바뀜(○○법 제정)" 한 줄 + 그 법 원문.
  // 같은 날 같은 공포번호로 공포된 법령 중 타법… 이 아닌 판이 바뀌게 한 법이다(목록 1번).
  if (kind === "law" && /^타법/.test(parts.revisionType ?? "")) {
    const cause = await findRevisionCause(adapter, name, parts.no, parts.promulgatedOn);
    out.reason = { title: "제개정 이유", lines: [revisionCauseText(cause)] };
    if (cause) out.links.push({ label: `바뀌게 한 법령 원문: ${cause.name}`, url: cause.url });
    return out;
  }
  try {
    let versionKey: string | null = null;
    const { data } = await db
      .from("regulation_law_versions")
      .select("version_key")
      .eq("kind", kind)
      .eq("law_key", row.key)
      .eq("promulgation_no", parts.no)
      .eq("promulgated_on", parts.promulgatedOn)
      .maybeSingle();
    if (data?.version_key) versionKey = String(data.version_key);
    if (!versionKey && watch) {
      // 지금 판이 아니면 그 공포일의 지난 판 목록에서 찾는다.
      const list = await adapter.searchHistory(kind, kind === "law" ? name : watch.query, {
        from: parts.promulgatedOn,
        to: parts.promulgatedOn,
        maxPages: 1,
      });
      versionKey = list.find((v) => v.name === name && v.promulgationNo === parts.no)?.versionKey ?? null;
    }
    if (!versionKey) {
      out.reasonFailed = true;
      return out;
    }
    const lines = (await adapter.getRevisionReason(kind, versionKey)).filter((l) => l.trim() !== "<법제처 제공>");
    if (lines.length > 0) out.reason = { title: "제개정 이유 (원문 앞부분)", lines: lines.slice(0, REASON_LINES) };
    // 할당관세(50단계): 그 판 별표의 우리 품목(본문 1번 더)
    if (name === TARIFF_QUOTA_LAW) {
      out.hint = quotaNotice(await loadQuotaHits(adapter, versionKey, await loadItemList(db)), `${parts.promulgatedOn} 공포 판`);
    }
  } catch {
    out.reasonFailed = true;
  }
  return out;
}
