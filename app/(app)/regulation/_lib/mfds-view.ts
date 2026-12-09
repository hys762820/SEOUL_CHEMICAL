// 식약처 공지·공고(2026-12-09, 77단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB 없음).
// 변경 내역 줄(regulation_changes): source 'law'(관보 공고와 같은 방식, 새 source 값·migration 없음), field = 아래 이름,
//   name_ko = 글 제목 원문, key = 원문 주소(글 하나·품목 하나마다 한 줄), item_no = 걸린 품목, after_value = "식품의약품안전처 공고 · 게시 YYYY-MM-DD",
//   revised_on = 게시일, applies '확인 필요'. 본문은 저장하지 않는다.

export const MFDS_ORG = "식품의약품안전처";
/** 매일 확인 실행 기록 출처(collection_runs) */
export const MFDS_RUN_SOURCE = "regulation-mfds";
export const MFDS_NOTICE_FIELD = "식약처 공지";
export const MFDS_ANNOUNCE_FIELD = "식약처 공고";
export const isMfdsField = (field: string) => field === MFDS_NOTICE_FIELD || field === MFDS_ANNOUNCE_FIELD;
/** 게시판 이름(화면·메일) */
export const mfdsBoardWord = (field: string) => (field === MFDS_NOTICE_FIELD ? "공지" : "공고");
