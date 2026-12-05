// 수신처 정리·합치기 테스트. 실행: node --test lib/weather/recipient-import.test.mjs
// 이름·번호는 모두 지어낸 값이다(실제 고객 자료를 쓰지 않음. 번호는 555 국번 가짜 번호).
import "./import/ts-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { normRegion, resolveRegion, normPhones, parseDate, mergeRows } = await import("./recipient-import.ts");
const reg = (t) => {
  const r = normRegion(t);
  return r && [r.regionKey, r.sigungu, r.status];
};

test("시·도 표준화", () => {
  assert.deepEqual(reg("경기도 남양주시"), ["gyeonggi", "남양주시", "ok"]);
  assert.deepEqual(reg("경기 남양주"), ["gyeonggi", "남양주시", "ok"]);
  assert.deepEqual(reg("경기도화성시"), ["gyeonggi", "화성시", "ok"]);
  assert.deepEqual(reg("서울특별시 노원구"), ["seoul", "노원구", "ok"]);
  assert.deepEqual(reg("서울시 노원구"), ["seoul", "노원구", "ok"]);
  assert.deepEqual(reg("충청도 아산시"), ["chungnam", "아산시", "ok"]);
  assert.deepEqual(reg("세종시 조치원읍"), ["sejong", "세종특별자치시", "ok"]);
});

test("시·군·구 표준화: 끝에 시·군·구 붙이기, 구가 있는 시는 시 단위", () => {
  assert.deepEqual(reg("경기 수원"), ["gyeonggi", "수원시", "ok"]);
  assert.deepEqual(reg("경기 수원시 영통구"), ["gyeonggi", "수원시영통구", "ok"]);
  assert.deepEqual(reg("충북 옥천"), ["chungbuk", "옥천군", "ok"]);
});

test("행정구역이 아닌 값은 바꾸지 않고 '지역 확인 필요'", () => {
  const r = normRegion("경기도 동탄");
  assert.equal(r.status, "check");
  assert.equal(r.regionKey, "gyeonggi");
  assert.equal(r.sigungu, null);
  assert.match(r.note, /동탄/);
});

test("시·도가 빠진 주소: 이름이 하나면 채우고, 여러 시·도에 있으면 확인 필요", () => {
  assert.deepEqual(reg("시흥시 배곧동"), ["gyeonggi", "시흥시", "ok"]);
  assert.deepEqual(reg("강남구 청담동"), ["seoul", "강남구", "ok"]);
  assert.deepEqual(reg("경북 구미"), ["gyeongbuk", "구미시", "ok"]);
  assert.equal(normRegion("강서구").status, "check");
  assert.equal(normRegion("중구").status, "check");
});

test("주소가 비면 상세주소, 그래도 없으면 지역 미정", () => {
  assert.equal(resolveRegion("", "경기도 남양주시 가나로 1").sigungu, "남양주시");
  const r = resolveRegion("", "");
  assert.equal(r.status, "unknown");
  assert.equal(r.regionKey, null);
});

test("번호: 숫자만 남겨 하이픈 형식, 숫자가 아니면 메모", () => {
  assert.deepEqual(normPhones("031 555 0101").nums, ["031-555-0101"]);
  assert.deepEqual(normPhones("02-555-0101").nums, ["02-555-0101"]);
  assert.deepEqual(normPhones("0315550101,").nums, ["031-555-0101"]);
  assert.deepEqual(normPhones("문자견적"), { nums: [], note: "문자견적" });
  assert.deepEqual(normPhones(""), { nums: [], note: null });
});

test("접수일", () => {
  assert.equal(parseDate("2026. 1. 5."), "2026-01-05");
  assert.equal(parseDate("2026. 11. 30"), "2026-11-30");
});

const row = (o) => ({ rowNo: 1, date: "2026-01-01", name: "가나마을 3단지", office: null, fax: null, addr: "경기 용인시", detail: null, ...o });

