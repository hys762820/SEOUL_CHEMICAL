// 시험 실행: 2841610000(과망간산칼륨) 1개의 수입요건을 조회해 표로 출력한다.
// 실행 (한 줄):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_adapters/customs-requirements/try-call.mjs"
// 키는 .env.local의 REGULATION_DATA_GO_KR_KEY에서 읽고, 없으면 샘플 응답을 쓴다.

import { registerHooks } from "node:module";

// Node가 TypeScript 파일을 직접 실행할 때 "./types"처럼 확장자 없는 import를 .ts로 찾게 한다.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (e) {
      if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw e;
    }
  },
});

const { getCustomsRequirementsAdapter, maskedRequestUrl } = await import("./index.ts");

const HS_CODE = "2841610000"; // 과망간산칼륨

const adapter = getCustomsRequirementsAdapter();
console.log(adapter.source === "real" ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음");
if (adapter.source === "real") console.log(`요청: ${maskedRequestUrl(HS_CODE)}`);
console.log(`품목: ${HS_CODE} (과망간산칼륨)`);

try {
  const rows = await adapter.getRequirements(HS_CODE);
  if (rows.length === 0) {
    console.log("수입요건 없음");
  } else {
    console.table(
      rows.map((r) => ({
        법령코드: r.lawCode,
        법령: r.lawName,
        기관코드: r.agencyCode,
        기관: r.agencyName,
        서류: r.documentName,
        적용시작: r.startDate,
      })),
    );
    console.log(`총 ${rows.length}건`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
