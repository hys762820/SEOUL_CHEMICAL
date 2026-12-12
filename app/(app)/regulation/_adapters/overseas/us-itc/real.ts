// 실제 구현: 미국 무역위원회 조사 데이터(IDS) 파일 하나(https://ids.usitc.gov/investigations.json, 미국 공공 영역).
// 2026-12-06 확인(45단계): HEAD 에 Last-Modified 가 오고 ETag 는 없다. 파일은 약 37MB·4,456건, 받는 데 35초.
// 본문 모양 { data: [조사…], date: "2026-12-04T23:00:02.966Z", count: 4456 }.
// - 담당자(Staff, Case Manager)·참가자(Participants)·증인(Hearing Witnesses)·문서 목록 칸은 JSON 을 읽을 때 바로 버린다(저장·화면에 쓰지 않음).
// - 수입 피해 조사(Investigation Type "Import Injury": 반덤핑·상계관세·세이프가드)만 돌려준다. 337 특허 사건(Unfair Imports) 등은 뺀다.
// - 날짜는 두 모양: "MM-DD-YYYY" 글자, { date: "YYYY-MM-DDT12:00:00.000Z", isNa } → YYYY-MM-DD.
// - 상무부 명령(Commerce Orders)의 계속·취소 날짜는 조사 줄마다 다르게 채워져 있어 "부과 중" 판단에 쓰지 않는다(요약 글자만, 참고).

import { SiteStopError, type PoliteClient } from "../common";
import type { ItcCase, ItcFile, OverseasSiteAdapter } from "./types";

export const ITC_FILE_URL = "https://ids.usitc.gov/investigations.json";

/** IDS 조사 화면(2026-12-06 화면 코드의 길 "case/:caseId/investigation/:investigationId") */
export function itcCaseUrl(caseId: number, investigationId: number): string {
  return `https://ids.usitc.gov/case/${caseId}/investigation/${investigationId}`;
}

/** 읽자마자 버리는 칸(사람 이름·연락처가 든 칸, 쓰지 않는 큰 칸) */
const DROP_KEYS = new Set(["Staff", "Case Manager", "Participants", "Hearing Witnesses", "Investigation Documents", "Mini Schedule"]);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const name = (v: unknown): string => String(obj(v).Name ?? obj(v).name ?? "").trim();

/** "MM-DD-YYYY" 또는 { date: ISO } → YYYY-MM-DD, 아니면 null */
export function itcDate(v: unknown): string | null {
  if (typeof v === "string") {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(v.trim());
    return m ? `${m[3]}-${m[1]}-${m[2]}` : null;
  }
  const d = obj(v);
  if (d.isNa === true) return null;
  return typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(d.date) ? d.date.slice(0, 10) : null;
}

function ordersSummary(v: unknown): string {
  if (!Array.isArray(v)) return "";
  return v
    .map((o) => {
      const r = obj(o);
      const country = name(obj(obj(r["Sub-Investigation"]).Country));
      const issued = itcDate(r["Order Issuance/Suspension Agreement Date"]);
      const revoked = itcDate(r["Revoke/Termination Date"]);
      return [String(r["Commerce Order/Case Number"] ?? "").trim(), country, issued ? `발령 ${issued}` : "", revoked ? `취소 ${revoked}` : ""].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .join("; ")
    .slice(0, 500);
}

/** 파일 본문 → 수입 피해 조사만(사람 칸은 JSON.parse 단계에서 버림) */
export function parseItcFile(text: string): ItcFile {
  const body = obj(JSON.parse(text, (k, v) => (DROP_KEYS.has(k) ? undefined : v)));
  const data = Array.isArray(body.data) ? body.data : null;
  if (!data) throw new Error("조사 파일 모양이 다릅니다(data 없음)");
  const cases: ItcCase[] = [];
  for (const raw of data) {
    const r = obj(raw);
    if (name(r["Investigation Type"]) !== "Import Injury") continue;
    const investigationId = Number(r["Investigation ID"]);
    const caseId = Number(r["Case ID"]);
    const title = String(r["Full Title"] ?? "").replace(/\s+/g, " ").trim();
    if (!Number.isFinite(investigationId) || !Number.isFinite(caseId) || !title) continue;
    cases.push({
      investigationId,
      caseId,
      invNo: String(r.official_investigation_number || r["Investigation Number"] || "").trim(),
      title,
      countries: (Array.isArray(r.Countries) ? r.Countries : []).map(name).filter(Boolean),
      phase: name(r["Investigation Phase"]),
      status: name(r["Investigation Status"]),
      startOn: itcDate(r["Start Date"]),
      voteOn: itcDate(r["Vote Date"]),
      determinationOn: itcDate(r["Determination Date"]) ?? itcDate(r["Final Determination Date"]),
      ordersSummary: ordersSummary(r["Commerce Orders"]),
      productGroup: name(r["Product Group Code"]), // 품목군(CH = Chemicals and pharmaceuticals, 58단계 화학 전반)
    });
  }
  return { fileDate: String(body.date ?? ""), total: data.length, cases };
}

function stopIfBlocked(res: Response): void {
  if (res.status === 403 || res.status === 429 || res.status === 503) throw new SiteStopError(`HTTP ${res.status}: 이 사이트는 오늘 멈춤`);
}

export function createUsItcReal(): OverseasSiteAdapter {
  return {
    source: "us-itc",
    mode: "real",
    async casesLastModified(client: PoliteClient) {
      const res = await client.fetch(ITC_FILE_URL, { method: "HEAD" }, [403, 429, 503]);
      stopIfBlocked(res);
      const lm = res.headers.get("last-modified");
      const t = lm ? Date.parse(lm) : NaN;
      return Number.isFinite(t) ? new Date(t).toISOString() : "";
    },
    async fetchCases(client: PoliteClient) {
      const res = await client.fetch(ITC_FILE_URL, { headers: { Accept: "application/json" } }, [403, 429, 503]);
      stopIfBlocked(res);
      return parseItcFile(await res.text());
    },
  };
}
