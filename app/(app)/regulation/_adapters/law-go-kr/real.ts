// 실제 구현: 국가법령정보 OPEN API (open.law.go.kr OPEN API 활용가이드 기준, 2026-11-30 확인)
//   요청 주소: https://www.law.go.kr/DRF/lawSearch.do
//   현행법령(공포일) 목록  target=law     OC, type=JSON, query, display(최대 100), page, sort
//                         ← 현행 판만 온다. 공포됐지만 시행 전인 판(시행예정)은 없다 → 매일 비교에는 쓰지 않는다
//   현행법령(시행일) 목록  target=eflaw   … nw (1 연혁, 2 시행예정, 3 현행, 여러 개는 쉼표)
//                         ← 매일 비교 nw=2,3(시행예정+현행), 지난 판 nw=1,2,3
//   행정규칙 목록          target=admrul  … nw (1 현행, 2 연혁). 시행예정 구분은 없고, 시행 전인 판도 nw=1 목록에 온다
//   날짜 범위: 법령 ancYd(공포일자 범위), 행정규칙 prmlYd(발령일자 기간검색), 형식 20250101~20261130
//   응답의 totalCnt가 100을 넘으면 page를 늘려 끝까지 받는다.
// 응답(JSON):
//   법령    {"LawSearch": {"law": [ {법령ID, 법령명한글, 법령구분명, 법령일련번호, 공포일자, 공포번호, 제개정구분명, 시행일자, 소관부처명, 현행연혁코드, …} ]}}
//   행정규칙 {"AdmRulSearch": {"resultCode":"00", "admrul": {…} 또는 [ … ]}}  ← 결과가 하나면 배열이 아니라 객체로 온다
//           {행정규칙ID, 행정규칙명, 행정규칙종류, 행정규칙일련번호, 발령일자, 발령번호, 제개정구분명, 시행일자, 소관부처명, 현행연혁구분, …}
//   OC가 잘못되면 HTTP 200으로 {"result":"사용자 정보 검증에 실패하였습니다.","msg":"…"} 가 온다 → 그 문구로 오류를 낸다.
// OC 값은 요청 주소에만 넣고, 로그·오류·저장에는 가린 주소만 쓴다(공통 도구 callDataGoKr). 일시 오류는 공통 도구가 다시 시도한다.
// 응답의 상세 링크(법령상세링크)에는 OC가 들어 있어서 쓰지 않는다.
//
// 법령 본문 조회(lsNwInfoGuide, 2026-12-01 확인): https://www.law.go.kr/DRF/lawService.do?target=law&MST=<법령일련번호>&type=JSON
//   응답 {"법령": {"기본정보", "조문", "부칙", "제개정이유": {"제개정이유내용": [[줄, 줄, …]]}, "개정문": {"개정문내용": [[…]]}, …}}
//   시행 예정 판(일련번호)도 열린다. target=eflaw 본문은 이 OC로 "공동활용 미신청" 안내가 와서 쓰지 않는다.
// 행정규칙 본문 조회(admrulInfoGuide): https://www.law.go.kr/DRF/lawService.do?target=admrul&ID=<행정규칙일련번호>&type=JSON
//   응답 {"AdmRulService": {"행정규칙기본정보": {…}, "별표": {"별표단위": [ {별표번호, 별표가지번호, 별표구분, 별표제목,
//   별표서식파일링크, 별표서식PDF파일링크, …} ]}, "첨부파일": {"첨부파일명": "a.xlsx,b.hwpx", "첨부파일링크": "http://law.go.kr/flDownload.do?flSeq=…,…"}}}
//   파일 링크에는 OC가 없다(2026-11-30 확인). 그래도 링크에 OC가 붙어 오면 지우고 쓴다.

import { callDataGoKr } from "../data-go-kr/common";
import type { AdmrulDetail, BodyText, DownloadedFile, HistoryRange, LawAdapter, LawKind, LawVersion } from "./types";

