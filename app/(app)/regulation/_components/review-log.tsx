"use client";

import { useState } from "react";
import { recordReview, reviewHistory, type ReviewEvent } from "../_lib/review-actions";
import { priority, reviewStatuses, type ReviewSignal } from "../_lib/review-priority";
import { shortDateTime } from "./view";

export function ReviewLog({ signal, id, today }: { signal: ReviewSignal; id: number; today: string }) {
  const grade = priority(signal, today);
  const [rows, setRows] = useState<ReviewEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  async function run(form?: FormData) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = form ? await recordReview(signal.target, id, String(form.get("status")), note)
        : await reviewHistory(signal.target, id);
      if (result.rows) {
        setRows(form ? [...result.rows, ...(rows ?? [])].slice(0, 50) : result.rows);
        if (form) { setNote(""); setMessage("저장했습니다."); }
      } else setMessage(result.error ?? "다시 시도하세요.");
    } catch {
      setMessage("연결을 확인한 후 이력을 다시 조회하세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-4 border-t border-line-soft pt-3 text-body" onToggle={(e) => {
      if (e.currentTarget.open && !rows && !busy) void run();
    }}>
      <summary className="cursor-pointer font-semibold text-brand-navy">
        검토·조치 이력 · {grade.level} ({grade.reason}){rows?.[0] && " · " + rows[0].status}
      </summary>
      <div role="status" className="mt-2 text-sub">{busy ? "처리 중…" : message}</div>
      {rows && (
        <form onSubmit={(e) => { e.preventDefault(); void run(new FormData(e.currentTarget)); }}>
          <select aria-label="검토 상태" name="status" className="rounded border border-line p-1" disabled={busy}>
            {reviewStatuses.map((s) => <option key={s}>{s}</option>)}
          </select>
          <textarea aria-label="검토 및 조치 내용" placeholder="검토 근거 또는 조치 내용 (최대 500자)" required maxLength={500}
            className="my-2 block w-full rounded border border-line p-2" value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
          <button className="rounded bg-brand-navy px-3 py-1 text-white disabled:opacity-50" disabled={busy || !note.trim()}>기록 추가</button>
        </form>
      )}
      <button type="button" className="my-2 text-sub underline" disabled={busy} onClick={() => void run()}>최근 이력 새로고침</button>
      {rows?.length === 0 && <p>아직 기록이 없습니다.</p>}
      {rows?.length === 50 && <p>최근 50건</p>}
      {rows?.map(r => <div key={r.id} className="border-t border-line-soft py-2">
        <strong>{r.status}</strong> <span className="text-sub text-muted">{shortDateTime(r.created_at)} · {r.reviewer}</span>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{r.note}</p>
      </div>)}
    </details>
  );
}
