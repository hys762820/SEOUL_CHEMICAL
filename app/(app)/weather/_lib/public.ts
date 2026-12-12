// 기상 분야가 홈 화면(과 다른 분야)에 내놓는 값 창구 (AGENTS.md "분야 사이 연결", 2026-12-05).
// 홈과 다른 분야는 기상의 표(weather_*)나 다른 파일을 직접 읽지 않고, 이 파일의 함수만 불러 쓴다.
//   - 값(글자·숫자·목록)만 돌려준다. 화면 모양·배치·디자인은 홈 담당(minji)이 정한다
//   - 로그인·허용 목록 확인은 이 함수를 부르는 화면이 한다 (이 함수 안에서는 하지 않는다)
//   - 홈은 '샘플로 보기' 설정과 상관없이 늘 실제 기상청 예보를 쓴다 (기상청 인증키가 없거나 못 읽으면 isSample: true)
//   - 지역 판단은 강설 예보 화면(/weather)과 같은 계산(3일 범위)을 그대로 불러 쓴다
//   - 함수 이름이나 돌려주는 값의 모양을 바꿀 때는 홈 담당에게 먼저 알린다
// 서버에서만 부른다 (Supabase secret 키를 쓰는 함수를 거친다).
//
// 세는 기준:
//   - 눈 강수확률 70% 이상(알림 설정의 발송 기준, 기본 70%)이거나 대설특보가 발령된 시·도만 들어간다
//     (강설 예보 화면에서 발송 대상이 되는 지역과 같다)
//   - 범위는 앞으로 3일이다
//   - 강설 예보 화면의 '샘플로 보기'와 상관없이 늘 실제 기상청 예보를 쓴다
//
// 화면에 보일 말 제안 (배치·디자인은 홈 담당이 정한다):
//   강설 예보 현황 · 강원 90% 대설주의보 / 경기 75% / 마지막 수집 2026-12-05 14:00
//
// 홈에서 쓸 때 주의:
//   - regions 가 빈 목록이면 "눈 예보 없음"이다. 겨울이 아니면 대개 비어 있다
//   - isSample 이 true 면 진짜 예보로 오해하지 않게 '샘플' 표시를 붙인다 (기상청 인증키가 없거나 기상청을 못 읽었을 때)
//   - issuedAt 은 서울 시각이 붙은 ISO 글자다 (예: 2026-12-05T14:00:00+09:00). 그대로 쓰기 편하게 issuedLabel 도 함께 준다
//   - 못 읽어도 오류를 던지지 않고 failed: true 를 돌려준다. 그때는 기상 칸만 "불러오지 못함"으로 두고 나머지는 그대로 보인다

import { aggregate } from "@/lib/weather/aggregate";
import { regionInfo, warnName } from "@/lib/weather/engine";
import { REGION_META } from "@/lib/weather/forecast";
import { formatDateTime } from "@/lib/shared/date-format";
import { loadSettings } from "@/lib/weather/server/data";
import { loadForecast } from "@/lib/weather/server/forecast";

/** 강설 예보 화면의 기본 범위: 3일(반나절 6칸) */
const WIN = 6;

/** 강설 예보 현황 한 줄: 눈 강수확률 70% 이상이거나 대설특보가 발령된 시·도 */
export type WeatherHomeRegion = {
  /** 시·도 이름 (예: "강원") */
  name: string;
  /** 3일 중 가장 높은 눈 강수확률 (0~100). 강설 예보 화면 지도를 처음 열었을 때와 같은 값 */
  maxP: number;
  /** 발령 중인 대설특보 종류. 없으면 null */
  warn: "대설주의보" | "대설경보" | null;
};

/** 홈에 보여 줄 강설 예보 현황 */
export type WeatherHomeSummary = {
  /** 강설 예보 현황 (대설특보 → 눈 강수확률 높은 순). 해당 지역이 없으면 빈 목록 */
  regions: WeatherHomeRegion[];
  /** 기상청 발표 시각 (ISO, 서울 시각 +09:00). 모르면 null */
  issuedAt: string | null;
  /** 기상청 발표 시각 글자 (예: "2026-12-05 14:00", UI 통일 3단계). 모르면 빈 글자 */
  issuedLabel: string;
  /** 실제 기상청 예보를 못 써서 샘플(가짜) 예보로 만든 값이면 true (기상청 인증키가 없거나 읽기에 실패했을 때) */
  isSample: boolean;
  /** 눌렀을 때 갈 주소 (강설 예보 화면) */
  href: string;
  /**
   * 값을 읽지 못했으면 true. 이때 regions 는 빈 목록이다.
   * "눈 예보 없음"과 구분해 "불러오지 못함"처럼 보여 주면 된다 (홈 화면 전체가 깨지지 않게 이 함수는 오류를 던지지 않는다)
   */
  failed: boolean;
};

/**
 * 홈 화면용 강설 예보 현황을 돌려준다. 눈 강수확률 70% 이상(알림 설정의 발송 기준)이거나 대설특보가 발령된 시·도만 담는다.
 * 예) const w = await getWeatherHomeSummary(); w.regions[0]?.name
 */
export async function getWeatherHomeSummary(): Promise<WeatherHomeSummary> {
  // 브라우저 쪽 화면 조각("use client")에서 부르면 비밀 키가 없어 동작하지 않는다. 원인을 바로 알 수 있게 막는다
  if (typeof window !== "undefined") {
    throw new Error('getWeatherHomeSummary 는 서버에서만 부를 수 있습니다 ("use client" 파일에서 부르지 마세요).');
  }
  try {
    return await buildSummary();
  } catch (e) {
    console.warn("[weather] 홈 화면용 강설 예보 현황 실패:", e instanceof Error ? e.message : e);
    return { regions: [], issuedAt: null, issuedLabel: "", isSample: false, href: "/weather", failed: true };
  }
}

async function buildSummary(): Promise<WeatherHomeSummary> {
  // 홈은 늘 실제 예보: sample: false (기상청 키가 없거나 못 읽으면 loadForecast 가 샘플 예보를 돌려주고 source 가 "sample")
  const [{ forecast: F }, settings] = await Promise.all([loadForecast({ sample: false, allowFetch: true }), loadSettings()]);
  const rules = settings.rules;
  const agg = aggregate(F);
  const regions: WeatherHomeRegion[] = [];
  for (const m of REGION_META) {
    const a = agg[m.k];
    if (!a) continue;
    const info = regionInfo(a.cells, WIN, rules, a.warn);
    const warnOn = a.warn?.status === "on" ? a.warn : null;
    if (warnOn || info.maxP >= rules.pop2) regions.push({ name: m.n, maxP: info.maxP, warn: warnOn ? warnName(warnOn) : null });
  }
  regions.sort((x, y) => Number(!!y.warn) - Number(!!x.warn) || y.maxP - x.maxP);
  const t = F.issuedAt;
  const iso = t && t.length >= 12 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:00+09:00` : null;
  return { regions, issuedAt: iso, issuedLabel: iso ? formatDateTime(iso) : "", isSample: F.source === "sample", href: "/weather", failed: false };
}
