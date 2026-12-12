// "현재 적용 규제" 탭 품목 상세의 한눈에 칸·목록 점 계산(2026-12-08, 71단계). 화면만 쓰는 순수 함수(DB·요청 없음).
// 값은 모두 이미 읽은 ItemDetail(세관장확인 customs, 화학물질 줄 chem)에서 꺼낸다. 새 값을 만들지 않는다.
// - 출처: 화학물질 정보(한국환경공단, chem source A) · MSDS(B) · 위험물(소방청, C) · 유독물 GHS(D) · 해상 위험물(E) · 식품첨가물공전(F).

import { ghsView } from "../_lib/chem-extra-view";
import type { ItemDetail } from "../_lib/screen-data";

type Chem = ItemDetail["chem"][number];

/** 채도를 낮춘 하늘색(용도에 따라). 공용 색 표(globals.css)에는 없어 값으로 쓴다 */
export const USE_SKY = "#367fa1";

export const mustRows = (d: ItemDetail) => d.customs.filter((r) => r.applies === "항상");
export const byUseRows = (d: ItemDetail) => d.customs.filter((r) => r.applies === "용도에 따라");

/** 법령 이름 → 쓰는 용도(짧은 이름). 모르는 법령은 null */
function purposeOf(lawName: string): string | null {
  if (/수입식품|식품첨가물|식품위생/.test(lawName)) return "식품";
  if (/약사법/.test(lawName)) return "의약 원료";
  if (/사료/.test(lawName)) return "사료";
  if (/비료/.test(lawName)) return "비료";
  return null;
}

/** "용도에 따라" 줄의 언제 칸: "식품용이면" / "의약 원료면" / "사료용이면" / "비료용이면" / "용도에 따라" */
export function whenText(lawName: string): string {
  const u = purposeOf(lawName);
  if (u === "식품") return "식품용이면";
  if (u === "의약 원료") return "의약 원료면";
  if (u === "사료") return "사료용이면";
  if (u === "비료") return "비료용이면";
  return "용도에 따라";
}

/** 용도에 따라 칸 작은 글자: 용도 짧은 이름(겹치면 하나) */
export function byUseNames(d: ItemDetail): string {
  return [...new Set(byUseRows(d).map((r) => purposeOf(r.lawName) ?? r.lawName))].join(" · ");
}

/** 첫째 외 N */
export function firstAndMore(list: readonly string[]): string {
  const u = [...new Set(list)];
  return u.length === 0 ? "" : u.length === 1 ? u[0] : `${u[0]} 외 ${u.length - 1}`;
}

const isYes = (v: string) => /^해당(?!\s*없음)/.test(v);
const aRow = (d: ItemDetail, cat: string): Chem | undefined => d.chem.find((r) => r.source === "A" && r.category === cat);

/** 유해화학물질 지정 줄로 쓰는 화학물질 정보(A) 항목 */
const HAZ_CATEGORIES = ["유독물질", "사고대비물질", "인체등유해성물질", "제한물질", "금지물질", "허가물질"] as const;

/**
 * 유해화학물질 지정 종류(화학물질 정보 A 의 "해당" 줄). 인체등유해성물질은 함량 글자("인체급성유해성 : 5%, 생태유해성 : 2.5%")의
 * 유해성 이름에 "물질"을 붙여 쓴다(인체급성유해성물질·생태유해성물질). 그 글자가 없으면 항목 이름 그대로.
 */
export function hazKinds(d: ItemDetail): string[] {
  const out: string[] = [];
  for (const cat of HAZ_CATEGORIES) {
    const r = aRow(d, cat);
    if (!r || !isYes(r.value)) continue;
    if (cat === "인체등유해성물질") {
      const kinds = [...(r.value.match(/함량\s+(.+?)(?:\s+·|$)/)?.[1] ?? "").matchAll(/([가-힣]+유해성)\s*:/g)].map((m) => `${m[1]}물질`);
      out.push(...(kinds.length ? kinds : [cat]));
    } else out.push(cat);
  }
  return [...new Set(out)];
}

/** GHS 분류 첫 줄 "피부 부식성/자극성 구분 1A (H314)". 분류가 없으면 null */
export function ghsFirst(d: ItemDetail): string | null {
  const g = ghsView(d.chem);
  return g?.hazards[0] ? `${g.hazards[0][0]} ${g.hazards[0][1]}` : null;
}

