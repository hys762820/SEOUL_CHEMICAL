import { SourceToggle } from "./source-toggle";
import type { ReactNode } from "react";
import { VBPL_SOURCE_LINE } from "../_lib/vn-vbpl-view";
import { CUSTOMS_SOURCE_LINE } from "../_lib/jp-customs-view";
import { MAFF_SOURCE_LINE } from "../_lib/jp-maff-view";
import { MHLW_SOURCE_LINE } from "../_lib/jp-mhlw-view";
import { NITE_SOURCE_LINE } from "../_lib/jp-nite-view";
import { TW_TRADE_SOURCE_LINE } from "../_lib/tw-trade-view";
import { TW_CUSTOMS_SOURCE_LINE } from "../_lib/tw-customs-view";
import { TW_CHA_SOURCE_LINE } from "../_lib/tw-cha-view";
import { FSANZ_CC_URL, FSANZ_COPYRIGHT_URL, FSANZ_SOURCE_LINE } from "../_lib/au-fsanz-view";
import { UK_HSE_COPYRIGHT_URL, UK_HSE_OGL_URL, UK_HSE_SOURCE_LINE } from "../_lib/uk-hse-view";
import { JP_CAA_SOURCE_LINE } from "../_lib/jp-caa-view";
import { EUFA_SOURCE_LINE } from "../_lib/eu-food-additives-view";

const sources = [
  ["관세청 · HS부호(2026)", "https://www.data.go.kr/data/15049722/fileData.do"],
  ["관세청 · 표준품명(2026)", "https://www.data.go.kr/data/15049721/fileData.do"],
  ["관세청 · 세관장확인", "https://www.customs.go.kr/"],
  ["한국환경공단 · 화학물질 정보", "https://www.data.go.kr/data/15149420/openapi.do"],
  ["한국환경공단 · 유독물 GHS", "https://www.data.go.kr/data/15149423/openapi.do"],
  ["한국산업안전보건공단 · MSDS", "https://www.data.go.kr/data/15157612/openapi.do"],
  ["소방청 · 국가 위험물 정보", "https://www.data.go.kr/data/15061055/openapi.do"],
  ["해양수산부 · 위험물정보", "https://www.data.go.kr/data/15029605/openapi.do"],
  ["법제처 · 국가법령정보센터", "https://www.law.go.kr/"],
  ["법제처 · 국민참여입법센터", "https://opinion.lawmaking.go.kr/"],
  ["식품의약품안전처 · 행정예고", "https://www.mfds.go.kr/brd/m_209/list.do"],
  ["농촌진흥청 · 행정예고", "https://www.rda.go.kr/"],
  ["관세청 · 행정예고", "https://www.customs.go.kr/kcs/na/ntt/selectNttList.do?mi=2897&bbsId=1366"],
  ["행정안전부 · 관보 목록", "https://www.data.go.kr/data/15109157/openapi.do"],
  ["중국 국무원 · 中国政府网", "https://www.gov.cn/zhengce/zuixin/"],
  ["중국 응급관리부 · 应急管理部", "https://www.mem.gov.cn/gk/tzgg/"],
  ["베트남 · Cục Thông tin và Truyền thông Chính phủ", "https://vanban.chinhphu.vn/"],
  ["베트남 정부 전자관보(congbao.chinhphu.vn)", "https://congbao.chinhphu.vn/"],
  ["베트남 국가 법률 데이터베이스 vbpl.vn(법무부)", "https://vbpl.vn/"],
  ["일본 · 税関(customs.go.jp)", "https://www.customs.go.jp/"],
  ["일본 · 農林水産省 肥料関連の告示・通知一覧", "https://www.maff.go.jp/j/syouan/nouan/kome/k_hiryo/kokuji.html"],
  ["일본 · 厚生労働省 職場における化学物質対策", "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/anzeneisei03.html"],
  ["일본 · NITE-CHRIP 更新履歴", "https://www.chem-info.nite.go.jp/chem/chrip/chrip_search/html/update.html"],
  ["일본 · 消費者庁 食品添加物(食品衛生基準審査)", "https://www.caa.go.jp/policies/policy/standards_evaluation/food_additives"],
  ["일본 · e-Gov 법령검색", "https://laws.e-gov.go.jp/"],
  ["호주 · Federal Register of Legislation", "https://www.legislation.gov.au/"],
  ["미국 · Federal Register", "https://www.federalregister.gov/"],
  ["미국 · USITC Investigations Database System", "https://ids.usitc.gov/"],
  ["영국 · legislation.gov.uk", "https://www.legislation.gov.uk/"],
  ["영국 · GOV.UK", "https://www.gov.uk/"],
  ["오스트리아 · RIS", "https://www.ris.bka.gv.at/"],
  ["스웨덴 · Sveriges riksdag", "https://data.riksdagen.se/"],
  ["스웨덴 · Regeringskansliet(시행일)", "https://rkrattsbaser.gov.se/"],
  ["인도 · Department of Chemicals and Petrochemicals, Government of India", "https://chemicals.gov.in/petrochemicals-bis-standard"],
  ["인도 · The Gazette of India", "https://egazette.gov.in/"],
  ["EU · Publications Office(CELLAR)", "https://op.europa.eu/"],
  ["EU · European Commission, Access2Markets", "https://trade.ec.europa.eu/access-to-markets/en/home"],
  ["EU · Food and Feed Information Portal Database(식품첨가물)", "https://ec.europa.eu/food/food-feed-portal/screen/food-additives/search"],
  ["캐나다 · Department of Justice", "https://laws-lois.justice.gc.ca/"],
  ["대만 · 法務部 全國法規資料庫", "https://law.moj.gov.tw/"],
  ["대만 · 經濟部國際貿易署 公告訊息", "https://www.trade.gov.tw/Pages/List.aspx?nodeID=39"],
  ["대만 · 財政部關務署 反傾銷及平衡稅措施·業務公告", "https://web.customs.gov.tw/multiplehtml/717"],
  ["대만 · 環境部化學物質管理署·環境部主管法規共用系統", "https://www.cha.gov.tw/"],
  ["KOTRA · 중국 글로벌 이슈 모니터링", "https://www.data.go.kr/data/15146888/openapi.do"],
  ["KOTRA · 일본 글로벌 이슈 모니터링", "https://www.data.go.kr/data/15178608/openapi.do"],
  ["Wikidata · 품목 외국어 이름", "https://www.wikidata.org/"],
] as const;

