import { expect, it } from "vitest";
import { matchNoticeLaw } from "./law-notices";
import { noticeGaps, NOTICE_RUN_SOURCE } from "./notice-screen";
import { failureKeys } from "./failure-streak";
import { missingCoreItems } from "./core-watch";
import { REGULATION_ITEMS } from "./items";
import { parseGazetteNotice } from "./gazette-notices";
import { mergeWatchItems, DKP } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { recoverGazetteNotices } from "./gazette";
import { compareAttachment, fingerprint, quantityCas } from "./attachment-watch";
import { designationNote, loadDesignationState } from "./chem-designation";
import type { LawVersion } from "../_adapters/law-go-kr";
import type { GazetteItem } from "../_adapters/gazette";
import { LAW_WATCH } from "./law-watch";

const startedAt = "2026-12-12T00:00:00Z";
const now = Date.parse(startedAt);
const ok = { startedAt, success: true, error: null };
it("관보만 성공하면 입법센터와 국회 공백을 모두 표시한다", () => {
  expect(noticeGaps([{ ...ok, source: "regulation-gazette" }], startedAt, now).map(g => g.source))
    .toEqual([NOTICE_RUN_SOURCE, "regulation-assembly"]);
});
it("최근 실패와 이전 성공 시각을 구별하고 하루 이상 멈춘 실행을 드러낸다", () => {
  const row = { ...ok, source: NOTICE_RUN_SOURCE };
  const fail = { ...row, success: false, error: "건너뜀" };
  expect(failureKeys(fail)[0].label).toContain("입법");
  expect(noticeGaps([fail, row], startedAt, now)[0].last).toBe(startedAt);
  expect(noticeGaps([row], startedAt, now + 27 * 3600000)[0].reason).toBe("수집 지연");
  expect(noticeGaps([row], startedAt, now).some(g => g.source === row.source)).toBe(false);
});
it("감사 표본 재행정예고와 규정수량 고시를 감시한다", () => {
  const title = "인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시 일부개정안 재행정예고";
  const gazette = parseGazetteNotice({ title: `화학물질안전원공고제2026-120호(${title})`, isCorrection: false });
  expect(gazette?.inner).toBe(title);
  expect(matchNoticeLaw({ kind: "행정", title })?.name).toContain("지정고시");
  expect(matchNoticeLaw({ kind: "행정", title: "다른 물질의 지정고시" })).toBeNull();
  expect(LAW_WATCH.some(w => w.name === "유해화학물질의 규정수량에 관한 규정")).toBe(true);
});
it("MKP와 DAP가 있어도 DKP는 별도로 확인한다", () => {
  expect(missingCoreItems(REGULATION_ITEMS)).toEqual(["DKP (CAS 7758-11-4)"]);
  expect(missingCoreItems([...REGULATION_ITEMS, { cas: "7758-11-4" }])).toEqual([]);
});

it("DKP는 CAS와 별칭으로 감시하고 임의 HSK는 넣지 않는다", () => {
  expect(missingCoreItems(mergeWatchItems([]))).toEqual([]);
  expect(DKP.hsk10).toEqual([]);
  expect(itemOverseasTerms(DKP,"en")).toContain("dipotassium hydrogen phosphate");
  const existing = {...DKP, no: 29, custom: true};
  expect(mergeWatchItems([existing]).filter(x => x.cas === DKP.cas)).toEqual([existing]);
  expect(mergeWatchItems([{...existing, cas: "111-00-0"}])).toHaveLength(30);
});
it("과거 예고를 다시 받아도 같은 관보 번호는 한 번만 남는다", async () => {
  const old = {seqNo: "1"} as GazetteItem;
  const latest = {seqNo: "2"} as GazetteItem;
  const adapter = { source: "real" as const, calls: () => 1, list: async () => ({items:[old,latest], total:2}) };
  expect(await recoverGazetteNotices(adapter,"2026-12-12","2026-12-11",[latest])).toEqual([old,latest]);
  await expect(recoverGazetteNotices({...adapter, list: async()=>({items:[],total:1})},"2026-12-12","2026-12-11",[])).rejects.toThrow();
});
it("같은 판 내용 교체 및 시행일 정정을 각각 한 번 감지한다", async () => {
  const v = { name: "시험", versionKey: "123", effectiveOn: "2026-12-19" } as LawVersion;
  const keys = new Map([["기준","123"]]);
  const diff = (value: string) => compareAttachment(keys,"수량2",v,fingerprint(value),"확인");
  expect(diff("A B")).toHaveLength(0);
  expect(diff("AB")).toHaveLength(0);
  expect(diff("AC")).toHaveLength(1);
  expect(diff("AC")).toHaveLength(0);
  v.effectiveOn = "2026-12-20";
  expect(diff("AC")).toHaveLength(1);
  const note = designationNote(keys, []);
  const q = {select:()=>q,eq:()=>q,order:()=>q,limit:()=>({data:[{note}]})};
  expect(await loadDesignationState({from:()=>q} as never)).toEqual(keys);
});
it("별표 판독이 부족하면 기존 기준을 지킨다", () => {
  expect(() => quantityCas("")).toThrow();
  const text = Array.from({length:120},(_,i)=> (100+i)+"-00-0").join(" ");
  expect(quantityCas(text+" 7664 - 38 - 2").has("7664-38-2")).toBe(true);
});
