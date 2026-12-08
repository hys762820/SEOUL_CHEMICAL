// 이 파일은 뉴스 글자 다듬기 역할을 한다.
// 기사 제목에 섞여 오는 <b> 같은 태그와 &quot; &middot; 같은 HTML 기호를 보통 글자로 바꾸고,
// 날짜를 서울 시간으로 보기 좋게 바꾼다. 세 출처(네이버, NewsData, KOTRA)가 함께 쓴다.

// 이름이 있는 HTML 기호와 그에 해당하는 글자
const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  apos: "'",
  nbsp: " ",
  middot: "·",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  ndash: "–",
  mdash: "—",
  bull: "•",
  times: "×",
  rarr: "→",
  larr: "←",
};

/** &quot; &middot; &#39; &#x27; 같은 HTML 기호를 글자로 바꾼다. 모르는 기호는 그대로 둔다. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** <b>, </b> 같은 태그를 지우고 HTML 기호를 글자로 바꾼 뒤, 겹친 빈칸을 하나로 줄인다. */
export function cleanTitle(text: string): string {
  const noTags = text.replace(/<[^>]*>/g, "");
  return decodeHtmlEntities(noTags).replace(/\s+/g, " ").trim();
}

/** 같은 제목인지 비교하려고 빈칸, 문장부호, 대소문자 차이를 없앤 비교용 글자를 만든다. */
export function titleKey(title: string): string {
  return title.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}

/** 날짜(ISO 문자열)를 서울 시간 "2026-11-30 14:05" 모양으로 바꾼다. 읽을 수 없으면 빈칸. */
export function formatSeoulDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/** 날짜(ISO 문자열)를 서울 날짜 "2026-11-30" 모양으로 바꾼다. */
export function formatSeoulDate(iso: string): string {
  return formatSeoulDateTime(iso).slice(0, 10);
}

/**
 * 화면용 짧은 날짜 "12.04" (2026-12-05). 올해가 아니면 "25.12.04"처럼 연도 두 자리를 붙인다.
 * 목록 날짜를 주요 소식("12.02")과 같은 모양으로 맞추고 제목 줄을 덜 붐비게 하려고 쓴다.
 */
export function shortSeoulDate(iso: string, now: Date = new Date()): string {
  const d = formatSeoulDate(iso);
  if (!d) return "";
  const md = d.slice(5).replace("-", ".");
  return d.slice(0, 4) === formatSeoulDate(now.toISOString()).slice(0, 4) ? md : `${d.slice(2, 4)}.${md}`;
}

/** 화면용 짧은 날짜·시각 "12.04 22:16" (올해가 아니면 "25.12.04 22:16") */
export function shortSeoulDateTime(iso: string, now: Date = new Date()): string {
  const date = shortSeoulDate(iso, now);
  return date ? `${date} ${formatSeoulDateTime(iso).slice(11)}` : "";
}

/** 오늘로부터 n일 전의 서울 날짜를 "YYYYMMDD" 모양으로 만든다. KOTRA 날짜 검색에 쓴다. */
export function seoulYmdDaysAgo(daysAgo: number, now: Date = new Date()): string {
  const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return formatSeoulDate(d.toISOString()).replaceAll("-", "");
}

// ───────── 비슷한 기사 합치기 ─────────

/** 영어 비교에서 빼는 흔한 낱말 (어느 기사에나 나와 비슷함을 부풀린다) */
const ENGLISH_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "are", "was", "were", "has", "have", "had", "its", "into",
  "over", "after", "amid", "about", "will", "would", "can", "could", "said", "says", "new", "also", "than", "more",
  "been", "their", "they", "which", "while", "but", "not", "all", "our", "you", "his", "her", "per", "out", "now",
]);

/**
 * 비슷한 글인지 비교할 조각을 모은다.
 *   - 한글이 있으면: 두 글자씩 자른 조각 (한국어는 띄어쓰기·조사가 달라도 잘 맞는다)
 *   - 한글이 없으면(영어 등): 낱말 (3글자 이상, 흔한 낱말 제외)
 * 영어를 두 글자씩 자르면 "th", "er", "in" 같은 조각이 어느 글에나 있어, 서로 다른 기사가
 * 같은 기사로 합쳐져 사라지는 문제가 있었다 (2026-12-01 비료 기사 10건 중 9건이 사라짐).
 */
