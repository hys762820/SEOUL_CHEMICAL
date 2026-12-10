// 배차 화면에서 같이 쓰는 모양.

const focus = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

export const btn = {
  primary: `cursor-pointer rounded-md bg-brand-navy px-4 py-2 text-[13.5px] font-bold text-white hover:bg-brand-navy-hover disabled:cursor-not-allowed disabled:opacity-40 ${focus}`,
  secondary: `cursor-pointer rounded-md border border-line bg-white px-3 py-1.5 text-[12.5px] font-semibold text-brand-navy hover:bg-brand-sky-pale disabled:cursor-not-allowed disabled:opacity-40 ${focus}`,
  small: `cursor-pointer rounded border border-line bg-white px-2 py-0.5 text-[12px] font-semibold text-muted hover:bg-brand-sky-pale hover:text-brand-navy disabled:cursor-not-allowed disabled:opacity-40 ${focus}`,
};

/** 마우스를 올리면 보이는 지우기 ✕ (부모에 group). 배차 화면 날짜 목록·관리자 모드 날짜 버튼에 같이 쓴다 */
export const hoverX = `absolute -top-2 -right-2 z-[2] inline-flex size-5 cursor-pointer items-center justify-center rounded-full border border-[#f3b4b4] bg-white text-[10px] font-bold text-[#b42318] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:bg-[#b42318] hover:text-white ${focus} focus-visible:opacity-100`;

/**
 * 줄 아무 데나 눌러도 펼치고 접는다 (줄 안의 다른 버튼·입력칸·링크를 누른 것은 빼고).
 * 펼치기 버튼에는 onClick 대신 data-row-toggle 을 붙인다 (키보드 Enter 도 줄로 올라와 같이 동작).
 */
export const rowToggle = (fn: () => void) => (e: { target: EventTarget; currentTarget: EventTarget }) => {
  const hit = (e.target as HTMLElement).closest("button, a, input, select, textarea, label, [role=button]");
  if (hit && hit !== e.currentTarget && !hit.hasAttribute("data-row-toggle")) return;
  fn();
};

export const input = `rounded-md border border-line bg-white px-2 py-1 text-[13px] text-ink ${focus}`;

export const sectionTitle = "mb-3 flex flex-wrap items-center gap-2 text-[16px] font-extrabold text-ink";

export const badge = {
  ok: "rounded bg-[#e6f6ec] px-1.5 py-0.5 text-[11.5px] font-bold text-[#1e7a3c]",
  differ: "rounded bg-[#fff4db] px-1.5 py-0.5 text-[11.5px] font-bold text-[#8a5a00]",
  blocked: "rounded bg-[#fde8e8] px-1.5 py-0.5 text-[11.5px] font-bold text-[#b42318]",
  neutral: "rounded bg-line-soft px-1.5 py-0.5 text-[11.5px] font-bold text-muted",
  issue: "rounded bg-[#fde8e8] px-1.5 py-0.5 text-[11.5px] font-bold text-[#b42318]",
  info: "rounded bg-brand-sky-pale px-1.5 py-0.5 text-[11.5px] font-bold text-brand-navy",
  /** 지하·독차 (혼자 가는 운행): 진한 주황, 다른 표시와 안 겹치게 */
  solo: "rounded bg-[#c2410c] px-1.5 py-0.5 text-[11.5px] font-bold text-white",
  /** 관공서 (혼자 가는 운행, 큰 차만): 진한 남색 */
  gov: "rounded bg-brand-navy px-1.5 py-0.5 text-[11.5px] font-bold text-white",
};

export const VEHICLE_COLORS = [
  "#e03131", "#1971c2", "#2f9e44", "#f08c00", "#7048e8", "#0c8599", "#c2255c",
  "#5c940d", "#e8590c", "#3b5bdb", "#862e9c", "#087f5b", "#d6336c", "#495057",
];

/** 첫 운행 출발 05:00 ~ 12:00, 30분 단위 (그 밖은 직접 입력) */
export const DEPART_OPTIONS = Array.from({ length: (12 - 5) * 2 + 1 }, (_, i) => {
  const t = 5 * 60 + i * 30;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
});

/** 하차 시간 10 ~ 120분, 10분 단위 */
export const UNLOAD_OPTIONS = Array.from({ length: 12 }, (_, i) => (i + 1) * 10);

/** 복귀 마감 14:00 ~ 22:00, 30분 단위 (기본 18:00) */
export const END_OPTIONS = Array.from({ length: (22 - 14) * 2 + 1 }, (_, i) => {
  const t = 14 * 60 + i * 30;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
});
