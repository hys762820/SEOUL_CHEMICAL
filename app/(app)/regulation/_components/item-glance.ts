// "현재 적용 규제" 탭 품목 상세의 한눈에 칸·목록 점 계산(2026-12-08, 71단계). 화면만 쓰는 순수 함수(DB·요청 없음).
// 값은 모두 이미 읽은 ItemDetail(세관장확인 customs, 화학물질 줄 chem)에서 꺼낸다. 새 값을 만들지 않는다.
// - 출처: 화학물질 정보(한국환경공단, chem source A) · MSDS(B) · 위험물(소방청, C) · 유독물 GHS(D) · 해상 위험물(E) · 식품첨가물공전(F).

import { CHEM_SOURCE_LIST, type ChemSource } from "../_lib/chem-baseline";
import { SOURCE_INFO } from "../_lib/change-words";
import type { FailureKey } from "../_lib/failure-streak";
import { byUseStatus, designationStatus, designationsOf, fireStatus, ghsStatus, importStatus, riskOverall, seaStatus, type Judged } from "../_lib/reg-status";
import type { ItemDetail } from "../_lib/screen-data";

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

/**
 * 유해화학물질 지정 종류(화학물질 정보 A 의 "해당" 줄). 인체등유해성물질은 함량 글자("인체급성유해성 : 5%, 생태유해성 : 2.5%")의
 * 유해성 이름에 "물질"을 붙여 쓴다(인체급성유해성물질·생태유해성물질). 그 글자가 없으면 항목 이름 그대로.
 */
export function hazKinds(d: ItemDetail): string[] {
  const out: string[] = [];
  for (const g of designationsOf(d.chem)) {
    if (g.category === "인체등유해성물질") {
      const kinds = [...(g.content ?? "").matchAll(/([가-힣]+유해성)\s*:/g)].map((m) => `${m[1]}물질`);
      out.push(...(kinds.length ? kinds : [g.category]));
    } else out.push(g.category);
  }
  return [...new Set(out)];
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

/** 품목 하나의 규제 상태(reg-status.ts 6가지). failures = 지금 이어지는 조회 실패(failure-streak.ts failureStreaks) */
export function itemStatuses(d: ItemDetail, today: string, failures: readonly FailureKey[] = []) {
  const failed = failedSourcesOf(d, failures);
  const codes = d.slots.filter((s) => s.enabled).map((s) => s.code);
  const customsFailed = failures.some((f) => f.label === SOURCE_INFO.customs.label && (f.key === "" || codes.includes(f.key)));
  const collected = codes.length > 0 && customsCollected(d);
  /** 예전 값이면 마지막으로 정상 확인한 시각을 붙인다 */
  const at = <T extends Judged>(j: T, s: ChemSource | "customs"): T => (j.stale ? { ...j, checkedAt: d.seenBySource[s] ?? null } : j);
  return {
    must: at(importStatus(d.customs, customsFailed, collected), "customs"),
    byUse: at(byUseStatus(d.customs, customsFailed, collected), "customs"),
    designation: at(designationStatus(d.chem, today, failed), "A"),
    ghs: at(ghsStatus(d.chem, failed), "D"),
    sea: at(seaStatus(d.chem, failed), "E"),
    fire: at(fireStatus(d.chem, failed), "C"),
  };
}

/**
 * 지금 HS 코드로 세관장확인을 조회한 적이 있는지. 요건이 없는 코드는 표에 줄이 없어 줄 수로는 모른다:
 * 화학물질 줄이 하나도 없으면(새 품목) 아직, HS 코드를 바꾼 시각이 이 품목의 마지막 정상 확인보다 뒤면 아직.
 */
export function customsCollected(d: Pick<ItemDetail, "chem" | "log" | "lastSeenAt">): boolean {
  if (d.chem.length === 0 || !d.lastSeenAt) return false;
  const changed = d.log.filter((l) => /^코드 (변경|켜기)$|^원래대로$/.test(l.action)).map((l) => Date.parse(l.changedAt));
  return changed.every((t) => t <= Date.parse(d.lastSeenAt!));
}

/** 이 품목(CAS)의 조회가 지금 실패하고 있는 화학물질 출처. 열쇠가 빈 실패는 출처 전체 */
function failedSourcesOf(d: ItemDetail, failures: readonly FailureKey[]): Set<ChemSource> {
  const out = new Set<ChemSource>();
  for (const f of failures) {
    if (f.key !== "" && f.key !== d.item.cas) continue;
    const one = CHEM_SOURCE_LIST.find((s) => SOURCE_INFO[s].label === f.label);
    if (one) out.add(one);
    else if (f.label.startsWith("화학물질 출처")) for (const s of CHEM_SOURCE_LIST) out.add(s);
  }
  return out;
}

/** 위험 점: 유해화학물질·해상 운송·소방 위험물. 하나라도 해당하면 해당, 모두 비해당일 때만 비해당 */
export function riskOf(d: ItemDetail, today: string, failures: readonly FailureKey[] = []) {
  const s = itemStatuses(d, today, failures);
  return riskOverall([s.designation, s.sea, s.fire]);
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