function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand-sky hover:underline">{children}</a>;
}

/**
 * 해외 출처·라이선스 문구 한 줄(2026-12-05: 맨 아래 출처 펼침과 해외 규제 오른쪽 상세가 같이 쓴다. 문구는 하나만 둔다).
 * group: 나라·출처 묶음. 사이트 열쇠(source)는 licenseGroup() 으로 바꾼다.
 */
type LicenseGroup = "cn" | "vn" | "vn-congbao" | "jp" | "au" | "us" | "us-itc" | "uk" | "uk-govuk" | "at" | "se" | "in" | "in-bis" | "in-egazette" | "eu-cellar" | "eu-a2m" | "ca" | "tw" | "kotra" | "vn-draft" | "vn-vbpl" | "jp-customs" | "jp-maff" | "jp-mhlw" | "jp-nite" | "tw-trade" | "tw-customs" | "tw-cha" | "jp-caa" | "eu-food-additives" | "uk-hse" | "au-fsanz";
const LICENSE_ORDER: LicenseGroup[] = ["cn", "vn", "vn-congbao", "vn-draft", "vn-vbpl", "jp", "jp-customs", "jp-maff", "jp-mhlw", "jp-nite", "jp-caa", "au", "au-fsanz", "us", "us-itc", "uk", "uk-govuk", "uk-hse", "at", "se", "in", "in-bis", "in-egazette", "eu-cellar", "eu-a2m", "eu-food-additives", "ca", "tw", "tw-trade", "tw-customs", "tw-cha"];

