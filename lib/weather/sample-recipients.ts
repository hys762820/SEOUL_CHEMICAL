// 가명 샘플 수신처 만들기. 실제 고객명·번호는 쓰지 않는다(아파트 A-0001, 관공서 G-001, 가짜 번호).
// 같은 입력이면 늘 같은 결과가 나온다. supabase/seeds/weather.sql 도 이 함수로 만들었다.
// 이 파일은 다른 파일을 import 하지 않는다(seed 생성 스크립트가 node로 바로 읽음).

/** 발송 묶음 유형 (아파트 · 관공서 · 기타). 기타도 '기타 · 시·도' 묶음으로 따로 승인·발송한다 (팀 결정 2026-12-04) */
export type RecipientKind = "apt" | "gov" | "etc";
/** 수신처 분류. 묶음 유형과 같다 */
export type RecipientType = RecipientKind;
export type RegionStatus = "ok" | "check" | "unknown";
export type Recipient = {
  id: string;
  kind: RecipientType;
  name: string;
  regionKey: string;
  sido: string;
  sigungu: string;
  areaCode: string;
  nx: number;
  ny: number;
  fax: string | null;
  mobile: string | null;
  email: string | null;
  consent: boolean;
  optout: boolean;
  /** 분류: 자동(규칙) / 수동(직원이 바꿈 — 다시 가져와도 그대로) */
  typeSource: "auto" | "manual";
  typeReason: string | null;
  /** 지역: ok / check(지역 확인 필요) / unknown(지역 미정). regionKey·sigungu 가 빈 값일 수 있다 */
  regionStatus: RegionStatus;
  regionNote: string | null;
  detailAddress: string | null;
  prevAddresses: string[];
  /** 번호 후보 (최근 접수일 순). fax 는 실제로 쓰는 번호 = 직원이 고른 번호, 없으면 최근 번호 */
  faxCandidates: string[];
  faxSelected: string | null;
  officeCandidates: string[];
  officeSelected: string | null;
  office: string | null;
  lastOrderDate: string | null;
  note: string | null;
};

/** 가져온 자료가 아닌 기본값 (가명 샘플·이전 자료용) */
export const RECIPIENT_DEFAULTS = {
  typeSource: "auto" as const,
  typeReason: null,
  regionStatus: "ok" as const,
  regionNote: null,
  detailAddress: null,
  prevAddresses: [] as string[],
  faxSelected: null,
  officeCandidates: [] as string[],
  officeSelected: null,
  office: null,
  lastOrderDate: null,
  note: null,
};

type AreaLike = { code: string; sido: string; key: string; name: string; nx: number; ny: number };

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n4 = (n: number) => String(n).padStart(4, "0");

/** 관공서 이름: 구로 끝나면 구청, 군이면 군청, 그 밖은 시청 */
export const officeType = (sigungu: string) => (sigungu.endsWith("구") ? "구청" : sigungu.endsWith("군") ? "군청" : "시청");

/**
 * 시·군·구마다 아파트 2~5곳 + 관공서 1곳(구가 없는 시·군은 시청·군청).
 * 번호는 모두 가짜: 팩스 0XX-555-0000, 휴대폰 010-0000-0000, 메일 @example.com
 */
export function makeSampleRecipients(areas: AreaLike[]): Recipient[] {
  const out: Recipient[] = [];
  let an = 0,
    gn = 0;
  for (const a of areas) {
    const r = rng(hash(a.code + a.name));
    const base = { ...RECIPIENT_DEFAULTS, regionKey: a.key, sido: a.sido, sigungu: a.name, areaCode: a.code, nx: a.nx, ny: a.ny, consent: true };
    const apts = 2 + Math.floor(r() * 4);
    for (let i = 0; i < apts; i++) {
      an++;
      const id = "A-" + n4(an);
      out.push({
        ...base,
        id,
        kind: "apt",
        name: `아파트 ${id}`,
        fax: `0XX-555-${n4(an)}`,
        faxCandidates: [`0XX-555-${n4(an)}`],
        typeReason: "규칙 4 · 낱말 '아파트'",
        mobile: r() < 0.4 ? `010-0000-${n4(an)}` : null,
        email: r() < 0.2 ? `apt${n4(an)}@example.com` : null,
        optout: r() < 0.03,
      });
    }
    gn++;
    const gid = "G-" + String(gn).padStart(3, "0");
    out.push({
      ...base,
      id: gid,
      kind: "gov",
      name: `관공서 ${gid} (${officeType(a.name)})`,
      fax: `0XX-777-${n4(gn)}`,
      faxCandidates: [`0XX-777-${n4(gn)}`],
      typeReason: `규칙 3 · 낱말 '${officeType(a.name)}'`,
      mobile: `010-0000-9${String(gn).padStart(3, "0")}`,
      email: `gov${String(gn).padStart(3, "0")}@example.com`,
      optout: false,
    });
  }
  return [...out, ...sampleCases(areas, an)];
}

