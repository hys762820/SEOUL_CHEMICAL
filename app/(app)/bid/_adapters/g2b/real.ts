import type { G2bAward, G2bBasis, G2bCatalogItem, G2bClient, G2bContract, G2bLimits, G2bNotice, G2bNoticeItem, G2bOpening, G2bRank, NoticeQuery } from "./types";

/**
 * 조달청 공공데이터 API(공공데이터포털)로 나라장터 자료를 받아 온다.
 * - 한 번에 조회할 수 있는 기간은 7일, 한 쪽에 최대 999건이다.
 * - 응답의 시각은 서울 시각이고 시간대 표시가 없다.
 */

const BASE = "https://apis.data.go.kr/1230000";
const NOTICE = "ad/BidPublicInfoService02";
const AWARD = "as/ScsbidInfoService";
const CONTRACT = "ao/CntrctInfoService";
const PROCESS = "ao/CntrctProcssIntgOpenService";
/** 물품목록정보서비스. 세부품명번호와 세부품명을 찾는다. */
const CATALOG = "ao/ThngListInfoService02";
const PAGE_SIZE = 999;
const MAX_PAGES = 10;
const TIMEOUT_MS = 20_000;
/** 초당 요청 제한에 걸렸을 때 한 번 다시 해 보기 전에 쉬는 시간 */
const RATE_LIMIT_WAIT_MS = 1_500;

/** 초당 요청 제한에 걸렸다는 오류. 한 번은 다시 해 본다. */
class RateLimitError extends Error {}

/**
 * 공공데이터포털(조달청 API의 앞단)이 요청을 거절할 때의 응답을 담당자가 읽을 문구로 바꾼다.
 * 조달청 오류({ header: { resultCode } })와 모양이 다르다: { OpenAPI_ServiceResponse: { cmmMsgHeader: { returnReasonCode } } }.
 * JSON 으로도 XML 로도 온다. 이 모양이 아니면 null 을 돌려준다.
 */
