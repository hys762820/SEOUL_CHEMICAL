// 샘플 구현: 사이트에 요청하지 않고 받아 둔 목록 JSON 글자(또는 펼친 값)를 돌려준다(시험·dry-run 용).

import { parseEufaList } from "./parse";
import type { EufaAdapter, EufaItem } from "./types";

export function createEufaSample(data: { json?: string; items?: EufaItem[]; error?: Error; categories?: Record<string, string> | Error }): EufaAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async list() {
      calls += 1;
      if (data.error) throw data.error;
      return data.items ?? (data.json ? (parseEufaList(data.json) ?? []) : []);
    },
    async categories() {
      calls += 1;
      if (data.categories instanceof Error) throw data.categories;
      return data.categories ?? {};
    },
  };
}
