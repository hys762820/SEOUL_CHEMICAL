// 실제 구현: 법제처 국민참여입법센터 정보공개 API("정보공개 활용가이드", 2026-12-04 확인)
//   입법예고(수정일 기준) 목록  https://www.lawmaking.go.kr/rest/ogLmPpMod.xml   diff(0 진행·1 종료), stYdFmt(이 날 이후, 수정일로 거름)
//   입법예고 상세              https://www.lawmaking.go.kr/rest/ogLmPp/{ogLmPpSeq}/{mappingLbicId}/{announceType}.xml
//   행정예고 목록              https://www.lawmaking.go.kr/rest/ptcpAdmPp.xml   closing(N 진행·Y 종료), stYdFmt(이 날 이후, 예고 시작일로 거름)
//   행정예고 상세              https://www.lawmaking.go.kr/rest/ptcpAdmPp/{ogAdmPpSeq}/{mappingAdmRulSeq}/{announceType}.xml
//   날짜 요청 형식 "2026. 1. 1."(주소에서는 "2026.+1.+1."). 응답 날짜도 "2026. 12. 3." 모양(월·일 앞 0 없음).
//   쪽 나눔(가이드에는 없음, 2026-12-04 응답으로 확인): pageIndex, pageSize(최대 500). 응답에 totalCnt·pageIndex·pageSize.
//   목록 줄: 입법 <ApiList13Vo>, 행정 <ApiList05Vo>. 예고명은 CDATA, 진행 중이면 앞에 "[진행]".
//   입법예고 status: 빈 값·"수정"·"취소"(2026년 2,343줄에서 이 셋만). 행정예고에는 status 칸이 없다.
//   상세: 입법 asndDptNm(담당 부서)·lmPpCts(HTML), 행정 admPpCts(HTML, 담당 부서 칸 없음). FileName·FileDownUrl 이 짝으로 여러 번.
//   담당자 telNo·faxNo·email 도 오지만 읽지 않는다.
// 사용 조건: OC = 정보공개 신청 계정 ID 의 @ 앞부분. 신청할 때 등록한 IP 에서만 응답(아니면 403). 400 OC 없음, 401 승인 안 됨.
// OC 값은 요청 주소에만 넣고, 로그·오류에는 가린 주소만 쓴다(공통 도구 callDataGoKr). 일시 오류는 공통 도구가 다시 시도한다.
// 요청은 한 번에 하나씩, 1초 간격.

import { callDataGoKr, decodeXml, errorText } from "../data-go-kr/common";
import type { LawmakingAdapter, LawNotice, NoticeDetail, NoticeKind, NoticeListQuery, NoticeStatus } from "./types";
import { LawmakingAccessError } from "./types";

const BASE = "https://www.lawmaking.go.kr/rest";
const API_NAME = "국민참여입법센터 API";
const PAGE_SIZE = 500;
const GAP_MS = 1000;
const MAX_PAGES = 20;
const IP_TEXT = "등록된 IP 가 아님(신청할 때 등록한 IP 에서만 받을 수 있음)";
const UNAPPROVED_TEXT = "정보공개 신청이 아직 승인되지 않음";

