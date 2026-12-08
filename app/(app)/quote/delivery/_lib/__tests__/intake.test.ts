import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { setSavedContact, siteTelOf, withContact } from "../contacts";
import { parseReceiptWorkbook } from "../excel";
import { rowsFromOrders, type OrderLine } from "../history";
import { groupStops } from "../stops";
import { diffStore, isEmptyChange, type StoreSnapshot } from "../store";
import { urgencyOf } from "../urgency";

// 가짜 자료만 (가명 A-1, 가짜 번호 010-0000-0000)

const NEW_HEADERS = [
  "견적번호", "접수일", "발주일", "납품요청일", "배송 희망 시간", "아파트명", "배송지 담당자", "배송지 휴대폰", "배송지 사무실번호",
  "주소(도-시-구)", "상세주소", "품목", "규격(포당 무게)", "주문수량", "수작업,지게차", "지상/지하", "특이사항", "비고",
];

async function workbook(rows: (string | number | Date | null)[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("접수");
  ws.addRow(NEW_HEADERS);
  for (const r of rows) ws.addRow(r);
  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

describe("새 양식 엑셀 머리글", () => {
  it("모든 칸을 읽고, 발주 칸이 없으면 발주일이 있는 줄 = 발주된 건", async () => {
    const data = await workbook([
      ["Q-1", "2099-01-01", "2099-01-03", "2099-01-20", "10:00~12:00", "A-1", "홍담당", "010-0000-0001", "02-000-0001", "경기 가상시", "가상로 1", "제설제", 25, 40, "수작업", "지상", "경비실 앞", "비고1"],
      ["Q-2", "2099-01-02", "", "", "", "A-2", "", "", "031-000-0002", "경기 가상시", "가상로 2", "제설제", "톤백", 2, "지게차", "지하", "", ""],
    ]);
    const r = await parseReceiptWorkbook(data);
    expect(r.missingColumns).toEqual([]);
    expect(r.hasOrderedMarks).toBe(true);
    expect(r.deliveryDateColumn).toBe("납품요청일");
    expect(r.timeColumn).toBe("배송희망시간");
    const [a, b] = r.rows;
    expect(a).toMatchObject({
      quoteNo: "Q-1",
      receivedAt: "2099-01-01",
      orderedAt: "2099-01-03",
      deliveryDate: "2099-01-20",
      timeText: "10:00~12:00",
      apartment: "A-1",
      contactName: "홍담당",
      contactMobile: "010-0000-0001",
      contactOffice: "02-000-0001",
      regionText: "경기 가상시",
      address: "가상로 1",
      item: "제설제",
      unitKg: 25,
      bags: 40,
      unloadMethod: "수작업",
      unloadPlace: "지상",
      specialNote: "경비실 앞",
      remark: "비고1",
      ordered: true,
    });
    expect(b.ordered).toBe(false);
    expect(b.unitKg).toBe(1000);

    // 긴급은 발주일 기준
    const stops = groupStops(r.rows);
    expect(urgencyOf(stops[0], "2099-01-14")).toMatchObject({ basis: "발주일", urgent: true });
    expect(urgencyOf(stops[1], "2099-01-30")?.urgent).toBe(false);
    // 연락처는 배송지로, 현장 전화는 휴대폰 → 없으면 사무실번호
    expect(stops[0]).toMatchObject({ contactName: "홍담당", contactSource: "sheet", contactMobile: "010-0000-0001" });
    expect(siteTelOf(stops[0])).toBe("010-0000-0001");
    expect(siteTelOf(stops[1])).toBe("031-000-0002");
  });
});

describe("배송지 담당자 (직접 적은 값 우선)", () => {
  it("직접 적으면 그 값, 지우면 엑셀 값으로", async () => {
    const data = await workbook([["Q-1", "", "", "", "", "A-1", "엑셀담당", "", "", "경기 가상시", "가상로 1", "제설제", 25, 1, "", "", "", ""]]);
    const s = groupStops((await parseReceiptWorkbook(data)).rows)[0];
    let saved = setSavedContact({}, s, " 직접담당 ");
    expect(saved).toEqual({ "Q-1": "직접담당" });
    expect(withContact(s, saved)).toMatchObject({ contactName: "직접담당", contactSource: "manual" });
    saved = setSavedContact(saved, s, "");
    expect(withContact(s, saved)).toMatchObject({ contactName: "엑셀담당", contactSource: "sheet" });
  });

  it("DB 로는 바뀐 담당자만 보낸다", () => {
    const base: StoreSnapshot = { dates: {}, windows: {}, contacts: { "Q-1": "가" }, locks: {}, drivers: [] };
    expect(isEmptyChange(diffStore(base, structuredClone(base)))).toBe(true);
    const c = diffStore(base, { ...base, contacts: { "Q-2": "나" } });
    expect(c.contacts).toEqual({ set: [{ quoteNo: "Q-2", name: "나" }], remove: ["Q-1"] });
  });
});

describe("이력관리(조회 함수) → 배차 줄", () => {
  const order = (over: Partial<OrderLine>): OrderLine => ({
    quote_no: "Q-9",
    receipt_date: "2099-02-01",
    order_date: "2099-02-03",
    is_ordered: true,
    delivery_date: null,
    time_from_min: null,
    time_to_min: null,
    apartment_name: "A-9",
    site_contact: "가담당",
    mobile: "010-0000-0009",
    office_phone: null,
    sido: "경기",
    sigungu: "가상시",
    district: "가상동",
    address_detail: "가상로 9",
    unload_method: "forklift",
    floor_info: "지하",
    special_note: "오전만",
    items: [
      { line_no: 2, product_name: "톤백 제품", spec_kg: null, spec_text: "톤백", qty: 2 },
      { line_no: 1, product_name: "제설제", spec_kg: "25.00", spec_text: null, qty: 40 },
    ],
    ...over,
  });

  it("품목마다 한 줄, 칸 이름을 배차 칸으로 (발주일 포함)", () => {
    const rows = rowsFromOrders([order({})]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      quoteNo: "Q-9",
      receivedAt: "2099-02-01",
      orderedAt: "2099-02-03",
      apartment: "A-9",
      regionText: "경기 가상시 가상동",
      address: "경기 가상시 가상로 9",
      item: "제설제",
      unitRaw: "25",
      unitKg: 25,
      bags: 40,
      unloadMethod: "지게차",
      unloadPlace: "지하",
      specialNote: "오전만",
      ordered: true,
      contactName: "가담당",
      contactMobile: "010-0000-0009",
    });
    expect(rows[1]).toMatchObject({ item: "톤백 제품", unitRaw: "톤백", unitKg: 1000, bags: 2 });
    // 같은 아파트는 한 배송지로
    const stops = groupStops(rows);
    expect(stops).toHaveLength(1);
    expect(stops[0].weightKg).toBe(25 * 40 + 2000);
  });

  it("상세주소에 시·군·구가 있으면 그대로, 하차 방식은 아는 값만 바꾼다, 품목·발주일 없어도 된다", () => {
    const [a] = rowsFromOrders([order({ address_detail: "경기 가상시 가상로 1", unload_method: "manual", items: null, order_date: null })]);
    expect(a.address).toBe("경기 가상시 가상로 1");
    expect(a.unloadMethod).toBe("수작업");
    expect(a.item).toBe("");
    expect(a.orderedAt).toBe("");
    const [b] = rowsFromOrders([order({ unload_method: "parcel", items: [] })]);
    expect(b.unloadMethod).toBe("택배");
    const [c] = rowsFromOrders([order({ unload_method: "other" })]);
    expect(c.unloadMethod).toBe("other");
  });
});