test("R3 모양: 번호가 여러 개면 모두 후보, 최신 접수일 번호가 앞 (같은 날이면 아래쪽 줄)", () => {
  const [m] = mergeRows([
    row({ rowNo: 4, date: "2026-01-05", fax: "031-555-0001", office: "031-555-1001" }),
    row({ rowNo: 9, date: "2026-03-02", fax: "031-555-0002", office: "031-555-1002" }),
    row({ rowNo: 7, date: "2026-03-02", fax: "031-555-0003", office: "031-555-1002" }),
  ]);
  assert.deepEqual(m.faxCandidates, ["031-555-0002", "031-555-0003", "031-555-0001"]);
  assert.deepEqual(m.officeCandidates, ["031-555-1002", "031-555-1001"]);
  assert.equal(m.lastOrderDate, "2026-03-02");
  assert.equal(m.rows, 3);
});

test("R2 모양: 이름이 같아도 시·군·구가 다르면 다른 곳", () => {
  const ms = mergeRows([row({ name: "가나상사 (입찰건)", addr: "경기 이천시" }), row({ name: "가나상사 (입찰건)", addr: "제주도 제주시" })]);
  assert.equal(ms.length, 2);
});

test("R4 모양: 상세주소가 여러 개면 최신 1개 + 이전 주소", () => {
  const ms = mergeRows([
    row({ name: "(충북) 가나 1단지", addr: "충북 청주시", detail: "가나로 137", date: "2026-01-01" }),
    row({ name: "(충북) 가나 1단지", addr: "충북 청주시", detail: "가나로 138", date: "2026-02-01" }),
    row({ name: "(충북) 가나 1단지", addr: "충북 청주시", detail: "가나로 139", date: "2026-03-01" }),
  ]);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].detailAddress, "가나로 139");
  assert.deepEqual(ms[0].prevAddresses, ["가나로 138", "가나로 137"]);
});

test("R6 모양: 팩스가 없어도 목록에 남는다", () => {
  const [m] = mergeRows([row({ fax: "" })]);
  assert.deepEqual(m.faxCandidates, []);
});

test("R6 모양: 팩스 없는 곳은 목록(all)에는 있고 발송 대상(list)에서만 빠진다 · 시 단위 수신처는 그 시의 구가 켜지면 포함", async () => {
  const { bundleTargets, sigMatch } = await import("./recipients.ts");
  const base = { kind: "apt", regionKey: "gyeonggi", sido: "경기도", mobile: null, email: null, optout: false };
  const R = [
    { ...base, id: "A-1", name: "가", sigungu: "수원시영통구", fax: "0XX-555-0001" },
    { ...base, id: "A-2", name: "나", sigungu: "수원시영통구", fax: null },
    { ...base, id: "A-3", name: "다", sigungu: "수원시", fax: "0XX-555-0003" },
  ];
  const t = bundleTargets(R, "gyeonggi", "apt", new Set(["수원시영통구"]), new Set());
  assert.equal(t.all.length, 3);
  assert.deepEqual(t.list.map((r) => r.id), ["A-1", "A-3"]);
  assert.equal(t.noContact, 1);
  assert.equal(sigMatch("수원시", new Set(["용인시기흥구"])), false);
  assert.equal(sigMatch("", new Set(["수원시영통구"])), false);
});

test("기타는 따로 '기타' 묶음이다 (시·군·구가 정해진 곳만) · 아파트·관공서 묶음에는 들지 않는다", async () => {
  const { bundleTargets } = await import("./recipients.ts");
  const base = { regionKey: "gyeonggi", sido: "경기도", mobile: null, email: null, optout: false, fax: "0XX-555-0000" };
  const R = [
    { ...base, kind: "apt", id: "A-1", name: "가", sigungu: "이천시" },
    { ...base, kind: "etc", id: "E-1", name: "나", sigungu: "이천시" },
    { ...base, kind: "etc", id: "E-2", name: "다", sigungu: "" },
    { ...base, kind: "gov", id: "G-1", name: "라", sigungu: "이천시" },
  ];
  const on = new Set(["이천시"]);
  assert.deepEqual(bundleTargets(R, "gyeonggi", "apt", on, new Set()).list.map((r) => r.id), ["A-1"]);
  assert.deepEqual(bundleTargets(R, "gyeonggi", "etc", on, new Set()).list.map((r) => r.id), ["E-1"]);
  assert.deepEqual(bundleTargets(R, "gyeonggi", "etc", on, new Set(["E-1"])).list.map((r) => r.id), []);
  assert.deepEqual(bundleTargets(R, "gyeonggi", "gov", on, new Set()).list.map((r) => r.id), ["G-1"]);
});