function bigrams(text: string): Set<string> {
  if (!/[가-힣]/.test(text)) {
    const words = text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 && !ENGLISH_STOPWORDS.has(w))
      // 복수형은 단수로 맞춘다 (ports/port, exports/export, transits/transit). "ss"로 끝나는 말(process 등)은 그대로
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
    return new Set(words);
  }
  const key = titleKey(text);
  const set = new Set<string>();
  for (let i = 0; i < key.length - 1; i++) set.add(key.slice(i, i + 2));
  return set;
}

/**
 * 같은 소식을 언론사마다 다른 제목으로 쓴 경우 (영어 제목). 2026-12-03 점검: 앙골라 요소 공장 대출 소식이
 * "Afreximbank inks $1.45bn ... AMUFERT" / "Large-Scale Angolan Fertilizer Plant Gets $1.45 Billion Loan" 등 5건으로 따로 보였다.
 * 제목에 같은 금액·물량(소수점이 있거나 100 이상인 수 + billion·million·tonne 등)과
 * 같은 업계 말(비료·요소·암모니아 등)이 함께 있으면 같은 소식으로 본다.
 */
const STORY_WORDS: Record<string, string[]> = {
  // 비료 묶음: 같은 요소 공장 기사를 "urea"로 쓰기도, "fertilizer"로 쓰기도 해서 한 묶음으로 본다
  // 중국어 말도 같은 묶음에 넣는다 (2026-12-03: "湖北宜化…14.45亿元…磷石膏制硫酸" 기사가 두 언론사에서 따로 보였다)
  비료: ["fertili", "urea", "ammonia", "potash", "phosph", "nitrate", "尿素", "化肥", "钾肥", "磷", "合成氨"],
  소금: ["salt", "融雪", "工业盐"],
  알칼리: ["soda", "caustic", "chlor", "烧碱", "纯碱", "氯碱"],
  황산: ["sulf", "硫酸"],
  // 운하·항로 이름만 본다 ("container"·"freight" 같은 넓은 말은 금액만 같은 다른 해운 기사까지 합친다)
  운하: ["suez", "panama canal", "red sea"],
};

function storyKeys(title: string): { amounts: Set<string>; words: Set<string> } | undefined {
  if (/[가-힣]/.test(title)) return undefined;
  const t = title.toLowerCase();
  const amounts = new Set<string>();
  // "$780M", "780 mln" 도 같은 금액으로 본다 (2026-12-04 수에즈 운하 수입 기사 3건이 따로 보였음)
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*-?\s*(billion|bn|million|mln|mn|m|tonnes?|tons?|mt)\b/g)) {
    const raw = m[1].replace(",", ".");
    if (!raw.includes(".") && Number(raw) < 100) continue; // "2 million" 같은 흔한 수는 다른 소식과 겹치기 쉽다
    amounts.add(`${raw}${m[2][0]}`);
  }
  // 중국어 금액·물량: "14.45亿元", "200万吨". 소수점이 있거나 100 이상인 수만 (흔한 작은 수는 다른 소식과 겹친다)
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(亿|万吨)/g)) {
    if (!m[1].includes(".") && Number(m[1]) < 100) continue;
    amounts.add(`${m[1]}${m[2]}`);
  }
  if (amounts.size === 0) return undefined;
  const words = new Set(Object.keys(STORY_WORDS).filter((k) => STORY_WORDS[k].some((w) => t.includes(w))));
  return words.size > 0 ? { amounts, words } : undefined;
}

function sameStory(a: ReturnType<typeof storyKeys>, b: ReturnType<typeof storyKeys>): boolean {
  if (!a || !b) return false;
  return [...a.amounts].some((x) => b.amounts.has(x)) && [...a.words].some((x) => b.words.has(x));
}

