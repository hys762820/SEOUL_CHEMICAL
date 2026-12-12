"use server";

// 환경설정 팝업의 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.
// 규제 주제는 2026-12-11(규제 110단계, minji 허락)부터 규제 public.ts 함수로 규제 표에 바로 쓴다(settings_toggles 에 쓰지 않음):
//   품목 켜기 = setRegulationItemAlerts(알림 받기), 품목 추가 = previewRegulationItem → addRegulationItem, 품목 빼기 = removeRegulationItem.
//   규제 HS코드는 보기 전용. 저장한 뒤 refresh() 로 지금 화면(규제 탭 등)을 새로 그린다. 뉴스는 그대로(settings_toggles).
// 입찰 주제는 2026-12-12(sanghyeop, 병합 담당 승인)부터 입찰 public.ts 함수로 bid_items 에 바로 쓴다(settings_toggles 에 쓰지 않음):
//   품목 켜기 = setBidItemActive(수집), 품목 추가 = addBidItem(조달청 목록에서 번호 확인), 찾기 = searchBidItemsInNotices·searchBidCatalog, 번호 확인 = checkBidItemNo.
//   입찰 품목은 지우지 않고 끄기만 한다. 키는 세부품명번호.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import {
  abortRegulationHsSave,
  addRegulationItem,
  checkRegulationHsUpload,
  finishRegulationHsSave,
  getRegulationHsInfo,
  previewRegulationItem,
  removeRegulationItem,
  saveRegulationHsChunk,
  searchRegulationHs6,
  searchRegulationItemCandidates,
  setRegulationItemAlerts,
  startRegulationHsSave,
  startRegulationHsUpload,
  type HsCandidates,
  type ItemCandidates,
  type NewItemPreview,
  type RegulationHsInfo,
  type RegulationNewItemInput,
} from "../../regulation/_lib/public";
import { addBidItem, checkBidItemNo, searchBidCatalog, setBidItemActive } from "../../bid/_lib/public";
import { deleteAdded, loadSettings, loadTopicItems, saveAdded, saveToggle, searchBidCandidates } from "./settings-db";
import { EN_TERMS_MAX, TOPIC_KINDS, isKind, isTopic, type BidCandidate, type BidFound, type NewItem, type ToggleTarget, type TopicData } from "./types";

type Result = { ok: true } | { ok: false; message: string };
const failed = (error: unknown, fallback: string): { ok: false; message: string } => ({ ok: false, message: error instanceof Error ? error.message : fallback });
/**
 * 규제 갈래(2026-12-11, 규제 111단계, minji 허락 범위): 오류 원문(Supabase 영어 등)은 서버 로그에만, 팝업에는 한국어 한 문장.
 * 뉴스·입찰 갈래의 failed() 는 그대로 둔다(그 갈래도 같은 문제가 있어 minji 에게 알림).
 */
const failedRegulation = (error: unknown, message: string): { ok: false; message: string } => {
  console.error("[settings] 규제:", error instanceof Error ? error.message : error);
  return { ok: false, message };
};
const SAVE_FAILED = "저장하지 못했어요. 잠시 뒤 다시 해 주세요.";
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function validTarget(target: ToggleTarget): boolean {
  return (
    !!target &&
    isTopic(target.topic) &&
    isKind(target.kind) &&
    typeof target.itemKey === "string" &&
    target.itemKey.trim().length > 0 &&
    target.itemKey.length <= 100 &&
    typeof target.keyword === "string" &&
    target.keyword.length <= 200 &&
    (target.kind === "") === (target.keyword === "")
  );
}

/** 팝업을 열 때 세 주제의 품목·키워드를 읽는다. */
export async function loadSettingsAction(): Promise<{ ok: true; topics: TopicData[] } | { ok: false; message: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, topics: await loadSettings() };
  } catch (error) {
    return failed(error, "환경설정을 읽지 못했습니다.");
  }
}