export function licenseGroup(source: string): LicenseGroup | null {
  const map: Record<string, LicenseGroup> = {
    "cn-gov": "cn", "cn-mem": "cn", "vn-vanban": "vn", "jp-egov": "jp", "au-frl": "au", "us-fr": "us", "uk-leg": "uk",
    "at-ris": "at", "se-riksdag": "se", "in-dcpc": "in", "eu-cellar": "eu-cellar", "eu-a2m": "eu-a2m", "ca-justice": "ca",
    "tw-moj": "tw", "kr-kotra-cn": "kotra", "kr-kotra-jp": "kotra", "us-itc": "us-itc", "uk-govuk": "uk-govuk", "in-egazette": "in-egazette",
    "vn-congbao": "vn-congbao", "in-bis": "in-bis", "vn-chinhphu-draft": "vn-draft", "vn-vbpl": "vn-vbpl", "jp-customs": "jp-customs", "jp-maff": "jp-maff", "jp-mhlw": "jp-mhlw", "jp-nite": "jp-nite", "tw-trade": "tw-trade", "tw-customs": "tw-customs", "tw-cha": "tw-cha", "jp-caa": "jp-caa", "eu-food-additives": "eu-food-additives", "uk-hse": "uk-hse", "au-fsanz": "au-fsanz",
  };
  return map[source] ?? null;
}

/** 해외 규제 오른쪽 상세 맨 아래 출처 한 줄: 그 사이트의 출처·라이선스 문구 */
export function OverseasLicense({ source, auAccessedOn }: { source: string; auAccessedOn: string }) {
  const g = licenseGroup(source);
  return g ? <LicenseText group={g} auAccessedOn={auAccessedOn} /> : null;
}