test("사무실번호만 있는 곳은 보낼 연락처가 없다: 70% 이상 지역이어도 발송 대상에서 빠진다 (사무실번호로 보내는 채널 없음)", async () => {
  const { bundleTargets, hasContact } = await import("./recipients.ts");
  const base = { kind: "etc", regionKey: "chungbuk", sido: "충청북도", sigungu: "청주시", fax: null, mobile: null, email: null, optout: false };
  const R = [
    { ...base, id: "E-1", name: "가", office: "0XX-555-0001" },
    { ...base, id: "E-2", name: "나", office: null },
    { ...base, id: "E-3", name: "다", mobile: "010-0000-0003" },
  ];
  assert.equal(hasContact(R[0]), false);
  assert.equal(hasContact(R[1]), false);
  assert.equal(hasContact(R[2]), true);
  const t = bundleTargets(R, "chungbuk", "etc", new Set(["청주시상당구"]), new Set());
  assert.deepEqual(t.list.map((r) => r.id), ["E-3"]);
  assert.equal(t.noContact, 2);
});

test("거래처 목록 '수정' 직후 화면 반영: 번호·이름·주소가 바로 바뀌고, 휴대전화가 비면 사무실번호 칸의 휴대폰번호를 쓴다", async () => {
  const { applyRecipientPatch, hasContact } = await import("./recipients.ts");
  const base = { id: "A-1", kind: "apt", name: "가", regionKey: "seoul", sido: "서울특별시", sigungu: "종로구", fax: null, faxSelected: null, faxCandidates: [], office: "0XX-555-0001", officeSelected: null, officeCandidates: ["0XX-555-0001"], mobile: null, email: null, optout: false, detailAddress: null };
  assert.equal(hasContact(base), false);
  const a = applyRecipientPatch(base, { mobile: "010-0000-0001" });
  assert.equal(a.mobile, "010-0000-0001");
  assert.equal(hasContact(a), true);
  const b = applyRecipientPatch(a, { mobile: "" });
  assert.equal(b.mobile, null);
  const c = applyRecipientPatch(base, { office: "010 0000 0002" });
  assert.equal(c.office, "010-0000-0002");
  assert.equal(c.mobile, "010-0000-0002");
  const d = applyRecipientPatch(base, { fax: "0XX5550003", name: "  나   다 ", detailAddress: " 주소 " });
  assert.equal(d.name, "나 다");
  assert.equal(d.detailAddress, "주소");
  assert.equal(hasContact(d), true);
});

test("구가 있는 시는 모든 시·도에서 시 한 줄로 묶는다 (경기·충북 청주·충남 천안·경북 포항·경남 창원·전북 전주)", async () => {
  const { cityOfSig, includedRowNames } = await import("./recipients.ts");
  assert.equal(cityOfSig("gyeonggi", "수원시장안구"), "수원시");
  assert.equal(cityOfSig("chungbuk", "청주시상당구"), "청주시");
  assert.equal(cityOfSig("chungnam", "천안시서북구"), "천안시");
  assert.equal(cityOfSig("gyeongbuk", "포항시남구"), "포항시");
  assert.equal(cityOfSig("gyeongnam", "창원시마산합포구"), "창원시");
  assert.equal(cityOfSig("jeonbuk", "전주시덕진구"), "전주시");
  assert.equal(cityOfSig("seoul", "종로구"), null);
  assert.equal(cityOfSig("chungnam", "아산시"), null);
  // 승인 창 '포함한 시·군·구': 보낼 곳이 있는 줄만, 시 단위로, 확률 높은 순
  const cell = (p) => ({ p, pAll: p, sno: null, src: "short", pty: 3 });
  const sig = (name, p) => ({ name, cells: Array.from({ length: 14 }, () => cell(p)), warn: null });
  const region = { key: "chungnam", cells: [], warn: null, sigs: [sig("천안시동남구", 80), sig("천안시서북구", 90), sig("아산시", 85), sig("공주시", 95)] };
  const rules = { pop1: 60, pop2: 70, pop3: 70 };
  const list = [{ sigungu: "천안시" }, { sigungu: "천안시서북구" }, { sigungu: "아산시" }];
  assert.deepEqual(includedRowNames(region, list, rules, 6), ["천안시", "아산시"]);
});
