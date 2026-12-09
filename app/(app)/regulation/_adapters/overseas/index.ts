// 해외 12곳 + KOTRA 중국·일본 동향(참고, 2026-12-04) + EU 수입 조치·미국 무역위원회 조사·영국 정부 안내 어댑터 고르기. 사이트마다 폴더 하나(types·sample·real·index).

import { getAtRisAdapter } from "./at-ris";
import { getAuFrlAdapter } from "./au-frl";
import { getCaJusticeAdapter } from "./ca-justice";
import { getCnGovAdapter } from "./cn-gov";
import { getCnMemAdapter } from "./cn-mem";
import { getEuA2mAdapter } from "./eu-a2m";
import { getEuCellarAdapter } from "./eu-cellar";
import { getInBisAdapter } from "./in-bis";
import { getInDcpcAdapter } from "./in-dcpc";
import { getInEgazetteAdapter } from "./in-egazette";
import type { OverseasSiteAdapter, OverseasSource } from "./common";
import { getJpEgovAdapter } from "./jp-egov";
import { getKotraAdapter } from "./kotra";
import { getTwMojAdapter } from "./tw-moj";
import { getSeRiksdagAdapter } from "./se-riksdag";
import { getUkGovukAdapter } from "./uk-govuk";
import { getUkLegAdapter } from "./uk-leg";
import { getUsFrAdapter } from "./us-fr";
import { getUsItcAdapter } from "./us-itc";
import { getVnVanbanAdapter } from "./vn-vanban";
import { getVnCongbaoAdapter } from "./vn-congbao";

export * from "./common";

const PICK: Record<OverseasSource, (useSample: boolean) => OverseasSiteAdapter> = {
  "cn-gov": getCnGovAdapter,
  "cn-mem": getCnMemAdapter,
  "vn-vanban": getVnVanbanAdapter,
  "jp-egov": getJpEgovAdapter,
  "au-frl": getAuFrlAdapter,
  "us-fr": getUsFrAdapter,
  "uk-leg": getUkLegAdapter,
  "at-ris": getAtRisAdapter,
  "se-riksdag": getSeRiksdagAdapter,
  "in-dcpc": getInDcpcAdapter,
  "eu-cellar": getEuCellarAdapter,
  "ca-justice": getCaJusticeAdapter,
  // KOTRA 동향(참고): 한 어댑터를 나라 값(source)으로 나눠 쓴다
  "kr-kotra-cn": (useSample) => getKotraAdapter("kr-kotra-cn", useSample),
  "kr-kotra-jp": (useSample) => getKotraAdapter("kr-kotra-jp", useSample),
  "tw-moj": getTwMojAdapter,
  "eu-a2m": getEuA2mAdapter, // EU 수입 조치(44단계)
  "us-itc": getUsItcAdapter, // 미국 무역위원회 조사(46단계)
  "uk-govuk": getUkGovukAdapter, // 영국 정부 안내(46단계)
  "in-egazette": getInEgazetteAdapter, // 인도 관보(48단계)
  "vn-congbao": getVnCongbaoAdapter, // 베트남 정부 전자관보(63단계)
  "in-bis": getInBisAdapter, // 인도 표준국 의무 인증 제품 표·시행 예정 QCO 표(86단계)
};

export function getOverseasAdapter(source: OverseasSource, useSample = false): OverseasSiteAdapter {
  return PICK[source](useSample);
}
