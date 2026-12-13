"use client";

// 운영 관리 → 문자 수신거부 탭 맨 위 한 줄: 지연 안내 기준 [30]분.
// 고객에게 알려 준 도착 시각보다 이만큼 넘게 늦어지면 그 배송지에 '지연' 문자를 1번 보낸다. 규칙은 _lib/driver-core.ts lateCheck

import { NOTICE_ERROR, NOTICE_OK } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useState } from "react";
import { loadLateMsgMin, saveLateMsgMin } from "../link-actions";
import { LATE_MSG_MAX_MIN, LATE_MSG_MIN_MIN } from "../_lib/driver-core";
import { input } from "./ui";

export function LateMsgRow() {
  const [saved, setSaved] = useState<number | null>(null);
  const [val, setVal] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    void loadLateMsgMin().then((r) => {
      if (off) return;
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setSaved(r.min);
      setVal(String(r.min));
    });
    return () => {
      off = true;
    };
  }, []);

  async function commit() {
    if (saved == null) return;
    const n = Number(val.trim());
    if (!(Number.isInteger(n) && n >= LATE_MSG_MIN_MIN && n <= LATE_MSG_MAX_MIN)) {
      setVal(String(saved));
      return setMsg({ ok: false, text: `${LATE_MSG_MIN_MIN}~${LATE_MSG_MAX_MIN}분 사이로 넣어 주세요` });
    }
    if (n === saved) return;
    setBusy(true);
    const r = await saveLateMsgMin(n).catch(() => ({ ok: false as const, error: "저장하지 못했습니다" }));
    setBusy(false);
    if (r.ok) {
      setSaved(n);
      setMsg({ ok: true, text: "저장했어요" });
    } else {
      setVal(String(saved));
      setMsg({ ok: false, text: r.error });
    }
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-canvas px-4 py-2.5 text-body">
      <b className="text-ink">지연 안내 문자</b>
      <label className="flex items-center gap-1.5 text-ink">
        기준
        <input
          className={`${input} h-8 w-[64px] text-right tabular-nums`}
          inputMode="numeric"
          value={val}
          disabled={saved == null || busy}
          aria-label="지연 안내 기준 (분)"
          onChange={(e) => {
            setVal(e.target.value);
            setMsg(null);
          }}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        분
      </label>
      {msg && (
        // 좁은 줄이라 글 크기는 13px 그대로
        <span className={`${msg.ok ? NOTICE_OK : NOTICE_ERROR} !text-sub`}>
          {!msg.ok && <WarnIcon />}
          <span>{msg.text}</span>
        </span>
      )}
    </div>
  );
}
