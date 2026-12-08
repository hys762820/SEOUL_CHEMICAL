// EU 수입 조치(참고, 2026-12-05 44단계) 화면·문서 글자. 화면(서버·브라우저)과 매일 확인이 같이 쓴다. 다른 파일을 import 하지 않는다.

/** 매일 보는 원산지(부른 주소 값) → 화면 이름 */
export const EU_A2M_ORIGINS = ["CN", "IN", "VN"] as const;
export const ORIGIN_KO: Record<string, string> = { CN: "중국", IN: "인도", VN: "베트남" };

/** 조치 원문 이름 → 쉬운 이름(못 찾으면 원문) */
export function measureKo(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("provisional anti-dumping")) return "잠정 반덤핑";
  if (n.includes("anti-dumping")) return "반덤핑";
  if (n.includes("provisional countervailing")) return "잠정 상계관세";
  if (n.includes("countervailing")) return "상계관세";
  if (n.includes("safeguard")) return "세이프가드";
  if (n.includes("additional dut")) return "추가 관세";
  if (n.includes("prohibition")) return "수입 금지";
  if (n.includes("surveillance")) return "수입 감시";
  if (n.includes("restriction")) return "수입 제한";
  if (n.includes("quantitative") || n.includes("quota")) return "수량 제한";
  return name;
}

/** "53.20%" → "53.2%", "5.60%~27.10%" → "5.6~27.1%" */
export function shortRate(v: string): string {
  const t = v.trim();
  const range = /^([\d.]+)%~([\d.]+)%$/.exec(t);
  if (range) return `${Number(range[1])}~${Number(range[2])}%`;
  const one = /^([\d.]+)%$/.exec(t);
  return one ? `${Number(one[1])}%` : t;
}

/** R2307520 → 32023R0752 (R/L/D + 연도 2자리 + 번호 4자리 + 판 구분 1자리, 43단계에서 찾은 규칙). 형식이 아니면 빈 글자 */
export function regulationCelex(id: string): string {
  const m = /^([RDL])(\d{2})(\d{4})(\d)$/.exec(id.trim());
  if (!m) return "";
  const yy = Number(m[2]);
  return `3${yy >= 50 ? 1900 + yy : 2000 + yy}${m[1]}${m[3]}`;
}

export function eurLexCelexUrl(celex: string): string {
  return `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${encodeURIComponent(celex)}`;
}

/** 한 조치(원산지 여럿을 모은 것)의 짧은 글: "반덤핑 53.2% (중국산, 2023-04-14~, 회사별 5.6~27.1%)" */
export function measureLine(m: {
  measureName: string;
  rate: string;
  companyRates: string;
  origins: string[];
  startOn: string | null;
  endOn: string | null;
}): string {
  const origins = m.origins.map((o) => ORIGIN_KO[o] ?? o).join("·");
  const period = m.startOn || m.endOn ? `${m.startOn ?? ""}~${m.endOn ?? ""}` : "";
  const inside = [`${origins}산`, period, m.companyRates ? `회사별 ${shortRate(m.companyRates)}` : ""].filter(Boolean).join(", ");
  return `${measureKo(m.measureName)}${m.rate ? ` ${shortRate(m.rate)}` : ""} (${inside})`;
}