/** "2026. 12. 3." → "2026-12-03". 모양이 다르면 null. */
export function lawmakingDate(v: string | undefined): string | null {
  const m = v?.match(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}

/** "2026-01-01" → "2026. 1. 1." (요청 형식) */
function requestDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}. ${m}. ${d}.`;
}

/** 목록 한 줄(<ApiList13Vo> 안쪽처럼 칸만 나란히 있는 것)의 <tag>…</tag> → 칸 이름 → 글자(CDATA·XML 문자 풀기). 같은 칸이 여러 번이면 첫 값. */
function fields(xml: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const f of xml.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) if (!(f[1] in o)) o[f[1]] = decodeXml(f[2]).trim();
  return o;
}

function rows(xml: string, tag: string): Record<string, string>[] {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => fields(m[1]));
}

function status(v: string | undefined): NoticeStatus {
  return v === "수정" || v === "취소" ? v : "";
}

/**
 * 예고 내용 HTML → 원문 글자. 문단·줄바꿈은 살리고 태그만 뺀다(요약하지 않는다).
 * 이 API 의 예고 내용에는 p·span·a 태그와 &nbsp; &quot; &middot; 같은 문자만 나왔다(2026-12-04).
 */
export function noticeHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
    .replace(/\r/g, "")
    .replace(/[ \t　]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toNotice(kind: NoticeKind, r: Record<string, string>, open: boolean): LawNotice {
  const lm = kind === "입법";
  return {
    kind,
    seq: (lm ? r.ogLmPpSeq : r.ogAdmPpSeq) ?? "",
    mappingId: (lm ? r.mappingLbicId : r.mappingAdmRulSeq) ?? "",
    announceType: r.announceType ?? "",
    title: ((lm ? r.lsNm : r.admRulNm) ?? "").replace(/^\s*\[(?:진행|종료|마감|진행중|진행 중)\]\s*/, "").trim(),
    lawClass: r.lsClsNm ?? "",
    ministry: r.asndOfiNm ?? "",
    noticeNo: r.pntcNo ?? "",
    noticedOn: lawmakingDate(r.pntcDt),
    startsOn: lawmakingDate(r.stYd),
    endsOn: lawmakingDate(r.edYd),
    modifiedOn: lm ? lawmakingDate(r.modDt) : null,
    status: lm ? status(r.status) : "",
    open,
  };
}

export function createRealLawmakingAdapter(oc: string): LawmakingAdapter {
  let calls = 0;
  let last = 0;

  async function get(path: string, params: Record<string, string>, label: string): Promise<string> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    calls++;
    try {
      const res = await callDataGoKr({ endpoint: `${BASE}/${path}`, keyParam: "OC", key: oc, params, label, apiName: API_NAME });
      // 승인 안 된 계정 등은 HTTP 200 에 본문 <retMsg>401</retMsg> 로 온다(2026-12-04 확인). 본문 코드도 같은 쉬운 말로 바꾼다.
      const ret = res.body.match(/<retMsg>\s*(\d+)\s*<\/retMsg>/)?.[1];
      if (ret === "403") throw new LawmakingAccessError("ip", IP_TEXT);
      if (ret === "401" || ret === "400") throw new LawmakingAccessError("unapproved", UNAPPROVED_TEXT);
      return res.body;
    } catch (e) {
      if (e instanceof LawmakingAccessError) throw e;
      const msg = errorText(e);
      if (/HTTP 403\b/.test(msg)) throw new LawmakingAccessError("ip", IP_TEXT);
      if (/HTTP 40[01]\b/.test(msg)) throw new LawmakingAccessError("unapproved", UNAPPROVED_TEXT);
      throw e;
    } finally {
      last = Date.now();
    }
  }

  async function list(kind: NoticeKind, q: NoticeListQuery): Promise<LawNotice[]> {
    const lm = kind === "입법";
    const params: Record<string, string> = lm ? { diff: q.open ? "0" : "1" } : { closing: q.open ? "N" : "Y" };
    if (q.since) params.stYdFmt = requestDate(q.since);
    const out: LawNotice[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const label = `${kind}예고 ${q.open ? "진행" : "종료"}${q.since ? ` ${q.since}~` : ""} p${page}`;
      const xml = await get(lm ? "ogLmPpMod.xml" : "ptcpAdmPp.xml", { ...params, pageIndex: String(page), pageSize: String(PAGE_SIZE) }, label);
      const ret = xml.match(/<retMsg>([^<]*)<\/retMsg>/)?.[1];
      if (ret && ret !== "200") throw new Error(`${API_NAME} 오류 (${label}): ${ret}`);
      const got = rows(xml, lm ? "ApiList13Vo" : "ApiList05Vo").map((r) => toNotice(kind, r, q.open));
      out.push(...got);
      const total = Number(xml.match(/<totalCnt>(\d+)<\/totalCnt>/)?.[1] ?? out.length);
      if (got.length === 0 || out.length >= total) break;
    }
    return out;
  }

  return {
    source: "real",
    calls: () => calls,
    listLegislative: (q) => list("입법", q),
    listAdministrative: (q) => list("행정", q),
    async getDetail(n): Promise<NoticeDetail> {
      const lm = n.kind === "입법";
      const path = `${lm ? "ogLmPp" : "ptcpAdmPp"}/${encodeURIComponent(n.seq)}/${encodeURIComponent(n.mappingId || "0")}/${encodeURIComponent(n.announceType)}.xml`;
      const xml = await get(path, {}, `${n.kind}예고 상세 ${n.seq}`);
      // 상세는 <result> 하나로 감싸여 와서 fields() 로는 안쪽 칸이 안 읽힌다. 쓰는 칸만 이름으로 읽는다.
      const f: Record<string, string> = {};
      for (const name of ["asndDptNm", "lmPpCts", "admPpCts"]) {
        const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
        if (m) f[name] = decodeXml(m[1]).trim();
      }
      const names = [...xml.matchAll(/<FileName>([\s\S]*?)<\/FileName>/g)].map((m) => decodeXml(m[1]).trim());
      const urls = [...xml.matchAll(/<FileDownUrl>([\s\S]*?)<\/FileDownUrl>/g)].map((m) => decodeXml(m[1]).trim());
      return {
        department: (lm ? f.asndDptNm : "") || null,
        contentText: noticeHtmlToText(f[lm ? "lmPpCts" : "admPpCts"] ?? ""),
        files: names.map((name, i) => ({ name, url: urls[i] ?? "" })).filter((x) => x.name && x.url),
      };
    },
  };
}
