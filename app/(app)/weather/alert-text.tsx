import { REGION_NAME } from "@/lib/weather/forecast";
import type { Rules } from "@/lib/weather/settings";
import type { AlertRow } from "@/lib/weather/types";
import { kmaTimeText } from "./_lib/display";

/** 내부 알림 한 건의 문구. 종 팝업과 '내부 알림' 탭이 같이 쓴다 */
export function AlertText({ a, rules }: { a: AlertRow; rules: Rules }) {
  const n = REGION_NAME[a.regionKey] ?? a.regionKey;
  if (a.source === "wrn") {
    if (a.level === "off")
      return (
        <>
          {n} 지역 대설 특보 해제 <small>({kmaTimeText(a.issuedAt)} 발표)</small>
        </>
      );
    return (
      <>
        {n} 지역 기상청 <b>{a.level === "warning" ? "대설경보" : "대설주의보"}</b> 발령 — 안내문 발송 승인이 필요합니다 <small>({kmaTimeText(a.issuedAt)} 발표)</small>
      </>
    );
  }
  if (a.level === "2")
    return (
      <>
        {n} 지역 강설 예보 <b>{rules.pop2}%</b> — 안내문 발송 승인이 필요합니다
      </>
    );
  return (
    <>
      {n} 지역 강설 가능성 <b>{rules.pop1}%</b> — 내부 확인용
    </>
  );
}