/** 품목이나 키워드 하나를 켜거나 끈다. 지금은 환경설정 표에만 저장한다(각 탭에는 아직 반영되지 않음). */
export async function setToggleAction(target: ToggleTarget, enabled: boolean): Promise<Result> {
  const user = await requireAllowedUser();
  if (!validTarget(target) || typeof enabled !== "boolean") return { ok: false, message: "바꿀 수 없는 요청입니다." };
  if (target.topic === "regulation") {
    // 규제: 품목 켜기 = 알림 받기(규제 표). HS코드는 보기 전용
    if (target.kind !== "") return { ok: false, message: "규제 HS코드는 여기서 켜고 끄지 않습니다." };
    try {
      const r = await setRegulationItemAlerts(Number(target.itemKey), enabled, user.email);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true };
    } catch (error) {
      return failedRegulation(error, SAVE_FAILED);
    }
  }
  if (target.topic === "bid") {
    // 입찰: 품목 켜기 = 수집(bid_items). itemKey 는 세부품명번호
    if (target.kind !== "") return { ok: false, message: "입찰 품목에는 키워드가 없습니다." };
    try {
      const r = await setBidItemActive(target.itemKey, enabled, user.email);
      if (!r.ok) return { ok: false, message: r.message };
      refresh();
      return { ok: true };
    } catch (error) {
      console.error("[settings] 입찰 켜기:", error instanceof Error ? error.message : error);
      return { ok: false, message: SAVE_FAILED };
    }
  }
  try {
    await saveToggle({ topic: target.topic, itemKey: target.itemKey, kind: target.kind, keyword: target.keyword }, enabled, user.email);
    return { ok: true };
  } catch (error) {
    return failed(error, "저장하지 못했습니다.");
  }
}