/**
 * 영어 제목끼리 핵심 낱말이 4개 이상, 짧은 쪽의 40% 이상 겹치면 같은 소식으로 본다 (2026-12-04 점검).
 * 금액이 없는 같은 소식이 언론사마다 따로 보였다:
 *   "Painesville gets about a third of its ordered road salt after mine shutdown"
 *   / "Painesville faces road salt shortage this winter due to Morton Salt mine closure" (painesville·road·salt·mine)
 *   "Suez Canal Authority, Evergreen discuss restoring transit frequency"
 *   / "Egypt: SCA, Evergreen Line's agent explore increasing vessel transits through Suez Canal" (suez·canal·evergreen·transit)
 * 3개만 겹치면 합치지 않는다 (예: 뉴트리엔 비료 판매 확대 / 뉴트리엔 칼리 생산 확대는 다른 소식).
 */
const SHARED_WORDS_MIN = 4;
const SHARED_WORDS_RATIO = 0.4;

function isEnglishTitle(title: string): boolean {
  return !/[가-힣一-鿿]/.test(title) && /[a-z]/i.test(title);
}

function sharedWords(a: Set<string>, b: Set<string>): boolean {
  let common = 0;
  for (const x of a) if (b.has(x)) common++;
  return common >= SHARED_WORDS_MIN && common / Math.min(a.size, b.size) >= SHARED_WORDS_RATIO;
}

/** 두 글이 얼마나 겹치는지 (0~1). 짧은 쪽 기준으로 겹친 비율을 잰다. */
function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const x of a) if (b.has(x)) common++;
  return common / Math.min(a.size, b.size);
}

/** 제목이 이 비율 이상 겹치면 같은 기사로 본다. */
const TITLE_SIMILAR = 0.6;
/** 요약이 이 비율 이상 겹치면 같은 기사로 본다. (같은 보도자료를 제목만 바꿔 실은 경우) */
const SUMMARY_SIMILAR = 0.6;
/** 요약이 이보다 짧으면 요약 비교는 하지 않는다. */
const SUMMARY_MIN_LENGTH = 40;
/** 제목과 요약이 둘 다 어느 정도(제목 40%, 요약 45%) 겹쳐도 같은 기사로 본다. (언론사마다 조금씩 고쳐 쓴 경우) */
const BOTH_TITLE = 0.4;
const BOTH_SUMMARY = 0.45;

/**
 * 같은 기사, 또는 거의 같은 기사는 처음 나온 것 하나만 남긴다. 순서는 그대로 둔다.
 *   - 제목이 같거나 60% 이상 겹치면 같은 기사
 *     예: "어기구 의원, 화학물질관리법 개정안 대표발의" / "어기구 의원, '화학물질관리법 일부개정법률안' 대표 발의"
 *   - 요약(summary)이 있으면, 요약이 60% 이상 겹쳐도 같은 기사 (여러 언론사가 같은 보도자료를 제목만 바꿔 실은 경우)
 *   - 제목 40% 이상 + 요약 45% 이상 겹쳐도 같은 기사 (같은 보도자료를 언론사마다 조금씩 고쳐 쓴 경우)
 *   - 영어 제목에 같은 금액·물량 + 같은 업계 말이 있으면 같은 소식 (sameStory, 예: "$1.45bn" 요소 공장 대출)
 *   - 영어 제목끼리 핵심 낱말이 4개 이상·40% 이상 겹치면 같은 소식 (sharedWords, 예: 페인스빌 도로용 소금 부족)
 */
/**
 * dedupeSimilar 와 같은 기준으로, 기사마다 "같은 기사 묶음 번호"를 매긴다. 처음 나온 기사가 묶음의 대표다.
 * 화면은 데이터가 바뀔 때 한 번만 이걸 계산해 두고, 목록을 거를 때는 묶음 번호만 비교한다.
 * (목록마다 dedupeSimilar 를 다시 돌리면 기사 수의 제곱만큼 비교해 기사가 쌓일수록 화면이 느려진다)
 */
