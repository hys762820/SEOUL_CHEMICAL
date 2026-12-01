// 실제 구현: 국가법령정보 OPEN API (open.law.go.kr OPEN API 활용가이드 기준, 2026-11-30 확인)
//   요청 주소: https://www.law.go.kr/DRF/lawSearch.do
//   현행법령(공포일) 목록  target=law     OC, type=JSON, query, display(최대 100), page, sort
//   현행법령(시행일) 목록  target=eflaw   … nw (1 연혁, 2 시행예정, 3 현행, 여러 개는 쉼표)  ← 지난 판
//   행정규칙 목록          target=admrul  … nw (1 현행, 2 연혁)
//   날짜 범위: 법령 ancYd(공포일자 범위), 행정규칙 prmlYd(발령일자 기간검색), 형식 20250101~20261130
//   응답의 totalCnt가 100을 넘으면 page를 늘려 끝까지 받는다.
// 응답(JSON):
//   법령    {"LawSearch": {"law": [ {법령ID, 법령명한글, 법령구분명, 법령일련번호, 공포일자, 공포번호, 제개정구분명, 시행일자, 소관부처명, 현행연혁코드, …} ]}}
//   행정규칙 {"AdmRulSearch": {"resultCode":"00", "admrul": {…} 또는 [ … ]}}  ← 결과가 하나면 배열이 아니라 객체로 온다
//           {행정규칙ID, 행정규칙명, 행정규칙종류, 행정규칙일련번호, 발령일자, 발령번호, 제개정구분명, 시행일자, 소관부처명, 현행연혁구분, …}
//   OC가 잘못되면 HTTP 200으로 {"result":"사용자 정보 검증에 실패하였습니다.","msg":"…"} 가 온다 → 그 문구로 오류를 낸다.
// OC 값은 요청 주소에만 넣고, 로그·오류·저장에는 가린 주소만 쓴다(공통 도구 callDataGoKr). 일시 오류는 공통 도구가 다시 시도한다.
// 응답의 상세 링크(법령상세링크)에는 OC가 들어 있어서 쓰지 않는다.

import { callDataGoKr } from "../data-go-kr/common";
import type { HistoryRange, LawAdapter, LawKind, LawVersion } from "./types";

const ENDPOINT = "https://www.law.go.kr/DRF/lawSearch.do";
const API_NAME = "국가법령정보 API";
const PAGE_SIZE = "100";

type Row = Record<string, unknown>;

export function createRealLawAdapter(oc: string): LawAdapter {
  /** 여러 페이지를 totalCnt만큼(최대 maxPages) 받는다. */
  async function searchAll(params: Record<string, string>, label: string, maxPages: number): Promise<Row[]> {
    const out: Row[] = [];
    for (let page = 1; page <= maxPages; page++) {
      if (page > 1) await new Promise((r) => setTimeout(r, 300));
      const { rows, total } = await searchPage({ ...params, page: String(page) }, `${label} p${page}`);
      out.push(...rows);
      if (rows.length === 0 || out.length >= total) break;
    }
    return out;
  }

  async function search(params: Record<string, string>, label: string): Promise<Row[]> {
    return (await searchPage(params, label)).rows;
  }

  async function searchPage(params: Record<string, string>, label: string): Promise<{ rows: Row[]; total: number }> {
    const res = await callDataGoKr({
      endpoint: ENDPOINT,
      keyParam: "OC",
      key: oc,
      params: { type: "JSON", display: PAGE_SIZE, ...params },
      label,
      apiName: API_NAME,
    });
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(res.body);
    } catch {
      throw new Error(`${API_NAME} 응답이 JSON이 아닙니다 (${res.maskedUrl}): ${res.body.slice(0, 200)}`);
    }
    // OC 오류 등: {"result": "...", "msg": "..."}
    if (typeof json.result === "string" && !json.LawSearch && !json.AdmRulSearch) {
      throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): ${json.result} ${typeof json.msg === "string" ? json.msg : ""}`.trim());
    }
    const box = (json.LawSearch ?? json.AdmRulSearch) as Row | undefined;
    if (!box) throw new Error(`${API_NAME} 응답 형식을 알 수 없습니다 (${res.maskedUrl}): ${res.body.slice(0, 200)}`);
    const code = box.resultCode == null ? "00" : String(box.resultCode);
    if (code !== "00") {
      throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code} ${String(box.resultMsg ?? "")}`);
    }
    const list = box.law ?? box.admrul;
    const rows = list == null ? [] : Array.isArray(list) ? (list as Row[]) : [list as Row];
    return { rows, total: Number(box.totalCnt ?? rows.length) || rows.length };
  }

  return {
    source: "real",
    async searchCurrent(kind: LawKind, query: string): Promise<LawVersion[]> {
      const rows = await search({ target: kind, query }, `${kind} ${query}`);
      return rows.map((r) => toVersion(kind, r));
    },
    async searchHistory(kind: LawKind, query: string, range?: HistoryRange): Promise<LawVersion[]> {
      // 날짜 범위: 법령 ancYd(공포일자 범위), 행정규칙 prmlYd(발령일자 기간) — 형식 20250101~20261130
      const span =
        range?.from || range?.to
          ? `${(range.from ?? "1900-01-01").replaceAll("-", "")}~${(range.to ?? "2999-12-31").replaceAll("-", "")}`
          : null;
      const maxPages = range?.maxPages ?? 10;
      const rows =
        kind === "law"
          ? await searchAll(
              { target: "eflaw", query, nw: "1,2,3", sort: "ddes", ...(span ? { ancYd: span } : {}) },
              `eflaw ${query}`,
              maxPages,
            )
          : [
              ...(await searchAll({ target: "admrul", query, nw: "1", ...(span ? { prmlYd: span } : {}) }, `admrul 현행 ${query}`, maxPages)),
              ...(await searchAll(
                { target: "admrul", query, nw: "2", sort: "ddes", ...(span ? { prmlYd: span } : {}) },
                `admrul 연혁 ${query}`,
                maxPages,
              )),
            ];
      return rows
        .map((r) => toVersion(kind, r))
        .sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? "") || b.versionKey.localeCompare(a.versionKey));
    },
  };
}

function s(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

/** 20260407 → 2026-04-07 */
function ymd(v: unknown): string | null {
  const t = s(v);
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : null;
}

function toVersion(kind: LawKind, r: Row): LawVersion {
  return kind === "law"
    ? {
        kind,
        lawKey: s(r["법령ID"]),
        name: s(r["법령명한글"]),
        lawType: s(r["법령구분명"]),
        versionKey: s(r["법령일련번호"]),
        promulgatedOn: ymd(r["공포일자"]),
        promulgationNo: s(r["공포번호"]),
        revisionType: s(r["제개정구분명"]),
        effectiveOn: ymd(r["시행일자"]),
        ministry: s(r["소관부처명"]),
        status: s(r["현행연혁코드"]),
      }
    : {
        kind,
        lawKey: s(r["행정규칙ID"]),
        name: s(r["행정규칙명"]),
        lawType: s(r["행정규칙종류"]),
        versionKey: s(r["행정규칙일련번호"]),
        promulgatedOn: ymd(r["발령일자"]),
        promulgationNo: s(r["발령번호"]),
        revisionType: s(r["제개정구분명"]),
        effectiveOn: ymd(r["시행일자"]),
        ministry: s(r["소관부처명"]),
        status: s(r["현행연혁구분"]),
      };
}
