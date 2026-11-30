// 샘플 구현: API 키가 없을 때 쓰는 가짜 응답.
// 법령 이름은 공개 고시 내용이고, 나머지 칸은 "샘플"로 채운다.

import { assertHsCode } from "./types";
import type { CustomsRequirement, CustomsRequirementsAdapter } from "./types";

const SAMPLE_LAWS: Record<string, string[]> = {
  // 과망간산칼륨
  "2841610000": ["마약류 관리에 관한 법률", "화학물질관리법"],
};

export function createSampleAdapter(): CustomsRequirementsAdapter {
  return {
    source: "sample",
    async getRequirements(hsCode: string): Promise<CustomsRequirement[]> {
      assertHsCode(hsCode);
      return (SAMPLE_LAWS[hsCode] ?? []).map((lawName) => ({
        hsCode,
        lawCode: "샘플",
        lawName,
        agencyCode: "샘플",
        agencyName: "샘플",
        documentName: "샘플",
        startDate: "샘플",
      }));
    },
  };
}
