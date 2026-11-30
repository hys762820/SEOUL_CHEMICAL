// 관리 품목 설정 파일(items.ts) 검사.
// 실행 (한 줄):
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/check-items.mjs"
// 실패가 하나라도 있으면 종료 코드 1로 끝난다.

const { REGULATION_ITEMS } = await import("./items.ts");

const EXPECTED_COUNT = 28;

// hs6와 앞 6자리가 달라도 되는 HSK 10자리. 이유가 note에 적혀 있어야 한다.
const HS6_EXCEPTIONS = [{ no: 19, code: "1520000000" }];

let pass = 0;
let fail = 0;
function check(ok, label, detail = "") {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "통과" : "실패"}  ${label}${!ok && detail ? ` → ${detail}` : ""}`);
}

/** CAS 확인숫자: 마지막 숫자를 뺀 숫자를 뒤에서부터 1, 2, 3...을 곱해 더하고 10으로 나눈 나머지. */
function casCheckDigit(cas) {
  const digits = cas.replace(/-/g, "").slice(0, -1);
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[digits.length - 1 - i]) * (i + 1);
  }
  return sum % 10;
}

console.log("== 개수와 번호");
check(
  REGULATION_ITEMS.length === EXPECTED_COUNT,
  `품목 ${EXPECTED_COUNT}개`,
  `${REGULATION_ITEMS.length}개`,
);
const nos = REGULATION_ITEMS.map((i) => i.no);
const missing = [];
const duplicated = [];
for (let n = 1; n <= EXPECTED_COUNT; n++) {
  const c = nos.filter((x) => x === n).length;
  if (c === 0) missing.push(n);
  if (c > 1) duplicated.push(n);
}
const outOfRange = nos.filter((n) => !Number.isInteger(n) || n < 1 || n > EXPECTED_COUNT);
check(
  missing.length === 0 && duplicated.length === 0 && outOfRange.length === 0,
  `번호 1~${EXPECTED_COUNT} 한 번씩`,
  [
    missing.length && `빠짐 ${missing.join(", ")}`,
    duplicated.length && `중복 ${duplicated.join(", ")}`,
    outOfRange.length && `범위 밖 ${outOfRange.join(", ")}`,
  ]
    .filter(Boolean)
    .join(" / "),
);

console.log("\n== 품목별");
for (const item of REGULATION_ITEMS) {
  const name = `${item.no}. ${item.nameKo}`;

  const casFormat = typeof item.cas === "string" && /^\d{2,7}-\d{2}-\d$/.test(item.cas);
  check(casFormat, `${name} CAS 형식 (${item.cas})`, "형식은 숫자2~7-숫자2-숫자1");
  if (casFormat) {
    const expected = casCheckDigit(item.cas);
    const actual = Number(item.cas.at(-1));
    check(
      expected === actual,
      `${name} CAS 확인숫자`,
      `계산값 ${expected}, 적힌 값 ${actual}`,
    );
  }

  const hs6Ok = typeof item.hs6 === "string" && /^\d{6}$/.test(item.hs6);
  check(hs6Ok, `${name} hs6 6자리 (${item.hs6})`, "숫자 6자리 글자여야 함");

  check(
    Array.isArray(item.hsk10) && item.hsk10.length > 0,
    `${name} hsk10 후보 1개 이상`,
    "후보가 없음",
  );
  for (const { code } of item.hsk10 ?? []) {
    const codeOk = typeof code === "string" && /^\d{10}$/.test(code);
    check(codeOk, `${name} hsk10 ${code} 10자리`, "숫자 10자리 글자여야 함");
    if (!codeOk || !hs6Ok) continue;

    const isException = HS6_EXCEPTIONS.some((e) => e.no === item.no && e.code === code);
    if (code.startsWith(item.hs6)) {
      check(true, `${name} hsk10 ${code} 앞 6자리 = hs6`);
    } else if (isException) {
      check(
        item.note.trim() !== "",
        `${name} hsk10 ${code} 앞 6자리 다름 (예외, note: ${item.note})`,
        "예외인데 note에 이유가 없음",
      );
    } else {
      check(false, `${name} hsk10 ${code} 앞 6자리 = hs6`, `앞 6자리 ${code.slice(0, 6)}, hs6 ${item.hs6}`);
    }
  }
}

console.log(`\n결과: 통과 ${pass} / 실패 ${fail}`);
if (fail > 0) process.exitCode = 1;
