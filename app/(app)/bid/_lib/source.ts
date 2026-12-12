/**
 * collection_runs 표에 남기는 입찰 수집의 출처 이름.
 * 수집 코드(collect.ts)와 화면 조회(queries.ts)가 같이 쓴다. 조회 쪽이 collect.ts를 불러오면
 * 수집 전체(DB 클라이언트 포함)가 따라 들어와, 환경설정·뉴스처럼 입찰 함수를 쓰는 곳까지 무거워진다.
 */
export const BID_SOURCE = "g2b-bids";