/** 해상 운송: UN 번호와 IMDG 등급(해상 위험물 E). 등급이 없으면 null */
export function imdgCell(d: ItemDetail): { un: string; cls: string } | null {
  const e = d.chem.filter((r) => r.source === "E");
  const cls = e.find((r) => r.category === "IMDG 등급")?.value ?? "";
  if (!cls) return null;
  const un = e.find((r) => /^UN \d+/.test(r.noticeInfo ?? ""))?.noticeInfo.match(/^UN (\d+)/)?.[1] ?? d.chem.find((r) => r.source === "C" && r.category === "UN 번호")?.value ?? "";
  return { un: /^\d+$/.test(un) ? un : "", cls };
}

/**
 * 소방 위험물: 위험물안전관리법 품명(소방청 C) "제1류 산화성고체 과망가니즈산염류" → 유별 "제1류 산화성고체", 품명 "과망가니즈산염류".
 * 지정수량은 MSDS(B) "위험물안전관리법에 의한 규제" 값의 괄호("제1류: 과망간산염류 (1000 ㎏)")에 있으면. 해당하지 않으면 null
 */
export function hazmatCell(d: ItemDetail): { kind: string; name: string; qty: string } | null {
  const v = d.chem.find((r) => r.source === "C" && r.category === "위험물안전관리법 품명")?.value ?? "";
  const m = v.match(/^(제\d+류\s+\S+)\s*(.*)$/);
  if (!m) return null;
  const b = d.chem.find((r) => r.source === "B" && r.category === "위험물안전관리법에 의한 규제")?.value ?? "";
  const qty = b.match(/\(([\d,.]+\s*(?:㎏|kg|L|ℓ|리터|킬로그램))\)/i)?.[1] ?? "";
  return { kind: m[1], name: m[2].trim(), qty };
}

/** 위험 점: 유해화학물질·해상 운송·소방 위험물 중 하나라도 */
export function hasRisk(d: ItemDetail): boolean {
  return hazKinds(d).length > 0 || imdgCell(d) !== null || hazmatCell(d) !== null;
}

/** 수입 요건 점: 항상 있으면 "must", 용도에 따라만 있으면 "byUse", 없으면 null */
export function importLevel(d: ItemDetail): "must" | "byUse" | null {
  return mustRows(d).length ? "must" : byUseRows(d).length ? "byUse" : null;
}

type LawLine = { text: string; url: string; more?: string[] };

/**
 * 품목 상세 줄(overseas-screen.ts loadOverseasLawLines)을 나눈다(71단계 보완). 줄 글자 앞부분으로만 가른다(새 값 없음).
 * - 띠 "지금 알아둘 것": 국내 지정 고시 중 시행일이 오늘 뒤인 줄("… 2026-12-19 시행"), 미국 무역위원회 진행 중 사건("미국: … 진행 중").
 * - 해외 칸: 그 밖의 해외 줄(캐나다 법령·EU 수입 조치·인도 관보·끝난 미국 사건 등).
 * - 시행일이 지난 국내 지정 고시 줄은 어느 쪽에도 넣지 않는다(지정 사실은 위험·유해성 카드 "유해화학물질 지정"에 있음).
 */
export function splitLawLines(lines: readonly LawLine[], today: string): { band: LawLine[]; overseas: LawLine[] } {
  const band: LawLine[] = [];
  const overseas: LawLine[] = [];
  for (const l of lines) {
    if (l.text.startsWith("국내 지정 고시")) {
      const eff = l.text.match(/(\d{4}-\d{2}-\d{2}) 시행/)?.[1];
      if (eff && eff > today) band.push(l);
    } else if (l.text.startsWith("미국:") && /진행 중/.test(l.text)) band.push(l);
    else overseas.push(l);
  }
  return { band, overseas };
}

/** 식품첨가물 기준 줄을 공전 이름별로 나눈다("수산화나트륨액 > 함량" → 이름 "수산화나트륨액", 줄 "함량") */
export function foodGroups(names: string, rows: [string, string][]): { name: string; rows: [string, string][] }[] {
  const list = names.split("·").filter(Boolean);
  const extra = list.slice(1);
  const groups = list.map((name) => ({ name, rows: [] as [string, string][] }));
  if (groups.length === 0) return [{ name: "", rows }];
  for (const [k, v] of rows) {
    const e = extra.find((n) => k.startsWith(`${n} > `));
    const g = e ? groups.find((x) => x.name === e)! : groups[0];
    g.rows.push([e ? k.slice(e.length + 3) : k, v]);
  }
  return groups.filter((g) => g.rows.length > 0);
}
