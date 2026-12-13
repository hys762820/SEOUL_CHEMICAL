// 버튼 모양(UI 통일 2026-12-13, 버튼 통일 시안): 크기 3단계 × 종류 4가지. 기상 탭은 아직 적용하지 않았다(추후).
//   크기  lg 40px: 화면·창의 마지막 결정(저장, 작성 완료, 보내기, 창의 [확인])
//         md 32px: 제목 줄·도구 줄·카드 안. 정하지 않으면 이것
//         sm 28px: 표 안, 빽빽한 줄, 늘 보이지만 눈에 덜 띄어야 할 버튼(작은 보조는 글자도 회색)
//   종류  primary 남색 채움(한 구역에 하나) · outline 남색 테두리(그다음 동작) · secondary 회색 테두리(나머지)
//         quiet 회색 테두리 + 회색 글자(늘 보이지만 눈에 덜 띄어야 할 곳. sm 의 secondary 는 늘 이것)
//         danger 빨간 글자·테두리(지우기·빼기) · dangerFill 빨간 채움(묻는 창의 마지막 [지우기]만)
//   공통  모서리 8px, 글자 14px 굵게(sm 13px), 그림 앞 간격 6px
//         누를 수 없음: 흐림 50% + 금지 표시. 처리 중: aria-busy + 글자 '〈동작〉 중…' + 흐림 50%
// Tailwind 가 글자를 찾아 쓰므로 클래스는 문자열 그대로 적는다(조합해 만들지 않는다).

export type ButtonSize = "lg" | "md" | "sm";
export type ButtonTone = "primary" | "outline" | "secondary" | "quiet" | "danger" | "dangerFill";

const BASE =
  "inline-flex cursor-pointer items-center justify-center rounded-lg border font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress aria-busy:opacity-50";

const SIZE: Record<ButtonSize, string> = {
  lg: "h-10 gap-1.5 px-4 text-body",
  md: "h-8 gap-1.5 px-3 text-body",
  sm: "h-7 gap-1 px-2.5 text-sub",
};

const TONE: Record<ButtonTone, string> = {
  primary: "border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover",
  outline: "border-brand-navy bg-white text-brand-navy hover:bg-brand-sky-pale",
  secondary: "border-line bg-white text-ink hover:bg-brand-sky-pale hover:text-brand-navy",
  quiet: "border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy",
  danger: "border-red-200 bg-white text-red-700 hover:bg-red-50",
  dangerFill: "border-red-700 bg-red-700 text-white hover:bg-red-800",
};

/** 버튼 클래스. 예: buttonClass("md", "primary") */
export function buttonClass(size: ButtonSize = "md", tone: ButtonTone = "secondary"): string {
  const look = TONE[size === "sm" && tone === "secondary" ? "quiet" : tone];
  return `${BASE} ${SIZE[size]} ${look}`;
}
