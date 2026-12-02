import { configDefaults, defineConfig } from "vitest/config";

// `npm test`는 Vitest로 쓴 테스트만 돌린다.
// 기상의 lib/weather/*.test.mjs 는 Node 내장 테스트(node:test)로 쓴 것이라 Vitest가 읽지 못한다.
// 그 파일들은 `npm run test:weather`로 따로 돌린다.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "lib/weather/**/*.test.mjs"],
  },
});
