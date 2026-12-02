// 수신처 자동 분류 테스트. 실행: node --test lib/weather/classify.test.mjs
// 이름은 모두 지어낸 가명이다(실제 고객 이름을 쓰지 않음).
import "./import/ts-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { classifyRecipient } = await import("./classify.ts");
const { core } = await import("./name-norm.ts");
const is = (name, type, rule, addr) => {
  const r = classifyRecipient(name, addr);
  assert.equal(r.type, type, `${name}: ${r.reason}`);
  if (rule) assert.equal(r.rule, rule, `${name}: ${r.reason}`);
  return r;
};

test("R1 모양: '공단'은 관리소가 함께 있어도 관공서·공공기관 (규칙 1)", () => {
  is("주택관리공단(주) 가나관리소", "gov", 1);
  is("가나시설관리공단 관리사무소", "gov", 1);
});

test("규칙 3: 관공서 특징 (공식 목록 끝말·낱말 + 팀 예시)", () => {
  is("가나소방서", "gov"); // 공식 목록에 '소방서'라는 기관명이 있어 규칙 2(기관명 포함)로 먼저 잡힌다
  is("가나시청", "gov", 3);
  is("가나면사무소", "gov", 3);
  is("가나동 행정복지센터", "gov", 3);
  is("가나119안전센터", "gov");
  is("제99여단", "gov", 3);
});

test("R5 모양: 주소가 비어도 '단지'·'아파트'가 있으면 아파트 (규칙 4)", () => {
  is("가나다 3단지", "apt", 4, "");
  is("라마바 아파트 입주자대표회의", "apt", 4, null);});

test("입주자대표회(의)는 아파트 (관공서 특징보다 먼저, '공단'보다는 나중)", () => {
  is("가나 A 입주자대표회의", "apt", 4, null);
  is("다라1차 입주자대표회", "apt", 4, null);
  is("마바 안전센터 입주자대표회의", "apt", 4, null);
  is("사아공단 입주자대표회의", "gov", 1, null);
});

test("규칙 5: 아파트 특징 (브랜드명, ~마을, ~n차)", () => {
  is("가나푸르지오", "apt", 5);
  is("가나마을", "apt", 5);
  is("가나라 2차", "apt", 5);
});

test("규칙 6: 회사·상점 / 규칙 7: 분류 확인", () => {
  is("가나철물", "etc", 6);
  is("(주)가나다", "etc", 6);
  const r = is("ㅎㅎㅎ", "etc", 7);
  assert.equal(r.needsCheck, true);
  assert.equal(is("가나철물", "etc").needsCheck, false);
});

test("이름 정리: 괄호·공백·관리 주체 말 제거", () => {
  assert.equal(core("(충북) 가나 3단지 아파트 관리사무소"), "가나3단지");
  assert.equal(core("가나 (입찰건)"), "가나");
});
