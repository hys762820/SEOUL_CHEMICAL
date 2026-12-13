// 수집 실패의 원인 나누기와 알림 문구(2026-12-13). 실행 기록(collection_runs.error)의 글만 보고 정한다. 화면 팝업·알림 메일이 같이 쓴다.
// - 어댑터가 이미 나눈 말("요청을 막음", "사람 확인 화면", "시간 초과", "화면 모양이 바뀌었을 수 있음" 등)을 먼저 믿고, 없으면 HTTP 번호를 본다.
// - 번호만으로 까닭을 알 수 없으면 단정하지 않고 "확인이 필요합니다"로 쓴다.
// - 오류 원문은 여기서 문장으로 바꾸기만 하고 화면·메일로 내보내지 않는다.

export type FailureCause =
  | "blocked" // 사이트가 요청을 막음(어댑터가 확인)
  | "access" // 403·412 이지만 막힌 까닭을 모름
  | "rate" // 요청 횟수 제한
  | "refused" // 503 을 어댑터가 막힘으로 봄: 서버 오류인지 제한인지 모름
  | "server" // 5xx
  | "timeout"
  | "auth"
  | "format"
  | "other";

const AUTH = /인증키|사용자 (정보 )?검증|접근 권한|등록된 IP|서버 IP|IP ?주소|미승인|승인되지|사용 신청|SERVICE_KEY|ACCESS_DENIED|DEADLINE_HAS_EXPIRED|UNREGISTERED_IP|HTTP 401\b|키 오류/i;
const RATE = /HTTP 429\b|LIMITED_NUMBER|요청 횟수|트래픽.{0,6}초과/i;
const BLOCKED = /요청을 막음|사람 확인 화면(?!일 수)/;
const TIMEOUT = /시간 초과|응답 없음|SERVICETIMEOUT|timed? ?out|timeout|aborted/i;
const FORMAT = /모양이|모양을|JSON ?이 아|형식을 알 수 없|표가 없는|화면이 아님|찾지 못함/;

/** 오류 한 줄의 원인 */
export function causeOfLine(line: string): FailureCause {
  if (AUTH.test(line)) return "auth";
  if (RATE.test(line)) return "rate";
  if (/HTTP 5\d\d\b/.test(line) && BLOCKED.test(line)) return "refused";
  if (BLOCKED.test(line)) return "blocked";
  if (/HTTP (403|412)\b/.test(line)) return "access";
  if (/HTTP 5\d\d\b/.test(line)) return "server";
  if (TIMEOUT.test(line)) return "timeout";
  if (FORMAT.test(line)) return "format";
  return "other";
}

/** 실행 기록 오류 글(여러 줄) → 원인. key(품목·법령 이름 등)가 있으면 그 줄만 본다. 가장 많은 원인, 같으면 먼저 나온 것("other"는 뒤로) */
export function causeOf(error: string | null, key = ""): FailureCause {
  const all = String(error ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const mine = key ? all.filter((l) => l.includes(key)) : [];
  const count = new Map<FailureCause, number>();
  for (const l of mine.length > 0 ? mine : all) {
    const c = causeOfLine(l);
    count.set(c, (count.get(c) ?? 0) + 1);
  }
  const known = [...count].filter(([c]) => c !== "other").sort((a, b) => b[1] - a[1]);
  return known[0]?.[0] ?? "other";
}

const CAUSE_TEXT: Record<FailureCause, { title: string; body: string }> = {
  blocked: { title: "접근 제한", body: "사이트에서 자동 수집 요청을 제한하고 있습니다." },
  access: { title: "접근 제한 여부 확인 필요", body: "사이트가 요청을 거절했습니다. 자동 수집 제한이나 접근 권한 문제일 수 있어 확인이 필요합니다." },
  rate: { title: "요청 횟수 제한", body: "사이트가 정한 요청 횟수를 넘어 수집이 제한됐습니다." },
  refused: { title: "응답 거부", body: "사이트가 요청을 받지 않고 있습니다. 서버 점검이나 자동 수집 제한일 수 있습니다." },
  server: { title: "서버 오류", body: "해당 사이트의 서버 오류로 자료를 불러오지 못했습니다." },
  timeout: { title: "응답 지연", body: "정해 둔 시간 안에 수집을 마치지 못했습니다. 사이트 응답이 늦어졌을 수 있습니다." },
  auth: { title: "인증 오류", body: "인증키 또는 접근 권한을 확인해 주세요." },
  format: { title: "응답 형식 확인 필요", body: "받은 자료를 읽지 못했습니다. 사이트의 응답 형식이 바뀌었을 수 있습니다." },
  other: { title: "수집 실패", body: "수집에 실패했습니다. 원인 확인이 필요합니다." },
};

/** 출처마다 다른 영향 문장. vn-vbpl 은 새 법령을 찾는 곳이 아니라 저장한 문서의 효력·시행일을 다시 보는 곳이다(vn-vbpl.ts) */
const IMPACT: Readonly<Record<string, string>> = {
  "regulation-overseas-vn-vbpl": "기존 법령의 효력 및 시행일 변경 확인이 지연될 수 있습니다.",
};
const DEFAULT_IMPACT = "이 출처의 변경 확인이 지연될 수 있습니다.";

/**
 * 같은 나라의 새 법령을 따로 받는 공식 출처. 모두 정상일 때만 "다른 공식 출처에서 정상 수집" 문장을 붙인다.
 * 베트남: 전자관보(vn-congbao)·정부 법령문서(vn-vanban). 입법 초안(vn-chinhphu-draft)은 공포된 법령이 아니라 넣지 않는다.
 */
export const BACKUP_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "regulation-overseas-vn-vbpl": ["regulation-overseas-vn-congbao", "regulation-overseas-vn-vanban"],
};
const BACKUP_OK = "신규 법령은 다른 공식 출처에서 정상 수집하고 있습니다.";

/** 화면·메일에 적을 품목·법령 이름. 실행 기록의 오류 줄 앞부분에서 읽은 글자라, 이름이 아니라 오류 글·주소로 보이면 쓰지 않는다 */
export const safeItem = (key: string): string => (/https?|HTTP|API|[=&?{}<>/]|오류|실패|초과|응답|\*\*\*/i.test(key) ? "" : key);

/** 알림 하나의 제목과 본문 문장들. item = 품목 이름·법령 이름(없으면 "") */
export function failureNotice(f: { source: string; label: string; cause: FailureCause; backupOk: boolean }, item = ""): { title: string; lines: string[] } {
  const name = f.label.replace(/\([a-z0-9.-]+\.[a-z]{2,}\)$/i, ""); // "베트남 국가 법률 DB(vbpl.vn)" → 주소는 뺀다
  const t = CAUSE_TEXT[f.cause];
  return {
    title: `${name}${item ? ` · ${item}` : ""} ${t.title}`,
    lines: [t.body, IMPACT[f.source] ?? DEFAULT_IMPACT, ...(f.backupOk ? [BACKUP_OK] : [])],
  };
}

/** 본문이 같은 알림끼리 묶는다(같은 까닭으로 여러 품목이 실패하면 제목만 나열하고 설명은 한 번) */
export function groupNotices<T extends { lines: string[] }>(list: T[]): { lines: string[]; items: T[] }[] {
  const out = new Map<string, { lines: string[]; items: T[] }>();
  for (const n of list) {
    const k = n.lines.join("\n");
    const g = out.get(k) ?? { lines: n.lines, items: [] };
    g.items.push(n);
    out.set(k, g);
  }
  return [...out.values()];
}
