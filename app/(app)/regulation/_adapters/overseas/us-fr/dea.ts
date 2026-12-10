// 미국 마약단속국(DEA) 문서 규칙(2026-12-10, 100단계). us-fr 검색 기관에 DEA 를 더하면서 DEA 문서에만 쓴다(다른 기관에는 쓰지 않음).
//
// DEA 는 전구물질(List I·II) 지정 규칙 말고도 약국·의사·업체 처분과 업체 등록 신청 공지를 많이 낸다(2026: 전체 275건 중 처분 67·등록 145, 모두 공지).
// 개인·업체 글은 저장하지 않는다(담당자 결정) → 읽는 단계에서 버린다. 기준: 종류가 공지(Notice)이고 제목이 처분·등록 신청 모양.
// 규칙·규칙안(예 "Designation of … as a List I Chemical")은 제목에 이런 말이 있어도 버리지 않는다(2026 규칙·규칙안 중 이 모양 0건).

export const DEA_SLUG = "drug-enforcement-administration";
/** 화면 기관 이름(다른 기관은 연방관보 이름 그대로, DEA 만 한국어 이름을 붙인다: "Justice Department · 미국 마약단속국(DEA)") */
export const DEA_NAME_KO = "미국 마약단속국(DEA)";

/** 처분: 결정·명령, 처분 취소, 정지·취소·거부, 의사·약사 칭호, 약국 */
const DISPOSITION =
  /Decision and Order|Order to Show Cause|Immediate Suspension|Revocation|Rescission|Denial of|Suspension of|\bM\.D\.|\bD\.O\.|\bD\.D\.S\.|\bD\.V\.M\.|\bD\.P\.M\.|\bN\.P\.|\bP\.A\.-C|\bR\.Ph|Pharmacy|Pharmacies|Drug Store/i;
/** 업체 등록 신청·허가: "Importer of Controlled Substances Application: <업체>", "Bulk Manufacturer of Controlled Substances Application: <업체>" 등 */
const REGISTRATION = /\b(?:Bulk\s+)?(?:Manufacturer|Importer|Exporter|Distributor)s?\s+of\s+(?:Controlled\s+Substances|Listed\s+Chemicals)\b|Controlled\s+Substances\b.*\b(?:Application|Registration)\b/i;

type DocLike = { type?: string; title?: string; agencies?: { slug?: string; name?: string }[] };

export const isDeaDoc = (d: DocLike) => (d.agencies ?? []).some((a) => a.slug === DEA_SLUG);

/** 버릴 DEA 글: DEA 문서이고, 종류가 공지이며, 제목이 처분·업체 등록 신청 모양. 다른 기관 문서는 항상 false */
export function isDeaPersonalNotice(d: DocLike): boolean {
  if (!isDeaDoc(d) || d.type !== "Notice") return false;
  const t = d.title ?? "";
  return DISPOSITION.test(t) || REGISTRATION.test(t);
}

/** 기관 이름 하나: DEA 는 한국어 이름, 나머지는 연방관보 이름 그대로 */
export const usAgencyName = (a: { slug?: string; name?: string }) => (a.slug === DEA_SLUG ? DEA_NAME_KO : a.name);
