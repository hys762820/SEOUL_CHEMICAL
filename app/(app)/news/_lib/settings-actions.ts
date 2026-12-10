"use server";

// 이 파일은 "품목·키워드" 화면과 뉴스 화면의 "숨기기" 버튼이 부르는 서버 동작 역할을 한다.
// 모든 동작은 로그인과 허용 목록을 먼저 확인한다. 바꾼 내용은 DB 설정 표에 저장되고, 다음 수집부터 적용된다.
// (기사 숨기기·되돌리기는 화면에 바로 적용된다)

import { requireAllowedUser } from "@/lib/auth/session";
import { PRODUCTS } from "./keywords";
import { OVERSEAS_QUERY_MAX, overseasQueryLengthWith } from "./rules";
import {
  addCustomProduct,
  addExcludeWord,
  deleteCustomProduct,
  addProductTerm,
  hideArticle,
  loadRules,
  removeExcludeWord,
  removeProductTerm,
  setProductEnabled,
  unhideArticle,
  type ProductTermKind,
} from "./settings-store";
import { restoreAiJudgment } from "./store";

export type ActionResult = { ok: boolean; message: string };

const MAX_WORD = 40;
/** 제외어 최소 글자 수. "의", "a" 처럼 짧은 말은 거의 모든 기사를 빼 버리므로 막는다. */
const MIN_EXCLUDE = 2;
/** 화면에서 더할 수 있는 품목 설정 칸 */
const TERM_KINDS: ProductTermKind[] = ["extraEnTerms", "extraKoQueries", "extraKoExclude"];

function fail(message: string): ActionResult {
  return { ok: false, message };
}

async function run(work: () => Promise<string>): Promise<ActionResult> {
  try {
    return { ok: true, message: await work() };
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}

/** 입력한 말을 다듬는다. 비었거나 너무 길면 오류 문구를 돌려준다. */
function cleanWord(value: string): string | ActionResult {
  const word = value.replace(/\s+/g, " ").trim();
  if (!word) return fail("빈칸은 넣을 수 없습니다.");
  if (word.length > MAX_WORD) return fail(`${MAX_WORD}자 이하로 넣어 주세요.`);
  return word;
}

/** 기본 품목이거나 직원이 직접 더한 품목인지 */
async function knownProduct(product: string): Promise<boolean> {
  if (PRODUCTS.some((p) => p.ko === product)) return true;
  const rules = await loadRules();
  return rules.products.some((p) => p.ko === product);
}

/** 품목 이름 최대 글자 수 */
const MAX_PRODUCT = 20;

/**
 * 품목을 직접 더한다 (2026-12-03 팀 의견). 이름, 해외 검색어(영어), 국내 검색어(없으면 이름)를 받는다.
 * 다음 수집부터 국내·해외 뉴스에서 이 품목을 찾는다. (중국 원문 뉴스는 중국어 이름이 없어 찾지 않는다)
 */
export async function addProductAction(name: string, enTerm: string, koWord: string): Promise<ActionResult> {
  const user = await requireAllowedUser();
  const product = name.replace(/\s+/g, " ").trim();
  if (!product) return fail("품목 이름을 넣어 주세요.");
  if (product.length > MAX_PRODUCT) return fail(`품목 이름은 ${MAX_PRODUCT}자 이하로 넣어 주세요.`);
  if (await knownProduct(product)) return fail("이미 있는 품목입니다.");
  const en = enTerm.replace(/\s+/g, " ").trim().toLowerCase();
  if (en.length < MIN_EXCLUDE || !/^[a-z0-9][a-z0-9 \-]*$/.test(en)) {
    return fail("해외 검색어(영어 이름)를 영어 소문자·숫자·빈칸·하이픈(-)으로 2글자 이상 넣어 주세요. 예: sodium sulfate");
  }
  const ko = koWord.replace(/\s+/g, " ").trim() || product;
  if (ko.length < MIN_EXCLUDE) return fail(`국내 검색어는 ${MIN_EXCLUDE}글자 이상으로 넣어 주세요.`);
  return run(async () => {
    await addCustomProduct(product, en, ko, user.email);
    return `품목 "${product}"를 더했습니다. 다음 수집부터 국내·해외 뉴스에서 찾습니다.`;
  });
}

/** 직접 더한 품목을 지운다. 기본 품목은 지울 수 없다(대신 꺼 둔다). */
export async function deleteProductAction(name: string): Promise<ActionResult> {
  await requireAllowedUser();
  if (PRODUCTS.some((p) => p.ko === name)) return fail("기본 품목은 지울 수 없습니다. 대신 꺼 두세요.");
  if (!(await knownProduct(name))) return fail("없는 품목입니다.");
  return run(async () => {
    await deleteCustomProduct(name);
    return `품목 "${name}"를 지웠습니다.`;
  });
}

export async function toggleProductAction(product: string, enabled: boolean): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!(await knownProduct(product))) return fail("없는 품목입니다.");
  return run(async () => {
    await setProductEnabled(product, enabled, user.email);
    return `${product}: ${enabled ? "사용" : "꺼 둠"}으로 바꿨습니다. 다음 수집부터 적용됩니다.`;
  });
}

