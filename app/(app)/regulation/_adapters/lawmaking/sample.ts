// 샘플 구현: REGULATION_LAWMAKING_OC 가 없을 때. 감시 법령 이름으로 만든 가짜 예고 두 건(번호는 S 로 시작, 부처·공고번호는 "샘플").

import type { LawmakingAdapter, LawNotice, NoticeDetail } from "./types";

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function today(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 서울 날짜
}

function fakes(open: boolean): LawNotice[] {
  const t = today();
  const base = { mappingId: "0", ministry: "샘플", noticeNo: "샘플", status: "" as const, open };
  return open
    ? [
        {
          ...base,
          kind: "입법",
          seq: "S1",
          announceType: "TYPE5",
          title: "화학물질관리법 시행령 일부개정령안 입법예고",
          lawClass: "대통령령",
          noticedOn: addDays(t, -5),
          startsOn: addDays(t, -5),
          endsOn: addDays(t, 35),
          modifiedOn: addDays(t, -5),
        },
      ]
    : [
        {
          ...base,
          kind: "행정",
          seq: "S2",
          mappingId: "",
          announceType: "TYPE6",
          title: "「식품첨가물의 기준 및 규격」 일부개정고시(안) 행정예고",
          lawClass: "고시",
          noticedOn: addDays(t, -40),
          startsOn: addDays(t, -40),
          endsOn: addDays(t, -20),
          modifiedOn: null,
        },
      ];
}

export function createSampleLawmakingAdapter(): LawmakingAdapter {
  return {
    source: "sample",
    calls: () => 0,
    async listLegislative(q) {
      return fakes(q.open).filter((n) => n.kind === "입법");
    },
    async listAdministrative(q) {
      return fakes(q.open).filter((n) => n.kind === "행정");
    },
    async getDetail(): Promise<NoticeDetail> {
      return { department: "샘플", contentText: "샘플 예고 내용입니다. 실제 예고 내용은 정보공개 신청 계정이 있을 때 받습니다.", files: [] };
    },
  };
}
