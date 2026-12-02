// node로 lib/ 의 .ts 파일을 바로 읽을 때, 확장자 없이 쓴 상대 경로 import('./name-norm')를 .ts 로 찾게 한다.
// (Next.js 빌드는 확장자 없이도 찾지만 node는 못 찾음. tsconfig 는 공용 파일이라 고치지 않는다)
// 사용: 스크립트·테스트 맨 위에서 import "./ts-hooks.mjs"; 한 뒤 .ts 모듈은 await import() 로 읽는다.
import { registerHooks } from "node:module";

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(spec)) return next(spec + ".ts", ctx);
      throw e;
    }
  },
});