/**
 * 수신처 가져오기 화면을 보여 주기 위한 가명 사례 (기존 번호 뒤에 붙인다):
 * 번호 후보 여러 개 · 팩스 없음 · 지역 확인 필요 · 지역 미정 · 기타(E-001) · 분류 확인 · 수동 분류
 */
function sampleCases(areas: AreaLike[], an: number): Recipient[] {
  const out: Recipient[] = [];
  const at = (i: number) => areas[i % areas.length];
  const base = (a: AreaLike) => ({ ...RECIPIENT_DEFAULTS, regionKey: a.key, sido: a.sido, sigungu: a.name, areaCode: a.code, nx: a.nx, ny: a.ny, consent: true, mobile: null, email: null, optout: false });
  const apt = (i: number, a: AreaLike, extra: Partial<Recipient>): Recipient => {
    const id = "A-" + n4(an + i);
    const fax = `0XX-555-${n4(an + i)}`;
    return { ...base(a), id, kind: "apt", name: `아파트 ${id}`, fax, faxCandidates: [fax], typeReason: "규칙 4 · 낱말 '단지'", lastOrderDate: "2026-11-20", ...extra };
  };
  // 번호 후보 2개 (아직 고르지 않음 → '번호 확인')
  for (let i = 1; i <= 4; i++) {
    const a = at(i * 7);
    const f = [`0XX-555-${n4(an + i)}`, `0XX-556-${n4(an + i)}`];
    const o = [`0XX-557-${n4(an + i)}`, `0XX-558-${n4(an + i)}`];
    out.push(apt(i, a, { fax: f[0], faxCandidates: f, officeCandidates: o, office: o[0], detailAddress: `가나로 ${100 + i}`, prevAddresses: [`가나로 ${90 + i}`] }));
  }
  // 팩스 없음 (목록에는 있고 발송 대상에서만 빠짐)
  for (let i = 5; i <= 7; i++) out.push(apt(i, at(i * 11), { fax: null, faxCandidates: [], office: `0XX-559-${n4(an + i)}`, officeCandidates: [`0XX-559-${n4(an + i)}`] }));
  // 지역 확인 필요 (시·도만 앎) · 지역 미정
  const g = areas.find((a) => a.key === "gyeonggi") ?? at(0);
  out.push(apt(8, g, { sigungu: "", areaCode: "", nx: 0, ny: 0, regionStatus: "check", regionNote: "'가나지구'은 현재 행정구역 이름이 아님" }));
  out.push(apt(9, g, { regionKey: "", sido: "", sigungu: "", areaCode: "", nx: 0, ny: 0, regionStatus: "unknown", regionNote: "지역 미정" }));
  out.push(apt(10, g, { regionKey: "", sido: "", sigungu: "", areaCode: "", nx: 0, ny: 0, regionStatus: "unknown", regionNote: "지역 미정" }));
  // 기타 (회사·상점 · 분류 확인 · 수동 분류)
  const etc = (n: number, a: AreaLike, name: string, reason: string, extra: Partial<Recipient> = {}): Recipient => {
    const id = "E-" + String(n).padStart(3, "0");
    const fax = `0XX-888-${n4(n)}`;
    return { ...base(a), id, kind: "etc", name: `${name} ${id}`, fax, faxCandidates: [fax], typeReason: reason, lastOrderDate: "2026-10-02", ...extra };
  };
  out.push(etc(1, g, "기타", "규칙 6 · 낱말 '철물'"));
  out.push(etc(2, g, "기타", "규칙 6 · 낱말 '상사'"));
  out.push(etc(3, at(40), "기타", "규칙 7 · 맞는 규칙 없음"));
  out.push(etc(4, at(80), "기타", "규칙 7 · 맞는 규칙 없음", { fax: null, faxCandidates: [], note: "팩스 칸: 문자견적" }));
  out.push(etc(5, at(120), "기타 (수동)", "직원이 기타로 바꿈", { typeSource: "manual" }));
  return out;
}
