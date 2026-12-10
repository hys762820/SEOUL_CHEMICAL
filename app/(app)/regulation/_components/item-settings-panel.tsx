// 품목 상세 맨 아래 작은 상자 "조회 설정·기록"(기본 접힘, 읽기만) — 지금 조회하는 HS 10자리, 최근 바꾼 기록 5줄.
// HS 10자리 바꾸기·켜기/끄기·원래대로는 없앴다(팀 결정). 예전에 바꾼 설정(code_slots)이 있으면 그대로 읽어 보여 주고,
// 지난 기록("코드 변경" 등)도 그대로 보여 준다. 번호가 없어지면 추가 품목은 빼고 새 번호로 다시 추가한다.
// 110단계 3번(2026-12-11): 제목 줄의 메일 알림 스위치(AlertSwitch)는 없앴다. 알림 켜고 끄기·품목 추가·빼기는 환경설정 톱니 › 규제에서 한다.

import type { SettingLogRow } from "../_lib/item-settings";
import type { SlotView } from "../_lib/screen-data";

export function ItemSettingsPanel({ slots, log }: { slots: SlotView[]; log: SettingLogRow[] }) {
  return (
    <details className="group rounded-xl border border-line bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl bg-canvas px-4 py-2.5 text-[14px] font-bold text-brand-navy">
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        조회 설정·기록
      </summary>
      <div className="space-y-3 px-4 py-3 text-[14px]">
        <div>
          <h4 className="mb-1 text-[13px] font-semibold text-ink">조회하는 HS 10자리</h4>
          <ul className="space-y-1">
            {slots.map((s) => (
              <li key={s.default} className="flex flex-wrap items-center gap-x-2">
                <b className="text-ink tabular-nums">{s.code}</b>
                {(s.codeName || s.defaultLabel) && <span className="text-ink">{s.defaultLabel || s.codeName}</span>}
                {s.code !== s.default && <span className="text-[12.5px] text-ink">(예전에 {s.default}에서 바꿈)</span>}
                {!s.enabled && <span className="text-[12.5px] text-ink">(예전에 꺼 둠 · 조회 안 함)</span>}
                {!s.inHsList && (
                  <span className="rounded-full border border-brand-navy px-1.5 text-[11.5px] font-semibold text-brand-navy">HS 목록에 없음</span>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-line-soft pt-2">
          <h4 className="mb-1 text-[13px] font-semibold text-ink">바꾼 기록 (최근 5줄)</h4>
          {log.length === 0 ? (
            <p className="text-ink">없음</p>
          ) : (
            <ul className="space-y-0.5 text-[13px] text-ink">
              {log.map((l) => (
                <li key={l.id}>
                  <span className="tabular-nums">{formatDateTime(l.changedAt)}</span> · {l.changedBy || "-"} ·{" "}
                  <b className="text-ink">{l.action}</b> {l.beforeValue ?? ""} → {l.afterValue ?? ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${date} ${time}`;
}
