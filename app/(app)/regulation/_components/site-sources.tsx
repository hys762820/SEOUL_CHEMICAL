import { SourceToggle } from "./source-toggle";

// 규제 화면 맨 아래 출처(모든 탭 공통, 2026-12-03 하나로 합침). 늘 보이는 한 줄 + "참고용" 안내 + [출처·라이선스 보기 ▾]로 국내·해외 묶음을 펼친다.
// 문구는 바꾸지 않고 위치만 옮겼다: 국내 = 전에 page.tsx 맨 아래 출처 줄, 해외 = 전에 해외 규제 탭 맨 아래 나라별 문구(regulation.md "해외 규제" 표와 같다).

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** 호주 표기의 날짜("[full date of download]"): 2026-12-02 → 2 December 2026 */
function fullDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${EN_MONTHS[m - 1]} ${y}`;
}

const linkCls = "text-brand-sky hover:underline";

/** auAccessedOn: 호주 자료를 마지막으로 받은 날(서울 날짜, 호주 CC BY 표기용). 없으면 오늘 */
export function SiteSources({ auAccessedOn, billCheckedOn = null }: { auAccessedOn: string; billCheckedOn?: string | null }) {
  return (
    <SourceToggle>
      <div>
        <p className="font-semibold text-brand-navy">국내</p>
        <p>출처: 관세청(세관장확인대상물품, HS부호·표준품명), 한국환경공단, 한국산업안전보건공단, 소방청, 법제처 국가법령정보센터</p>
        <p>입법예고·행정예고: 법제처 국민참여입법센터</p>
        <p>식약처·농진청·관세청 행정예고: 각 기관 누리집(공공누리 출처 표시)</p>
        {/* 42단계(2026-12-05): 품목 상세 유독물 GHS·해상 운송 줄 */}
        <p>유독물 GHS: 한국환경공단(공공데이터포털, 이용허락범위 제한 없음)</p>
        <p>해상 위험물(IMDG): 해양수산부(공공데이터포털, 이용허락범위 제한 없음)</p>
        {/* 37단계(2026-12-05): 우리 품목 무역위원회·덤핑 공고, 감시 법령 정정 공고 */}
        <p>관보: 행정안전부 전자관보(관보 목록 정보, 공공데이터포털)</p>
        {/* 열린국회정보 Open API 이용약관 제7조 출처표시 모양(2026-12-04, 30단계) */}
        <p>국회 법률안: 출처 : 열린국회정보, 법률안 심사 및 처리(의안검색){billCheckedOn ? `, ${billCheckedOn}` : ""}</p>
      </div>
      <div className="space-y-1">
        <p className="font-semibold text-brand-navy">해외</p>
        <p>시행일은 그 나라 사이트나 문서 본문에 적힌 날짜이고, 찾지 못하면 -로 표시합니다.</p>
        <p>중국은 문서 본문에서 품목 이름과 화학물질 규제 단어를 찾습니다. 첨부 파일 안은 보지 않습니다.</p>
        <p className="font-semibold text-ink">각 나라 공식 사이트의 공개 자료를 찾아 연결한 것이며, 참고용입니다.</p>
        <p>문서 제목의 한국어 번역은 원자료를 가공(AI 번역)한 것입니다. 원문 제목과 원문 링크는 그대로 둡니다.</p>
        <p>중국: 출처 중국 국무원(www.gov.cn), 중국 응급관리부(www.mem.gov.cn)</p>
        {/* 32단계(2026-12-04): KOTRA 무역관 이슈 글(법령 원문 아님). 제목·요약은 원문 그대로 */}
        <p>중국 동향: 대한무역투자진흥공사(KOTRA) 중국 글로벌 이슈 모니터링, 공공데이터포털</p>
        <p>일본 동향: 대한무역투자진흥공사(KOTRA) 일본 글로벌 이슈 모니터링, 공공데이터포털</p>
        {/* 36단계(2026-12-05): 대만 법령 묶음 감시 */}
        <p>대만 법령: 法務部 全國法規資料庫(政府資料開放授權條款 第1版)</p>
        <p>베트남: 출처 베트남 정부 법령문서(vanban.chinhphu.vn)</p>
        <p>일본: 출처 e-Gov 법령검색(laws.e-gov.go.jp). 제목 번역은 원자료를 가공(AI 번역)했음.</p>
        <p>
          {/* 제목을 번역(변경)해 보여 주므로 호주 terms-of-use 의 "바꾼 내용" 문구를 쓴다 */}
          호주: Based on content from the Federal Register of Legislation at {fullDate(auAccessedOn)}. For the latest information on Australian
          Government legislation please go to{" "}
          <a href="https://www.legislation.gov.au" target="_blank" rel="noopener noreferrer" className={linkCls}>
            https://www.legislation.gov.au
          </a>
          . 라이선스:{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className={linkCls}>
            CC BY 4.0
          </a>
        </p>
        <p>미국: 출처 미국 연방관보(www.federalregister.gov)</p>
        <p>
          영국: 영국 공공정보 라이선스(
          <a
            href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
            target="_blank"
            rel="noopener noreferrer"
            className={linkCls}
          >
            Open Government Licence
          </a>
          )에 따른 공공부문 정보를 포함함
        </p>
        <p>
          오스트리아: 출처: 오스트리아 연방법령정보시스템. 라이선스:{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener noreferrer" className={linkCls}>
            CC BY 4.0
          </a>
        </p>
        <p>스웨덴: 출처: 스웨덴 의회. 시행일 출처: 스웨덴 정부 법령 등록부(rkrattsbaser.gov.se)</p>
        <p>인도: Department of Chemicals and Petrochemicals, Government of India (chemicals.gov.in) 공고 목록. 제목·날짜·링크만 옮김.</p>
        <p>EU: 출처 유럽연합 출판국(EU 관보 데이터), 재사용 근거 Commission Decision 2011/833/EU. 법적 효력은 EU 관보 전자판에만 있습니다.</p>
        {/* 44단계(2026-12-05): 해외 규제 탭 EU 수입 조치(참고) 묶음·품목 상세 EU 줄 */}
        <p>EU 수입 조치: European Commission, Access2Markets (CC BY 4.0)</p>
        <p>
          캐나다: 출처 캐나다 법무부 법령 사이트(laws-lois.justice.gc.ca), Reproduction of Federal Law Order(SI/97-5)에 따라 옮김. 공식판이 아닙니다.
        </p>
      </div>
    </SourceToggle>
  );
}
