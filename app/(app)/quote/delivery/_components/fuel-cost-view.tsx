"use client";

// 오늘 예상 운송비 (기름값). 노선 거리 ÷ 연비 × 오늘 경유가.
// 경유가는 오피넷(키가 있을 때) → 직접 입력 → 샘플 순서로 쓴다.

import { useEffect, useMemo, useState } from "react";
import { todayDieselPrice } from "../actions";
import { loadFuelSettings, saveFuelSettings, tripFuel, type FuelSettings } from "../_lib/fuel-cost";
import type { RoutedVehicle } from "../_lib/types";
import { badge, btn, input, sectionTitle } from "./ui";

type Price = Awaited<ReturnType<typeof todayDieselPrice>>;
const won = (n: number) => `${Math.round(n).toLocaleString()}원`;

export function FuelCostView({ vehicles }: { vehicles: RoutedVehicle[] }) {
  const [price, setPrice] = useState<Price | null>(null);
  const [settings, setSettingsState] = useState<FuelSettings>(() => loadFuelSettings());
  const [manualText, setManualText] = useState(() => (settings.manualWon ? String(settings.manualWon) : ""));

  useEffect(() => {
    let alive = true;
    todayDieselPrice()
      .then((p) => alive && setPrice(p))
      .catch(() => alive && setPrice(null));
    return () => {
      alive = false;
    };
  }, []);

  function setSettings(next: FuelSettings) {
    setSettingsState(next);
    saveFuelSettings(next);
  }

  const useManual = settings.manualWon != null && settings.manualWon > 0;
  const wonPerL = useManual ? settings.manualWon! : (price?.dieselWon ?? 0);
  const rows = useMemo(
    () =>
      vehicles.map((v) => {
        const m = v.legs.reduce((sum, l) => sum + l.distanceM, 0);
        return { v, km: m / 1000, ...tripFuel(m, settings.kmPerL, wonPerL) };
      }),
    [vehicles, settings.kmPerL, wonPerL],
  );
  const total = rows.reduce((s, r) => s + r.won, 0);
  const totalKm = rows.reduce((s, r) => s + r.km, 0);

  return (
    <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
      <h2 className={sectionTitle}>
        오늘 예상 운송비 (기름값)
        <span className={badge.differ}>참고용 · 회사 확인 대기</span>
        {useManual ? (
          <span className={badge.neutral}>경유가 직접 입력</span>
        ) : price?.live ? (
          <span className={badge.ok}>오피넷 자동</span>
        ) : (
          <span className={badge.neutral}>API 키 미삽입 · 샘플 경유가</span>
        )}
        {price && <span className={badge.info}>총 {won(total)}</span>}
      </h2>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
        <span>
          경유{" "}
          <b className="text-ink">{wonPerL ? `${wonPerL.toLocaleString()}원/L` : "불러오는 중…"}</b>
          {!useManual && price && (
            <>
              {" "}
              · {price.source}
              {price.date && ` · ${price.date}`}
              {price.diffWon != null && ` · 전일 대비 ${price.diffWon > 0 ? "+" : ""}${price.diffWon}원`}
            </>
          )}
        </span>
        <label className="flex items-center gap-1.5">
          직접 입력
          <input
            className={`${input} w-24 text-right`}
            inputMode="numeric"
            placeholder={price ? String(price.dieselWon) : ""}
            value={manualText}
            onChange={(e) => setManualText(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => setSettings({ ...settings, manualWon: manualText ? Number(manualText) : null })}
            aria-label="경유가 직접 입력 (원/L)"
          />
          원/L
          {useManual && (
            <button
              type="button"
              className={btn.small}
              onClick={() => {
                setManualText("");
                setSettings({ ...settings, manualWon: null });
              }}
            >
              자동으로
            </button>
          )}
        </label>
        <label className="flex items-center gap-1.5">
          연비
          <input
            className={`${input} w-16 text-right`}
            inputMode="decimal"
            value={settings.kmPerL}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n) && n >= 0) setSettings({ ...settings, kmPerL: n });
            }}
            aria-label="연비 (km/L)"
          />
          km/L
        </label>
      </div>
      {price?.error && <p className="mb-2 text-[12px] text-[#b42318]">{price.error} → 샘플 값으로 계산했습니다. 직접 입력하면 그 값을 씁니다.</p>}
      {!useManual && price && !price.live && !price.error && (
        <p className="mb-2 text-[12px] text-[#8a5a00]">
          OPINET_API_KEY 가 없어 샘플 경유가로 계산했습니다. 실제 값은 직접 입력하거나, 키를 넣으면 오피넷 전국 평균가를 자동으로 씁니다.
        </p>
      )}
      <table className="w-full text-[12.5px]">
        <thead className="text-left text-faint">
          <tr>
            <th className="py-1 font-semibold">노선</th>
            <th className="py-1 text-right font-semibold">거리</th>
            <th className="py-1 text-right font-semibold">연료</th>
            <th className="py-1 text-right font-semibold">연료비</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.v.id} className="border-t border-line-soft">
              <td className="py-1">{r.v.id}</td>
              <td className="py-1 text-right">{r.km.toFixed(1)}km</td>
              <td className="py-1 text-right">{r.liters.toFixed(1)}L</td>
              <td className="py-1 text-right">{price || useManual ? won(r.won) : "—"}</td>
            </tr>
          ))}
          <tr className="border-t border-line font-bold">
            <td className="py-1">합계</td>
            <td className="py-1 text-right">{totalKm.toFixed(1)}km</td>
            <td className="py-1 text-right">{rows.reduce((s, r) => s + r.liters, 0).toFixed(1)}L</td>
            <td className="py-1 text-right">{price || useManual ? won(total) : "—"}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-faint">
        참고용 어림값입니다: 창고 출발 → 배송지 → 창고 복귀 거리 ÷ 연비 × 경유가. 짐 무게별 연비, 통행료, 유가보조금은 넣지 않았습니다. 기름값을 회사가 내는지(용차 운반비에 포함인지) 확인되면 다듬습니다. 경유가 출처: 한국석유공사 오피넷.
      </p>
    </section>
  );
}
