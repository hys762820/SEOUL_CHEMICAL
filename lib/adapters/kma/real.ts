import { addDays, kst, latestVilageBase, midTmFcCandidates, prevVilageBase, vilageToHalfDays, type PwnItem, type VilageItem } from "@/lib/weather/engine";
import { gridKey, type FetchRequest, type ForecastAdapter, type Grid, type MidPart, type VilagePart, type WrnPart } from "./types";

// 기상청 실제 구현 (공공데이터포털 · 서버 전용).
// 기능 이름·요청 변수·응답 필드는 docs/kma 활용가이드에서 확인한 이름을 쓴다.
//   단기예보 getVilageFcst(base_date, base_time, nx, ny) · 중기예보 getMidLandFcst(regId, tmFc)
//   기상특보 getPwnCd(fromTmFc, toTmFc, warningType=8)
// 서비스마다 자기 환경 변수만 읽는다: KMA_VILAGE_FCST_* · KMA_MID_FCST_* · KMA_WTHR_WRN_*

type Svc = "VILAGE_FCST" | "MID_FCST" | "WTHR_WRN";
function conf(svc: Svc) {
  const key = process.env[`KMA_${svc}_KEY`],
    url = process.env[`KMA_${svc}_URL`];
  return key && url ? { key, url } : null;
}
export const kmaConfigured = () => !!conf("VILAGE_FCST");

class KmaError extends Error {}

/** 한 번 호출. 자료없음(03)은 빈 목록, 그 밖의 오류는 예외 */
async function call(svc: Svc, op: string, params: Record<string, string | number>): Promise<{ items: Record<string, unknown>[]; total: number }> {
  const c = conf(svc);
  if (!c) throw new KmaError(`KMA_${svc}_KEY 또는 KMA_${svc}_URL 이 없습니다`);
  const u = new URL(`${c.url.replace(/\/$/, "")}/${op}`);
  // 공공데이터포털은 serviceKey, 기상청 API허브(apihub.kma.go.kr)는 authKey (단기예보 가이드 예시 참고)
  const key = c.key.includes("%") ? decodeURIComponent(c.key) : c.key;
  u.searchParams.set(u.hostname.includes("apihub") ? "authKey" : "serviceKey", key);
  u.searchParams.set("dataType", "JSON");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));

  let text = "";
  let status = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      text = await res.text();
      status = res.status;
      if (res.ok || res.status < 500) break;
    } catch (e) {
      if (attempt === 1) throw new KmaError(`${op} 연결 실패: ${(e as Error).message}`);
    }
  }
  if (text.trimStart().startsWith("<")) {
    // 인증 오류 등은 XML로 온다
    const code = /<(?:returnReasonCode|resultCode)>([^<]*)</.exec(text)?.[1] ?? "?";
    const msg = /<(?:returnAuthMsg|resultMsg)>([^<]*)</.exec(text)?.[1] ?? "XML 응답";
    if (Number(code) === 3) return { items: [], total: 0 };
    throw new KmaError(`${op} 오류 ${code} ${msg}`);
  }
  let json: {
    response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { totalCount?: number; items?: { item?: unknown } | "" } };
    // 공공데이터포털 게이트웨이 오류(일일 요청 한도 초과 22 등)는 이 모양의 JSON으로 온다 (2026-12-08 확인: HTTP 429)
    OpenAPI_ServiceResponse?: { cmmMsgHeader?: { returnReasonCode?: string; returnAuthMsg?: string; errMsg?: string } };
  };
  try {
    json = JSON.parse(text);
  } catch {
    throw new KmaError(`${op} 응답을 읽을 수 없습니다 (HTTP ${status})`);
  }
  const gw = json.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gw) throw new KmaError(`${op} 오류 ${gw.returnReasonCode ?? "?"} ${gw.returnAuthMsg ?? gw.errMsg ?? ""}`.trim());
  if (!json.response?.header) throw new KmaError(`${op} 응답 형식을 알 수 없습니다 (HTTP ${status})`);
  const code = Number(json.response.header.resultCode ?? -1);
  if (code === 3) return { items: [], total: 0 };
  if (code !== 0) throw new KmaError(`${op} 오류 ${json.response.header.resultCode} ${json.response.header.resultMsg ?? ""}`);
  const body = json.response?.body;
  const raw = body && typeof body.items === "object" ? body.items.item : undefined;
  const items = (Array.isArray(raw) ? raw : raw ? [raw] : []) as Record<string, unknown>[];
  return { items, total: Number(body?.totalCount ?? items.length) };
}

