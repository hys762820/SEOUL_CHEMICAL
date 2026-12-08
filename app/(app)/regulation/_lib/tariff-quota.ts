// 할당관세(2026-12-07, 50단계): 「관세법 제71조에 따른 할당관세의 적용에 관한 규정」(대통령령) 별표에서 우리 품목이 든 항목을 찾는다.
// 별표는 국가법령정보 법령 본문 조회(getBodyText)의 별표 글자로, 줄 그림 표다(2026-12-07 시행 2026-07-01 판으로 확인):
//   │관세율표  │품명 │규격 등 │세율│한계수량 │   ← 칸: 4자리 호 │ 소호(1~2자리) │ 품명 │ 규격 등 │ 세율 │ 한계수량
//   │3102│10  │요소(수용액의 것인지에 상관없 │ … │0 │ 수입 전량 │   한 항목이 여러 줄로 이어진다(앞 두 칸이 빈 줄은 앞 항목의 이어짐)
// 세율 칸이 찬 항목만 할당 대상이다(위 줄들은 묶음 제목). 우리 품목 HS 6자리와 항목 번호(4~6자리)가 앞자리로 맞으면 걸린 것으로 본다.
// 2026-12-07 판: 항목 381개, 세율 있는 항목 192개, 우리 품목 2개(2. 요소 3102.10 세율 0 수입 전량, 24. DAP 3105.30 비료 제조용 세율 0 수입 전량).

import type { LawAdapter } from "../_adapters/law-go-kr";

export const TARIFF_QUOTA_LAW = "관세법 제71조에 따른 할당관세의 적용에 관한 규정";

export type QuotaEntry = { code: string; name: string; spec: string; rate: string; limit: string };
export type QuotaHit = QuotaEntry & { no: number; nameKo: string };

/** 별표 줄 그림 표 → 항목들(세율이 없는 묶음 제목 줄도 포함) */
export function parseQuotaTable(text: string): QuotaEntry[] {
  const entries: QuotaEntry[] = [];
  let cur: QuotaEntry | null = null;
  for (const line of text.split("\n")) {
    if (!line.startsWith("│")) continue;
    const c = line
      .trim()
      .replace(/^│|│$/g, "")
      .split("│")
      .map((x) => x.replace(/　/g, "").trim());
    if (c.length < 6) continue;
    if (/^\d{4}$/.test(c[0])) {
      cur = { code: c[0] + c[1].replace(/\D/g, ""), name: c[2], spec: c[3], rate: c[4], limit: c[5] };
      entries.push(cur);
    } else if (cur) {
      const join = (a: string, b: string) => (b ? `${a} ${b}`.trim() : a);
      cur.name = join(cur.name, c[2]);
      cur.spec = join(cur.spec, c[3]);
      cur.rate = cur.rate || c[4];
      cur.limit = join(cur.limit, c[5]);
    }
  }
  return entries;
}

/** 세율이 있는 항목 중 우리 품목 HS 6자리와 앞자리가 맞는 것 */
export function quotaItemHits(entries: QuotaEntry[], items: readonly { no: number; nameKo: string; hs6: string }[]): QuotaHit[] {
  const out: QuotaHit[] = [];
  for (const it of items) {
    if (!/^\d{6}$/.test(it.hs6)) continue;
    for (const e of entries) {
      if (!e.rate) continue;
      if (it.hs6.startsWith(e.code) || e.code.startsWith(it.hs6)) out.push({ ...e, no: it.no, nameKo: it.nameKo });
    }
  }
  return out;
}

/** "2. 요소: 세율 0% (비료나 비료제조용…, 한계수량 수입 전량)" */
export function quotaHitText(h: QuotaHit): string {
  const limit = h.limit.replace(/\s+/g, " ").replace(/(수입 전량)( 수입 전량)+/g, "$1");
  const spec = h.spec ? `${h.spec}, ` : "";
  return `${h.no}. ${h.nameKo}: 세율 ${h.rate}% (${spec}한계수량 ${limit || "-"})`;
}

