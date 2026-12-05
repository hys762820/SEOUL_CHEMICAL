// 원형(도넛) 차트. 조각마다 2px 틈, 가운데 큰 숫자, 옆에 범례(이름·건수 글자). 마우스를 올리면 조각 이름·건수가 뜬다.
// 색은 홈 차트 색 순서(검증함: 색약 구분 통과, 흰 바탕 대비가 낮은 색이 있어 범례에 글자로 이름·건수를 함께 쓴다).

/** 품목 색 순서(고정). 5번째부터는 '그 밖' 회색으로 묶는다 */
export const SERIES = ["#1c96cc", "#f47230", "#00b894", "#6a4ce2"] as const;
export const OTHER = "#c3cad8";

export type Slice = { label: string; value: number; color: string };

export function Donut({ slices, center, centerSub, size = 132 }: { slices: Slice[]; center: string; centerSub: string; size?: number }) {
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((n, s) => n + s.value, 0);
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${center} ${centerSub}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f6" strokeWidth={stroke} />
        {total > 0 &&
          slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const dash = Math.max(len - gap, 0.01);
              const el = (
                <circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  className="transition-opacity hover:opacity-80"
                >
                  <title>{`${s.label} ${s.value}건`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className="text-[26px] leading-none font-extrabold text-ink tabular-nums">{center}</span>
        <span className="mt-1 text-[11.5px] font-semibold text-faint">{centerSub}</span>
      </div>
    </div>
  );
}

/** 범례: 색 점 + 이름 + 건수(글자) */
export function Legend({ slices }: { slices: Slice[] }) {
  return (
    <ul className="grid gap-1.5">
      {slices.map((s) => (
        <li key={s.label} className="flex items-center gap-2 text-[12.5px]">
          <span className="size-2.5 flex-none rounded-[3px]" style={{ background: s.color }} aria-hidden="true" />
          <span className="min-w-0 truncate text-muted">{s.label}</span>
          <span className="ml-auto font-bold text-ink tabular-nums">{s.value}건</span>
        </li>
      ))}
    </ul>
  );
}

/** 진행 원(배송 끝난 비율 등). 0~1 */
export function Ring({ ratio, center, centerSub, size = 112, color = "#1c96cc" }: { ratio: number; center: string; centerSub: string; size?: number; color?: string }) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const len = Math.min(Math.max(ratio, 0), 1) * c;
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f6" strokeWidth={stroke} />
        {len > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${len} ${c - len}`} />}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-[22px] leading-none font-extrabold text-ink tabular-nums">{center}</span>
        <span className="mt-1 text-[11px] font-semibold text-faint">{centerSub}</span>
      </div>
    </div>
  );
}
