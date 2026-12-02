# 수신처 분류 참고 자료 (docs/ref)

아파트·관공서·공공기관 이름의 특징을 뽑아 **수신처 자동 분류 규칙**을 만들 때 쓰는 **공개 공식 목록 원본**입니다.
원본은 수정하지 않습니다. 실제 고객 자료(견적 접수 엑셀)는 이 폴더가 아니라 `private/`에 두며, GitHub에 올리지 않습니다.

---

## 1. 파일 목록

받은 날짜: 2026-12-01 (3개 파일 모두)

| 폴더 | 파일 이름 | 내용 | 버전 | 원본 이름 |
|---|---|---|---|---|
| kapt/ | `kapt_complex-area_261127.xlsx` | K-apt 공동주택 단지 면적정보. 단지 하나가 평형마다 여러 줄 (91,722줄 · 단지 21,525곳) | 261127 (2026년 11월 매주 금요일 추출) | `20261127_단지_면적정보.xlsx` |
| org/ | `org_agency-codes_261130.txt` | 행정표준 기관코드 전체자료 (유형분류 의미 포함). 473,376곳 중 현존 133,530곳. **GitHub에 올리지 않음**(약 95MB, `.gitignore`) | 261130 (압축 파일 안 자료 날짜) | `기관코드 전체자료(유형분류 의미추가).txt` |
| org/ | `org_agency-names_261130.csv` | 위 원본에서 분류에 쓰는 줄·칸만 남긴 파일 (26,963곳, UTF-8). GitHub에 올리는 쪽 | 261130 | — (자동 생성) |
| alio/ | `alio_institution-list_2026.xlsx` | 공공기관 일반현황 (355곳, 부설기관 포함) | 2026 (공시 기준 연도) | `일반현황_2026.xlsx` |

**파일 이름 규칙:** `출처_내용_버전.확장자` (`docs/kma`와 같음)
- 영어 소문자를 씁니다. 단어 사이는 하이픈(-), 항목 사이는 밑줄(_)로 구분합니다.
- 출처 약어: `kapt` K-apt 공동주택관리정보시스템 · `org` 행정표준코드관리시스템 기관코드 · `alio` 공공기관 경영정보 공개시스템

---

## 2. 파일 형식

| 파일 | 형식 | 머리글 위치 | 분류에 쓰는 칸 |
|---|---|---|---|
| `kapt_complex-area_261127.xlsx` | 엑셀, 시트 `sheet1` | 2번째 줄 (1번째 줄은 안내 문구) | 시도, 시군구, 단지코드, 단지명 |
| `org_agency-codes_261130.txt` | 탭으로 나눈 글자 파일, 인코딩 **CP949**, 줄바꿈 CRLF | 1번째 줄 | 기관코드, 전체기관명, 최하위기관명, 유형분류_대_의미, 존폐여부(0 현존 · 1 폐지) |
| `alio_institution-list_2026.xlsx` | 엑셀, 시트 `일반현황` | 2~3번째 줄 (두 줄로 나뉜 머리글) | 기관명, 기관유형, 소재지 |

- K-apt 파일은 엑셀 안의 시트 크기 정보가 잘못 적혀 있어, 코드에서 읽을 때 크기 정보를 다시 계산해야 전체 줄이 읽힙니다.
- 기관코드 파일에는 폐지된 기관과 학교·유치원·금융기관도 들어 있습니다. 분류에 어느 유형까지 쓸지는 분류 규칙 문서(`naming-patterns.md`)에 적습니다.

---

## 3. 주의 사항

- 이 폴더의 자료는 공개된 공식 자료입니다. 다만 **기관코드 원본(약 95MB)은 GitHub에 올리지 않고**(`.gitignore`), 분류에 쓰는 줄·칸만 남긴 `org_agency-names_261130.csv`를 올립니다. 줄인 기준은 [naming-patterns.md](naming-patterns.md) 1장에 있습니다.
- 각 사이트 자료는 수시로 바뀝니다. 같은 이름의 기관·단지가 나중에 없어지거나 이름이 바뀔 수 있습니다.

**새 버전을 받았을 때**
1. 새 원본을 버전이 붙은 새 이름으로 같은 폴더에 넣습니다. 기존 파일은 지우지 않습니다.
2. 이 README의 1번 표에 한 줄을 더 적습니다.
3. `lib/weather/data/build/gen-ref.mjs` 맨 위 `FILES`의 경로를 새 이름으로 바꾸고 `node lib/weather/data/build/gen-ref.mjs`를 실행합니다. `naming-patterns.md`, 줄인 기관코드 CSV, 분류 함수가 쓰는 `lib/weather/data/ref-names.ts`가 다시 만들어집니다.

---

## 4. 수신처 가져오기 (견적 접수 엑셀 → 수신처 목록)

1. 견적 접수 엑셀을 `private/orders_YYMMDD.xlsx`로 넣습니다(원본은 그대로 두고 복사본을 넣음).
2. **미리보기**: `node lib/weather/import/import-recipients.mjs` — DB에 쓰지 않고 개수 요약과 직원 확인용 엑셀 `private/recipients_review_YYMMDD.xlsx`만 만듭니다. '분류 확인'·'번호 확인'·'지역 확인 필요' 줄이 맨 위에 모입니다.
3. **DB 반영**: `node lib/weather/import/import-recipients.mjs --apply`
   - 직원이 화면에서 바꾼 분류·지역·고른 번호·수신거부는 다시 실행해도 그대로 둡니다.
   - 엑셀에서 빠진 수신처는 지우지 않습니다.
4. 분류 규칙은 `lib/weather/classify.ts`, 정리·합치기 규칙은 `lib/weather/recipient-import.ts`에 있습니다. 테스트: `node --test lib/weather/classify.test.mjs lib/weather/recipient-import.test.mjs`

---

## 5. 출처

- K-apt 공동주택관리정보시스템: https://www.k-apt.go.kr (단지 면적정보 엑셀. 받은 메뉴 위치 확인 필요)
- 행정표준코드관리시스템 기관코드 조회: https://www.code.go.kr/stdcode/orgCodeL.do ('기관코드 전체자료' 버튼)
- 재정경제부_공공기관 일반현황 (공공데이터포털, 이용허락범위 제한 없음): https://www.data.go.kr/data/15087795/fileData.do