export function similarGroupIds<T extends { title: string; summary?: string }>(items: T[]): number[] {
  const kept: { t: Set<string>; s?: Set<string>; story?: ReturnType<typeof storyKeys>; en: boolean; id: number }[] = [];
  const byKey = new Map<string, number>();
  return items.map((it, index) => {
    const key = titleKey(it.title);
    if (!key) return index; // 제목이 비면 혼자 한 묶음
    const sameKey = byKey.get(key);
    if (sameKey !== undefined) return sameKey;
    const t = bigrams(it.title);
    const s = (it.summary ?? "").length >= SUMMARY_MIN_LENGTH ? bigrams(it.summary!) : undefined;
    const story = storyKeys(it.title);
    const en = isEnglishTitle(it.title);
    const match = kept.find((k) => {
      const titleOverlap = overlap(t, k.t);
      if (titleOverlap >= TITLE_SIMILAR || sameStory(story, k.story)) return true;
      if (en && k.en && sharedWords(t, k.t)) return true;
      if (!s || !k.s) return false;
      const summaryOverlap = overlap(s, k.s);
      return summaryOverlap >= SUMMARY_SIMILAR || (titleOverlap >= BOTH_TITLE && summaryOverlap >= BOTH_SUMMARY);
    });
    const id = match ? match.id : index;
    byKey.set(key, id);
    if (!match) kept.push({ t, s, story, en, id });
    return id;
  });
}

export function dedupeSimilar<T extends { title: string; summary?: string }>(items: T[]): T[] {
  const kept: { t: Set<string>; s?: Set<string>; story?: ReturnType<typeof storyKeys>; en: boolean }[] = [];
  const seen = new Set<string>();
  return items.filter((it) => {
    const key = titleKey(it.title);
    if (!key || seen.has(key)) return false;
    const t = bigrams(it.title);
    const s = (it.summary ?? "").length >= SUMMARY_MIN_LENGTH ? bigrams(it.summary!) : undefined;
    const story = storyKeys(it.title);
    const en = isEnglishTitle(it.title);
    const duplicate = kept.some((k) => {
      const titleOverlap = overlap(t, k.t);
      if (titleOverlap >= TITLE_SIMILAR || sameStory(story, k.story)) return true;
      if (en && k.en && sharedWords(t, k.t)) return true;
      if (!s || !k.s) return false;
      const summaryOverlap = overlap(s, k.s);
      return summaryOverlap >= SUMMARY_SIMILAR || (titleOverlap >= BOTH_TITLE && summaryOverlap >= BOTH_SUMMARY);
    });
    if (duplicate) return false;
    seen.add(key);
    kept.push({ t, s, story, en });
    return true;
  });
}

/**
 * 번역 제목의 표기를 한 가지로 맞춘다 (2026-12-04). AI 번역은 같은 말을 때마다 조금씩 다르게 쓸 수 있어서
 * ("수에즈운하"/"수에즈 운하", "Nutrien"/"뉴트리엔"), 화면에 보이기 전에 정해 둔 표기로 바꾼다.
 * 번역 규칙(_adapters/translator/real.ts)과 같은 표기를 쓴다. 이미 저장된 제목에도 적용된다.
 */
const KO_TITLE_FIXES: [RegExp, string][] = [
  [/수에즈\s*운하/g, "수에즈 운하"],
  [/파나마\s*운하/g, "파나마 운하"],
  [/호르무즈\s*해협/g, "호르무즈 해협"],
  [/\bNutrien\b/g, "뉴트리엔"],
  [/\bMosaic\b/g, "모자이크"],
  [/\bCF Industries\b/g, "CF인더스트리즈"],
  [/\bYara\b/g, "야라"],
  [/\bTata Chemicals\b/g, "타타케미칼"],
  [/타타케미컬스?/g, "타타케미칼"],
  // 금액 표기를 한 가지로: "14억 5천만" · "14억5천만" → "14억5,000만" (2026-12-04 번역 점검)
  [/(\d)억\s+(\d)/g, "$1억$2"],
  [/(\d)억(\d)천만/g, "$1억$2,000만"],
  // 중국어 制酸(산 제조)을 "제산"(위산 줄이는 약)으로 옮긴 것 바로잡기
  [/인산석고\s*제산/g, "인산석고 황산 제조"],
];

