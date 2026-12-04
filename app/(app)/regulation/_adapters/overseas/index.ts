// 해외 10곳 어댑터 고르기. 사이트마다 폴더 하나(types·sample·real·index).

import { getAtRisAdapter } from "./at-ris";
import { getAuFrlAdapter } from "./au-frl";
import { getCnGovAdapter } from "./cn-gov";
import { getCnMemAdapter } from "./cn-mem";
import { getInDcpcAdapter } from "./in-dcpc";
import type { OverseasSiteAdapter, OverseasSource } from "./common";
import { getJpEgovAdapter } from "./jp-egov";
import { getSeRiksdagAdapter } from "./se-riksdag";
import { getUkLegAdapter } from "./uk-leg";
import { getUsFrAdapter } from "./us-fr";
import { getVnVanbanAdapter } from "./vn-vanban";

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
};

export function getOverseasAdapter(source: OverseasSource, useSample = false): OverseasSiteAdapter {
  return PICK[source](useSample);
}
