// 알림 글의 모양(2026-12-13 확인·오류 알림 겉모습 통일). 모양만 담는다: 언제 보이는지·문장·자리는 각 화면이 정한다.
// - NOTICE_ERROR: 단추를 눌렀는데 실패했을 때 한 줄. 앞에 <WarnIcon />(lib/shared/ui/warn-icon.tsx)를 둔다.
// - NOTICE_ERROR_NAVY: 같은 모양, 남색. 규제와 환경설정의 규제 갈래만(regulation.md: 빨간색 없음).
// - NOTICE_FIELD: 입력 칸 아래 형식 오류. 그림 없이 보통 굵기.
// - NOTICE_BOX: 목록·화면 전체가 실패했을 때 옅은 빨강 상자.
// - NOTICE_OK: 추가·저장이 끝났을 때 한 줄.
// 기상 탭은 아직 적용하지 않았다(추후).

export const NOTICE_ERROR = "flex items-start gap-1.5 text-body font-semibold text-red-700";
export const NOTICE_ERROR_NAVY = "flex items-start gap-1.5 text-body font-semibold text-brand-navy";
export const NOTICE_FIELD = "text-body text-red-700";
export const NOTICE_BOX = "rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-body text-red-700";
export const NOTICE_OK = "text-body font-semibold text-[#1e7a3c]";
