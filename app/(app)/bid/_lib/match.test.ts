import { describe, expect, it } from "vitest";
import { matchDeadline, matchFloorRate, matchJoint, matchQuantity, matchRegion, type Verdict } from "./match";

type Case = [want: Verdict, got: Verdict, note: string];

function run(name: string, cases: Case[]) {
  describe(name, () => {
    it.each(cases)("%s ← %s · %s", (want, got) => {
      expect(got).toBe(want);
    });
  });
}

const q = (quantity: number, unit: string, read: string): [Verdict, string] => [matchQuantity(quantity, unit, read), `${quantity}${unit} / ${read}`];
const f = (rate: number, read: string): [Verdict, string] => [matchFloorRate(rate, read), `${rate}% / ${read}`];
const j = (official: string, read: string): [Verdict, string] => [matchJoint(official, read), `${official} / ${read}`];
const r = (regions: string[], read: string): [Verdict, string] => [matchRegion(regions, read), `${regions.join(",")} / ${read}`];
const d = (days: number, read: string): [Verdict, string] => [matchDeadline(days, read), `${days}일 / ${read}`];

run("수량", [
  ["same", ...q(6500, "t(톤)", "6,500톤")],
  ["same", ...q(647000, "kg", "647,000kg")],
  ["same", ...q(1528, "톤", "염화칼슘 1,528톤")],
  ["same", ...q(600425, "kg", "600,425kg/년")],
  ["same", ...q(1000, "톤", "1,000톤 (원문 확인)")],
  ["same", ...q(160, "포", "160포(1,000kg/포)")],
  ["same", ...q(1500, "톤", "1,500톤(1,000kg/bag)")],
  ["diff", ...q(230, "톤", "염화칼슘 230톤 / 소금 100톤")],
  ["diff", ...q(1, "kg", "210,000kg (33% 162,000 · 50% 48,000)")],
  ["diff", ...q(64900, "kg", "20,000kg · 바이오 포함")],
  ["diff", ...q(1000, "톤", "1,000kg")],
  ["diff", ...q(620000, "kg", "121kg")],
  ["diff", ...q(1000, "톤", "1,001톤")],
  ["unknown", ...q(66600, "kg", "구매지침서 참조")],
  ["unknown", ...q(5200, "톤", "5,200포 (1,000kg/포)")],
  ["unknown", ...q(2000, "1톤/bag", "비식용소금 2,000톤")],
  ["unknown", ...q(160, "포", "170포")],
  ["unknown", ...q(160, "포", "160포 / 소금 20포")],
  ["unknown", ...q(24000, "L", "24,000kg")],
  ["unknown", ...q(100, "톤", "약 100여 톤 내외")],
]);

run("낙찰하한율", [
  ["same", ...f(88, "88.0%")],
  ["same", ...f(84.245, "84.245%")],
  ["same", ...f(88, "예정가격의 88% 이상")],
  ["diff", ...f(88, "87.745%")],
  ["diff", ...f(88, "88% (10억 이상 80.495%)")],
  ["diff", ...f(84.245, "84.24%")],
  ["unknown", ...f(88, "없음")],
  ["unknown", ...f(88, "공고서 참조")],
]);

run("공동수급", [
  ["same", ...j("공동수급불허", "불허 · 단독이행만 가능")],
  ["same", ...j("공동수급불허", "불허 (단독이행만 허용)")],
  ["same", ...j("공동수급불허", "공동계약 불가")],
  ["diff", ...j("공동수급불허", "허용 · 공동이행방식")],
  ["diff", ...j("공동수급불허", "공동이행방식 가능")],
  ["unknown", ...j("공동수급불허", "불허 · 단, 지역업체와는 허용")],
  ["unknown", ...j("공동수급불허", "해당없음")],
  ["unknown", ...j("공동수급불허", "단독이행")],
  ["same", ...j("공동수급허용", "허용 · 공동이행")],
  ["diff", ...j("공동수급허용", "불허")],
]);

run("지역", [
  ["same", ...r(["울산광역시"], "울산광역시 · 공고일 전일부터 입찰일까지 본점 소재")],
  ["same", ...r(["전남광주통합특별시 진도군"], "진도군 · 공고일 전일부터")],
  ["same", ...r(["서울특별시", "경기도"], "서울특별시 · 경기도 소재 업체")],
  ["same", ...r(["경기도"], "경기도 · 공고일 전일부터 계약체결일까지")],
  ["unknown", ...r(["경기도"], "경기도 양평군 · 공고일 전일부터")],
  ["unknown", ...r(["서울특별시", "경기도"], "서울특별시 · 공고일 전일부터")],
  ["unknown", ...r(["경기도"], "경기도 · 인천광역시 · 공고일 전일부터")],
  ["unknown", ...r(["충청북도"], "충청남도 · 공고일 전일부터")],
  ["unknown", ...r(["전북특별자치도 완주군"], "전주시 · 완주군 · 공고일 전일부터")],
  ["unknown", ...r(["경상남도 양산시"], "제한 없음")],
  ["unknown", ...r(["서울특별시"], "서울특별시 · 경기도 소재")],
  ["unknown", ...r(["서울특별시"], "서울·경기 소재 업체")],
  ["unknown", ...r(["경기도"], "경기도 내 양평군 소재")],
  ["unknown", ...r(["충청북도"], "충청북도 및 세종 · 공고일 전일부터")],
  ["same", ...r(["충청북도"], "충청북도 · 입찰공고일 180일 전부터")],
  ["same", ...r(["전남광주통합특별시 여수시"], "여수시 · 공고일 전일부터 개찰일까지")],
  ["same", ...r(["경상남도 함안군"], "함안군 · 공고일 전일부터")],
]);

run("납품 기한", [
  ["same", ...d(30, "계약일로부터 30일 이내")],
  ["same", ...d(30, "계약체결일로부터 30일")],
  ["diff", ...d(30, "계약일로부터 15일 이내")],
  ["diff", ...d(30, "계약일로부터 130일 이내")],
  ["diff", ...d(30, "계약후 29일 (계약기간)")],
  ["unknown", ...d(30, "납품요구일로부터 30일 이내")],
  ["unknown", ...d(365, "요청 후 3일 이내")],
  ["unknown", ...d(180, "2023.12.15.까지 · 납품지시일로부터 7일 이내")],
  ["unknown", ...d(60, "계약일로부터 60일 이내 · 시방서 14일 이내 (원문 확인)")],
  ["unknown", ...d(30, "2026년 12월 30일까지")],
  ["unknown", ...d(365, "착수일로부터 1년")],
  ["unknown", ...d(30, "계약 후 1개월")],
]);
