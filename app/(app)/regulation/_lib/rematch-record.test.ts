// 화학 전반 다시 맞추기 기록·되돌리기 규칙 시험(110단계 3번). DB 를 쓰지 않는다.
import { describe, expect, it } from "vitest";
import { decodeRematchRecord, encodeRematchRecord, mergeRematchRecords, undoRematchUpdate, type RematchRecordRow } from "./rematch-record";

const DOC: RematchRecordRow = { table: "regulation_overseas_docs", id: 11, before: ["화학 전반", "MSIHC"] };
const GZ: RematchRecordRow = { table: "regulation_gazette_notices", id: 7, before: ["화학 전반", "덤핑"] };

describe("기록 글자", () => {
  it("넣은 그대로 읽힌다", () => {
    expect(decodeRematchRecord(encodeRematchRecord([DOC, GZ]))).toEqual([DOC, GZ]);
  });
  it("모양이 틀린 줄·모르는 표·깨진 글자는 버린다", () => {
    expect(decodeRematchRecord(null)).toEqual([]);
    expect(decodeRematchRecord("{깨짐")).toEqual([]);
    expect(decodeRematchRecord('{"t":"regulation_overseas_docs"}')).toEqual([]);
    expect(
      decodeRematchRecord(
        JSON.stringify([
          { t: "settings_toggles", id: 1, m: [] },
          { t: "regulation_overseas_cases", id: "2", m: [] },
          { t: "regulation_overseas_cases", id: 3, m: ["화학 전반", 5] },
          { t: "regulation_overseas_cases", id: 4 },
        ]),
      ),
    ).toEqual([
      { table: "regulation_overseas_cases", id: 3, before: ["화학 전반"] },
      { table: "regulation_overseas_cases", id: 4, before: [] },
    ]);
  });
});

describe("undoRematchUpdate(품목을 뺄 때 한 줄)", () => {
  it("그 품목만 걸린 줄: 번호를 빼고 원래 matched_terms 로(다시 화학 전반 줄)", () => {
    expect(undoRematchUpdate(30, DOC, { itemNos: [30], matchedTerms: ["copper chloride"] })).toEqual({
      item_nos: [],
      matched_terms: ["화학 전반", "MSIHC"],
    });
  });
  it("다른 품목 번호도 있으면 번호만 빼고 matched_terms 는 그대로", () => {
    expect(undoRematchUpdate(30, DOC, { itemNos: [3, 30], matchedTerms: ["a", "b"] })).toEqual({ item_nos: [3], matched_terms: ["a", "b"] });
  });
  it("이미 번호가 없거나 줄이 없으면 바꾸지 않음(다시 빼도 그대로)", () => {
    expect(undoRematchUpdate(30, DOC, { itemNos: [3], matchedTerms: ["a"] })).toBeNull();
    expect(undoRematchUpdate(30, DOC, { itemNos: [], matchedTerms: ["화학 전반"] })).toBeNull();
    expect(undoRematchUpdate(30, DOC, null)).toBeNull();
  });
});

describe("mergeRematchRecords(같은 품목을 뺐다 다시 더한 경우)", () => {
  it("같은 줄은 가장 이른 기록의 원래 값, 다른 줄은 모두", () => {
    const later = { ...DOC, before: ["나중 값"] };
    expect(mergeRematchRecords([[DOC], [later, GZ]])).toEqual([DOC, GZ]);
  });
});
