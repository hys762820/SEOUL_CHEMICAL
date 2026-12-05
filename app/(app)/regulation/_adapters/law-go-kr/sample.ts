// 샘플 구현: REGULATION_LAW_OC가 없을 때. 감시 이름이면 고정된 가짜 판 하나를 돌려준다(번호·날짜는 "샘플").

import type { AdmrulDetail, BodyText, DownloadedFile, LawAdapter, LawKind, LawVersion } from "./types";

function fake(kind: LawKind, name: string): LawVersion {
  // 이름으로 만든 가짜 ID. 실제 법령ID와 겹치지 않게 S로 시작한다.
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 1_000_000;
  return {
    kind,
    lawKey: `S${h}`,
    name,
    lawType: kind === "law" ? (name.endsWith("시행령") ? "대통령령" : name.endsWith("시행규칙") ? "부령" : "법률") : "고시",
    versionKey: `S${h}-1`,
    promulgatedOn: "2026-01-01",
    promulgationNo: "샘플",
    revisionType: "샘플",
    effectiveOn: "2026-01-01",
    ministry: "샘플",
    status: "현행",
  };
}

export function createSampleLawAdapter(): LawAdapter {
  return {
    source: "sample",
    async searchCurrent(kind: LawKind, query: string): Promise<LawVersion[]> {
      // 법령은 같은 이름의 시행령·시행규칙도 함께 돌려준다(실제 API처럼).
      return kind === "law"
        ? [fake(kind, query), fake(kind, `${query} 시행령`), fake(kind, `${query} 시행규칙`)]
        : [fake(kind, query)];
    },
    async searchHistory(kind: LawKind, query: string): Promise<LawVersion[]> {
      return this.searchCurrent(kind, query);
    },
    async getRevisionReason(): Promise<string[]> {
      // 샘플에는 제개정 이유가 없다(보여주지 않음).
      return [];
    },
    async getBaseEffective(): Promise<string | null> {
      return null;
    },
    async getBodyText(): Promise<BodyText> {
      // 샘플에는 본문 글자가 없다(덤핑방지관세 칸은 "원문 확인"으로 보인다).
      return { articles: "", addenda: "", tables: "" };
    },
    async getAdmrulDetail(serialNo: string): Promise<AdmrulDetail> {
      // 샘플에는 별표·첨부파일이 없다.
      return { serialNo, name: "샘플", promulgatedOn: null, promulgationNo: "샘플", byl: [], attachments: [] };
    },
    async downloadFile(): Promise<DownloadedFile> {
      throw new Error("샘플 구현에서는 파일을 받을 수 없습니다(REGULATION_LAW_OC 없음).");
    },
  };
}
