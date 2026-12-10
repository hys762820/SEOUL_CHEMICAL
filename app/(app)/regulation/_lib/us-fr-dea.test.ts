// 미국 연방관보 DEA 규칙 시험(100단계). 사이트에 요청하지 않는다. 개인·업체 이름은 가명(A-1, A-2).
import { describe, expect, it } from "vitest";
import { DEA_NAME_KO, DEA_SLUG, isDeaPersonalNotice, usAgencyName } from "../_adapters/overseas/us-fr/dea";
import { US_AGENCIES } from "../_adapters/overseas/us-fr/real";

const JUSTICE = { slug: "justice-department", name: "Justice Department" };
const DEA = { slug: DEA_SLUG, name: "Drug Enforcement Administration" };
const EPA = { slug: "environmental-protection-agency", name: "Environmental Protection Agency" };
const dea = (type: string, title: string) => ({ type, title, agencies: [JUSTICE, DEA] });

describe("DEA 처분·업체 등록 공지 버리기", () => {
  it("처분 공지(결정·명령, 의사·약국, 정지·취소)는 버린다", () => {
    for (const t of [
      "A-1, M.D.; Decision and Order",
      "A-2 Pharmacy; Decision and Order",
      "A-1, D.D.S.; Decision And Order",
      "A-2, LLC; Order to Show Cause and Immediate Suspension of Registration",
      "A-1, N.P.; Denial of Application",
      "Rescission of Final Agency Action: A-2",
    ])
      expect(isDeaPersonalNotice(dea("Notice", t)), t).toBe(true);
  });

  it("업체 등록 신청·허가 공지는 버린다", () => {
    for (const t of [
      "Importer of Controlled Substances Application: A-2 Labs",
      "Bulk Manufacturer of Controlled Substances Application: A-2 Inc.",
      "Manufacturer of Controlled Substances Registration: A-2",
      "Importer of Listed Chemicals Application: A-2",
    ])
      expect(isDeaPersonalNotice(dea("Notice", t)), t).toBe(true);
  });

  it("전구물질 지정 규칙·규칙안과 일반 공지는 버리지 않는다", () => {
    for (const [type, t] of [
      ["Rule", "Designation of Propionyl Chloride as a List I Chemical"],
      ["Rule", "Designation of P2P Methyl Glycidic Acid as a List I Chemical"],
      ["Proposed Rule", "Designation of Phenethyl Halides as List I Chemicals"],
      ["Proposed Rule", "Amendment to 3,4-MDP-2-P Methyl Glycidic Acid, a List I Chemical"],
      ["Notice", "Exempt Chemical Preparations Under the Controlled Substances Act"],
      ["Notice", "Established Aggregate Production Quotas for Schedule I and II Controlled Substances and Assessment of Annual Needs for the List I Chemicals Ephedrine, Pseudoephedrine, and Phenylpropanolamine for 2026"],
      // 규칙·규칙안은 제목에 처분·등록 말이 있어도 버리지 않는다(공지만 거름)
      ["Rule", "Registering Emergency Medical Services Agencies Under the Protecting Patient Access to Emergency Medications Act of 2017"],
      ["Proposed Rule", "Revocation of an Obsolete Exemption for Listed Chemicals"],
    ])
      expect(isDeaPersonalNotice(dea(type, t)), t).toBe(false);
  });

  it("다른 기관 문서에는 쓰지 않는다(같은 제목이어도)", () => {
    expect(isDeaPersonalNotice({ type: "Notice", title: "A-1 Pharmacy; Decision and Order", agencies: [EPA] })).toBe(false);
    expect(isDeaPersonalNotice({ type: "Notice", title: "Revocation of Tolerances", agencies: [EPA] })).toBe(false);
  });
});

describe("기관 목록·이름", () => {
  it("검색 기관에 DEA 를 더했고 기존 10곳은 그대로", () => {
    expect(US_AGENCIES).toContain(DEA_SLUG);
    expect(US_AGENCIES.length).toBe(11);
    expect(US_AGENCIES.slice(0, 10)).toEqual([
      "environmental-protection-agency",
      "food-and-drug-administration",
      "international-trade-administration",
      "international-trade-commission",
      "u-s-customs-and-border-protection",
      "occupational-safety-and-health-administration",
      "pipeline-and-hazardous-materials-safety-administration",
      "trade-representative-office-of-united-states",
      "industry-and-security-bureau",
      "agricultural-marketing-service",
    ]);
  });

  it("화면 기관 이름: DEA 만 '미국 마약단속국(DEA)', 다른 기관은 연방관보 이름 그대로", () => {
    expect([JUSTICE, DEA].map(usAgencyName).join(" · ")).toBe(`Justice Department · ${DEA_NAME_KO}`);
    expect(usAgencyName(EPA)).toBe("Environmental Protection Agency");
  });
});
