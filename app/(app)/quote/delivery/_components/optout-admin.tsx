"use client";

// 문자 수신거부 (배차 운영 관리 · [문자 수신거부] 탭, 주소 끝 #optout).
// 고객 안내 문자 끝 링크에서 [문자 그만 받기]를 누른 번호. 이 번호로는 안내 문자가 안 간다 (driver-link-db.ts).
// [다시 받기]: 잘못 눌렀거나 다시 받겠다고 할 때 푼다. 번호는 끝 4자리만 보인다.

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useState } from "react";
import { loadOptouts, undoOptout } from "../link-actions";
import type { OptoutRow } from "../_lib/optout-db";
import { btn, sectionTitle } from "./ui";

const dateText = (ms: number) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms);

export function OptoutAdmin({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<OptoutRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadOptouts().then((r) => {
      if (!alive) return;
      if (r.ok) {
        setRows(r.rows);
        onCount?.(r.rows.length);
      } else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [onCount]);

  const undo = async (r: OptoutRow) => {
    if (!window.confirm(`${r.apt ?? "배송지"} (끝자리 ${r.tail}) 수신거부를 풀까요?\n다음 안내 문자부터 이 번호로 다시 보냅니다.`)) return;
    setBusy(r.code);
    setError(null);
    const res = await undoOptout(r.code);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    const next = (rows ?? []).filter((x) => x.code !== r.code);
    setRows(next);
    onCount?.(next.length);
  };

  return (
    <section className="rounded-card shadow-card border border-line bg-white px-5 py-4">
      <h2 className={sectionTitle}>
        문자 수신거부
        {rows && rows.length > 0 && <span className="text-body font-semibold text-muted">{rows.length}건</span>}
      </h2>
      <p className="mb-3 text-sub text-muted">
        고객 안내 문자의 [문자 그만 받기]를 누른 번호예요. 이 번호로는 안내 문자를 보내지 않아요. 담당자가 바뀌었으면 이력관리에서 현장 번호를 고치세요.
      </p>
      {error && (
        <p className={`mb-2 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{error}</span>
        </p>
      )}
      {rows == null ? (
        !error && <p className="text-body text-muted">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <p className="text-body text-muted">수신거부 없음</p>
      ) : (
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-line text-left text-sub text-muted">
              <th className="py-1.5 pr-3 font-semibold">배송지</th>
              <th className="py-1.5 pr-3 font-semibold">번호</th>
              <th className="py-1.5 pr-3 font-semibold">거부한 때</th>
              <th className="py-1.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-b border-line-soft last:border-b-0">
                <td className="py-2 pr-3 font-semibold text-ink">{r.apt ?? "(이름 없음)"}</td>
                <td className="py-2 pr-3 tabular-nums text-ink">끝자리 {r.tail}</td>
                <td className="py-2 pr-3 tabular-nums text-muted">{dateText(r.outAt)}</td>
                <td className="py-2 text-right">
                  <button type="button" className={btn.secondary} disabled={busy === r.code} onClick={() => void undo(r)}>
                    {busy === r.code ? "푸는 중…" : "다시 받기"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
