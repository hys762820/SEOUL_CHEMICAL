import { expect, it } from "vitest";
import { baseItemList } from "./item-list";
import { noticeMentions } from "./item-mention";
import { attachmentCas } from "./chem-designation";
import { customsTitleKo } from "./jp-customs";

const items = baseItemList();
const law = "지정고시";
const ref = { law, cas: "7664-38-2", no: 4, id: "2026-1-1355" };
const hits = (s: string) => noticeMentions(s, "", law, items, [ref]).mentionNos;

it("고유번호는 해당 지정 고시와 등록 CAS를 함께 대조한다", () => {
  expect(hits("고유번호 2026-1-1355")).toEqual([4]);
  expect(hits("2026-1-13550")).toEqual([]);
  expect(hits("2026-1-1393부터 2026-1-1456까지")).toEqual([]);
  expect(noticeMentions(ref.id, "", "다른 고시", items, [ref]).mentionNos).toEqual([]);
  expect(noticeMentions(ref.id, "", law, items, [{...ref, cas:"57-13-6"}]).mentionNos).toEqual([]);
});

it("공통 HS나 유도체만으로 개별 품목을 확정하지 않는다", () => {
  expect(hits("HS 2835.24")).not.toContain(25);
  expect(hits("polyphosphoric acid")).not.toContain(4);
  expect(hits("phosphoric acid")).toContain(4);
  expect(hits("glycerol")).toContain(19);
  expect(hits("인산이수소칼륨")).not.toContain(4);
});

it("첨부 셀과 예고 본문의 전각 CAS 및 줄바꿈 처리", () => {
  const s = "７６６４ –\n３８‑２";
  expect(attachmentCas(s)).toEqual(["7664-38-2"]);
  expect(hits(s)).toContain(4);
  expect(hits("17664-38-2")).not.toContain(4);
});

it("일본 세관의 정형 제목만 연도와 고시번호를 보존해 변환한다", () => {
  const s = "輸出統計品目表及び輸入統計品目表を定める等の件の一部を改正する件（令和８年財務省告示第322号）";
  expect(customsTitleKo(s)).toContain("2026년 재무성 고시 제322호");
  expect(customsTitleKo(s + " 訂正")).toBeNull();
});
