// 관세청 관세환율정보(GW) 실제 연결 — 공공데이터포털(data.go.kr) 경유. 서버에서만 쓴다.
//   GET https://apis.data.go.kr/1220000/retrieveTrifFxrtInfo/getRetrieveTrifFxrtInfo
//       ?serviceKey=<공공데이터포털 인증키>&aplyBgnDt=<YYYYMMDD>&weekFxrtTpcd=2   (weekFxrtTpcd 1 = 수출, 2 = 수입. 홈은 수입 환율)
//   응답: <response><header><resultCode>00</resultCode><resultMsg>…</resultMsg></header>
//         <body><items><item><aplyBgnDt/><cntySgn/><currSgn/><fxrt/><imexTp/><mtryUtNm/></item>…</items></body></response>
//   aplyBgnDt 에 아무 날짜를 넣으면 그 날짜가 든 주(일~토)의 환율을 준다(2026-12-05 실제 호출로 확인: 12.05 → 11.29 시작 주).
//   fxrt 는 1 통화 단위당 원(VND 0.052, USD 1342.82 등). 다음 주 환율은 그 전에 미리 나온다(토요일에 일요일 시작 주 조회됨).
// 관세환율은 한 주에 한 번 바뀌므로 몇 시간 동안 저장해 두고 다시 쓴다('use cache').
// (UNI-PASS 직접 주소 unipass.customs.go.kr:38010/ext/rest/trifFxrtInfoQry 는 UNI-PASS 전용 키가 따로 있어야 한다. 이 키로는 "존재하지 않는 인증키")

import { cacheLife } from "next/cache";
import { FX_CURRENCIES, type CustomsFxAdapter, type FxCode, type FxResult, type FxWeek } from "./types";

const ENDPOINT = "https://apis.data.go.kr/1220000/retrieveTrifFxrtInfo/getRetrieveTrifFxrtInfo";
const TIMEOUT_MS = 8000;

type Item = Record<string, string>;

/** <item>…</item> 마다 글자 태그를 꺼낸다 */
export function parseItems(xml: string): Item[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) =>
    Object.fromEntries([...m[1].matchAll(/<([A-Za-z]\w*)>([^<]*)<\/\1>/g)].map((x) => [x[1], x[2].trim()])),
  );
}

/** "20261129" → "2026-11-29" */
function isoDate(yyyymmdd: string | undefined): string | null {
  return yyyymmdd && /^\d{8}$/.test(yyyymmdd) ? `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}` : null;
}

/** 한 날짜가 든 주의 수입 관세환율(통화부호 → 환율)과 적용 시작일. 몇 시간 저장해 두고 다시 쓴다 */
async function fetchWeek(key: string, yyyymmdd: string): Promise<{ rates: Record<string, number>; appliedFrom: string | null }> {
  "use cache";
  cacheLife("hours");
  const url = `${ENDPOINT}?serviceKey=${encodeURIComponent(key)}&aplyBgnDt=${yyyymmdd}&weekFxrtTpcd=2`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const xml = await res.text();
  const code = xml.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
  if (!res.ok || code !== "00") {
    const msg = xml.match(/<resultMsg>([^<]*)<\/resultMsg>/)?.[1] ?? xml.match(/<returnAuthMsg>([^<]*)<\/returnAuthMsg>/)?.[1] ?? "";
    throw new Error(`관세환율 응답 ${res.status} ${code ?? ""} ${msg}`.trim());
  }
  const items = parseItems(xml);
  if (items.length === 0) throw new Error("관세환율 항목이 없습니다");
  const rates: Record<string, number> = {};
  for (const it of items) {
    const rate = Number(String(it.fxrt ?? "").replace(/,/g, ""));
    if (it.currSgn && Number.isFinite(rate) && rate > 0 && !(it.currSgn in rates)) rates[it.currSgn] = rate;
  }
  return { rates, appliedFrom: isoDate(items.find((it) => it.aplyBgnDt)?.aplyBgnDt) };
}

export function realCustomsFx(key: string): CustomsFxAdapter {
  return {
    async getRates(today): Promise<FxResult> {
      const day = today.replace(/-/g, "");
      const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
      const [now, prev] = await Promise.all([fetchWeek(key, day), fetchWeek(key, weekAgo).catch(() => null)]);
      return {
        appliedFrom: now.appliedFrom,
        isSample: false,
        rates: FX_CURRENCIES.map((c) => ({ code: c.code, country: c.country, rate: now.rates[c.code] ?? null, prevRate: prev?.rates[c.code] ?? null })),
      };
    },
    async getHistory(today, weeks): Promise<FxWeek[]> {
      // 주마다 한 번씩(같은 주는 저장해 둔 값을 다시 쓴다). 한 주를 못 받아도 나머지는 보인다
      const base = Date.parse(`${today}T00:00:00Z`);
      const days = Array.from({ length: weeks }, (_, i) => new Date(base - i * 7 * 86_400_000).toISOString().slice(0, 10).replace(/-/g, ""));
      const got = await Promise.all(days.map((d) => fetchWeek(key, d).catch(() => null)));
      const byStart = new Map<string, FxWeek>();
      for (const w of got) {
        if (!w?.appliedFrom || byStart.has(w.appliedFrom)) continue;
        const rates: FxWeek["rates"] = {};
        for (const c of FX_CURRENCIES) if (w.rates[c.code] !== undefined) rates[c.code as FxCode] = w.rates[c.code];
        byStart.set(w.appliedFrom, { appliedFrom: w.appliedFrom, rates });
      }
      return [...byStart.values()].sort((a, b) => a.appliedFrom.localeCompare(b.appliedFrom));
    },
  };
}
