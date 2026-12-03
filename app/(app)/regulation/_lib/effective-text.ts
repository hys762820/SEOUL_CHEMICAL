// 해외 문서 본문·등록부에서 시행일 읽기(요청 없음, 글자만 다룬다). 어댑터가 받은 본문을 넘긴다.
// 규칙(2026-12-03 담당자 결정):
// - 시행일은 본문(또는 공식 등록부)에서 찾은 문장으로만 정한다. 추측하지 않는다.
// - 상대 표현은 아래만 날짜로 바꾼다. 그 밖(예: "3개월 뒤", "별도로 정하는 날")은 읽지 않는다(null → 화면 "-").
//     "自公布之日起施行", "自发布之日起施行" → 발표일
//     "mit Ablauf des Tages der Kundmachung", "mit dem der Kundmachung folgenden Tag" → 공포일 다음 날
//     "từ ngày ký" → 발행일
// - 날짜가 여러 개면 effective_on 에 오늘 이후 가장 빠른 날, 오늘 이후가 없으면 가장 늦은 날. multi=true 로 표시.
// 중국 2곳·베트남은 아직 수집 코드에 쓰지 않는다(20-2단계에서 본문 받기와 함께). 읽기 규칙만 여기 둔다.

export type EffectiveRead = {
  date: string | null; // YYYY-MM-DD
  multi: boolean; // 시행일이 여러 개
  source: string | null; // 읽은 원문 문장(200자 이내)
  dates: string[]; // 읽은 날짜 전부(정렬)
};

export const NO_EFFECTIVE: EffectiveRead = { date: null, multi: false, source: null, dates: [] };

const pad = (n: number | string) => String(n).padStart(2, "0");