const ENDPOINT = "https://www.law.go.kr/DRF/lawSearch.do";
const SERVICE_ENDPOINT = "https://www.law.go.kr/DRF/lawService.do";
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
      // 법령: target=law(현행법령 공포일 목록)에는 공포됐지만 아직 시행 전인 판이 없다(2026-12-01 확인).
      //       그래서 현행법령(시행일) 목록 nw=2,3(시행예정 + 현행)을 받는다. 100줄이 넘으면 다음 페이지까지(최대 5).
      // 행정규칙: 현행(nw=1, 기본) 목록에 시행 예정 판도 함께 온다(현행연혁구분은 "연혁"으로 옴, 2026-12-01 확인).
      const rows =
        kind === "law"
          ? await searchAll({ target: "eflaw", query, nw: "2,3", sort: "ddes" }, `eflaw 시행예정+현행 ${query}`, 5)
          : await search({ target: "admrul", query }, `admrul ${query}`);
      return rows.map((r) => toVersion(kind, r));
    },
    async searchHistory(kind: LawKind, query: string, range?: HistoryRange): Promise<LawVersion[]> {
      // 날짜 범위: 법령 ancYd(공포일자 범위), 행정규칙 prmlYd(발령일자 기간) — 형식 20250101~20261130
      const span =
        range?.from || range?.to
          ? `${(range.from ?? "1900-01-01").replaceAll("-", "")}~${(range.to ?? "2999-12-31").replaceAll("-", "")}`
          : null;
      const maxPages = range?.maxPages ?? 10;
      // 공포번호(53단계, 법령만): 타법개정 판을 만든 다른 법령을 찾을 때. ancNo
      const no: Record<string, string> = kind === "law" && range?.promulgationNo ? { ancNo: range.promulgationNo } : {};
      const rows =
        kind === "law"
          ? await searchAll(
              { target: "eflaw", ...(query ? { query } : {}), nw: "1,2,3", sort: "ddes", ...(span ? { ancYd: span } : {}), ...no },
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
    async getRevisionReason(kind: LawKind, versionKey: string): Promise<string[]> {
      if (!/^\d+$/.test(versionKey)) throw new Error(`일련번호 형식이 아닙니다: ${versionKey}`);
      const res = await callDataGoKr({
        endpoint: SERVICE_ENDPOINT,
        keyParam: "OC",
        key: oc,
        params: kind === "law" ? { target: "law", MST: versionKey, type: "JSON" } : { target: "admrul", ID: versionKey, type: "JSON" },
        label: `${kind} 제개정이유 ${versionKey}`,
        apiName: API_NAME,
      });
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(res.body);
      } catch {
        throw new Error(`${API_NAME} 본문 응답이 JSON이 아닙니다 (${res.maskedUrl})`);
      }
      const top = (kind === "law" ? json["법령"] : json.AdmRulService) as Row | undefined;
      if (!top) throw new Error(`${API_NAME} 본문 응답 형식을 알 수 없습니다 (${res.maskedUrl})`);
      const box = top["제개정이유"] as Row | undefined;
      // 제개정이유내용은 [[줄, 줄, …]] (겹 배열) 또는 글자 하나로 온다.
      const flat = (x: unknown): string[] => (Array.isArray(x) ? x.flatMap(flat) : x == null ? [] : String(x).split("\n"));
      return flat(box?.["제개정이유내용"])
        .map((l) => l.trimEnd())
        .filter((l) => l.trim() !== "");
    },
    async getBaseEffective(versionKey: string): Promise<string | null> {
      if (!/^\d+$/.test(versionKey)) throw new Error(`일련번호 형식이 아닙니다: ${versionKey}`);
      const res = await callDataGoKr({
        endpoint: SERVICE_ENDPOINT,
        keyParam: "OC",
        key: oc,
        params: { target: "law", MST: versionKey, type: "JSON" },
        label: `law 기본정보 ${versionKey}`,
        apiName: API_NAME,
      });
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(res.body);
      } catch {
        throw new Error(`${API_NAME} 본문 응답이 JSON이 아닙니다 (${res.maskedUrl})`);
      }
      const top = json["법령"] as Row | undefined;
      if (!top) throw new Error(`${API_NAME} 본문 응답 형식을 알 수 없습니다 (${res.maskedUrl})`);
      return ymd((top["기본정보"] as Row | undefined)?.["시행일자"]);
    },
    async getBodyText(kind: LawKind, versionKey: string): Promise<BodyText> {
      if (!/^\d+$/.test(versionKey)) throw new Error(`일련번호 형식이 아닙니다: ${versionKey}`);
      const res = await callDataGoKr({
        endpoint: SERVICE_ENDPOINT,
        keyParam: "OC",
        key: oc,
        params: kind === "law" ? { target: "law", MST: versionKey, type: "JSON" } : { target: "admrul", ID: versionKey, type: "JSON" },
        label: `${kind} 본문 글자 ${versionKey}`,
        apiName: API_NAME,
      });
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(res.body);
      } catch {
        throw new Error(`${API_NAME} 본문 응답이 JSON이 아닙니다 (${res.maskedUrl})`);
      }
      const top = (kind === "law" ? json["법령"] : json.AdmRulService) as Row | undefined;
      if (!top) throw new Error(`${API_NAME} 본문 응답 형식을 알 수 없습니다 (${res.maskedUrl})`);
      // 조문은 조문단위 → 항 → 호 → 목으로 겹쳐 오고, 별표내용·부칙내용은 [[줄, …]] 겹 배열로 온다. 값 글자만 순서대로 모은다.
      const flat = (x: unknown): string[] =>
        Array.isArray(x) ? x.flatMap(flat) : x && typeof x === "object" ? Object.values(x).flatMap(flat) : x == null ? [] : [String(x)];
      if (kind === "law") {
        const byl = asList((top["별표"] as Row | undefined)?.["별표단위"] as unknown);
        return {
          articles: flat(top["조문"]).join("\n"),
          addenda: flat(top["부칙"]).join("\n"),
          tables: byl.map((b) => flat(b["별표내용"]).join("\n")).join("\n"),
        };
      }
      return { articles: flat(top["조문내용"]).join("\n"), addenda: flat(top["부칙"]).join("\n"), tables: "" };
    },
    async getAdmrulDetail(serialNo: string): Promise<AdmrulDetail> {
      if (!/^\d+$/.test(serialNo)) throw new Error(`행정규칙 일련번호 형식이 아닙니다: ${serialNo}`);
      const res = await callDataGoKr({
        endpoint: SERVICE_ENDPOINT,
        keyParam: "OC",
        key: oc,
        params: { target: "admrul", ID: serialNo, type: "JSON" },
        label: `admrul 본문 ${serialNo}`,
        apiName: API_NAME,
      });
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(res.body);
      } catch {
        throw new Error(`${API_NAME} 본문 응답이 JSON이 아닙니다 (${res.maskedUrl}): ${res.body.slice(0, 200)}`);
      }
      if (typeof json.result === "string" && !json.AdmRulService) {
        throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): ${json.result} ${typeof json.msg === "string" ? json.msg : ""}`.trim());
      }
      const top = json.AdmRulService as Row | undefined;
      if (!top) throw new Error(`${API_NAME} 본문 응답 형식을 알 수 없습니다 (${res.maskedUrl})`);
      const info = (top["행정규칙기본정보"] ?? {}) as Row;
      const bylBox = top["별표"] as Row | undefined;
      const bylList = asList((bylBox?.["별표단위"] ?? bylBox) as unknown);
      const attBox = asList(top["첨부파일"] as unknown);
      const attachments: AdmrulDetail["attachments"] = [];
      for (const a of attBox) {
        // 첨부파일명·첨부파일링크는 쉼표로 이어져 온다(같은 순서).
        const names = s(a["첨부파일명"]).split(",");
        const links = s(a["첨부파일링크"]).split(",");
        names.forEach((n, i) => {
          if (n.trim() && links[i]) attachments.push({ name: n.trim(), url: publicUrl(links[i]) });
        });
      }
      return {
        serialNo,
        name: s(info["행정규칙명"]),
        promulgatedOn: ymd(info["발령일자"]),
        promulgationNo: s(info["발령번호"]),
        byl: bylList.map((b) => ({
          no: s(b["별표번호"]),
          branch: s(b["별표가지번호"]),
          kind: s(b["별표구분"]),
          title: s(b["별표제목"]),
          fileUrl: b["별표서식파일링크"] ? publicUrl(s(b["별표서식파일링크"])) : "",
          pdfUrl: b["별표서식PDF파일링크"] ? publicUrl(s(b["별표서식PDF파일링크"])) : "",
        })),
        attachments,
      };
    },
    async downloadFile(url: string): Promise<DownloadedFile> {
      const u = new URL(publicUrl(url));
      if (u.hostname !== "www.law.go.kr" || !/\/flDownload\.do$/.test(u.pathname)) {
        throw new Error(`국가법령정보 본문 조회가 준 파일 링크가 아닙니다: ${u.hostname}${u.pathname}`);
      }
      let res: Response;
      try {
        res = await fetch(u, { signal: AbortSignal.timeout(60_000) });
      } catch (e) {
        throw new Error(`파일 받기 실패 (${u.pathname}${u.search}): ${e instanceof Error ? e.message : e}`);
      }
      if (!res.ok) throw new Error(`파일 받기 실패 HTTP ${res.status} (${u.pathname}${u.search})`);
      const cd = res.headers.get("content-disposition") ?? "";
      const raw = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1] ?? "";
      let fileName = raw;
      try {
        fileName = decodeURIComponent(raw.replace(/\+/g, " "));
      } catch {
        // 이름 풀기 실패: 그대로 쓴다
      }
      return { bytes: new Uint8Array(await res.arrayBuffer()), fileName, contentType: res.headers.get("content-type") ?? "" };
    },
  };
}

function asList(x: unknown): Row[] {
  return x == null ? [] : Array.isArray(x) ? (x as Row[]) : [x as Row];
}

/** 응답의 파일 링크를 https://www.law.go.kr 공개 주소로 맞추고, 혹시 붙은 OC는 지운다. */
function publicUrl(link: string): string {
  const u = new URL(link.trim(), "https://www.law.go.kr");
  u.protocol = "https:";
  if (u.hostname === "law.go.kr") u.hostname = "www.law.go.kr";
  u.searchParams.delete("OC");
  return u.toString();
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
