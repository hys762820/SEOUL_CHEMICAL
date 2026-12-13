import { chemicalIn } from "./chemical-match";

// 중국 2곳(국무원·응급관리부) 본문 검색 규칙(20-2단계, 2026-12-03 담당자 결정). 요청 없음, 받은 글자만 다룬다.
// 중국 규제 문서는 제목에 물질 이름이 거의 없어(예: "将3-氯丙炔等5种化学品纳入《危险化学品目录》") 올해 문서 본문을 한 번씩 열어
// (1) 품목 중국어 이름, (2) 화학물질 규제 단어를 찾는다. 첨부 파일(PDF·WPS)은 보지 않는다.
//
// 규제 단어:
// - 늘 쓰는 단어: 易制毒, 易制爆, 化学品目录, 监控化学品
// - 危险化学品: 제목에 있을 때, 또는 본문에 "危险化学品安全管理条例"·"危险化学品目录" 중 하나가 있을 때만.
//   (본문에 그냥 "危险化学品"만 나오는 안전생산의 달·보험·경진대회·법치정부 보고 같은 일반 행정 문서를 빼려고. 12/3 시험: 응급관리부 18건 중 절반 넘게 잡음)
//   "危险化学品安全法"은 법률 이름이 일반 문서(법률 퀴즈·법치정부 보고)에 자주 나와 12/3 담당자 결정으로 뺐다.
// - 제목에 "竞赛"(경진대회) 또는 "委员人选"(위원 모집)이 있으면 규제 단어가 걸려도 남기지 않는다(12/3 담당자 결정). "征求意见"(의견 수렴)은 남긴다.
// - 进出口는 쓰지 않는다(12/3 시험: 국무원 11건 중 거의 다 일반 무역·투자 문서).

export const CN_RULE_WORDS = ["易制毒", "易制爆", "化学品目录", "监控化学品"] as const;
export const CN_HAZCHEM = "危险化学品";
/** 본문에 이 말 중 하나가 있으면 危险化学品 으로 건다 */
export const CN_HAZCHEM_BODY_PHRASES = ["危险化学品安全管理条例", "危险化学品目录"] as const;
/** 제목에 이 말이 있으면 규제 단어로는 남기지 않는다(품목 이름으로 걸리면 남는다) */
export const CN_RULE_EXCLUDE_TITLE = ["竞赛", "委员人选"] as const;

/** 규제 단어의 한국어 뜻(화면 (i)) */
export const CN_RULE_KO: Record<string, string> = {
  危险化学品: "위험화학품",
  易制毒: "마약 원료로 쓰일 수 있는 화학품",
  易制爆: "폭발물 원료로 쓰일 수 있는 화학품",
  监控化学品: "감시 대상 화학품",
  化学品目录: "화학품 목록",
  出口管制: "수출 통제", 出口许可: "수출 허가", 出口配额: "수출 쿼터",
  禁止出口: "수출 금지", 出口检验: "수출 검사", 法定检验: "법정 검사",
};

export type BodyMatch = {
  nameHits: { no: number; zh: string }[]; // 제목·본문에 나온 품목 이름
  ruleHits: string[]; // 걸린 규제 단어
  snippets: Record<string, string>; // 걸린 말 → 앞뒤 30자
  reasons: string[]; // 사람이 읽는 걸린 이유(실행 출력용)
};

/** 글자에서 말 앞뒤 30자 */
export function snippetOf(text: string, word: string): string {
  const i = text.indexOf(word);
  return i < 0 ? "" : text.slice(Math.max(0, i - 30), i + word.length + 30).replace(/\s+/g, " ").trim();
}

/** 제목·본문에서 품목 이름과 규제 단어 찾기. names: 그 사이트에서 찾을 품목(번호·중국어 이름) */
export function matchCnBody(title: string, body: string, names: { no: number; zh: string }[]): BodyMatch {
  const text = body.replace(/\s+/g, " ");
  const m: BodyMatch = { nameHits: [], ruleHits: [], snippets: {}, reasons: [] };
  for (const n of names) {
    if (!n.zh) continue;
    const inTitle = chemicalIn(title, n.zh);
    if (inTitle || chemicalIn(text, n.zh)) {
      m.nameHits.push(n);
      m.snippets[n.zh] = inTitle ? title : snippetOf(text, n.zh);
      m.reasons.push(`품목 ${n.no}. ${n.zh}(${inTitle ? "제목" : "본문"})`);
    }
  }
  for (const w of CN_RULE_WORDS) {
    if (title.includes(w) || text.includes(w)) {
      m.ruleHits.push(w);
      m.snippets[w] = title.includes(w) ? title : snippetOf(text, w);
      m.reasons.push(`${w}(${title.includes(w) ? "제목" : "본문"})`);
    }
  }
  // 포괄적인 비료·화학품 공지는 같은 문장에 수출 제한 근거가 있을 때만 검토 후보로 남긴다.
  const clause = (title + "。" + text).match(/(?:化肥|磷肥|氮肥|化学品|化工产品)[^。！？；]{0,50}?(出口管制|出口许可|出口配额|禁止出口|出口检验|法定检验)|(出口管制|出口许可|出口配额|禁止出口|出口检验|法定检验)[^。！？；]{0,50}?(?:化肥|磷肥|氮肥|化学品|化工产品)/);
  if (clause) {
    const word = clause[1] || clause[2];
    m.ruleHits.push(word);
    m.snippets[word] = clause[0];
    m.reasons.push(word + "(비료·화학품 공고)");
  }
  if (title.includes(CN_HAZCHEM)) {
    m.ruleHits.push(CN_HAZCHEM);
    m.snippets[CN_HAZCHEM] = title;
    m.reasons.push(`${CN_HAZCHEM}(제목)`);
  } else {
    const phrase = CN_HAZCHEM_BODY_PHRASES.find((p) => text.includes(p));
    if (phrase) {
      m.ruleHits.push(CN_HAZCHEM);
      m.snippets[CN_HAZCHEM] = snippetOf(text, phrase);
      m.reasons.push(`${CN_HAZCHEM}(본문 "${phrase}")`);
    }
  }
  const excluded = CN_RULE_EXCLUDE_TITLE.find((w) => title.includes(w));
  if (excluded && m.ruleHits.length) {
    for (const w of m.ruleHits) delete m.snippets[w];
    m.reasons.push(`규제 단어 뺌(제목에 "${excluded}")`);
    m.ruleHits = [];
  }
  return m;
}