/** 올바른 날짜만 YYYY-MM-DD(2월 30일 같은 것은 null) */
export function ymdOf(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

export function addDays(ymd: string, days: number): string {
  const t = new Date(`${ymd}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** 원문 문장을 200자 이내로(공백 하나로) */
export function shortSource(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= 200 ? t : `${t.slice(0, 199)}…`;
}

/** 날짜 여러 개 → effective_on 고르기: 오늘 이후 가장 빠른 날, 없으면 가장 늦은 날 */
export function pickEffective(dates: string[], today: string, source: string | null): EffectiveRead {
  const all = [...new Set(dates.filter(Boolean))].sort();
  if (all.length === 0) return NO_EFFECTIVE;
  const future = all.filter((d) => d >= today);
  return { date: future[0] ?? all[all.length - 1], multi: all.length > 1, source: source ? shortSource(source) : null, dates: all };
}

/** HTML → 글자(태그·스크립트 빼고 줄 나눔 남김). 패키지 없이 */
export function htmlText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t　 ]+/g, " ");
}

// ── 중국(국무원·응급관리부) ─────────────────────────────────────

/** "2027年1月1日"(숫자 사이 공백은 지운 글자) → YYYY-MM-DD */
function cnYmd(s: string): string | null {
  const m = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  return m ? ymdOf(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** 숫자·年月日 사이 공백 지우기("202 7 年 1 月 1日" → "2027年1月1日") */
export function squeezeCnDate(s: string): string {
  return s.replace(/(?<=[\d年月])\s+(?=[\d年月日])/g, "");
}

/**
 * 중국 결정·조례 본문: 첫 "自…起施行" 문장만 본다(2026-12-03 확인: 개정 결정 뒤에 붙은 옛 조례 전문의 "自发布之日起施行"을 읽지 않게).
 * "自公布之日/自发布之日" 은 발표일(announcedOn, 쪽 머리 "发布日期"). 통지·의견·비준처럼 시행 문장이 없으면 NO_EFFECTIVE.
 */
export function readCnEffective(text: string, announcedOn: string | null): EffectiveRead {
  const t = squeezeCnDate(text);
  const m = t.match(/[^。\n]{0,60}自\s*(\d{4}年\d{1,2}月\d{1,2}日|公布之日|发布之日)\s*起施行/);
  if (!m) return NO_EFFECTIVE;
  const date = /之日/.test(m[1]) ? announcedOn : cnYmd(m[1]);
  return date ? { date, multi: false, source: shortSource(m[0]), dates: [date] } : NO_EFFECTIVE;
}

/** 중국 응급관리부 표준 승인 공고: 표의 "实施日期" 칸 날짜들(숫자 사이 공백 지움). 첨부 파일은 읽지 않는다. */
export function readCnStandardTable(text: string, today: string): EffectiveRead {
  const at = text.indexOf("实施日期");
  if (at < 0) return NO_EFFECTIVE;
  const table = squeezeCnDate(text.slice(at));
  const dates = [...table.matchAll(/(\d{4})年(\d{1,2})月(\d{1,2})日/g)].map((m) => ymdOf(Number(m[1]), Number(m[2]), Number(m[3]))).filter((d): d is string => !!d);
  return pickEffective(dates, today, dates.length ? `实施日期 ${[...new Set(dates)].sort().join(", ")}` : null);
}

// ── 오스트리아(BgblAuth 본문) ────────────────────────────────────

const DE_MONTHS: Record<string, number> = {
  jänner: 1, januar: 1, februar: 2, feber: 2, märz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12,
};

/**
 * "… tritt mit 1. Jänner 2027 in Kraft." / "… tritt mit Ablauf des Tages der Kundmachung in Kraft." 같은 문장.
 * "außer Kraft"(효력 상실)는 보지 않는다. 날짜를 읽은 문장만 쓰고, 날짜가 여러 개(조항별 시행)면 multi.
 * kundmachungOn: 관보 발행일(공포일). 상대 표현은 공포일 다음 날.
 */
export function readAtEffective(text: string, kundmachungOn: string | null, today: string): EffectiveRead {
  const t = text.replace(/\s+/g, " ");
  const dates: string[] = [];
  let first: string | null = null;
  // "tritt/treten … in Kraft" 구절(사이에 다른 "Kraft"가 없게: "außer Kraft"를 건너 넘어가지 않음). 날짜 "1. Jänner" 의 마침표 때문에 문장으로 자르지 않는다.
  for (const m of t.matchAll(/\b(?:tritt|treten)\b((?:(?!Kraft).){0,250}?)\bin Kraft\b/g)) {
    const clause = m[1];
    const found: string[] = [];
    for (const d of clause.matchAll(/(\d{1,2})\.\s*([A-Za-zÄÖÜäöü]+)\s+(\d{4})/g)) {
      const mon = DE_MONTHS[d[2].toLowerCase()];
      const ymd = mon ? ymdOf(Number(d[3]), mon, Number(d[1])) : null;
      if (ymd) found.push(ymd);
    }
    if (kundmachungOn && /mit Ablauf des Tages der Kundmachung|mit dem der Kundmachung folgenden Tag/i.test(clause)) found.push(addDays(kundmachungOn, 1));
    if (found.length) {
      dates.push(...found);
      if (!first) {
        // 앞 문맥: 바로 앞 문장 끝(숫자 뒤 마침표는 날짜·번호라 빼고)부터
        const idx = m.index ?? 0;
        const before = t.slice(Math.max(0, idx - 120), idx);
        const cut = [...before.matchAll(/(?<!\d)[.;]\s+/g)].pop();
        first = (cut ? before.slice((cut.index ?? 0) + cut[0].length) : before) + m[0];
      }
    }
  }
  return pickEffective(dates, today, first);
}

// ── 베트남 ──────────────────────────────────────────────────────

/**
 * "… có hiệu lực (thi hành) (kể) từ ngày 01 tháng 7 năm 2027" / "… có hiệu lực (thi hành) từ ngày ký" → 발행일(issuedOn).
 * (2026-12-03: 아직 수집 코드에 쓰지 않는다. vbpl.vn 상세 주소를 찾는 방법은 regulation.md "남은 일".)
 */
export function readVnEffective(text: string, issuedOn: string | null): EffectiveRead {
  const t = text.replace(/\s+/g, " ");
  const m = t.match(/[^.;]{0,80}có hiệu lực(?: thi hành)?(?: kể)? từ ngày (?:(\d{1,2}) tháng (\d{1,2}) năm (\d{4})|ký)/i);
  if (!m) return NO_EFFECTIVE;
  const date = m[1] ? ymdOf(Number(m[3]), Number(m[2]), Number(m[1])) : issuedOn;
  return date ? { date, multi: false, source: shortSource(m[0]), dates: [date] } : NO_EFFECTIVE;
}

// ── 스웨덴(정부 법령 등록부 SFSR) ────────────────────────────────

/**
 * 등록부 화면 글자에서 그 개정 번호("2026:2012")의 "Ikraft: 2027-01-01 överg.best." 날짜. 없으면 NO_EFFECTIVE.
 * 한 개정에 날짜가 여러 개 적혀 있으면 multi.
 */
export function readSfsrIkraft(text: string, amendment: string, today: string): EffectiveRead {
  const at = text.indexOf(`SFS ${amendment}`);
  if (at < 0) return NO_EFFECTIVE;
  const block = text.slice(at, at + 600).split(/\n\s*(?:Ändring, )?SFS \d{4}:\d+/)[0];
  const line = block.match(/Ikraft:\s*([^\n]+)/)?.[1] ?? "";
  const dates = [...line.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)].map((m) => ymdOf(Number(m[1]), Number(m[2]), Number(m[3]))).filter((d): d is string => !!d);
  return pickEffective(dates, today, dates.length ? `SFS ${amendment} Ikraft: ${line.trim()}` : null);
}

/** 스웨덴 부제 "t.o.m. SFS 2026:2012" → "2026:2012" */
export function latestAmendment(label: string | null | undefined): string | null {
  return (label ?? "").match(/t\.o\.m\.\s*SFS\s*(\d{4}:\d+)/)?.[1] ?? null;
}

/** "2026-12-02 04:40:00"(그 시간대 현지 시각) → ISO. 시간대 차이는 Intl 로 그날 기준으로 구한다 */
export function zonedToIso(local: string, timeZone: string): string | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const asZone = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess - (asZone - guess)).toISOString();
}