/** 여러 쪽에 걸친 응답을 모두 받는다 */
async function callAll(svc: Svc, op: string, params: Record<string, string | number>, rows = 1000) {
  const first = await call(svc, op, { ...params, numOfRows: rows, pageNo: 1 });
  const items = [...first.items];
  for (let p = 2; items.length < first.total && p <= 5; p++) items.push(...(await call(svc, op, { ...params, numOfRows: rows, pageNo: p })).items);
  return items;
}

/** 동시에 n개까지만 */
async function pool<T, R>(list: T[], n: number, fn: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) {
        const k = i++;
        try {
          out[k] = { status: "fulfilled", value: await fn(list[k]) };
        } catch (e) {
          out[k] = { status: "rejected", reason: e };
        }
      }
    }),
  );
  return out;
}

const vilageOf = (base: string, g: Grid) =>
  callAll("VILAGE_FCST", "getVilageFcst", { base_date: base.slice(0, 8), base_time: base.slice(8, 12), nx: g.nx, ny: g.ny }) as Promise<VilageItem[]>;

export const kmaForecast: ForecastAdapter = {
  source: "kma",

  async fetchVilage(req: FetchRequest): Promise<VilagePart> {
    if (!req.grids.length) throw new KmaError("격자 목록이 비었습니다");
    // 발표 직후에는 자료가 아직 없을 수 있다 → 첫 격자가 비면 한 단계 전 발표로
    let base = latestVilageBase(req.now);
    let probe = await vilageOf(base, req.grids[0]);
    if (!probe.length) {
      base = prevVilageBase(base);
      probe = await vilageOf(base, req.grids[0]);
    }
    if (!probe.length) throw new KmaError(`단기예보 자료 없음 (${base})`);
    const day0 = kst(req.now).ymd;
    const grids: VilagePart["grids"] = { [gridKey(req.grids[0])]: vilageToHalfDays(probe, day0) };
    const rest = req.grids.slice(1);
    const res = await pool(rest, 12, (g) => vilageOf(base, g));
    const failed: string[] = [];
    res.forEach((r, i) => {
      const g = gridKey(rest[i]);
      if (r.status === "fulfilled" && r.value.length) grids[g] = vilageToHalfDays(r.value, day0);
      else failed.push(g);
    });
    if (failed.length > req.grids.length * 0.3) {
      const why = res.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      throw new KmaError(`단기예보 격자 ${failed.length}/${req.grids.length}곳 실패${why ? ": " + String((why.reason as Error)?.message ?? why.reason) : ""}`);
    }
    return { issuedAt: base, day0, grids, failed };
  },

  async fetchMid(req: FetchRequest): Promise<MidPart | null> {
    if (!conf("MID_FCST") || !req.regIds.length) return null;
    for (const tmFc of midTmFcCandidates(req.now)) {
      const probe = await call("MID_FCST", "getMidLandFcst", { regId: req.regIds[0], tmFc, numOfRows: 10, pageNo: 1 });
      if (!probe.items.length) continue;
      const items: MidPart["items"] = { [req.regIds[0]]: probe.items[0] as MidPart["items"][string] };
      const rest = req.regIds.slice(1);
      const res = await pool(rest, 5, (regId) => call("MID_FCST", "getMidLandFcst", { regId, tmFc, numOfRows: 10, pageNo: 1 }));
      res.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value.items[0]) items[rest[i]] = r.value.items[0] as MidPart["items"][string];
      });
      return { tmFc, items };
    }
    return null;
  },

  async fetchWarnings(req: FetchRequest): Promise<WrnPart> {
    const today = kst(req.now).ymd;
    // getPwnCd: 특보구역·종류·강도·발표코드가 있는 구조화된 응답. warningType=8 대설만 요청한다.
    // (getPwnStatus는 특보 현황을 글자(t6)로만 줘서 구역 코드를 알 수 없다 — 활용가이드 확인)
    const raw = await callAll("WTHR_WRN", "getPwnCd", { fromTmFc: addDays(today, -6), toTmFc: today, warningType: 8 }, 500);
    const items: PwnItem[] = raw.map((it) => ({
      areaCode: String(it.areaCode ?? ""),
      areaName: String(it.areaName ?? ""),
      warnVar: Number(it.warnVar),
      warnStress: Number(it.warnStress),
      command: Number(it.command),
      tmFc: String(it.tmFc ?? ""),
      startTime: it.startTime ? String(it.startTime) : null,
      endTime: it.endTime ? String(it.endTime) : null,
      cancel: Number(it.cancel ?? 0),
    }));
    const k = kst(req.now);
    return { checkedAt: k.ymd + k.hm, items };
  },
};
