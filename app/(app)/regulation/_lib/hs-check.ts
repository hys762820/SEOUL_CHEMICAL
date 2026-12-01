// 매일 HS 점검(UNI-PASS): 지금 품목 목록의 켜진 HS 10자리를 관세청 UNI-PASS HS부호 조회(API018, koenTp=1)로 확인한다.
// tCnt 0이면 "없는 번호". 조회 실패는 실패로 센다(실행 기록 regulation-hs에 남김). 키(REGULATION_UNIPASS_HS_KEY)가 없으면 하지 않고
// 지금처럼 HS부호 파일(hs-codes.json) 점검만 한다. 인증키는 어디에도 남기지 않는다(어댑터가 crkyCn=*** 로 가림).

import { getUnipassHsAdapter } from "../_adapters/unipass-hs";
import { collectRetries } from "../_adapters/data-go-kr/common";
import { activeCodes } from "./item-settings";
import type { ItemSetting } from "./item-settings";
import type { RegulationItem } from "./items";

/**
 * 번호가 없어졌을 때 할 일(HS 10자리 바꾸기는 없앴다).
 * 추가 품목: 빼고 새 번호로 다시 추가 / 기본 28종: 관리자에게 알림.
 */
export const HS_GONE_CUSTOM =
  "이 번호가 HS 목록에서 없어졌습니다. 관세사·회사 담당자와 새 번호를 확인한 뒤, 품목을 빼고 새 번호로 다시 추가하세요.";
export const HS_GONE_BASE = "이 번호가 HS 목록에서 없어졌습니다. 관리자에게 알려 주세요.";

/** 없어진 번호 목록 → 안내 문장(추가 품목·기본 품목이 섞이면 둘 다). */
export function hsGoneAdvice(list: { custom: boolean }[]): string {
  const custom = list.some((x) => x.custom);
  const base = list.some((x) => !x.custom);
  if (custom && base) return `추가 품목: ${HS_GONE_CUSTOM} 기본 품목: ${HS_GONE_BASE}`;
  return custom ? HS_GONE_CUSTOM : HS_GONE_BASE;
}

export type HsApiCheck = {
  mode: "real" | "skipped"; // skipped: 키 없음(파일 점검만)
  checked: number; // 조회한 코드 수
  missing: { itemNo: number; nameKo: string; code: string; custom: boolean }[]; // tCnt 0 (없는 번호). custom = 추가 품목
  failures: { code: string; error: string }[]; // 조회 실패(다시 시도 후)
  calls: number; // 부른 횟수(다시 시도 포함)
  ms: number; // 걸린 시간
};

const PAUSE_MS = 300;

/** 품목마다 켜진 지금 코드(겹치면 한 번)를 UNI-PASS로 조회한다. */
export async function checkHsCodesWithUnipass(
  items: readonly (RegulationItem & { custom?: boolean })[],
  settings: Map<number, ItemSetting>,
  progress?: (text: string) => void,
): Promise<HsApiCheck> {
  const adapter = getUnipassHsAdapter();
  const out: HsApiCheck = { mode: adapter.source === "real" ? "real" : "skipped", checked: 0, missing: [], failures: [], calls: 0, ms: 0 };
  if (adapter.source !== "real") return out;
  const byCode = new Map<string, { itemNo: number; nameKo: string; custom: boolean }[]>();
  for (const it of items) {
    for (const code of activeCodes(it, settings.get(it.no))) byCode.set(code, [...(byCode.get(code) ?? []), { itemNo: it.no, nameKo: it.nameKo, custom: it.custom === true }]);
  }
  const started = Date.now();
  let i = 0;
  for (const [code, owners] of byCode) {
    if (i++ > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    progress?.(`HS 점검(UNI-PASS) ${i}/${byCode.size} ${code}`);
    out.calls++;
    try {
      const { result, retries } = await collectRetries(() => adapter.searchByCode(code, "1"));
      out.calls += retries.length;
      out.checked++;
      if (result.notice) {
        out.failures.push({ code, error: `안내: ${result.notice}` });
      } else if ((result.total ?? 0) === 0 || !result.rows.some((r) => r.hsSgn === code)) {
        for (const o of owners) out.missing.push({ ...o, code });
      }
    } catch (e) {
      out.failures.push({ code, error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
    }
  }
  out.ms = Date.now() - started;
  return out;
}