/** 입찰 품목 이름으로 찾기(두 글자 이상) */
export async function searchBidAction(word: string): Promise<{ ok: true; candidates: BidCandidate[] } | { ok: false; message: string }> {
  await requireAllowedUser();
  const value = text(word);
  if (value.length < 2 || value.length > 50) return { ok: false, message: "품목 이름을 두 글자 이상 적어 주세요." };
  try {
    return { ok: true, candidates: await searchBidCandidates(value) };
  } catch (error) {
    console.error("[settings] 입찰 품목 찾기 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "품목을 찾지 못했습니다. 잠시 뒤 다시 해 보세요." };
  }
}

/**
 * 품목을 더한다. 주제마다 각 탭의 품목 추가와 같은 값을 받는다. 뉴스는 환경설정에만 저장하고, 규제·입찰은 각 분야 표에 바로 쓴다.
 * - 입찰: 세부품명번호(숫자 10자리) + 이름(조달청에 묻지 못했을 때만 씀)
 * - 뉴스: 이름 + 영문명(해외 검색어). 국내 검색어는 이름으로 시작한다.
 * - 규제: 이름 + CAS 번호 + HS코드 10자리(쉼표로 여러 개, 앞 6자리가 같아야 한다)
 */
export async function addItemAction(input: NewItem): Promise<Result> {
  const user = await requireAllowedUser();
  if (!input || !isTopic(input.topic)) return { ok: false, message: "더할 수 없는 요청입니다." };
  const topic = input.topic;
  if (topic === "regulation") {
    // 규제: 규제 표에 바로(미리보기에서 막히면 그 이유). 화면은 addRegulationItemAction(미리보기를 보여 준 뒤 저장)을 쓴다
    const codes = text(input.hs).split(/[,\s]+/).map((c) => c.replace(/\D/g, "")).filter(Boolean).map((code) => ({ code, label: "" }));
    const r = await addRegulationItemAction({ nameKo: text(input.name), cas: text(input.cas), codes });
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  }
  if (topic === "bid") {
    // 입찰: bid_items 에 바로(조달청 목록에서 번호 확인). 화면은 addBidItemAction(결과 문장을 보여 줌)을 쓴다
    const r = await addBidItemAction(text(input.code), text(input.name));
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  }
  const name = text(input.name);
  if (name.length < 1 || name.length > 50) return { ok: false, message: "품목 이름은 1~50자로 적어 주세요." };

  const rows: { target: ToggleTarget; sub?: string }[] = [];
  const item = (sub: string) => rows.push({ target: { topic, itemKey: name, kind: "", keyword: "" }, sub });
  let code = "";
  if (topic === "news") {
    const en = text(input.en);
    if (!en || en.length > EN_TERMS_MAX || /[가-힣]/.test(en)) return { ok: false, message: "영문명을 영어로 적어 주세요(100자까지)." };
    item(en);
    rows.push({ target: { topic, itemKey: name, kind: "en_term", keyword: en } });
    rows.push({ target: { topic, itemKey: name, kind: "ko_query", keyword: name } });
  } else {
    const cas = text(input.cas);
    if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return { ok: false, message: "CAS 번호 모양이 맞지 않습니다(예: 7647-14-5)." };
    const codes = [...new Set(text(input.hs).split(/[,\s]+/).map((c) => c.replace(/\D/g, "")).filter(Boolean))];
    if (codes.length === 0 || codes.some((c) => c.length !== 10)) return { ok: false, message: "HS코드는 숫자 10자리입니다(여러 개면 쉼표로)." };
    if (new Set(codes.map((c) => c.slice(0, 6))).size > 1) return { ok: false, message: "HS코드의 앞 6자리가 같아야 합니다." };
    item(cas);
    for (const c of codes) rows.push({ target: { topic, itemKey: name, kind: "hs_code", keyword: c } });
    code = cas;
  }

  try {
    const same = (await loadTopicItems(topic)).find((i) => i.name === name || (code && i.sub === code));
    if (same) return { ok: false, message: `이미 있는 품목입니다: ${same.name}${same.sub ? ` (${same.sub})` : ""}` };
    await saveAdded(rows, user.email);
    return { ok: true };
  } catch (error) {
    return failed(error, "저장하지 못했습니다.");
  }
}

/** 품목에 키워드를 더한다(지금은 뉴스의 해외 검색어·국내 검색어·국내 제외어). */
export async function addKeywordAction(target: ToggleTarget, existing: string[]): Promise<Result> {
  const user = await requireAllowedUser();
  const keyword = text(target?.keyword);
  const next = { ...target, keyword };
  if (!validTarget(next) || next.kind === "") return { ok: false, message: "더할 수 없는 요청입니다." };
  if (!TOPIC_KINDS[next.topic].some((k) => k.kind === next.kind && k.addable)) return { ok: false, message: "이 주제에는 키워드를 더할 수 없습니다." };
  if (keyword.length > 50) return { ok: false, message: "50자 안으로 적어 주세요." };
  const others = Array.isArray(existing) ? existing.filter((w): w is string => typeof w === "string") : [];
  if (others.some((w) => w.toLowerCase() === keyword.toLowerCase())) return { ok: false, message: `이미 있는 키워드입니다: ${keyword}` };
  if (next.kind === "en_term" && [...others, keyword].join("").length > EN_TERMS_MAX) {
    return { ok: false, message: `해외 검색어는 모두 합쳐 ${EN_TERMS_MAX}자까지입니다.` };
  }
  try {
    await saveAdded([{ target: next }], user.email);
    return { ok: true };
  } catch (error) {
    return failed(error, "저장하지 못했습니다.");
  }
}

/** 환경설정에서 더한 품목·키워드를 지운다. */
export async function removeAddedAction(target: ToggleTarget): Promise<Result> {
  const user = await requireAllowedUser();
  if (!validTarget(target)) return { ok: false, message: "지울 수 없는 요청입니다." };
  if (target.topic === "bid") return { ok: false, message: "입찰 품목은 지우지 않고 꺼 둡니다. 이미 받은 공고와 업체 분석 집계를 지키기 위해서입니다." };
  if (target.topic === "regulation") {
    // 규제: 추가한 품목만 뺀다(기본 28종은 규제 쪽이 거절). HS코드는 지우지 않는다
    if (target.kind !== "") return { ok: false, message: "규제 HS코드는 여기서 지우지 않습니다." };
    try {
      const r = await removeRegulationItem(Number(target.itemKey), user.email);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true };
    } catch (error) {
      return failedRegulation(error, "빼지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  }
  try {
    await deleteAdded({ topic: target.topic, itemKey: target.itemKey, kind: target.kind, keyword: target.keyword });
    return { ok: true };
  } catch (error) {
    return failed(error, "지우지 못했습니다.");
  }
}

// ---- 규제 품목 추가(2026-12-11 연동): 규제 탭 품목 추가와 같은 조회·미리보기·저장(규제 public.ts) ----

/** 물질 이름으로 CAS·HS 후보 찾기(DB 쓰기 없음) */
export async function searchRegulationCandidatesAction(name: string): Promise<{ ok: true; found: ItemCandidates } | { ok: false; message: string }> {
  await requireAllowedUser();
  const value = text(name);
  if (value.length < 1 || value.length > 50) return { ok: false, message: "물질 이름을 50자 안으로 적어 주세요." };
  try {
    return { ok: true, found: await searchRegulationItemCandidates(value) };
  } catch (error) {
    console.error("[settings] 규제 품목 찾기 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "찾지 못했습니다. 잠시 뒤 다시 찾아 주세요." };
  }
}

/** HS 6자리 아래 10자리 찾기(DB 쓰기 없음) */
export async function searchRegulationHs6Action(hs6: string): Promise<{ ok: true; found: HsCandidates } | { ok: false; message: string }> {
  await requireAllowedUser();
  const value = text(hs6).replace(/\D/g, "");
  if (value.length !== 6) return { ok: false, message: "HS 6자리를 숫자로 적어 주세요(예: 280700)." };
  try {
    return { ok: true, found: await searchRegulationHs6(value) };
  } catch (error) {
    console.error("[settings] 규제 HS 6자리 찾기 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "찾지 못했습니다. 잠시 뒤 다시 찾아 주세요." };
  }
}

/** 규제 품목 추가 미리보기(DB 쓰기 없음): 막는 이유·되살리기·HS 확인·화학 정보 */
export async function previewRegulationItemAction(input: RegulationNewItemInput): Promise<{ ok: true; preview: NewItemPreview } | { ok: false; message: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, preview: await previewRegulationItem(input) };
  } catch (error) {
    console.error("[settings] 규제 품목 미리보기 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "확인하지 못했습니다. 잠시 뒤 다시 해 보세요." };
  }
}

/** 규제 품목 추가 저장(규제 탭 [저장]과 같음). 저장 전에 미리보기로 다시 확인한다 */
export async function addRegulationItemAction(input: RegulationNewItemInput): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const user = await requireAllowedUser();
  try {
    const p = await previewRegulationItem(input);
    if (!p.canSave) return { ok: false, message: p.errors.join(" ") || "저장할 수 없는 입력입니다." };
    const r = await addRegulationItem(input, user.email);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: r.message };
  } catch (error) {
    return failedRegulation(error, SAVE_FAILED);
  }
}

// ---- 규제 HS 목록 파일(2026-12-12, 규제 탭에서 옮김): 규칙·저장·관리자 확인은 규제 쪽(public.ts)이 하고 여기서는 로그인 확인 뒤 부르기만 한다 ----

/** 지금 목록 한 줄과 [새 파일 올리기]를 보일지(관리자만) */
export async function loadRegulationHsAction(): Promise<{ ok: true; info: RegulationHsInfo } | { ok: false; message: string }> {
  const user = await requireAllowedUser();
  try {
    return { ok: true, info: await getRegulationHsInfo(user.email) };
  } catch (error) {
    return failedRegulation(error, "HS 목록을 읽지 못했어요. 잠시 뒤 다시 열어 주세요.");
  }
}

/** 올릴 자리 만들기(비공개 보관함) */
export async function startHsUploadAction(fileName: string, size: number) {
  await requireAllowedUser();
  return startRegulationHsUpload(fileName, size);
}

/** [확인]: 읽고 비교만(DB 에 쓰지 않음) */
export async function checkHsUploadAction(path: string) {
  await requireAllowedUser();
  return checkRegulationHsUpload(path);
}

/** [저장] 시작 → 1,000줄씩 → 마치기. 그만두면 abort(지금 목록은 그대로) */
export async function startHsSaveAction(path: string, originalName: string, acknowledged: boolean) {
  await requireAllowedUser();
  return startRegulationHsSave(path, originalName, acknowledged);
}
export async function saveHsChunkAction(path: string, kind: "hs_codes" | "std_names", versionId: number, from: number) {
  await requireAllowedUser();
  return saveRegulationHsChunk(path, kind, versionId, from);
}
export async function finishHsSaveAction(path: string, kind: "hs_codes" | "std_names", versionId: number) {
  await requireAllowedUser();
  return finishRegulationHsSave(path, kind, versionId);
}
export async function abortHsSaveAction(kind: "hs_codes" | "std_names", versionId: number) {
  await requireAllowedUser();
  return abortRegulationHsSave(kind, versionId);
}

// ---- 입찰 품목(2026-12-12 연동): 입찰 public.ts 로 bid_items 를 바로 보고 바꾼다 ----

/** 입찰 품목 찾기. from = notices: 받은 공고에 나온 품목(API 안 부름), catalog: 조달청 물품 목록(API 1회, 못 물으면 받은 공고에서 찾고 이유를 알림) */
export async function searchBidItemsAction(word: string, from: "notices" | "catalog"): Promise<{ ok: true; found: BidFound[]; note?: string } | { ok: false; message: string }> {
  const user = await requireAllowedUser();
  const value = text(word);
  if (value.length < 2 || value.length > 50) return { ok: false, message: "품목 이름을 두 글자 이상 적어 주세요." };
  try {
    if (from === "notices") return { ok: true, found: await searchBidCandidates(value) };
    const r = await searchBidCatalog(value, user.email);
    const note = r.problem
      ? "조달청 물품 목록에 묻지 못해, 받은 공고에 나온 품목에서 찾았습니다."
      : r.total > r.candidates.length
        ? `${r.total.toLocaleString("ko-KR")}건 중 ${r.candidates.length}건만 보여 줍니다. 더 길게 적으면 줄어듭니다.`
        : undefined;
    if (r.problem) console.error("[settings] 조달청 품목 찾기:", r.problem);
    return { ok: true, found: r.candidates, note };
  } catch (error) {
    console.error("[settings] 입찰 품목 찾기 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "품목을 찾지 못했습니다. 잠시 뒤 다시 해 보세요." };
  }
}

/** 세부품명번호가 조달청 물품 목록에 있는지 확인(저장 안 함, API 1회). 있으면 조달청 이름을 돌려준다 */
export async function checkBidItemNoAction(no: string): Promise<{ ok: true; found: BidFound } | { ok: false; message: string }> {
  const user = await requireAllowedUser();
  const value = text(no).replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(value)) return { ok: false, message: "세부품명번호는 숫자 10자리입니다." };
  try {
    const r = await checkBidItemNo(value, user.email);
    if (r.status === "found") return { ok: true, found: { no: r.item.no, name: r.item.name, noticeCount: 0, description: r.item.description, inUse: r.item.inUse } };
    if (r.status === "missing") return { ok: false, message: `조달청 물품 목록에 없는 번호입니다: ${value}. 번호를 다시 확인해 주세요.` };
    console.error("[settings] 입찰 번호 확인:", r.reason);
    return { ok: false, message: "조달청에서 번호를 확인하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  } catch (error) {
    console.error("[settings] 입찰 번호 확인 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "조달청에서 번호를 확인하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
}

/** 입찰 품목 추가(입찰 탭에 있던 품목 추가와 같음). 조달청 목록에서 번호를 확인하고 이름을 채운다. 꺼 둔 품목이면 다시 켠다 */
export async function addBidItemAction(no: string, name: string): Promise<{ ok: boolean; message: string }> {
  const user = await requireAllowedUser();
  try {
    const r = await addBidItem(text(no), text(name), user.email);
    if (r.ok) refresh();
    return r;
  } catch (error) {
    console.error("[settings] 입찰 품목 추가 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: SAVE_FAILED };
  }
}
