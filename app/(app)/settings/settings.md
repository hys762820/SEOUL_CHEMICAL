# 환경설정 (톱니바퀴)

- 담당 브랜치: `minji` (2026-12-04 PM·팀 합의로 접수및견적 담당이 만든다)
- 폴더: `app/(app)/settings/`, 표: `settings_toggles`

## 무엇을 하나

- 화면 왼쪽 아래 구석(왼쪽·아래 20px, 지름 36px 동그라미. 좁은 화면에서는 메뉴 줄 오른쪽 끝)의 톱니바퀴를 누르면 '환경설정' 팝업이 뜬다. 왼쪽 메뉴가 있는 모든 화면에 보인다.
  - 개발 화면(`npm run dev`)에서는 같은 자리에 Next 'N' 표시가 겹친다. 'N'을 끌어 다른 구석으로 옮기면 된다(실제 사이트에는 'N'이 없다).
- 팝업에서 주제별(뉴스 / 규제 / 나라장터 입찰, 규제 화면과 같은 밑줄 탭)로 품목을 켜고 끄고, 품목을 펼쳐 키워드를 켜고 끈다. 품목 목록은 넓은 화면에서 두 줄로 나란히 보이고, 펼친 품목은 한 줄을 다 쓴다.
- 탭 아래 '지금 고치는 곳' 줄에 어느 탭(예: 시장동향 › 뉴스)의 품목·키워드인지 보이고, 그 탭의 품목 관리 화면으로 가는 링크가 있다.
- 더하기(각 탭의 품목 관리와 같은 방법):
  - 뉴스: 품목을 펼치면 해외 검색어(영어, 모두 합쳐 100자까지)·국내 검색어·국내 제외어 칸에 '더할 말'을 넣어 더한다.
  - 나라장터 입찰: '+ 품목 추가' → 이름으로 찾기(지금까지 받은 공고에 나온 품목, 입찰 탭의 `searchItemCandidates` 를 읽기로 씀) 또는 이름 + 세부품명번호(숫자 10자리) 직접 넣기. 입찰 탭이나 환경설정에 이미 있으면 막는다.
  - 규제: 더하기 없음(HS코드는 켜고 끄기만).
  - 더한 것은 '더함'으로 보이고 지울 수 있다. 각 탭에 원래 있는 것은 지우지 못하고 끄기만 한다.
  - 나라장터 입찰: `bid_items` 의 품목(세부품명번호 표시). 키워드 없음.
  - 뉴스: `news/_lib/keywords.ts` 의 품목 + `news_product_overrides` 의 켜기 값·더한 검색어. 키워드 = 국내 검색어, 해외 검색어.
  - 규제: `regulation/_lib/items.ts` 28종 + `regulation_custom_items`(켜진 것). 품목 켜기 = 알림 켜기(`regulation_item_settings.alerts_enabled`), 키워드 = HS코드(`code_slots`, 없으면 items.ts 후보).
- 각 탭의 지금 값은 읽기만 한다. 켜고 끈 값은 `settings_toggles` 에만 저장한다(줄이 없으면 그 탭의 지금 값을 따른다). 그래서 **지금은 각 탭의 수집·화면에 영향이 없다.** 팝업 위에도 그렇게 적어 둔다.
- 각 탭의 지금 값과 다르게 저장한 품목은 '탭과 다름'으로 보인다. 연동하면 그 값으로 바뀔 품목이다.
- 검색 칸으로 품목·키워드를 찾는다. 주제 탭 옆 숫자는 켜진 품목 수 / 전체.

## 파일

| 파일 | 내용 |
| --- | --- |
| `_components/settings-button.tsx` | 톱니바퀴 버튼과 팝업(주제 탭, 찾기, 품목 스위치, 키워드 칩) |
| `_lib/actions.ts` | 서버 액션(로그인·허용 목록 확인 뒤 읽기·저장) |
| `_lib/settings-db.ts` | 세 탭의 품목·키워드 읽기(읽기만), `settings_toggles` 읽기·저장 |
| `_lib/types.ts` | 공통 정의 |
| `supabase/migrations/20261204095654_settings_toggles.sql` | 표(RLS 켬, service_role 만) |
| `supabase/migrations/20261205025153_settings_toggles_added.sql` | 더한 줄 표시(`added`), 입찰 세부품명번호(`sub`), 키워드 종류에 `ko_exclude` 추가 |

- 팝업 틀은 접수및견적의 `quote/_components/modal.tsx` 를 쓴다.
- 톱니바퀴는 공용 파일 `app/(app)/app-shell.tsx` 에 넣었다(팀 합의).

## 연동할 때 (PM 승인 뒤)

- 각 탭이 수집·화면에서 쓰는 켜기 값을 읽을 때 `settings_toggles` 를 먼저 보고, 줄이 없으면 지금 값을 쓰게 하거나, 환경설정에서 바꿀 때 각 탭의 표에도 같이 쓰게 한다. 어느 쪽으로 할지는 각 담당과 정한다.
  - 입찰: `bid_items.is_active` (수집 `collect.ts`, 과거 자료 `backfill.ts`, 화면 `queries.ts`)
  - 뉴스: `news_product_overrides.enabled`, 검색어 (`loadRules` → 수집·화면)
  - 규제: `regulation_item_settings.alerts_enabled`, `code_slots` (`run-check.ts`, 해외 확인)
- 연동 전에는 각 탭 화면의 '품목 관리'가 그대로 실제 설정이다.
