// 팝업 창의 겉모습 규격(2026-12-13 팝업 창 통일, 겉모습만). 값은 견적 Modal(app/(app)/quote/_components/modal.tsx)에서 가져왔다.
// 모양만 담는다. 창이 열리고 닫히는 방식(✕·Esc·바깥 누르기)과 창 폭은 각 창이 정한다.
//   바탕: 남색 45%, 흐림 없음 · 창: 모서리 16px, 그림자 하나 · 여백 24px · 제목 18px 굵게 · ✕ 34px 칸
// 기상 탭은 아직 적용하지 않았다(추후).

/** div로 만든 창의 바깥 바탕(`fixed inset-0 …`에 붙인다) */
export const DIALOG_OVERLAY = "bg-[rgba(10,20,35,0.45)]";

/** 브라우저 <dialog>의 바탕 */
export const DIALOG_BACKDROP = "backdrop:bg-[rgba(10,20,35,0.45)]";

/** 흰 창 */
export const DIALOG_PANEL = "rounded-2xl bg-white shadow-[0_20px_50px_rgba(0,0,0,0.25)]";

/** 창 안 여백 */
export const DIALOG_PAD = "p-6";

/** 창 제목(색은 창이 정한다. 경고는 빨강) */
export const DIALOG_TITLE = "text-card leading-snug font-bold";

/** 제목 오른쪽 ✕ 단추 */
export const DIALOG_CLOSE =
  "grid size-[34px] flex-none cursor-pointer place-items-center rounded-[9px] text-muted hover:bg-[#eef1f5] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky";
