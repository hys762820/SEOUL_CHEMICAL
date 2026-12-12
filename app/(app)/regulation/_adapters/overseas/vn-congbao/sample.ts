// 샘플 구현: 사이트에 요청하지 않고 "(샘플)" 문서 하나를 돌려준다(--sample 시험용).

import { createSampleSiteAdapter } from "../common";
import type { OverseasSiteAdapter } from "./types";

export function createVnCongbaoSample(): OverseasSiteAdapter {
  return createSampleSiteAdapter("vn-congbao");
}
