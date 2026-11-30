# 규제

담당 브랜치: `minjeong`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/regulation` | 규제 | `page.tsx` |

한 화면 안에서 탭과 거르기를 주소 뒤 값으로 나눈다(하위 주소 없음).

- 위: 요약 카드 4개(바뀐 규제, 바뀐 법령(준비 중), 확인 필요, 조회 실패). 누르면 `?filter=regulation|law|check|failed`
- `?tab=changes`(기본) 바뀐 내역: 확인 안 한 것 → 해당 여부 순(항상 → 확인 필요 → 용도에 따라 → 해당 없음) → 최신 순. [확인했음]으로 `reviewed = true`. `&reviewed=hide`면 확인한 줄 숨김
- `?tab=items` 품목별 현재 규제: 28종, 누르면 세관장확인·A·B·C 현재 값. `&q=` 품명·CAS·HS 코드 검색
- `?tab=recipients` 알림 받는 사람: 추가(형식·중복 검사, 소문자로 저장), 받기 켜기/끄기, 삭제

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 이 분야만 쓰는 화면 조각 |
| `_lib/` | 로직 |
| `_adapters/<서비스>/` | 외부 서비스 연결(인터페이스, 샘플 구현, 실제 구현) |

필요한 폴더는 처음 파일을 만들 때 함께 만든다.

### 지금 있는 것

`_adapters/` (공공데이터포털 키 `REGULATION_DATA_GO_KR_KEY`가 없으면 샘플 구현으로 돈다)

| 서비스 | 내용 |
| --- | --- |
| `customs-requirements/` | 관세청 세관장확인대상 물품 (HSK 10자리 → 수입요건) |
| `keco-chemicals/` | A. 한국환경공단 화학물질 정보 (CAS → 물질 분류·함량·고시) |
| `kosha-msds/` | B. 안전보건공단 MSDS (CAS → 법적 규제현황, 유해성 분류) |
| `nfa-hazmat/` | C. 소방청 국가 위험물 정보 (CAS → 위험물 품명, UN 번호) |
| `data-go-kr/` | 위 네 API가 같이 쓰는 도구 (키 가리기, 일시 오류 다시 시도) |
| `email/` | 알림 메일. 지금은 모의 발송만 있다 (다른 분야도 쓰게 되면 병합 담당자와 정해 `lib/adapters/`로 옮긴다) |

`_components/` (화면 조각)

| 파일 | 내용 |
| --- | --- |
| `summary-cards.tsx`, `tabs.tsx` | 요약 카드, 탭 |
| `changes-tab.tsx`, `items-tab.tsx`, `recipients-tab.tsx` | 탭 내용 |
| `add-recipient-form.tsx` | 받는 사람 추가 칸 (클라이언트, `useActionState`) |
| `applies-badge.tsx`, `view.ts` | 해당 여부 표시, 주소(`?tab=`)·날짜 도구 |

색은 `globals.css`의 색 이름만 쓴다. 빨간색이 없어서 '확인 필요'·'조회 실패' 카드 띠는 가장 진한 `brand-navy`를 쓴다.

`_lib/`

| 파일 | 내용 |
| --- | --- |
| `items.ts` | 관리 품목 28종 설정 (품목은 이 파일만 읽는다) |
| `applicability.ts` | 우리 물질 해당 여부 표 |
| `customs-baseline.ts`, `chem-baseline.ts` | 세관장확인 / A·B·C 조회해 기준표 만들기 |
| `regulation-check.ts` | DB 현재 상태와 비교, 바뀐 내역 만들기·저장 |
| `alert.ts` | 알림 메일 내용 만들기 |
| `recipients.ts` | 알림 받는 사람 읽기·추가·삭제, 보낼 주소 합치기(표 + `REGULATION_ALERT_TO`) |
| `run-check.ts` | 조회 → 비교·저장 → 알림 → `collection_runs` 기록 (실행 파일과 예약 경로가 같이 쓴다) |
| `screen-data.ts` | 화면 자료 읽기 (서버에서만) |
| `actions.ts` | 화면의 서버 동작 (확인했음, 받는 사람 추가·켜기/끄기·삭제). 모두 `requireAllowedUser()` 먼저 |
| `*.mjs` | 터미널 실행 파일. `ts-hooks.mjs`는 실행 파일이 TS 파일을 읽게 하는 설정 |

실행 명령어 (저장소 폴더에서, 결과 파일은 저장소 밖 `../regulation-output/`에 저장)

```
node "app/(app)/regulation/_lib/check-items.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-customs-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-chem-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run --simulate --notify
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove
```

- `check-items.mjs`: 품목 설정 검사
- `run-customs-baseline.mjs`, `run-chem-baseline.mjs`: 기준표 파일 저장
- `run-regulation-check.mjs`: DB와 비교. `--dry-run`은 DB에 쓰지 않음, `--simulate`는 바뀐 척 시험, `--notify`는 알림 메일(모의 발송). 옵션 없이 실행하면 DB에 저장한다.
- `demo-changes.mjs`: 화면 확인용 시험 바뀐 내역. `--add`는 3줄 넣기, `--remove`는 `field = '시험용'`인 줄만 지우기

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/regulation.sql`에 추가한다. 표 이름은 `regulation_`로 시작한다.
  지금 표: `regulation_customs_requirements`, `regulation_chem_facts`, `regulation_changes` (`20261130031448_regulation_tables.sql`),
  `regulation_alert_recipients` (`20261130064515_regulation_alert_recipients.sql`)
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
