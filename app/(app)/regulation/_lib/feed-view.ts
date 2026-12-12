// 사료검사기준 별표 5(2026-12-09, 80단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB·pdf 없음). 읽기·비교는 feed-inspection.ts.

export const FEED_RULE = "사료검사기준";
export const FEED_TABLE_LABEL = "사료검사기준 별표 5";
/** 변경 내역 줄 field(추가 = 새로 수입신고 대상, 삭제 = 대상에서 빠짐) */
export const FEED_IMPORT_FIELD = "사료 수입신고 대상(사료검사기준 별표 5)";
export const isFeedImportField = (field: string) => field.replace(/^\[과거 이력\] /, "") === FEED_IMPORT_FIELD;
/** 별표를 못 열었을 때 "고시 개정" 줄 둘째 줄에 붙이는 안내(law-note.ts 가 둘째 줄로 알아본다) */
export const FEED_OPEN_FAIL_NOTE = "별표 5(수입신고대상 사료의 품목)를 열지 못했습니다. 원문에서 우리 품목 HS 가 있는지 확인하세요.";