/** 안내 한 줄(메일 "확인할 것"·변경 내역 상세) */
export function quotaNotice(hits: QuotaHit[], label: string): string {
  return hits.length
    ? `할당관세 규정(${label}) 별표의 우리 품목: ${hits.map(quotaHitText).join(" / ")}`
    : `할당관세 규정(${label}) 별표에 우리 품목이 없습니다.`;
}

/** 그 판(일련번호) 본문을 받아 우리 품목 항목. 요청 1번 */
export async function loadQuotaHits(adapter: LawAdapter, versionKey: string, items: readonly { no: number; nameKo: string; hs6: string }[]): Promise<QuotaHit[]> {
  const body = await adapter.getBodyText("law", versionKey);
  return quotaItemHits(parseQuotaTable(body.tables), items);
}

// ---- 매일 확인: 우리 품목이 바뀐 개정만 남기기(2026-12-07, 53단계 담당자 결정) ----
// 할당관세 규정은 해마다 여러 번 개정되지만 대부분 다른 품목이다. 앞 판과 새 판 별표의 우리 품목 대상(관세율표 번호·규격)·세율이
// 같으면 변경 내역·메일에 남기지 않는다(법령 표의 판은 새 판으로 바꾼다). 한계수량은 비교하지 않는다(안내 글에만 보인다).

/** 비교 열쇠: "2. 요소 | 310210 | 규격 | 세율 0" */
export function quotaHitKey(h: QuotaHit): string {
  const n = (s: string) => s.replace(/\s+/g, " ").trim();
  return `${h.no}. ${h.nameKo} | ${h.code} | ${n(h.spec)} | 세율 ${n(h.rate)}`;
}

/** 앞 판 → 새 판 우리 품목 차이. same = 대상·세율이 모두 같음 */
export function quotaDiff(prev: QuotaHit[], next: QuotaHit[]): { same: boolean; added: QuotaHit[]; removed: QuotaHit[] } {
  const pk = new Set(prev.map(quotaHitKey));
  const nk = new Set(next.map(quotaHitKey));
  const added = next.filter((h) => !pk.has(quotaHitKey(h)));
  const removed = prev.filter((h) => !nk.has(quotaHitKey(h)));
  return { same: added.length === 0 && removed.length === 0, added, removed };
}

/** 메일 "확인할 것" 한 줄: 새 판 우리 품목 + 바뀐 것 */
export function quotaChangeNotice(diff: { added: QuotaHit[]; removed: QuotaHit[] }, next: QuotaHit[], label: string): string {
  const parts = [
    diff.added.length ? `새로·바뀜: ${diff.added.map(quotaHitText).join(" / ")}` : "",
    diff.removed.length ? `빠짐·바뀌기 전: ${diff.removed.map(quotaHitText).join(" / ")}` : "",
  ].filter(Boolean);
  return `${quotaNotice(next, label)} — 앞 판과 달라짐(${parts.join(" · ")})`;
}

/** 실패 출처 목록에 보이는 이름(54단계): 실행 기록 오류 줄 "할당관세 규정 별표: …" → failure-streak.ts 가 법령 출처의 열쇠로 읽는다 */
export const QUOTA_TABLE_LABEL = "할당관세 규정 별표";

/**
 * 개정 하나를 어떻게 할지(54단계): 앞 판·새 판 별표 모두 우리 품목 0건 = 별표를 읽지 못한 것으로 본다(형식이 바뀌었을 수 있음) → fail.
 * 같으면 drop(줄·메일 없음, 판만 새로), 다르면 keep(줄 + 메일 안내).
 */
export function quotaRevisionDecision(before: QuotaHit[], after: QuotaHit[]): { action: "drop" | "keep" | "fail"; diff: ReturnType<typeof quotaDiff> } {
  const diff = quotaDiff(before, after);
  if (before.length === 0 && after.length === 0) return { action: "fail", diff };
  return { action: diff.same ? "drop" : "keep", diff };
}
