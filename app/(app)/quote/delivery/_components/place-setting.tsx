"use client";

// 운영 관리 → 기사 관리 맨 위 한 줄: 도착 위치 확인 기준 거리 [1.5] km (모든 기사님 같음). 켜고 끄기는 기사님 카드마다. 규칙은 _lib/place-check.ts

import { NOTICE_ERROR, NOTICE_OK } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useState } from "react";
import { loadPlaceSetting, savePlaceSetting } from "../actions";
import { parseKm, PLACE_MAX_KM, PLACE_MIN_KM, type PlaceSetting } from "../_lib/place-check";
import { input } from "./ui";

export function PlaceSettingRow() {
  const [s, setS] = useState<PlaceSetting | null>(null);
  const [km, setKm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    void loadPlaceSetting().then((r) => {
      if (off) return;
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setS(r.setting);
      setKm(String(r.setting.km));
    });
    return () => {
      off = true;
    };
  }, []);

  async function save(next: PlaceSetting) {
    const before = s;
    setS(next);
    setKm(String(next.km));
    setBusy(true);
    const r = await savePlaceSetting(next).catch(() => ({ ok: false as const, error: "저장하지 못했습니다" }));
    setBusy(false);
    if (r.ok) setMsg({ ok: true, text: "저장했어요" });
    else {
      setS(before);
      setKm(before ? String(before.km) : "");
      setMsg({ ok: false, text: r.error });
    }
  }
  function commitKm() {
    if (!s) return;
    const n = parseKm(km);
    if (n == null) {
      setKm(String(s.km));
      return setMsg({ ok: false, text: `${PLACE_MIN_KM}~${PLACE_MAX_KM}km 사이로 넣어 주세요` });
    }
    if (n !== s.km) void save({ ...s, km: n });
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-canvas px-4 py-2.5 text-body">
      <b className="text-ink">도착 위치 확인</b>
      <label className="flex items-center gap-1.5 text-ink">
        기준 거리
        <input
          className={`${input} h-8 w-[72px] text-right tabular-nums`}
          inputMode="decimal"
          value={km}
          disabled={!s || busy}
          aria-label="기준 거리 (km)"
          onChange={(e) => {
            setKm(e.target.value);
            setMsg(null);
          }}
          onBlur={commitKm}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        km
      </label>
      <span className="text-sub text-muted">
        켜고 끄기는 기사님 카드마다. <b>켜기 전에 기사님 위치 동의를 받으세요.</b>
      </span>
      {msg && (
        <span className={msg.ok ? NOTICE_OK : NOTICE_ERROR}>
          {!msg.ok && <WarnIcon />}
          <span>{msg.text}</span>
        </span>
      )}
    </div>
  );
}