function gatewayError(status: number, body: string, operation: string): Error | null {
  const code = /returnReasonCode(?:"\s*:\s*"|>)(\d+)/.exec(body)?.[1] ?? (status === 429 ? "23" : null);
  if (!code) return null;
  switch (code) {
    case "20":
      return new Error("공공데이터포털이 접근을 거부했습니다. 인증키(DATA_GO_KR_SERVICE_KEY)가 비어 있거나 잘못됐습니다.");
    case "22":
      return new Error("공공데이터포털의 하루 호출 한도를 넘었습니다. 내일 다시 해 주세요.");
    case "23":
      return new RateLimitError("요청이 몰려 공공데이터포털이 잠시 막았습니다(초당 요청 제한). 1분쯤 뒤에 다시 해 주세요.");
    case "30":
      return new Error(`인증키가 이 서비스에 등록돼 있지 않습니다(${operation}). 공공데이터포털에서 이 서비스의 활용 신청이 승인됐는지, 인증키가 맞는지 확인해 주세요.`);
    case "31":
      return new Error("인증키의 활용 기간이 끝났습니다. 공공데이터포털에서 활용 기간을 연장해 주세요.");
    case "32":
      return new Error("공공데이터포털에 등록되지 않은 주소(IP)에서 불렀습니다. 포털의 활용 신청 정보에서 허용 주소를 확인해 주세요.");
    case "12":
      return new Error(`공공데이터포털에 없는 기능입니다(${operation}). 없어졌거나 이름이 바뀐 것일 수 있습니다.`);
    default: {
      const message = /returnAuthMsg(?:"\s*:\s*"|>)([^"<]+)/.exec(body)?.[1] ?? "내용 없음";
      return new Error(`공공데이터포털 오류 ${code}: ${message}`);
    }
  }
}

type Row = Record<string, unknown>;

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

function num(value: unknown): number | null {
  const s = text(value);
  if (s === null) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** "2026-11-24 09:24:50"(서울 시각) -> ISO 문자열 */
function kstToIso(value: unknown): string | null {
  const s = text(value);
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00", sec = "00"] = m;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${sec}+09:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Date -> "YYYYMMDDHHMM"(서울 시각) */
function toKstStamp(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${kst.getUTCFullYear()}${p(kst.getUTCMonth() + 1)}${p(kst.getUTCDate())}${p(kst.getUTCHours())}${p(kst.getUTCMinutes())}`;
}

function toNotice(row: Row): G2bNotice | null {
  const noticeNo = text(row.bidNtceNo);
  const name = text(row.bidNtceNm);
  if (!noticeNo || !name) return null;

  const files: G2bNotice["files"] = [];
  for (let i = 1; i <= 10; i++) {
    const fileName = text(row[`ntceSpecFileNm${i}`]);
    if (fileName) files.push({ name: fileName, url: text(row[`ntceSpecDocUrl${i}`]) });
  }

  // "[1^1235239101^염화칼슘],[1^1110159801^비식용소금]" 처럼 온다.
  const itemList = text(row.purchsObjPrdctList);
  const items = (itemList ?? "")
    .split("],[")
    .map((part) => part.replace(/^\[|\]$/g, "").split("^"))
    .filter((cols) => cols.length >= 3 && cols[1] && cols[2])
    .map((cols) => ({ no: cols[1].trim(), name: cols[2].trim() }));
  const itemCount = Math.max(1, items.length);

  return {
    noticeNo,
    noticeOrd: text(row.bidNtceOrd) ?? "000",
    name,
    kind: text(row.ntceKindNm),
    changeReason: text(row.chgNtceRsn),
    noticeInstName: text(row.ntceInsttNm),
    demandInstName: text(row.dminsttNm),
    bidMethod: text(row.bidMethdNm),
    contractMethod: text(row.cntrctCnclsMthdNm),
    awardMethod: text(row.sucsfbidMthdNm),
    noticeAt: kstToIso(row.bidNtceDt),
    bidBeginAt: kstToIso(row.bidBeginDt),
    bidCloseAt: kstToIso(row.bidClseDt),
    openAt: kstToIso(row.opengDt),
    budgetAmount: num(row.asignBdgtAmt),
    estimatedPrice: num(row.presmptPrce),
    vatAmount: num(row.VAT),
    itemNo: text(row.dtilPrdctClsfcNo),
    itemName: text(row.dtilPrdctClsfcNoNm),
    itemCount,
    items,
    quantity: num(row.prdctQty),
    unit: text(row.prdctUnit),
    unitPrice: num(row.prdctUprc),
    detailUrl: text(row.bidNtceDtlUrl) ?? text(row.bidNtceUrl),
    files,
    awardFloorRate: num(row.sucsfbidLwltRate),
    qualifyDeadline: kstToIso(row.bidQlfctRgstDt),
    deliveryDays: num(row.dlvrDaynum),
    deliveryCondition: text(row.dlvryCndtnNm),
    // "(없음)공동수급불허" 처럼 온다. 앞의 괄호는 협정서 접수 방법이라 뗀다.
    jointMethod: text(row.cmmnSpldmdMethdNm)?.replace(/^\([^)]*\)/, "").trim() || null,
  };
}

export function createRealG2bClient(serviceKey: string): G2bClient {
  // 실패한 요청도 조달청 한도에 들어갈 수 있어 보내기 전에 센다.
  let made = 0;

  /** 한 번 부른다. 초당 요청 제한에 걸리면 잠깐 쉬고 한 번만 다시 부른다. */
  async function call(path: string, params: Record<string, string>): Promise<{ rows: Row[]; total: number }> {
    try {
      return await callOnce(path, params);
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error;
      await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_WAIT_MS));
      return callOnce(path, params);
    }
  }

  async function callOnce(path: string, params: Record<string, string>): Promise<{ rows: Row[]; total: number }> {
    const operation = path.split("/").pop() ?? path;
    const query = new URLSearchParams({ serviceKey, type: "json", ...params });
    let res: Response;
    made += 1;
    try {
      res = await fetch(`${BASE}/${path}?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    } catch (error) {
      // 오류 문구에 주소(인증키 포함)가 섞이지 않게 한다.
      const reason = error instanceof Error ? error.name : "알 수 없는 오류";
      throw new Error(`나라장터 API 연결 실패(${operation}): ${reason === "TimeoutError" ? "응답이 너무 늦습니다. 잠시 뒤 다시 해 주세요" : reason}`);
    }
    const body = await res.text();
    // 포털이 거절한 응답은 조달청 오류와 모양이 달라 먼저 본다.
    const rejected = gatewayError(res.status, body, operation);
    if (rejected) throw rejected;
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new Error(`나라장터 API 응답을 읽을 수 없음(HTTP ${res.status}): ${body.slice(0, 120).replaceAll(serviceKey, "***")}`);
    }

    // 오류일 때는 { "nkoneps.com.response.ResponseError": { header } } 모양으로 온다.
    const root = json as Record<string, { header?: Row; body?: Row }>;
    const envelope = root.response ?? Object.values(root)[0];
    const code = text(envelope?.header?.resultCode);
    if (code !== "00") {
      throw new Error(`나라장터 API 오류 ${code ?? "?"}: ${text(envelope?.header?.resultMsg) ?? "내용 없음"}`);
    }
    const items = envelope?.body?.items;
    const rows = Array.isArray(items) ? (items as Row[]) : [];
    return { rows, total: num(envelope?.body?.totalCount) ?? rows.length };
  }

  /** 여러 쪽에 걸친 목록을 모두 받는다. */
  async function callAll(path: string, params: Record<string, string>): Promise<Row[]> {
    const all: Row[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { rows, total } = await call(path, { ...params, pageNo: String(page), numOfRows: String(PAGE_SIZE) });
      all.push(...rows);
      if (rows.length === 0 || all.length >= total) break;
    }
    return all;
  }

  function toAward(row: Row): G2bAward | null {
    const noticeNo = text(row.bidNtceNo);
    if (!noticeNo) return null;
    return {
      noticeNo,
      noticeOrd: text(row.bidNtceOrd) ?? "000",
      bidClassNo: text(row.bidClsfcNo) ?? "1",
      rebidNo: text(row.rbidNo) ?? "000",
      winnerName: text(row.bidwinnrNm),
      winnerBizNo: text(row.bidwinnrBizno),
      winnerAmount: num(row.sucsfbidAmt),
      winnerRate: num(row.sucsfbidRate),
      bidderCount: num(row.prtcptCnum),
      openedAt: kstToIso(row.rlOpengDt),
      finalAwardDate: text(row.fnlSucsfDate),
    };
  }

  function toCatalogItem(row: Row): G2bCatalogItem | null {
    const no = text(row.dtilPrdctClsfcNo);
    const name = text(row.dtilPrdctClsfcNoNm);
    if (!no || !name) return null;
    return { no, name, description: text(row.dtilPrdctClsfcNoNmDscrpt), inUse: text(row.useYn) !== "N" };
  }

  return {
    mode: "real",
    callCount: () => made,

    async findCatalogItem(no: string): Promise<G2bCatalogItem | null> {
      const { rows } = await call(`${CATALOG}/getPrdctClsfcNoUnit10Info02`, { pageNo: "1", numOfRows: "10", dtilPrdctClsfcNoBgnNo: no, dtilPrdctClsfcNoEndNo: no });
      return rows.map(toCatalogItem).find((item) => item?.no === no) ?? null;
    },

    async searchCatalogItems(keyword: string, limit: number): Promise<{ items: G2bCatalogItem[]; total: number }> {
      const { rows, total } = await call(`${CATALOG}/getPrdctClsfcNoUnit10Info02`, { pageNo: "1", numOfRows: String(limit), dtilPrdctClsfcNoNm: keyword });
      return { items: rows.map(toCatalogItem).filter((item): item is G2bCatalogItem => item !== null), total };
    },

    async listNotices(query: NoticeQuery): Promise<G2bNotice[]> {
      const params: Record<string, string> = {
        inqryDiv: "1", // 1: 공고 일시 기준
        inqryBgnDt: toKstStamp(query.from),
        inqryEndDt: toKstStamp(query.to),
      };
      if (query.itemNo) params.dtilPrdctClsfcNo = query.itemNo;
      else if (query.keyword) params.bidNtceNm = query.keyword;

      const rows = await callAll(`${NOTICE}/getBidPblancListInfoThngPPSSrch02`, params);
      return rows.map(toNotice).filter((n): n is G2bNotice => n !== null);
    },

    async getNoticeItems(noticeNo: string, noticeOrd: string): Promise<G2bNoticeItem[]> {
      const rows = await callAll(`${NOTICE}/getBidPblancListInfoThngPurchsObjPrdct02`, {
        inqryDiv: "2", // 2: 공고번호 기준
        bidNtceNo: noticeNo,
        bidNtceOrd: noticeOrd,
      });
      return rows.map((row, index) => ({
        bidClassNo: text(row.bidClsfcNo) ?? "1",
        seq: num(row.prdctSno) ?? index + 1,
        itemNo: text(row.dtilPrdctClsfcNo),
        itemName: text(row.dtilPrdctClsfcNoNm),
        // 규격 칸에 줄바꿈이 잔뜩 들어간 공고가 있어 한 줄로 줄인다.
        spec: text(row.prdctSpecNm)?.replace(/\s+/g, " ").trim() || null,
        quantity: num(row.qty),
        unit: text(row.unit),
        unitPrice: num(row.uprc),
        deliveryPlace: text(row.dlvrPlce),
      }));
    },

    async getNoticeLimits(noticeNo: string, noticeOrd: string): Promise<G2bLimits> {
      const params = { inqryDiv: "2", bidNtceNo: noticeNo, bidNtceOrd: noticeOrd }; // 2: 공고번호 기준
      const regionRows = await callAll(`${NOTICE}/getBidPblancListInfoPrtcptPsblRgn02`, params);
      const licenseRows = await callAll(`${NOTICE}/getBidPblancListInfoLicenseLimit02`, params);
      // "유해화학물질 판매업(허가)/5530" 처럼 이름 뒤에 번호가 붙어 온다. 번호는 뗀다.
      const licenseName = (value: string) => value.replace(/\/\d+$/, "").trim();
      return {
        regions: [...new Set(regionRows.map((row) => text(row.prtcptPsblRgnNm)).filter((name): name is string => !!name))],
        licenses: licenseRows
          .filter((row) => text(row.lcnsLmtNm))
          .map((row) => ({
            group: text(row.lmtGrpNo) ?? "1",
            name: licenseName(text(row.lcnsLmtNm) ?? ""),
            // "[유해화학물질 제조업(허가)/5529],[유해화학물질 영업허가 면제자/7477]" 처럼 온다.
            alternatives: (text(row.permsnIndstrytyList) ?? "")
              .split("],[")
              .map((part) => licenseName(part.replace(/^\[|\]$/g, "")))
              .filter(Boolean),
          })),
      };
    },

    async getBasisAmounts(noticeNo: string, noticeOrd: string): Promise<G2bBasis[]> {
      const rows = await callAll(`${NOTICE}/getBidPblancListInfoThngBsisAmount02`, { inqryDiv: "2", bidNtceNo: noticeNo, bidNtceOrd: noticeOrd });
      const basis: G2bBasis[] = [];
      for (const row of rows) {
        const amount = num(row.bssamt);
        if (!amount || amount <= 0) continue;
        basis.push({
          bidClassNo: text(row.bidClsfcNo) ?? "1",
          amount,
          openedAt: kstToIso(row.bssamtOpenDt),
          rangeLow: num(row.rsrvtnPrceRngBgnRate),
          rangeHigh: num(row.rsrvtnPrceRngEndRate),
        });
      }
      return basis;
    },

    async listAwards(query: NoticeQuery): Promise<G2bAward[]> {
      const params: Record<string, string> = {
        inqryDiv: "1", // 1: 등록 일시 기준
        inqryBgnDt: toKstStamp(query.from),
        inqryEndDt: toKstStamp(query.to),
      };
      if (query.itemNo) params.dtilPrdctClsfcNo = query.itemNo;
      else if (query.keyword) params.bidNtceNm = query.keyword;

      const rows = await callAll(`${AWARD}/getScsbidListSttusThngPPSSrch`, params);
      return rows.map(toAward).filter((award): award is G2bAward => award !== null);
    },

    async getWinners(noticeNo: string): Promise<G2bAward[]> {
      const rows = await callAll(`${AWARD}/getScsbidListSttusThng`, {
        inqryDiv: "4", // 4: 공고번호 기준
        bidNtceNo: noticeNo,
      });
      return rows.map(toAward).filter((award): award is G2bAward => award !== null);
    },

    async listContracts(query: { from: Date; to: Date; keyword: string }): Promise<G2bContract[]> {
      const rows = await callAll(`${CONTRACT}/getCntrctInfoListThngPPSSrch`, {
        inqryDiv: "1", // 1: 계약 체결 일자 기준
        inqryBgnDate: toKstStamp(query.from).slice(0, 8),
        inqryEndDate: toKstStamp(query.to).slice(0, 8),
        cntrctNm: query.keyword,
      });
      const contracts: G2bContract[] = [];
      for (const row of rows) {
        const contractNo = text(row.dcsnCntrctNo) ?? text(row.untyCntrctNo);
        const name = text(row.cntrctNm);
        if (!contractNo || !name) continue;
        // "[1^주계약업체^단독^업체명^대표자^국가^지분율^...]" 처럼 온다. 업체명과 지분율만 쓴다.
        const suppliers = (text(row.corpList) ?? "")
          .split("],[")
          .map((part) => part.replace(/^\[|\]$/g, "").split("^"))
          .filter((cols) => cols.length >= 4 && cols[3])
          .map((cols) => ({ name: cols[3].trim(), share: num(cols[6]) }));
        // 이번 계약금액이 0이면 총 계약금액을 쓴다.
        const amount = num(row.thtmCntrctAmt) || num(row.totCntrctAmt);
        contracts.push({
          contractNo,
          untyContractNo: text(row.untyCntrctNo),
          noticeNo: text(row.ntceNo)?.split("-")[0] ?? null,
          name,
          contractDate: text(row.cntrctCnclsDate) ?? text(row.cntrctDate),
          amount: amount || null,
          method: text(row.cntrctCnclsMthdNm),
          instName: text(row.cntrctInsttNm),
          suppliers,
          detailUrl: text(row.cntrctDtlInfoUrl),
        });
      }
      return contracts;
    },

    async listNoticeContracts(noticeNo: string): Promise<G2bContract[]> {
      const rows = await callAll(`${PROCESS}/getCntrctProcssIntgOpenThng`, {
        inqryDiv: "1", // 1: 입찰공고번호 기준
        bidNtceNo: noticeNo,
      });
      const contracts = new Map<string, G2bContract>();
      for (const row of rows) {
        // "[1^계약번호^계약명^수요기관^계약기관^계약방법^계약금액^계약일]" 처럼 온다.
        const list = (text(row.cntrctInfoList) ?? "").split("],[").map((part) => part.replace(/^\[|\]$/g, "").split("^"));
        for (const cols of list) {
          const contractNo = cols[1]?.trim();
          const contractDate = cols[7]?.trim() ?? "";
          // 계약일이 없는 줄은 아직 맺지 않은 계약이라 뺀다.
          if (!contractNo || !/^\d{4}-\d{2}-\d{2}$/.test(contractDate)) continue;
          contracts.set(contractNo, {
            contractNo,
            untyContractNo: null,
            noticeNo,
            name: cols[2]?.trim() || text(row.bidNtceNm) || noticeNo,
            contractDate,
            amount: num(cols[6]) || null,
            method: text(cols[5]),
            instName: text(cols[3]),
            suppliers: [],
            detailUrl: null,
          });
        }
      }
      return [...contracts.values()];
    },

    async getOpenings(noticeNo: string, noticeOrd: string): Promise<G2bOpening[]> {
      const rankRows = (await callAll(`${AWARD}/getOpengResultListInfoOpengCompt`, { bidNtceNo: noticeNo })).filter(
        (row) => (text(row.bidNtceOrd) ?? "000") === noticeOrd,
      );
      if (rankRows.length === 0) return [];

      // 예정가격·기초금액(복수예비가격 목록의 모든 줄에 같은 값이 들어 있다)
      const priceRows = await callAll(`${AWARD}/getOpengResultListInfoThngPreparPcDetail`, {
        inqryDiv: "2", // 2: 공고번호 기준
        bidNtceNo: noticeNo,
      });
      // 최종 낙찰자
      const winnerRows = await callAll(`${AWARD}/getScsbidListSttusThng`, {
        inqryDiv: "4", // 4: 공고번호 기준
        bidNtceNo: noticeNo,
      });

      const keyOf = (row: Row) => `${text(row.bidClsfcNo) ?? "1"}|${text(row.rbidNo) ?? "000"}`;
      const sameOrd = (row: Row) => (text(row.bidNtceOrd) ?? "000") === noticeOrd;

      const groups = new Map<string, Row[]>();
      for (const row of rankRows) {
        const key = keyOf(row);
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }

      const openings: G2bOpening[] = [];
      for (const [key, rows] of groups) {
        const [bidClassNo, rebidNo] = key.split("|");
        const price = priceRows.find((row) => sameOrd(row) && keyOf(row) === key);
        const winner = winnerRows.find((row) => sameOrd(row) && keyOf(row) === key);
        const ranks: G2bRank[] = rows.map((row) => ({
          rank: num(row.opengRank),
          bidderName: text(row.prcbdrNm),
          bidderBizNo: text(row.prcbdrBizno),
          bidAmount: num(row.bidprcAmt),
          bidRate: num(row.bidprcrt),
          remark: text(row.rmrk),
        }));
        openings.push({
          noticeNo,
          noticeOrd,
          bidClassNo,
          rebidNo,
          basisAmount: num(price?.bssamt),
          plannedPrice: num(price?.plnprc),
          winnerName: text(winner?.bidwinnrNm),
          winnerBizNo: text(winner?.bidwinnrBizno),
          winnerAmount: num(winner?.sucsfbidAmt),
          winnerRate: num(winner?.sucsfbidRate),
          bidderCount: num(winner?.prtcptCnum) ?? ranks.length,
          openedAt: kstToIso(winner?.rlOpengDt) ?? kstToIso(price?.rlOpengDt),
          finalAwardDate: text(winner?.fnlSucsfDate),
          ranks,
        });
      }
      return openings;
    },
  };
}
