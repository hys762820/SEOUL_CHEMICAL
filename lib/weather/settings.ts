import type { StageId } from "./types";

// 알림 설정 (안내 문구 템플릿 · 발송 규칙). 저장은 DB(weather_settings) — 모든 직원이 같은 설정을 쓴다.
// {지역} {기간} {시작} {확률} {적설} {제목} 은 바꿔 넣고, *문구* 는 강조(팩스·메일 밑줄/굵게)한다.
// 대설 기준은 기상청 특보를 따르므로 설정 항목이 없다(우리 팀 자체 적설 기준을 쓰지 않음).

export type Rules = {
  /** 내부 알림 기준(%) — 눈 예보 강수확률 */
  pop1: number;
  /** 발송 준비 기준(%) */
  pop2: number;
  t1: string;
  t2: string;
  t3: string;
};

export type Settings = {
  tpl: Record<StageId, { t: string; b: string }>;
  /** 대설 특보가 있을 때 본문 끝에 붙는 문구 */
  closing: string;
  phone: string;
  optout: string;
  sender: string;
  company: string;
  mailSubject: string;
  rules: Rules;
};

export const SET_DEF: Settings = {
  tpl: {
    1: { t: "강설 대비 제설제 구매 안내", b: "{기간} {지역} 지역에 눈 소식이 있습니다.\n염화칼슘 재고를 미리 확인해 주십시오." },
    2: { t: "강설 예보 안내", b: "{기간} {지역} 지역에 *눈이 올 예정입니다.*\n염화칼슘 준비하십시오." },
    3: {
      t: "오늘 강설 안내",
      b: "오늘 {시작}부터 {지역} 지역에 *눈이 내릴 예정입니다.*\n출근 시간 전 단지 내 경사로·출입구 사전 살포를 권해 드립니다.",
    },
    4: {
      t: "강설 예보 변경 안내",
      b: "{기간} 예정이던 {지역} 지역의 *강설 예보가 해제되었습니다.*\n불필요한 사전 살포에 유의해 주십시오.",
    },
  },
  closing: "재고가 부족하실 경우 연락 주시면 신속히 배송해 드립니다.",
  phone: "0XX-XXX-XXXX",
  optout: "080-XXX-XXXX",
  sender: "(주)서울케미칼 영업팀",
  company: "(주)서울케미칼",
  mailSubject: "[(주)서울케미칼] {제목} · {지역} {기간}",
  rules: { pop1: 60, pop2: 70, t1: "10:00", t2: "16:00", t3: "07:00" },
};

export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>) {
  for (const k in b) {
    const av = a[k],
      bv = b[k];
    if (bv && typeof bv === "object" && av && typeof av === "object")
      deepMerge(av as Record<string, unknown>, bv as Record<string, unknown>);
    else if (k in a) a[k] = bv;
  }
  return a;
}

/** 저장된 값을 기본값 위에 덮는다. 모르는 항목(예: 예전의 적설 cm 기준)은 버린다 */
export function normalizeSettings(raw: unknown): Settings {
  const s = deepMerge(clone(SET_DEF) as unknown as Record<string, unknown>, (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>) as unknown as Settings;
  const r = s.rules;
  r.pop1 = Math.min(100, Math.max(10, Number(r.pop1) || 60));
  r.pop2 = Math.min(100, Math.max(r.pop1, Number(r.pop2) || 70));
  return s;
}

export const fillT = (str: string, ctx: Record<string, string>) =>
  String(str || "").replace(/\{(지역|기간|시작|확률|적설|제목)\}/g, (m, k: string) => ctx[k] ?? m);
export const plain = (s: string) => String(s).replace(/\*(.+?)\*/g, "$1");
export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/* 메일 테스트 받는 주소는 개인 주소라 이 브라우저에만 둔다 */
const TEST_TO = "sc-alert-test-to";
export const readTestTo = () => {
  try {
    return localStorage.getItem(TEST_TO) ?? "";
  } catch {
    return "";
  }
};
export const writeTestTo = (v: string) => {
  try {
    localStorage.setItem(TEST_TO, v);
  } catch {}
  window.dispatchEvent(new Event(TEST_TO));
};
/** useSyncExternalStore 용 */
export function subscribeTestTo(cb: () => void) {
  window.addEventListener(TEST_TO, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(TEST_TO, cb);
    window.removeEventListener("storage", cb);
  };
}
