import { onlyPartialMatch } from "../_adapters/overseas/jp-egov/real";
import { chemicalIn } from "./chemical-match";
import { expect, it } from "vitest";
import { itemEvidence, matchEvidence } from "./match-evidence";
import { overseasDocClass } from "./overseas-new-doc";
import { euBodyHits } from "./body-read";
import { mergeWatchItems } from "./item-list";
const ctx = {hiddenBis:new Set<number>(), vanbanNos:new Set<string>()};
const terms = ["phosphoric acid", "7664-38-2", "HS 2809.20"];
const row = (title:string, matched_terms=terms, source="us-fr", item_nos=[4]) => ({id:1,source,title,matched_terms,item_nos});
const classify = (...args: Parameters<typeof row>) => overseasDocClass(row(...args),ctx);
it.each(["Polyphosphoric acid", "Phosphoric acid, triphenyl ester", "Phosphoric acid triethyl ester", "Phosphoric acid, iron lithium salt", "bis(2-ethylhexyl) phosphoric acid", "17664-38-2"])("인산으로 확정하지 않는다 %s", title=>{
  expect(classify(title)).toBe("reference");
});
it("인산과 유도체가 함께 있거나 독립 CAS가 있으면 알린다",()=>{
  expect(classify("Phosphoric acid, triphenyl ester and phosphoric acid")).toBe("new");
  expect(classify("CAS 7664-38-2")).toBe("new");
});
it("일본어 염·항생제와 설비 자료를 분리한다",()=>{
  expect(classify("リン酸タイロシンの規格",["リン酸"],"jp-egov")).toBe("reference");
  expect(classify("リン酸二水素カリウム",["リン酸"],"jp-egov")).toBe("reference");
  expect(classify("中小企業信用保険法施行規則",["塩化マグネシウム"],"jp-egov",[10])).toBe("reference");
});
it("검색어뿐인 문서는 참고로 보존하고 수입 제한 후보는 알린다",()=>{
  expect(classify("General meeting")).toBe("reference");
  expect(classify("Import restrictions on chemicals")).toBe("new");
  expect(matchEvidence({title:"General meeting",source:"us-fr",matchedTerms:terms,itemNos:[4]}).confirmed).toBe(false);
});
it("EU 본문의 유도체와 CAS 경계를 확인한다",()=>{
  const acid=mergeWatchItems([]).filter(x=>x.no===4);
  expect(euBodyHits(["Phosphoric acid, triphenyl ester 7664-38-2-1"],acid)).toEqual([]);
  expect(euBodyHits(["Phosphoric acid 25%"],acid)).toHaveLength(1);
});

it("품목별 근거를 분리한다",()=>{
  const r = {source:"us-fr",title:"Dipotassium phosphate",matchedTerms:["dipotassium phosphate","phosphoric acid","공식 초록 일치: 57-13-6"],itemNos:[9001,2,4]};
  expect(itemEvidence(r,9001)).toBe("제목 명칭 일치");
  expect(itemEvidence(r,2)).toBe("초록 일치");
  expect(itemEvidence(r,4)).toBe("검색 후보");
  expect(itemEvidence(r,25)).toBe("검색 후보");
});
it("저장된 초록 근거는 검색어와 구분한다",()=>{
  expect(classify("General meeting", [...terms,"공식 초록 일치: 7664-38-2"])).toBe("new");
  expect(classify("Potassium phosphate salts",["potassium phosphate salts"],"us-fr",[])).toBe("new");
  expect(classify("Urea formaldehyde resin",["urea"],"us-fr",[2])).toBe("reference");
});

it.each(["Phosphoric acid","Glycerin","Urea","Monoammonium phosphate","Monopotassium phosphate","Dipotassium phosphate"])("핵심 품목 영어 이름 %s", term=>{
  expect(classify(term+" for industrial use",[term])).toBe("new");
});
it("공통 HS, 제목 공백, 중요 규제 신호를 나누고 투명하게 표시한다",()=>{
  expect(classify("Product list",["HS 2835.24"],"us-fr",[25,9001])).toBe("reference");
  expect(classify("")).toBe("new");
  expect(classify("食品表示基準",["リン酸"],"jp-egov")).toBe("new");
  expect(classify("Certain New Chemicals; Receipt and Status")).toBe("new");
});

it.each([
  ["Esters With Glycerol (CAS Reg. No. 8050-31-5)", "glycerol"],
  ["Phosphoric acid, dialkyl ester", "phosphoric acid"],
  ["リン酸コデイン", "リン酸"], ["オキソリン酸", "リン酸"],
  ["リン酸の二―(ペルフルオロアルキル)エチルエステル", "リン酸"],
  ["ステアリン酸グリセリン", "リン酸"], ["リン酸チルミコシン", "リン酸"],
  ["尿素ホルムアルデヒド樹脂", "尿素"], ["過硫酸アンモニウム", "硫酸アンモニウム"],
  ["炭酸ナトリウム過酸化水素付加物", "炭酸ナトリウム"],
])("원문에서 다른 물질을 단독 품목으로 확정하지 않는다 %s", (text,term) => {
  expect(chemicalIn(text,term)).toBe(false);
});
it.each(["リン酸を含む製剤","リン酸コデイン及びリン酸","リン酸 25%"])("독립된 인산은 유지 %s", text=>{
  expect(chemicalIn(text,"リン酸")).toBe(true);
});
it.each(["Initiation of Five-Year (Sunset) Reviews", "The Climate Change Levy Regulations",
  "National Organic Program: 2026 Sunset Review", "Use of Salt Substitutes To Reduce the Sodium Content",
  "Förordning om miljöfarlig verksamhet", "Avfallsförordning", "Änderung der Arzneitaxe", "医薬品の品質に関する法律施行規則",
])("검토 누락 방지 %s", title => expect(classify(title)).toBe("new"));
it("유도체는 원료 직접 일치로 확정하지 않고 별도 검토한다",()=>{
  const title="Resin Acids, Esters With Glycerol in Pesticide Formulations";
  expect(matchEvidence({title,source:"us-fr",itemNos:[19],matchedTerms:["glycerol"]}).confirmed).toBe(false);
  expect(classify(title,["glycerol"],"us-fr",[19])).toBe("new");
});

it("일본 검색 결과의 염·복합명과 유리산을 구별한다",()=>{
  expect(onlyPartialMatch(["オキソリン酸及びリン酸タイロシン"],"リン酸")).toBe(true);
  expect(onlyPartialMatch(["リン酸コデイン及びリン酸を含有する"],"リン酸")).toBe(false);
  expect(onlyPartialMatch(["りん酸カルシウム"],"りん酸")).toBe(true);
  expect(onlyPartialMatch(["燐酸を含有する"],"燐酸")).toBe(false);
  expect(onlyPartialMatch(["物質一覧"],"リン酸")).toBeNull();
});
it.each([["チオ尿素","尿素"],["ニトログリセリン","グリセリン"],["ラウリン酸","リン酸"],["ピクリン酸","リン酸"]])("다른 명칭 %s", (text,term)=>{
  expect(chemicalIn(text,term)).toBe(false);
});