function LicenseText({ group, auAccessedOn }: { group: LicenseGroup; auAccessedOn: string }) {
  const [y, m, d] = auAccessedOn.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  switch (group) {
    case "cn":
      return <>중국: 来源：中国政府网、中华人民共和国应急管理部. 원자료의 출처와 원문 링크를 각 문서에 표시합니다. 본문에서 품목·규제 단어를 찾으며 첨부파일 내부는 검색하지 않습니다.</>;
    case "vn":
      return <>베트남: Nguồn: Cục Thông tin và Truyền thông Chính phủ (www.chinhphu.vn), vanban.chinhphu.vn.</>;
    case "vn-congbao":
      return <>베트남 정부 전자관보(congbao.chinhphu.vn): Nguồn: Công báo điện tử Chính phủ (congbao.chinhphu.vn). 제목·문서 번호·발행일·링크만 표시하며, 본문과 PDF 는 원문 화면에서 확인하세요.</>;
    case "vn-draft":
      // 11단계(2026-12-10): 정부 포털 화면 아래 "Ghi rõ nguồn 'Cục Thông tin và Truyền thông Chính phủ' hoặc 'www.chinhphu.vn' khi phát hành lại …"
      return <>베트남 법령 초안: Nguồn: www.chinhphu.vn (Cục Thông tin và Truyền thông Chính phủ). 포털에 게시된 초안의 제목·의견수렴 기간·담당 부처·첨부 링크만 표시합니다(각 부처 자체 사이트에만 올린 초안은 포함되지 않을 수 있음). 첨부는 원문 화면에서 확인하세요.</>;
    case "jp-customs":
      // 88단계(2026-12-10): 이용규약 "商用利用も可能"·PDL1.0(출처 기재, 가공하면 가공 표시). PDF 는 받지 않음
      return (
        <>
          {CUSTOMS_SOURCE_LINE} <Link href="https://www.customs.go.jp/kyotsu/rules.htm">이용규약</Link> ·{" "}
          <Link href="https://www.digital.go.jp/resources/open_data/public_data_license_v1.0">PDL1.0</Link>.
        </>
      );
    case "tw-cha":
      // 96단계(2026-12-10): 「網站資料開放宣告」 CC BY 4.0(상업 이용 가능, "使用時應註明出處", "僅得以原提供機關名義提供公眾使用" → 기관 이름 표기)
      return (
        <>
          {TW_CHA_SOURCE_LINE} <Link href="https://www.cha.gov.tw/cp-75-61-609f2-1.html">網站資料開放宣告</Link> ·{" "}
          <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>.
        </>
      );
    case "tw-customs":
      // 94단계(2026-12-10): 「財政部關務署」政府網站資料開放宣告(상업 이용 가능, "使用時，應註明出處"). /download/(robots 금지) 첨부는 받지 않음, 개인·회사 처분은 저장하지 않음
      return (
        <>
          {TW_CUSTOMS_SOURCE_LINE} <Link href="https://web.customs.gov.tw/singlehtml/694">政府網站資料開放宣告</Link>.
        </>
      );
    case "tw-trade":
      // 93단계(2026-12-10): 「政府網站資料開放宣告」 政府資料開放授權條款-第1版(상업 이용 가능, "使用時，應註明出處"). 公示送達은 저장하지 않음, 첨부는 明細表 PDF 의 CCC 번호만 맞춤
      return (
        <>
          {TW_TRADE_SOURCE_LINE} <Link href="https://www.trade.gov.tw/pages/detail.aspx?nodeid=4247&pid=723446">政府網站開放資料宣告</Link>.
        </>
      );
    case "eu-food-additives":
      // 98단계(2026-12-10): 집행위 legal notice "© European Union … CC BY 4.0 … appropriate credit is given and changes are indicated"
      return (
        <>
          {EUFA_SOURCE_LINE} <Link href="https://commission.europa.eu/legal-notice_en">Legal notice</Link> ·{" "}
          <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>.
        </>
      );
    case "jp-caa":
      // 97단계(2026-12-10): 소비자청 이용규약 PDL1.0 준거(출처 기재, 가공한 것과 그 주체 표기). ffcr.or.jp 는 부르지 않음
      return (
        <>
          {JP_CAA_SOURCE_LINE} <Link href="https://www.caa.go.jp/terms_of_use/">利用規約・リンク・著作権等</Link> ·{" "}
          <Link href="https://www.digital.go.jp/resources/open_data/public_data_license_v1.0">PDL1.0</Link>.
        </>
      );
    case "jp-nite":
      // 92단계(2026-12-10): CHRIP 이용조건(상업 이용 가능, 출처·가공 표시, CAS 재배포 금지 → CAS 는 표시하지 않음)
      return (
        <>
          {NITE_SOURCE_LINE} <Link href="https://www.chem-info.nite.go.jp/chem/chrip/chrip_search/html/condUse.html">利用条件</Link>.
        </>
      );
    case "jp-mhlw":
      // 91단계(2026-12-10): 후생성 이용조건 PDL1.0 준거(출처 기재, 가공 표시). PDF·엑셀은 받지 않음
      return (
        <>
          {MHLW_SOURCE_LINE} <Link href="https://www.mhlw.go.jp/chosakuken/index.html">利用規約・リンク・著作権等</Link>.
        </>
      );
    case "jp-maff":
      // 90단계(2026-12-10): 농수성 이용조건 PDL1.0 준거(출처 기재, 가공 표시). PDF 는 받지 않음
      return (
        <>
          {MAFF_SOURCE_LINE} <Link href="https://www.maff.go.jp/j/use/link.html">リンクについて・著作権</Link>.
        </>
      );
    case "vn-vbpl":
      // 12단계(2026-12-10): 시행령 52/2015/NĐ-CP(2023 개정) 제18조 2항 무료 활용·사용. robots 가 막은 /api/·/Pages/ 는 쓰지 않음
      return <>{VBPL_SOURCE_LINE}</>;
    case "jp":
      return <>일본: e-Gov 법령검색 자료를 가공(AI 번역)했습니다. <Link href="https://laws.e-gov.go.jp/terms">이용규약(PDL1.0)</Link>.</>;
    case "au":
      return <>호주: Based on content from the Federal Register of Legislation at {d} {months[m - 1]} {y}. For the latest information on Australian Government legislation please go to <Link href="https://www.legislation.gov.au">https://www.legislation.gov.au</Link>. <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link> · <Link href="https://www.legislation.gov.au/terms-of-use">이용조건</Link>.</>;
    case "us":
      return <>미국: Federal Register 자료를 선별·번역한 참고 정보입니다. 법적 확인은 원문과 공식 관보를 따릅니다.</>;
    case "us-itc":
      return <>미국 조사 현황: U.S. International Trade Commission, Investigations Database System (<Link href="https://www.usa.gov/publicdomain/label/1.0/">공공 영역</Link>). 수입 피해 조사 중 우리 품목을 선별해 단계·상태를 한국어로 정리했습니다. 관세 부과 여부는 상무부 명령 원문을 확인하세요.</>;
    case "uk-govuk":
      return <>영국 정부 안내: GOV.UK, <Link href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</Link>. Contains public sector information licensed under the Open Government Licence v3.0. 문서를 선별·번역했습니다.</>;
    case "au-fsanz":
      // 102단계(2026-12-10): FSANZ 저작권 화면 "CC BY 4.0 … you must attribute the work in the following manner: © Food Standards Australia New Zealand", 로고·보증처럼 보이는 문구 쓰지 않음
      return (
        <>
          {FSANZ_SOURCE_LINE} <Link href={FSANZ_CC_URL}>CC BY 4.0</Link> · <Link href={FSANZ_COPYRIGHT_URL}>Copyright</Link>.
        </>
      );
    case "uk-hse":
      // 99단계(2026-12-10): HSE 저작권 화면의 권장 출처 문구 + OGL v3 링크. HSE 로고는 쓰지 않음("The HSE logo cannot be reproduced …"). 엑셀은 받지 않음
      return (
        <>
          {UK_HSE_SOURCE_LINE} <Link href={UK_HSE_OGL_URL}>Open Government Licence v3.0</Link> · <Link href={UK_HSE_COPYRIGHT_URL}>HSE Copyright</Link>.
        </>
      );
    case "uk":
      return <>영국: Contains public sector information licensed under the <Link href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</Link>.</>;
    case "at":
      return <>오스트리아: Datenquelle: Rechtsinformationssystem des Bundes (RIS). <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link> · <Link href="https://www.ris.bka.gv.at/RisInfo/OGD-FAQ.pdf">OGD 이용조건</Link>. 자료를 선별·번역했습니다.</>;
    case "se":
      return <>스웨덴: Källa: Sveriges riksdag. 시행일 출처: Regeringskansliet. <Link href="https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/">공개데이터 안내</Link>.</>;
    case "in":
      return <>인도: Department of Chemicals and Petrochemicals, Government of India. 공고 제목·날짜·링크를 선별했습니다. <Link href="https://chemicals.gov.in/website-policies">Website Policies</Link>.</>;
    case "in-bis":
      // 86단계(2026-12-09): BIS Copyright Policy "정확히 옮기고 출처를 눈에 띄게 밝히면 무료로 다시 실을 수 있음", Terms & Conditions "법 해석 자료가 아님"
      return <>인도: Bureau of Indian Standards (bis.gov.in) 의무 인증 제품 표·시행 예정 QCO 표. 제목·번호·날짜·링크만 정확히 옮겼습니다. 법 해석 자료가 아닙니다(BIS 약관). <Link href="https://www.bis.gov.in/copyright-policy/?lang=en">Copyright Policy</Link>.</>;
    case "in-egazette":
      return <>인도 관보: The Gazette of India, Department of Publication, Government of India (제목·관보 번호만 표시, 원문은 관보 화면). 관보에 실린 것은 인도 저작권법 제52조(1)(q)(i)에 따라 다시 싣는 것이 허용됩니다(국회 법률 본문은 예외).</>;
    case "eu-cellar":
      return <>EU 관보: 유럽연합 출판국 CELLAR, Commission Decision 2011/833/EU. 법적 효력은 EU 관보 정본에 있습니다. <Link href="https://eur-lex.europa.eu/content/legal-notice/legal-notice.html">EUR-Lex 이용조건</Link>.</>;
    case "eu-a2m":
      return <>EU 수입 조치: European Commission, Access2Markets. <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link> · <Link href="https://commission.europa.eu/legal-notice_en">이용조건</Link>. 일반 관세를 제외한 조치를 선별하여 원산지·회사별 세율을 묶고 한국어로 정리했습니다.</>;
    case "ca":
      return <>캐나다: Department of Justice Canada. <Link href="https://laws-lois.justice.gc.ca/eng/regulations/SI-97-5/FullText.html">Reproduction of Federal Law Order(SI/97-5)</Link>에 따라 옮긴 비공식 참고 정보입니다.</>;
    case "tw":
      return <>대만: 法務部 全國法規資料庫. <Link href="https://data.gov.tw/license/">政府資料開放授權條款 第1版</Link> · <Link href="https://law.moj.gov.tw/Service/Copyright.aspx">자료 개방 선언</Link>. 원자료를 선별·번역했습니다.</>;
    case "kotra":
      return <>KOTRA 동향: KOTRA 글로벌 이슈 모니터링(공공데이터포털). 공공데이터포털 데이터셋의 이용조건을 따릅니다.</>;
  }
}

