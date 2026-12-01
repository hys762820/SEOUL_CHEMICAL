"use client";

// 품목 펼친 곳의 설정: 알림 받기 켜기/끄기, 지금 조회하는 HS 10자리(보기만), 최근 바꾼 기록 5줄.
// HS 10자리 바꾸기·켜기/끄기·원래대로는 없앴다(팀 결정). 예전에 바꾼 설정(code_slots)이 있으면 그대로 읽어 보여 주고,
// 지난 기록("코드 변경" 등)도 그대로 보여 준다. 번호가 없어지면 추가 품목은 빼고 새 번호로 다시 추가한다.
// 서버 동작은 item-actions.ts(로그인 확인 먼저).

import { useState, useTransition } from "react";
import { setItemAlertsAction } from "../_lib/item-actions";
import type { SettingLogRow } from "../_lib/item-settings";
import type { SlotView } from "../_lib/screen-data";

type Props = {
  itemNo: number;
  alertsEnabled: boolean;
  slots: SlotView[];
  log: SettingLogRow[];
};

type Message = { ok: boolean; text: string } | null;

export function ItemSettingsPanel({ itemNo, alertsEnabled, slots, log }: Props) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);

  const toggleAlerts = () =>
    startTransition(async () => {
      const r = await setItemAlertsAction(itemNo, !alertsEnabled);
      setMessage(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    });

  return (
    <section className="rounded-lg border border-line-soft bg-canvas px-3 py-2.5">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h3 className="text-[12.5px] font-bold text-brand-navy">조회 설정</h3>
        <Switch on={alertsEnabled} label={alertsEnabled ? "알림 받기 켜짐" : "알림 받기 꺼짐"} disabled={pending} onClick={toggleAlerts} />
      </div>

      <h4 className="mb-1 text-[12px] font-semibold text-faint">조회하는 HS 10자리</h4>
      <ul className="space-y-1">
        {slots.map((s) => (
          <li key={s.default} className={`flex flex-wrap items-center gap-x-2 text-[13px] ${s.enabled ? "" : "text-faint"}`}>
            <b className="tabular-nums">{s.code}</b>
            {(s.codeName || s.defaultLabel) && <span className="text-muted">{s.defaultLabel || s.codeName}</span>}
            {s.code !== s.default && <span className="text-[11.5px] text-faint">(예전에 {s.default}에서 바꿈)</span>}
            {!s.enabled && <span className="text-[11.5px] text-faint">(예전에 꺼 둠 · 조회 안 함)</span>}
            {!s.inHsList && (
              <span className="rounded-full border border-brand-navy px-1.5 text-[11px] font-semibold text-brand-navy">HS 목록에 없음</span>
            )}
          </li>
        ))}
      </ul>

      {message && (
        <p role="status" className={`mt-2 text-[12.5px] ${message.ok ? "text-brand-sky" : "font-semibold text-brand-navy"}`}>
          {message.text}
        </p>
      )}

      <div className="mt-2.5 border-t border-line pt-2">
        <h4 className="mb-1 text-[12px] font-semibold text-faint">바꾼 기록 (최근 5줄)</h4>
        {log.length === 0 ? (
          <p className="text-[12px] text-faint">없음</p>
        ) : (
          <ul className="space-y-0.5 text-[12px] text-muted">
            {log.map((l) => (
              <li key={l.id}>
                <span className="tabular-nums">{formatDateTime(l.changedAt)}</span> · {l.changedBy || "-"} ·{" "}
                <b className="text-ink">{l.action}</b> {l.beforeValue ?? ""} → {l.afterValue ?? ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Switch({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink disabled:opacity-50"
    >
      <span className={`inline-block h-4 w-7 rounded-full p-0.5 ${on ? "bg-brand-sky" : "bg-line"}`}>
        <span className={`block h-3 w-3 rounded-full bg-white ${on ? "translate-x-3" : ""}`} />
      </span>
      {label}
    </button>
  );
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${date} ${time}`;
}
