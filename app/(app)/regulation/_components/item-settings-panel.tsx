"use client";

// 품목 상세의 설정 조각 두 개(서버 동작은 item-actions.ts, 로그인 확인 먼저).
//  - AlertSwitch: 제목 줄 오른쪽 메일 알림 켜기/끄기(지금 동작 그대로). 글자 "메일 알림 · 켜짐 · 현재 모의 발송"(실제 발송이면 "모의 발송" 없음, 2026-12-03).
//  - ItemSettingsPanel: 맨 아래 작은 상자 "조회 설정·기록"(기본 접힘) — 지금 조회하는 HS 10자리(보기만), 최근 바꾼 기록 5줄.
// HS 10자리 바꾸기·켜기/끄기·원래대로는 없앴다(팀 결정). 예전에 바꾼 설정(code_slots)이 있으면 그대로 읽어 보여 주고,
// 지난 기록("코드 변경" 등)도 그대로 보여 준다. 번호가 없어지면 추가 품목은 빼고 새 번호로 다시 추가한다.

import { useState, useTransition } from "react";
import { setItemAlertsAction } from "../_lib/item-actions";
import type { SettingLogRow } from "../_lib/item-settings";
import type { SlotView } from "../_lib/screen-data";

type Message = { ok: boolean; text: string } | null;

export function AlertSwitch({ itemNo, alertsEnabled, mockSend }: { itemNo: number; alertsEnabled: boolean; mockSend: boolean }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);
  const toggle = () =>
    startTransition(async () => {
      const r = await setItemAlertsAction(itemNo, !alertsEnabled);
      setMessage(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    });
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        role="switch"
        aria-checked={alertsEnabled}
        disabled={pending}
        onClick={toggle}
        className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2.5 py-1 text-[13px] font-semibold text-ink hover:border-brand-sky disabled:opacity-50"
      >
        <span className={`inline-block h-4 w-7 rounded-full p-0.5 ${alertsEnabled ? "bg-brand-sky" : "bg-line"}`}>
          <span className={`block h-3 w-3 rounded-full bg-white ${alertsEnabled ? "translate-x-3" : ""}`} />
        </span>
        {`메일 알림 · ${alertsEnabled ? "켜짐" : "꺼짐"}${alertsEnabled && mockSend ? " · 현재 모의 발송" : ""}`}
      </button>
      {message && (
        <span role="status" className={`mt-1 max-w-[260px] text-right text-[12.5px] ${message.ok ? "text-brand-sky" : "font-semibold text-brand-navy"}`}>
          {message.text}
        </span>
      )}
    </span>
  );
}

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
