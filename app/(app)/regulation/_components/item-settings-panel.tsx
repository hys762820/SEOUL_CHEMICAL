"use client";

// 품목 펼친 곳의 설정: 알림 받기, 후보 코드마다 지금 코드·켜기/끄기·[바꾸기](같은 6자리 드롭다운 → 미리 보기 → 저장),
// [원래대로], 최근 바꾼 기록 5줄. 서버 동작은 item-actions.ts(모두 로그인 확인 먼저).

import { useState, useTransition } from "react";
import {
  previewCodeAction,
  resetItemCodesAction,
  saveCodeAction,
  setItemAlertsAction,
  toggleCodeAction,
} from "../_lib/item-actions";
import type { PreviewResult, RequirementView } from "../_lib/item-actions";
import type { SettingLogRow } from "../_lib/item-settings";
import type { SlotView } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";

type Props = {
  itemNo: number;
  alertsEnabled: boolean;
  codesChanged: boolean;
  slots: SlotView[];
  log: SettingLogRow[];
};

type Message = { ok: boolean; text: string } | null;

export function ItemSettingsPanel({ itemNo, alertsEnabled, codesChanged, slots, log }: Props) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);
  const enabledCount = slots.filter((s) => s.enabled).length;

  const run = (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    startTransition(async () => {
      const r = await fn();
      setMessage(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    });

  return (
    <section className="rounded-lg border border-line-soft bg-canvas px-3 py-2.5">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h3 className="text-[12.5px] font-bold text-brand-navy">조회 설정</h3>
        <Switch
          on={alertsEnabled}
          label={alertsEnabled ? "알림 받기 켜짐" : "알림 받기 꺼짐"}
          disabled={pending}
          onClick={() => run(() => setItemAlertsAction(itemNo, !alertsEnabled))}
        />
        <button
          type="button"
          disabled={pending || !codesChanged}
          onClick={() => run(() => resetItemCodesAction(itemNo))}
          className="ml-auto rounded-md border border-line bg-white px-2 py-1 text-[12px] text-muted hover:border-brand-navy hover:text-brand-navy disabled:opacity-40"
          title={codesChanged ? "HS 10자리를 items.ts 기본 후보로 되돌립니다" : "이미 기본값입니다"}
        >
          원래대로
        </button>
      </div>

      <ul className="space-y-1.5">
        {slots.map((s) => (
          <SlotRow
            key={s.default}
            itemNo={itemNo}
            slot={s}
            lastEnabled={s.enabled && enabledCount <= 1}
            usedCodes={slots.map((x) => x.code)}
            pending={pending}
            run={run}
            setMessage={setMessage}
          />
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

function SlotRow({
  itemNo,
  slot,
  lastEnabled,
  usedCodes,
  pending,
  run,
  setMessage,
}: {
  itemNo: number;
  slot: SlotView;
  lastEnabled: boolean;
  usedCodes: string[]; // 같은 품목의 다른 후보가 쓰는 코드는 고를 수 없다
  pending: boolean;
  run: (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) => void;
  setMessage: (m: Message) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewing, startPreview] = useTransition();
  const changed = slot.code !== slot.default;
  const options = slot.options.filter((o) => !usedCodes.includes(o.code));

  const doPreview = () =>
    startPreview(async () => {
      setPreview(null);
      setPreview(await previewCodeAction(itemNo, slot.default, choice));
    });

  return (
    <li className={`rounded-md bg-white px-2.5 py-1.5 text-[13px] ${slot.enabled ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-ink tabular-nums">{slot.code}</span>
        <span className="text-muted">{slot.codeName || slot.defaultLabel || "-"}</span>
        {changed && <span className="text-[11.5px] text-faint">원래 {slot.default}</span>}
        {!slot.inHsList && (
          <span className="rounded-full border border-brand-navy px-2 py-0.5 text-[11px] font-semibold text-brand-navy">
            HS 목록에 없음
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <Switch
            on={slot.enabled}
            label={slot.enabled ? "조회 켜짐" : "조회 꺼짐"}
            disabled={pending || lastEnabled}
            title={lastEnabled ? "후보는 최소 1개 켜 두어야 합니다" : undefined}
            onClick={() => run(() => toggleCodeAction(itemNo, slot.default, !slot.enabled))}
          />
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setEditing(!editing);
              setPreview(null);
              setChoice("");
              setMessage(null);
            }}
            className="rounded-md border border-line px-2 py-0.5 text-[12px] text-brand-navy hover:border-brand-navy disabled:opacity-40"
          >
            {editing ? "닫기" : "바꾸기"}
          </button>
        </span>
      </div>

      {editing && options.length === 0 && (
        <p className="mt-2 border-t border-line-soft pt-2 text-[12.5px] text-muted">
          같은 앞 6자리({slot.code.slice(0, 6)}) 아래에 고를 수 있는 다른 코드가 없습니다. (이 품목의 다른 후보가 쓰는 코드는 뺐습니다)
        </p>
      )}
      {editing && options.length > 0 && (
        <div className="mt-2 border-t border-line-soft pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={choice}
              onChange={(e) => {
                setChoice(e.target.value);
                setPreview(null);
              }}
              className="max-w-full rounded-md border border-line bg-white px-2 py-1 text-[12.5px] focus:border-brand-sky"
            >
              <option value="">{slot.code.slice(0, 6)} 아래 코드 고르기</option>
              {options
                .map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} {o.nameKo}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!choice || previewing}
              onClick={doPreview}
              className="rounded-md border border-brand-navy px-2.5 py-1 text-[12.5px] font-semibold text-brand-navy disabled:opacity-40"
            >
              {previewing ? "조회 중" : "미리 보기"}
            </button>
          </div>

          {preview && !preview.ok && <p className="mt-2 text-[12.5px] font-semibold text-brand-navy">{preview.error}</p>}
          {preview && preview.ok && (
            <div className="mt-2">
              {preview.noRequirement && (
                <p className="mb-2 rounded-md border border-[#e0a100] bg-[#fff7e0] px-3 py-1.5 text-[12.5px] font-semibold text-[#7a5200]">
                  이 코드는 세관장확인 요건이 없어요. 맞는 코드인지 확인해 주세요.
                </p>
              )}
              <div className="grid gap-2 md:grid-cols-2">
                <ReqList title={`지금 ${slot.code}`} reqs={preview.current} />
                <ReqList title={`바꾸면 ${preview.code} ${preview.codeName}`} reqs={preview.next} />
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const r = await saveCodeAction(itemNo, slot.default, preview.code);
                    if (r.ok) {
                      setEditing(false);
                      setPreview(null);
                    }
                    return r;
                  })
                }
                className="mt-2 rounded-md bg-brand-navy px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
              >
                {pending ? "저장 중" : "이 코드로 저장"}
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function ReqList({ title, reqs }: { title: string; reqs: RequirementView[] }) {
  return (
    <div className="rounded-md border border-line-soft px-2.5 py-1.5">
      <p className="mb-1 text-[12px] font-semibold text-muted">{title}</p>
      {reqs.length === 0 ? (
        <p className="text-[12.5px] text-faint">요건 없음</p>
      ) : (
        <ul className="space-y-1 text-[12.5px]">
          {reqs.map((r, i) => (
            <li key={i} className="flex flex-wrap items-center gap-1.5">
              <span className="text-ink">{r.lawName}</span>
              <span className="text-faint">/ {r.agencyName} / {r.documentName}</span>
              <AppliesBadge applies={r.applies} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Switch({
  on,
  label,
  disabled,
  title,
  onClick,
}: {
  on: boolean;
  label: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      title={title}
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