export async function addProductTermAction(product: string, kind: ProductTermKind, value: string): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!(await knownProduct(product))) return fail("없는 품목입니다.");
  if (!TERM_KINDS.includes(kind)) return fail("잘못된 요청입니다.");
  const cleaned = cleanWord(value);
  if (typeof cleaned !== "string") return cleaned;
  let word = cleaned;
  if (word.length < MIN_EXCLUDE) return fail(`${MIN_EXCLUDE}글자 이상으로 넣어 주세요.`);

  if (kind === "extraEnTerms") {
    word = word.toLowerCase();
    if (!/^[a-z0-9][a-z0-9 \-]*$/.test(word)) return fail("해외 검색어는 영어 소문자·숫자·빈칸·하이픈(-)만 넣을 수 있습니다.");
    // NewsData 검색어는 100자를 넘으면 안 된다.
    const rules = await loadRules();
    const current = rules.products.find((p) => p.ko === product)!;
    const length = overseasQueryLengthWith(current, word);
    if (length > OVERSEAS_QUERY_MAX) {
      return fail(`해외 검색어가 너무 길어집니다 (${length}자 / 최대 ${OVERSEAS_QUERY_MAX}자). 짧은 말로 넣어 주세요.`);
    }
  }

  return run(async () => {
    await addProductTerm(product, kind, word, user.email);
    return `${product}에 "${word}"를 더했습니다. 다음 수집부터 적용됩니다.`;
  });
}

export async function removeProductTermAction(product: string, kind: ProductTermKind, value: string): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!(await knownProduct(product))) return fail("없는 품목입니다.");
  if (!TERM_KINDS.includes(kind)) return fail("잘못된 요청입니다.");
  return run(async () => {
    await removeProductTerm(product, kind, value, user.email);
    return `${product}에서 "${value}"를 뺐습니다.`;
  });
}

export async function addExcludeWordAction(scope: "domestic" | "overseas", value: string): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (scope !== "domestic" && scope !== "overseas") return fail("잘못된 구분입니다.");
  const cleaned = cleanWord(value);
  if (typeof cleaned !== "string") return cleaned;
  const word = scope === "overseas" ? cleaned.toLowerCase() : cleaned;
  if (word.length < MIN_EXCLUDE) return fail(`제외어는 ${MIN_EXCLUDE}글자 이상으로 넣어 주세요. 너무 짧으면 필요한 기사도 빠집니다.`);
  return run(async () => {
    await addExcludeWord(scope, word, user.email);
    return `${scope === "domestic" ? "국내" : "해외"} 제외어 "${word}"를 더했습니다. 다음 수집부터 적용됩니다.`;
  });
}

export async function removeExcludeWordAction(id: number): Promise<ActionResult> {
  await requireAllowedUser();
  if (!Number.isInteger(id)) return fail("잘못된 요청입니다.");
  return run(async () => {
    await removeExcludeWord(id);
    return "제외어를 뺐습니다.";
  });
}

/**
 * 기사를 숨긴다. exclude 를 주면 그 말을 공통 제외어에도 더해, 앞으로 제목에 그 말이 들어간 기사도 뺀다.
 * (이미 저장된 기사도 화면에서 바로 빠진다)
 */
export async function hideArticleAction(
  link: string,
  title: string,
  exclude?: { word: string; scope: "domestic" | "overseas" },
): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!/^https?:\/\//.test(link)) return fail("잘못된 기사 주소입니다.");

  let word: string | undefined;
  if (exclude) {
    if (exclude.scope !== "domestic" && exclude.scope !== "overseas") return fail("잘못된 구분입니다.");
    const cleaned = cleanWord(exclude.word);
    if (typeof cleaned !== "string") return cleaned;
    word = exclude.scope === "overseas" ? cleaned.toLowerCase() : cleaned;
    if (word.length < MIN_EXCLUDE) return fail(`제외어는 ${MIN_EXCLUDE}글자 이상으로 적어 주세요. 너무 짧으면 필요한 기사도 빠집니다.`);
  }

  return run(async () => {
    await hideArticle(link, title.slice(0, 300), user.email);
    if (word && exclude) {
      await addExcludeWord(exclude.scope, word, user.email);
      return `기사를 숨기고, 앞으로 제목에 "${word}"가 들어간 기사도 뺍니다. 품목·키워드 화면에서 되돌릴 수 있습니다.`;
    }
    return "기사를 숨겼습니다. 품목·키워드 화면에서 되돌릴 수 있습니다.";
  });
}

export async function unhideArticleAction(link: string): Promise<ActionResult> {
  await requireAllowedUser();
  return run(async () => {
    await unhideArticle(link);
    return "숨김을 되돌렸습니다. 뉴스 화면에 다시 보입니다.";
  });
}

/**
 * AI 가 "관련 적음"으로 봐서 화면에서 뺀 기사를 다시 보이게 한다 (2026-12-07). 다음 수집 때 AI 가 다시 빼지 않는다.
 */
export async function restoreAiExcludedAction(link: string): Promise<ActionResult> {
  await requireAllowedUser();
  if (!/^https?:\/\//.test(link)) return fail("잘못된 기사 주소입니다.");
  return run(async () => {
    const n = await restoreAiJudgment(link);
    return n > 0 ? "되돌렸습니다. 뉴스 화면에 다시 보입니다." : "이미 되돌린 기사입니다.";
  });
}

