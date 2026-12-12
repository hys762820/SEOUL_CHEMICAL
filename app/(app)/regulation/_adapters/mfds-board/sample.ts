// 샘플 구현: 식약처 게시판(시험용, 바깥 요청 없음). 가짜 글 번호·제목.

import type { MfdsBoard, MfdsBoardAdapter, MfdsPost } from "./types";

const SAMPLE: MfdsPost[] = [
  { board: "ntc0003", seq: "900001", title: "(샘플) 검사명령 대상 수입식품등 재지정 알림", postedOn: "2026-12-01", url: "https://www.mfds.go.kr/brd/m_74/view.do?seq=900001", summary: "샘플 요약" },
  { board: "ntc0004", seq: "900002", title: "(샘플) 국내 반입차단 대상 원료 성분 지정 공고", postedOn: "2026-12-02", url: "https://www.mfds.go.kr/brd/m_76/view.do?seq=900002", summary: "샘플 요약" },
];

export function createSampleMfdsBoardAdapter(): MfdsBoardAdapter {
  let calls = 0;
  const of = (board: MfdsBoard) => {
    calls++;
    return SAMPLE.filter((p) => p.board === board);
  };
  return {
    source: "sample",
    rss: async (board) => of(board),
    list: async (board, q) => (q.page === 1 ? of(board).map((p) => ({ ...p, summary: null })) : []),
    calls: () => calls,
  };
}