export function SiteSources({ auAccessedOn, billCheckedOn = null }: { auAccessedOn: string; billCheckedOn?: string | null }) {
  return (
    <SourceToggle credits={
      <div className="mb-2 space-y-1">
        <p className="font-semibold text-brand-navy">데이터 출처</p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {sources.map(([label, href]) => <li key={label}><Link href={href}>{label}</Link></li>)}
        </ul>
        <p>입법예고·행정예고: <Link href="https://www.data.go.kr/data/15109157/openapi.do">전자관보(행정안전부)</Link>, <Link href="https://opinion.lawmaking.go.kr/">법제처 국민참여입법센터</Link></p>
        <p>출처 : <Link href="https://open.assembly.go.kr/">열린국회정보</Link>, 법률안 심사 및 처리(의안검색)·의안정보 통합 API{billCheckedOn ? `, ${billCheckedOn.replaceAll("-", ".")}` : " (조회 기록 없음)"}</p>
        <p>해외 제목의 AI 번역, 관련 품목 선별, 날짜·세율 정리 및 비교는 이 서비스에서 가공한 것입니다. 원기관의 공식 번역이나 승인을 의미하지 않습니다.</p>
      </div>
    }>
      <div className="space-y-2">
        <p className="font-semibold text-brand-navy">국내 이용조건</p>
        <p>관세청의 2026년 HS부호·표준품명을 선별·정리하여 이용했습니다. <Link href="https://www.kogl.or.kr/info/license.do?lCode=1">공공누리 제1유형(출처표시)</Link>.</p>
        <p>한국환경공단 화학물질·유독물 GHS, 안전보건공단 MSDS, 소방청 위험물, 해양수산부 위험물정보, KOTRA 중국·일본 API: 각 공공데이터포털 데이터셋의 이용조건을 따릅니다. MSDS 자료는 참고용이며 제조·수입자의 MSDS 작성·제공 의무를 대신하지 않습니다.</p>
        <p>법령·고시·공고는 <Link href="https://www.law.go.kr/법령/저작권법/제7조">저작권법 제7조</Link>의 범위와 원문을 확인하세요. 기관의 해설·일반 게시물·제3자 저작물까지 동일한 조건이 적용되는 것은 아닙니다.</p>
        <p>행정예고 게시물별 조건: <Link href="https://www.mfds.go.kr/wpge/m_34/de010803l001.do">식약처</Link> · <Link href="https://www.rda.go.kr/datacprprot.do">농진청</Link> · <Link href="https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?mi=7421&cntntsId=2610">관세청 저작권정책</Link>. 공공누리 유형 및 별도 권리 표시는 각 원문을 따릅니다.</p>
        <p>법제처 자료: <Link href="https://moleg.go.kr/menu.es?mid=a10205040000">저작권정책</Link>. 관보·법률안은 각 행의 발행기관·공포일·원문 링크를 함께 확인하세요.</p>
        <p className="font-semibold text-brand-navy">해외 이용조건</p>
        {LICENSE_ORDER.map((g) => (
          <p key={g}>
            <LicenseText group={g} auAccessedOn={auAccessedOn} />
          </p>
        ))}
        <p>품목 외국어 이름: Wikidata 구조화 데이터, <Link href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</Link> · <Link href="https://www.wikidata.org/wiki/Wikidata:Licensing">라이선스 안내</Link>. 이름 후보를 품목 정보와 대조하여 사용합니다.</p>
        <p>시행일은 원문에 적힌 날짜이며 찾지 못하면 -로 표시합니다. 제3자 저작물·로고·별도 권리 표시는 각 원자료의 조건을 따릅니다.</p>
      </div>
    </SourceToggle>
  );
}
