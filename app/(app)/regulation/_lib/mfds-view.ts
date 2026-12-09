// 식약처 공지·공고(2026-12-09, 77단계)·수입식품정보마루(78단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB 없음).
// 변경 내역 줄(regulation_changes): source 'law'(관보 공고와 같은 방식, 새 source 값·migration 없음), field = 아래 이름,
//   name_ko = 글 제목 원문(부적합은 제품명), key = 원문 주소(글 하나·품목 하나마다 한 줄), item_no = 걸린 품목, revised_on = 게시(등록·부적합)일, applies '확인 필요'.
//   after_value = "식품의약품안전처 공고 · 게시 YYYY-MM-DD"(77단계) /
//                 "통관단계 검사지시 · 등록 YYYY-MM-DD · 제조국 프랑스 · 제조회사 NOVACARB"(78단계, 부적합은 끝에 " · 위반 …"). 본문은 저장하지 않는다.

export const MFDS_ORG = "식품의약품안전처";
/** 78단계 출처 표시 */
export const IMPFOOD_SITE = "식품의약품안전처 수입식품정보마루";
/** 매일 확인 실행 기록 출처(collection_runs) */
export const MFDS_RUN_SOURCE = "regulation-mfds";
export const IMPFOOD_RUN_SOURCE = "regulation-impfood";
export const MFDS_NOTICE_FIELD = "식약처 공지";
export const MFDS_ANNOUNCE_FIELD = "식약처 공고";
export const IMPFOOD_ORDER_FIELD = "통관단계 검사지시";
export const IMPFOOD_FAIL_FIELD = "수입식품 부적합";
export const IMPFOOD_BAN_FIELD = "수입금지제품";

/** 77단계 공지·공고 줄 */
export const isMfdsBoardField = (field: string) => field === MFDS_NOTICE_FIELD || field === MFDS_ANNOUNCE_FIELD;
/** 78단계 수입식품정보마루 줄 */
export const isImpfoodField = (field: string) => field === IMPFOOD_ORDER_FIELD || field === IMPFOOD_FAIL_FIELD || field === IMPFOOD_BAN_FIELD;
/** 식약처 글 줄 전체(화면에서 글 제목·원문 주소·걸린 품목 하나로 보여 주는 줄) */
export const isMfdsField = (field: string) => isMfdsBoardField(field) || isImpfoodField(field);
/** 게시판 이름(화면·메일): 공지 / 공고 / 통관단계 검사지시 / 수입식품 부적합 / 수입금지제품 */
export const mfdsBoardWord = (field: string) => (field === MFDS_NOTICE_FIELD ? "공지" : field === MFDS_ANNOUNCE_FIELD ? "공고" : field);
/** 출처 이름(화면 세부 칸·상세) */
export const mfdsSourceName = (field: string) => (isImpfoodField(field) ? IMPFOOD_SITE : MFDS_ORG);
/** 원문 링크 이름 */
export const mfdsLinkLabel = (field: string) => (isImpfoodField(field) ? "수입식품정보마루 원문" : "식약처 원문");