export function normalizeKoTitle(title: string): string {
  return KO_TITLE_FIXES.reduce((t, [re, to]) => t.replace(re, to), title);
}

/**
 * 언론사 이름 다듬기. NewsData 는 일부 언론사 이름 대신 주소를 준다("Https://www.wmbfnews.com").
 * 화면에는 "wmbfnews.com"처럼 앞의 https://·www. 와 끝의 / 를 떼고 보인다.
 */
export function cleanPress(press: string): string {
  // 끝에 붙은 "-"·"|"도 뗀다 (2026-12-04 "Abbo News - · 2026-12-03"처럼 보였음)
  // 이름 뒤에 붙은 구호도 뗀다 ("한국경제 - 성공을 부르는 습관" → "한국경제")
  const name = press.replace(/^\s*https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+\s*$/, "").replace(/[\s\-–|·]+$/, "").trim();
  const head = name.split(/\s+[-–|]\s+/)[0].trim();
  return head.length >= 2 ? head : name;
}

/**
 * AI 가 "같은 사건을 먼저 다룬 기사"(aiSameAs)를 적어 둔 기사는, 그 기사가 같은 목록에 있을 때만 뺀다.
 * (대표 기사가 숨겨졌거나 기간 밖이라 목록에 없으면 이 기사를 남겨 둔다. 사건 자체가 사라지지 않게)
 * hideIrrelevant 가 true 면 AI 가 "업무 관련 적음"으로 본 기사(aiNote)도 뺀다.
 */
export function applyAiJudgment<T extends { url: string; aiSameAs?: string; aiNote?: string }>(items: T[], hideIrrelevant: boolean): T[] {
  const kept = hideIrrelevant ? items.filter((a) => !a.aiNote) : items;
  const urls = new Set(kept.map((a) => a.url));
  return kept.filter((a) => !a.aiSameAs || a.aiSameAs === a.url || !urls.has(a.aiSameAs));
}

/** AI 가 "관련 적음"으로 본 기사를 목록 뒤로 보낸다. 같은 무리 안에서는 원래 순서를 지킨다 (2026-12-05) */
export function moveAiLowLast<T extends { aiNote?: string }>(items: T[]): T[] {
  return [...items.filter((a) => !a.aiNote), ...items.filter((a) => a.aiNote)];
}

/** 수집 기록 한 줄의 note 에서 AI 사용량을 읽는다 (없으면 0) */
export function parseAiNote(note: string | null | undefined): { judged: number; irrelevant: number; costKrw: number } {
  const text = note ?? "";
  const judged = text.match(/AI 판단 (\d+)건\(관련 적음 (\d+)건\)/);
  const cost = text.match(/AI 비용 약 (\d+)원/);
  return {
    judged: judged ? Number(judged[1]) : 0,
    irrelevant: judged ? Number(judged[2]) : 0,
    costKrw: cost ? Number(cost[1]) : 0,
  };
}

/**
 * 같은 기사(같은 주소)는 어느 탭에서 보든 같은 한국어 제목으로 보이게 맞춘다 (2026-12-07 직원 입장 점검).
 * 한 기사가 두 분류(예: 비료·원료 시장 + 요소)로 저장되면 줄마다 따로 번역돼
 * "요소 판매량, … 증가 전망" / "요소 판매, … 증가 전망"처럼 조금씩 달랐다. 목록에서 먼저 나온 번역을 쓴다.
 */
export function sameTitleKoPerUrl<T extends { url: string; titleKo?: string }>(items: T[]): T[] {
  const ko = new Map<string, string>();
  for (const a of items) if (a.titleKo && !ko.has(a.url)) ko.set(a.url, a.titleKo);
  return items.map((a) => (ko.has(a.url) && ko.get(a.url) !== a.titleKo ? { ...a, titleKo: ko.get(a.url) } : a));
}
