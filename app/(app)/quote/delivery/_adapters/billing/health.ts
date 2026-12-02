// 외부 서비스 자동 점검: 키가 있는지, 결제·한도 문제로 막혔는지.
// 한 서비스에 아주 작은 요청 한 번만 보낸다. 키 값은 결과에 넣지 않는다.

import { SERVICES, statusFromHttp, type HealthResult, type ServiceId } from "../../_lib/billing";
import { getFuelProvider } from "../fuel";

const TIMEOUT_MS = 8000;

async function get(url: string, headers: Record<string, string>) {
  return fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
}

const env = (k: string) => process.env[k]?.trim() || "";

const DETAIL: Record<string, string> = {
  ok: "정상",
  pay: "사용 한도를 넘었거나 결제가 필요합니다 (429)",
  charge: "충전이 필요합니다 (402)",
  auth: "키가 틀렸거나 권한이 없습니다 (401/403)",
  error: "서비스 응답 오류",
};

async function kakaoLocal(): Promise<HealthResult> {
  const key = env("KAKAO_REST_KEY");
  if (!key) return { id: "kakao-local", status: "no-key", detail: "KAKAO_REST_KEY 가 없습니다" };
  const url = new URL("https://dapi.kakao.com/v2/local/search/address.json");
  url.searchParams.set("query", "서울특별시 중구 세종대로 110");
  const res = await get(url.toString(), { Authorization: `KakaoAK ${key}` });
  const status = statusFromHttp(res.status);
  return { id: "kakao-local", status, detail: DETAIL[status] ?? `HTTP ${res.status}` };
}

async function kakaoMobility(): Promise<HealthResult> {
  const key = env("KAKAO_REST_KEY");
  if (!key) return { id: "kakao-mobility", status: "no-key", detail: "KAKAO_REST_KEY 가 없습니다" };
  if (process.env.KAKAO_ROUTE_ENABLED === "false") return { id: "kakao-mobility", status: "skip", detail: "길찾기를 꺼 둠 (KAKAO_ROUTE_ENABLED=false)" };
  const url = "https://apis-navi.kakaomobility.com/v1/directions?origin=126.9780,37.5665&destination=126.9900,37.5700&summary=true";
  const res = await get(url, { Authorization: `KakaoAK ${key}` });
  const status = statusFromHttp(res.status);
  return { id: "kakao-mobility", status, detail: DETAIL[status] ?? `HTTP ${res.status}` };
}

function keyOnly(id: ServiceId, why: string): HealthResult {
  const s = SERVICES.find((x) => x.id === id)!;
  const missing = s.envKeys.filter((k) => !env(k));
  if (s.envKeys.length && missing.length) return { id, status: "no-key", detail: `${missing.join(", ")} 가 없습니다` };
  return { id, status: "skip", detail: why };
}

const CHECKS: Record<ServiceId, () => Promise<HealthResult>> = {
  "kakao-local": kakaoLocal,
  "kakao-mobility": kakaoMobility,
  "kakao-map": async () => keyOnly("kakao-map", "키 있음 · 지도는 브라우저에서 열려서 자동 점검 안 함"),
  juso: async () => keyOnly("juso", "키 있음 · 무료"),
  tmap: async () => keyOnly("tmap", "키 있음 · 연결 후 점검"),
  fuel: async () => {
    if (!env("OPINET_API_KEY")) return { id: "fuel", status: "no-key", detail: "OPINET_API_KEY 가 없습니다 (샘플 값 또는 직접 입력)" };
    try {
      const p = await getFuelProvider().dieselPrice();
      return { id: "fuel", status: "ok", detail: `정상 · 경유 ${p.dieselWon.toLocaleString()}원/L (${p.date})` };
    } catch (e) {
      return { id: "fuel", status: "error", detail: e instanceof Error ? e.message : "연결 실패" };
    }
  },
  vercel: async () => ({ id: "vercel", status: "skip", detail: "결제 화면에서 확인 (카드 만료월을 적어 두면 미리 알려 줌)" }),
  supabase: async () => keyOnly("supabase", "결제 화면에서 확인 (카드 만료월을 적어 두면 미리 알려 줌)"),
};

export async function checkAllServices(): Promise<HealthResult[]> {
  return Promise.all(
    SERVICES.map(async (s) => {
      try {
        return await CHECKS[s.id]();
      } catch (e) {
        const msg = e instanceof Error && e.name === "TimeoutError" ? "응답 없음 (8초)" : "연결 실패";
        return { id: s.id, status: "error" as const, detail: msg };
      }
    }),
  );
}
