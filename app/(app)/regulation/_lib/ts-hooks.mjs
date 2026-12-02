// 실행 파일(.mjs)에서 Node가 TypeScript 파일을 직접 읽을 때 쓰는 설정.
// - "./items", "../_adapters/x"처럼 확장자 없는 import를 .ts 또는 /index.ts로 찾게 한다.
// - 공용 코드가 쓰는 "@/lib/..." import를 저장소 폴더 기준으로 찾게 한다(tsconfig의 paths "@/*"와 같다).
// 실행 파일 맨 위에서 import "./ts-hooks.mjs" 한 뒤, TS 파일은 await import(...)로 불러온다.

import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// 이 파일 위치: app/(app)/regulation/_lib/ → 저장소 폴더는 네 단계 위
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

/** "x"를 그대로, x.ts, x/index.ts 순서로 찾아본다. */
function resolveWithTs(specifier, context, nextResolve) {
  try {
    return nextResolve(specifier, context);
  } catch (e) {
    if (/\.[a-z]+$/i.test(specifier)) throw e;
    try {
      return nextResolve(`${specifier}.ts`, context);
    } catch {
      return nextResolve(`${specifier}/index.ts`, context);
    }
  }
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = pathToFileURL(path.join(repoRoot, specifier.slice(2))).href;
      return resolveWithTs(target, context, nextResolve);
    }
    if (specifier.startsWith(".")) return resolveWithTs(specifier, context, nextResolve);
    return nextResolve(specifier, context);
  },
});
