import { expect, it, vi } from "vitest";
import { collectEuMeasures } from "./eu-measures";
import { matchCnBody } from "./cn-body";
import { overseasTerms } from "./overseas-names";
import { vanbanDateFromGazette } from "./vn-congbao";
vi.mock("@/lib/shared/collection-runs", () => ({ recordCollectionRun: vi.fn() }));
import { retryMissingTitles } from "./overseas-translate";

it("시간이 부족하면 EU 미조회 조합을 종료 판단에서 제외한다", async () => {
  const fetchMeasures = vi.fn(async () => []);
  const adapter = { measuresLastUpdate: async () => "v1", fetchMeasures };
  const remaining = vi.fn().mockReturnValueOnce(60000).mockReturnValue(2000);
  const r = await collectEuMeasures(adapter as never, { remaining } as never, [{ hs6: "123456" }] as never, null);
  expect(fetchMeasures).toHaveBeenCalledTimes(1);
  expect(r.failedCombos).toHaveLength(2);
  expect(r.failedCombos.every(x => x.startsWith("123456 "))).toBe(true);
});

it("품질 실패한 제목만 원래 위치에 채운다", async () => {
  const ko = [null, "기존", null];
  const retry = vi.fn(async () => ["첫째", null]);
  await retryMissingTitles(["a", "b", "c"], ko, retry);
  expect(retry).toHaveBeenCalledWith(["a", "c"]);
  expect(ko).toEqual(["첫째", "기존", null]);
});

it("베트남 전자관보와 정확히 같은 문서의 빈 시행일만 보완한다", () => {
  const row = { id: 1, docType: "12/2026/NĐ-CP", item_nos: null, matched_terms: null };
  const date = "2026-12-10";
  expect(vanbanDateFromGazette(row, row.docType + " · Nghị định", date)).toBe(date);
  expect(vanbanDateFromGazette({ ...row, ambiguous: true }, row.docType, date)).toBeNull();
  expect(vanbanDateFromGazette({ ...row, effectiveOn: date }, row.docType, date)).toBeNull();
  expect(vanbanDateFromGazette(row, "12/2025/NĐ-CP", date)).toBeNull();
});

it("중국어 본문에서 인산염과 인산, 글리세린과 유도체를 구별한다", () => {
  const names = [4, 19, 23, 24].flatMap(no => overseasTerms(no, "zh").map(zh => ({ no, zh })));
  const hits = (s: string) => matchCnBody("", s, names).nameHits.map(n => n.no);
  expect(hits("磷酸一铵、磷酸二铵")).toEqual([23, 24]);
  expect(matchCnBody("关于化肥出口检验", "", names)).toMatchObject({ ruleHits: ["出口检验"], nameHits: [] });
  expect(matchCnBody("化肥", "钢铁出口许可", names).ruleHits).toEqual([]);
  expect(hits("甘油三酯")).toEqual([]);
  expect(hits("磷酸、丙三醇")).toEqual([4, 19]);
});
