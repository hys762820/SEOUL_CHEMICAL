# 규제

담당 브랜치: `minjeong`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/regulation` | 규제 | `page.tsx` |

한 화면 안에서 탭과 거르기를 주소 뒤 값으로 나눈다(하위 주소 없음).

- **제목 줄 오른쪽 "국내 마지막 확인 12/01 07:30"**(13px, 진한 색 `text-ink`, 서울 시간 월/일 시:분, `page.tsx`). 해외 확인 시각과 섞지 않는 국내 기준이다(해외 확인 시각은 해외 규제 탭 안). 실행 기록(`collection_runs`)에서 규제 매일 실행
  (regulation-customs·chem·law·hs)이 가장 최근에 끝난 시각(`finished_at`) 하나(`screen-data.ts` `loadLastFinishedAt`). 성공·실패를 따지지 않고 실패라는 말·개수·색은 쓰지 않는다.
  기록이 없으면 그리지 않는다. 공용 `PageHead`는 작은 글씨 색을 바꿀 수 없어 같은 모양의 제목 줄을 이 화면에서 그린다(공용 파일은 고치지 않음).
  바뀐 내역이 0건이면 빈 목록 문구 끝에도 "(마지막 확인 12/01 07:30)". 관련 법령 탭 위 마지막 확인(법령 확인 실행이 끝난 시각)이 같은 시각이면 법령 탭은 "감시 33건"만.
- **날짜 모양**: 화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(`view.ts` `prettyDates` — 품목 상세 적용 시작, 한눈에 보기 title,
  바뀐 내역의 변경 내용·자세히 보기 전·후 값 글 안의 날짜). DB 값과 메일 글은 그대로. 10자리 HS 코드 등 다른 숫자는 바꾸지 않는다.
- **출처 이름**: 화면·메일에는 코드 안 이름 A·B·C 대신 이름을 쓴다(`change-words.ts` `SOURCE_INFO` 한 곳).
  | 코드 안 이름 | 보통(`label`) | 좁은 곳(`short`: 바뀐 내역 구분 아래, 칩, 품목 추가 미리보기) |
  | --- | --- | --- |
  | A | 화학물질 정보(한국환경공단) | 화학물질 정보 |
  | B | MSDS(안전보건공단) | MSDS |
  | C | 위험물(소방청) | 위험물 |
  세 출처를 한꺼번에 부를 때는 "화학물질 정보·MSDS·위험물"(`CHEM_SOURCES_SHORT`). 바꾼 곳: 바뀐 내역 줄·자세히 보기, 품목 탭 상자 제목, 연속 실패 팝업,
  품목 추가 미리보기·저장 결과, 알림 메일, 관련 법령 탭 "감시하는 까닭"(`law-watch.ts` why), 화면에 뜰 수 있는 읽기 오류 글.
  코드 안 이름(source 값 'A'·'B'·'C', 변수 이름)과 DB 값, 터미널 출력(`run-check.ts` 진행·기록 글)은 그대로 둔다. 2026-12-02 화면·메일 글에서 출처 뜻의 A·B·C 0곳 확인.
- 맨 위 안내 띠: HS 코드 점검: 없는 번호(매일 HS 점검(UNI-PASS)), 감시 목록에 없는 법령, HS 코드 확인 필요 N건(누르면 `?tab=items&hs=issues`), 새 HS부호 파일이 올라왔어요, 매년 1월 HS부호 개정 확인, 2028년 1월 HS 2028 개정
- **조회 실패는 평소에 화면에 보이지 않는다.** "확인 상태" 한 줄(마지막 확인 · 모든 출처 정상 / N곳을 불러오지 못했습니다)은 없앴다.
  같은 출처(+같은 품목)가 매일 확인에서 **3번 연속** 실패했을 때만 화면을 열면 오른쪽 아래 작은 팝업(`_components/failure-popup.tsx`):
  "○○ · 품목 출처를 3일째 불러오지 못했습니다. 키가 만료됐거나 사이트 주소가 바뀌었을 수 있습니다. [자세히] [닫기]"
  - [자세히]: 출처 이름·품목·처음 실패한 날만. 오류 원문·주소·키는 화면으로 넘기지 않는다. 빨간색 없음(가장 진한 남색).
  - [닫기]: 그 브라우저에서는 그날(서울 날짜) 다시 띄우지 않는다(localStorage `regulation:failure-popup-closed`, 읽기·쓰기 모두 try/catch, 안 되면 매번 띄운다).
  - 연속 횟수(`_lib/failure-streak.ts`, 기준 `FAILURE_STREAK_ALERT = 3` 상수 하나): 새 표 없이 실행 기록(`collection_runs`의 regulation-customs·chem·law·hs + 해외 9곳 regulation-overseas-*, 최근 600줄)을
    출처별로 거꾸로 센다. 실패 열쇠 = 출처 + 품목 열쇠(세관장확인·HS 점검은 HS 10자리, A·B·C는 CAS, 법령은 법령 이름. 오류 줄 앞부분만 읽음).
    하루에 여러 번 돌았으면 그날 마지막 기록만 보고, 가장 최근 날부터 그 열쇠가 실패한 날이 이어지는 만큼 센다. 성공한 날이나 다른 품목만 실패한 날을 만나면 멈춘다.
    그 출처가 돌지 않은 날은 건너뛴다(셈에도 넣지 않고 끊지도 않는다). 품목 열쇠는 지금 품목 목록에서 "번호. 품명"으로 바꾼다(`page.tsx` `popupFailures`).
    2026-12-01 메모리 시험: 1일·2일·중간 성공·3일 뒤 성공·품목이 날마다 다름 → 아님, 3일·4일 연속 → 대상.
  - 알림 메일: "오래 불러오지 못한 출처" 부분에 3일 이상 연속인 것만 넣는다(하루 이틀 실패는 넣지 않음). 문구는 팝업과 같다
    ("○○ · 품목 출처를 3일째 불러오지 못했습니다. (처음 실패 YYYY-MM-DD)" + 같은 안내 문장). 매일 실행이 지난 기록(읽기만) + 이번 실행(메모리 안)으로 센다(`run-check.ts`).
    실행 출력에도 "== 연속 실패 / 3일 이상 연속 실패: N곳"을 적는다. 메일은 지금처럼 바뀐 내역이 있을 때만 나간다.
  - 매일 실행의 실패 기록(`collection_runs`), 다시 시도, "못 가져온 출처는 기준을 그대로 둔다" 규칙은 그대로다.
  - 화면 시험용: 개발 서버(`next dev`)에서만 `?demo=failures`를 붙이면 오늘까지 3일 연속 실패 2곳(세관장확인 1번 품목, MSDS 3번 품목)을 실행 기록에 메모리 안에서만 더한다
    (DB 쓰기 없음, 운영에서는 무시). 예전 주소 `?filter=failed`는 무시한다.
- **요약 카드 3개**(바뀐 규제, 바뀐 법령, 새 해외 문서, `_components/summary-cards.tsx`). 모두 최근 7일(오늘 포함, 서울 날짜), 목록의 기간 버튼과 상관없다.
  넓은 화면은 한 줄에 3개, 휴대폰 폭(390px)은 세로로 쌓인다. 빨간색·흐린 회색 글씨 없음(2026-12-02 보기 쉽게 고침).
  - 모양: 제목 16px 굵게(진한 색), 설명("최근 7일 동안 바뀐 것" / 해외는 "최근 7일 동안 새로 찾은 것") 12.5px 진한 색, 숫자 28px + "건" 18px 굵게.
    0건이면 숫자 아래 진한 색으로 "최근 7일 동안 바뀐 것이 없습니다"(해외는 "…새로 찾은 것이 없습니다"). 위쪽 띠는 세 카드 모두 남색(건수가 있으면 진한 남색, 0건이면 옅은 남색).
  - **누르면 그 화면**(카드 왼쪽 제목·설명·숫자): 바뀐 규제 → 바뀐 내역을 규제로 거른 화면(`?kind=regulation`, 최근 7일), 바뀐 법령 → 바뀐 내역을 법령으로 거른 화면(`?kind=law`, 최근 7일),
    새 해외 문서 → 해외 규제(`?tab=overseas&period=7`). 지금 그 화면이면(그 구분이 걸린 바뀐 내역, 해외 규제 탭) 카드 테두리가 남색. 예전의 "다시 누르면 거르기 풀기"는 없앴다. 예전 주소 `?filter=regulation|law`는 그대로 구분 거르기로 읽는다.
  - **해당 품목 태그**(바뀐 규제·바뀐 법령, 숫자 아래, 이름표 "해당 품목" 12px 굵게 진한 색, `screen-data.ts` `loadSummary`): 바뀐 규제는 그 줄의 품목(알림 꺼진 품목은 숫자처럼 뺀다),
    바뀐 법령은 그 줄의 관련 품목(`law-items.ts`, 목록과 같은 규칙). 글자는 "19. 글리세린 · 2건"(품목마다 줄 수), "모든 품목" 법령이 있으면 "모든 품목 · N건" 태그 하나(누를 수 없음).
    건수 많은 순 → 번호 순, 6개까지, 넘으면 "+N"(누르면 그 자리에서 나머지를 펼치고 "접기"로 접는다, `more-toggle.tsx`). 0건이면 태그 자리를 비운다.
    품목 태그를 누르면 바뀐 내역이 그 카드 구분 + 그 품목(`?kind=…&item=번호`, 최근 7일)으로 걸러진다.
  - **새 해외 문서**: `regulation_overseas_docs`에서 처음 본 날(first_seen_at)이 최근 7일인 켜진 줄 수(해외 규제 탭 [최근 7일] 전체 건수·"새 문서" 배지와 같은 조건, `overseas-screen.ts` `loadOverseasSummary`. 2026-12-03 기준 저장 예외 삭제).
    이름표 "나라" + 나라 태그 "미국 · 2건"(건수 많은 순 → 나라 버튼 순), 누르면 해외 규제 탭 그 나라(`?tab=overseas&country=US&period=7`). 2026-12-02 기준 0건(117줄 모두 기준 저장).
  - 바뀐 규제·바뀐 법령 = 날짜(detected_at)가 오늘 포함 최근 7일(서울 날짜)인 줄 수. reviewed와 상관없이, 불러온 개정 이력 줄도 똑같이 센다
    (그 줄의 detected_at은 공포·발령일 09:00이라 "그 기간에 바뀐 것"과 같은 뜻). 알림 꺼진 품목은 바뀐 규제 숫자에서 뺀다. DB에서 셈만 한다.
- **[확인했음] 버튼과 "확인한 것도 보기"는 화면에서 뺐다.** DB의 `reviewed` 칸과 서버 동작 `markChangeReviewed`(`_lib/actions.ts`)는 지우지 않고 화면에서만 안 쓴다.
- `?tab=changes`(기본) 바뀐 내역
  - 표 머리줄: 구분 | 대상 | 관련 품목 | 변경 내용 | 적용 여부 (i) | 일자. 머리줄과 줄이 같은 칸 정의(`_components/view.ts` `LIST_COLS_MD` 한 곳)를 써서
    칸 위치가 맞는다. 칸 너비: 구분 64px | 대상 1.1 | 관련 품목 1.1 | 변경 내용 1.3 | 적용 여부 120px | 일자 170px,
    칸 사이 10px(`LIST_GAP`). 표 전체 최대 너비 1280px(`LIST_MAX_W`, 넓은 화면에서 가운데 정렬). 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다.
  - (i)(`_components/applies-info.tsx`): 마우스를 올리거나 누르면(키보드 Enter·Space, `aria-label="적용 여부 설명"`) 제목 "적용 여부"와 5가지 뜻
    (`applicability.ts` `APPLIES_MEANING`, 화면에서 쓰던 문장 그대로)이 작은 상자로 뜬다. Esc 또는 바깥을 누르면 닫힌다. 관련 법령 탭 "적용 여부" 칸에도 같은 (i).
  - 머리줄 칸 이름을 누르면 거르기·정렬 선택 상자(`_components/header-menu.tsx`, 키보드로 열고 Esc·바깥 누르면 닫힘). 걸린 칸은 굵게(고른 값은 칩에 보임).
    목록 위(기간 버튼 왼쪽)에 **"품목" 체크 목록**(`_components/item-multi-select.tsx`, 지금 품목 목록으로 만든다). **품목은 여기에만 보인다**(칩 없음).
    누르면 작은 상자: 맨 위 품목 찾기 칸, 품목마다 체크 칸(번호 순), 아래 [전체 해제] [적용]. [적용]을 눌러야 걸린다(누를 때마다 다시 불러오지 않음).
    Esc·바깥을 누르면 바꾼 것 없이 닫힌다. 키보드: 단추 Enter/Space로 열고(찾기 칸에 바로 커서), Tab으로 체크 칸·단추를 오간다.
    단추 글자: 없으면 "전체 품목", 1개면 "19. 글리세린", 여러 개면 "19. 글리세린 외 2". [전체 해제] 후 [적용]하면 풀린다.
    관련 품목 태그·카드의 해당 품목 태그·[이 품목 바뀐 내역]은 그 품목 하나로 바꾼다.
  - **걸린 조건 칩**(`_components/condition-chips.tsx`): 제목 줄 아래, 표 머리줄 바로 위. **머리줄 메뉴로 거는 조건에만** 칩이 있다
    (옅은 남색 바탕 + 남색 글씨, 테두리, 빨간색 없음): "구분: 법령 ✕", "변경 내용: 신설 ✕", "적용 여부: 항상 ✕", "일자: 오래된 순 ✕".
    기간 칩·품목 칩은 없다(기간은 기간 버튼, 품목은 품목 선택 상자에만 보인다).
    ✕는 button(`aria-label="구분 조건 지우기"` 등, 키보드로 누름)이고 누르면 그 조건만 주소에서 빠지고 1쪽으로.
    머리줄 조건이 하나도 없으면 칩 줄을 통째로 숨긴다(빈 줄 없음). [모두 풀기]는 없다. 휴대폰 폭에서는 줄바꿈되어 여러 줄.
    주소 조건(`view.ts`, 바꾸면 1쪽으로, 기간·페이지와 함께 동작):
    | 주소 | 칸 | 값 |
    | --- | --- | --- |
    | `kind` | 구분 | `law` 법령 / `regulation` 규제(세관장확인·A·B·C) |
    | `type` | 변경 내용 | `added` 신설 / `removed` 삭제 / `modified` 변경(규제 값 변경) / `revised` 개정(법령) |
    | `applies` | 적용 여부 | `always` 항상 / `check` 확인 필요 / `common` 공통 적용 / `use` 용도에 따라 / `none` 해당 없음 |
    | `sort` | 일자 | 없음 최신 순 / `old` 오래된 순(같은 날 안의 적용 여부 순서는 그대로) |
    | `item` | 품목 | 품목 번호들, 쉼표로(`?item=19,15,4`, 예전 `?item=19`도 그대로). 고른 품목 중 하나라도 해당하면 보인다: 그 품목들의 규제 줄(item_no) + 관련 품목에 그중 하나라도 있는 법령 줄(모든 품목 법령 포함). 숫자가 아니거나 지금 품목 목록에 없는 번호는 무시 |
    거르기는 서버에서 DB 질의로 한다(`screen-data.ts` `loadChangesPage`). "전체 N건 중"도 거른 결과 기준.
  - 기간 버튼 [최근 7일](기본) [최근 30일] [기간 설정]. [전체] 버튼은 없앴다. 기준은 모든 줄 detected_at(서울 날짜) 하나.
    | 주소 | 기간 |
    | --- | --- |
    | (기간 값 없음) | 최근 7일(처음 들어올 때) |
    | `?period=7` / `?period=30` | 최근 7일 / 30일(오늘 포함) |
    | `?period=all` | 기간 없음 = 전체 기간. 어느 버튼도 눌린 표시가 없고, 버튼 줄 앞에 작은 글씨 "전체 기간" |
    | `?from=YYYY-MM-DD&to=YYYY-MM-DD` | 기간 설정. 하나만 있어도 된다(to 없으면 오늘까지, from 없으면 처음부터). 거꾸로 들어오면 바꿔 읽는다 |
    - 기간은 이 버튼 줄에만 보인다(기간 칩 없음). [최근 7일]·[최근 30일]은 눌린 버튼으로 보이고, 눌린 버튼을 한 번 더 누르면 `?period=all`
      (버튼 title "한 번 더 누르면 전체 기간"). 요약 카드 숫자는 기간과 상관없이 늘 최근 7일.
    - [기간 설정]으로 날짜를 정하면 그 버튼이 눌린 상태가 되고 글자가 "11/01~11/30"으로 바뀐다(시작 없으면 "처음~11/30", 끝 없으면 "11/01~오늘").
      버튼 옆 작은 ✕(`aria-label="기간 풀기(전체 기간)"`)를 누르면 `?period=all`.
    - [기간 설정](`_components/period-range.tsx`): 작은 상자에 시작일·종료일(`input type=date`, 새 패키지 없음) + [적용]. 시작일이 종료일보다 늦으면 [적용]을 막고
      "시작일이 종료일보다 늦습니다." 한 줄. Esc·바깥 누르면 닫힘. 다시 누르면 지금 기간이 채워진 채로 열린다.
    - DB 질의: 시작일 서울 00:00 이상, 종료일 다음 날 서울 00:00 미만(`screen-data.ts` `periodRange`). 2026-07-01~07-31이면 세관장확인 7줄 + 법령 6줄(2026-12-01 확인).
    - 비어 있으면 "최근 7일 동안(또는 2026-11-01 ~ 2026-11-30 동안, 지금까지) 바뀐 규제·법령이 없습니다. 매일 오전 7시 30분에 확인합니다."
  - 페이지 나누기: 한 페이지 10줄(`screen-data.ts` `PAGE_SIZE`, 2026-12-03 20 → 10, 해외 규제 탭도 같은 값), 아래 [이전] 1 2 … [다음]과 "전체 N건 중 11~20". `?page=2`.
    기간·거르기·탭을 바꾸면 1페이지로. DB 읽기: 정렬에 해당 여부 순서가 들어가 DB 정렬만으로는 안 돼서, 기간·거르기에 맞는 줄의
    id·감지 시각·해당 여부만 읽어 정렬하고 그 페이지 id의 줄만 전부(전·후 값 포함) 읽는다(`loadChangesPage`).
  - 정렬: 날짜(detected_at, 서울 날짜) 최신 순 → 같은 날이면 해당 여부 순서(항상 → 확인 필요 → 공통 적용 → 용도에 따라 → 해당 없음) → 시각 → id.
    불러온 개정 이력 줄도 따로 두지 않고 같은 규칙으로 섞인다.
  - 한 줄(왼쪽부터, 두 줄 넘지 않게, 좁은 화면에서는 세로로 쌓임): ① 구분 "규제"/"법령"(출처는 대상 칸에 있어 구분 아래에는 쓰지 않는다)
    ② 대상 굵게: 법령 줄은 법령 이름, 규제 줄은 출처와 바뀐 칸("세관장확인 · 수입요건", "MSDS · 유해성·위험성 분류" — 세관장확인은 늘 수입요건,
    화학물질 출처는 field의 첫 부분인 분류 이름) ③ 관련 품목(아래) ④ 무엇이 바뀌었나 쉬운 말
    (법령 "일부개정 공포 (시행 2026-12-31 예정)", 규제 "<칸 이름> 신설/삭제/변경", `_lib/change-words.ts` 한 곳. DB에 저장된 값은 그대로, 보여주는 말만)
    **관련 품목 칸**: 법령 줄은 품목마다 태그(옅은 하늘색 바탕 + 진한 남색 글씨, 덜 둥근 네모, 12px, ✕ 없음 — 조건 칩과 모양이 다르다), 3개까지, 넘으면 "+N",
    "모든 품목"도 태그 하나(누를 수 없음). 규제 줄은 그 품목 태그 하나("19. 글리세린", 알림 꺼진 품목은 태그 옆 "알림 꺼짐"). 이름 아래 "관련 품목" 줄은 없앴다.
    휴대폰 폭에서는 세로로 쌓이고 태그 앞에 "관련 품목" 작은 글자가 붙는다(넓은 화면은 머리줄이 있어 숨김).
    태그를 누르면 그 품목 하나로 거르기(`?item=번호`, 다른 조건 유지), 지금 걸린 품목 태그는 테두리. "+N"을 누르면 숨은 품목 태그가 그 자리에서 모두 펼쳐지고 끝의 "접기"로 다시 3개로 접힌다(줄의 자세히 보기는 펼치거나 접지 않는다, 2026-12-02. 관련 품목 전부와 이유는 자세히 보기에도 있다).
    같은 태그(`change-item.tsx` `RelatedTags`)를 관련 법령·해외 규제 탭도 쓴다.
    태그가 링크라서 줄 전체를 button으로 감싸지 않는다: 줄 아무 곳이나 누르면(마우스) 펼치고, 키보드는 이름 단추(`aria-expanded`)로 펼친다.
    ⑤ 해당 여부(색과 모양: 항상 채운 남색 / 확인 필요 두꺼운 남색 테두리+굵은 글씨 / 공통 적용 회색 바탕+진한 글씨 / 용도에 따라 하늘색 테두리 / 해당 없음 회색 점선+진한 글씨)
    ⑤ 일자 — 날짜는 하나만 크게: 법령은 "시행 YYYY-MM-DD"(14px 굵게) + 시행 전이면 옆에 "시행 예정" 배지, 그 아래 작게(12.5px) "공포 YYYY-MM-DD"(행정규칙은 "발령").
      규제는 "적용 YYYY-MM-DD" 하나만 크게(개정일), 없으면 "-". 감지 시각은 목록에 없고 자세히 보기 맨 위에만. 정렬(detected_at)·기간 거르기·메일 글은 그대로.
  - 불러온 개정 이력 줄(field가 `[과거 이력] `로 시작)은 안에서만 구분하고 화면에는 따로 표시하지 않는다(칸 이름에서도 그 앞글자를 떼고 보여 준다).
  - 줄을 누르면 아래로 자세히 보기(새 주소 없음, `_components/change-item.tsx`). 우리가 요약하지 않고 공식 자료의 글과 원문 링크만:
    맨 위 "감지 YYYY-MM-DD HH:mm"(불러온 개정 이력 줄은 "공식 개정 이력에서 불러온 줄"),
    바뀌기 전 → 바뀐 뒤(긴 값은 빠짐/추가 줄 + [전체 보기], `line-diff.ts`), 해당 여부와 뜻 한 줄(공통 적용 법령은 appliesNote 한 줄), 출처 이름, 링크,
    맨 아래 "참고용이며 법적 효력이 없습니다. 최종 확인은 원문과 담당 기관에서 하세요."
    - 법령: 펼칠 때 서버 동작(`_lib/detail-actions.ts` `loadChangeDetail`, 로그인·허용 목록 먼저)이 그 판의 제개정 이유 원문 앞부분(최대 5줄)을 가져온다
      (아래 "법령 개정 확인"의 본문 조회). 없으면 보여주지 않고, 실패하면 "원문을 불러오지 못했습니다" + 링크만. OC는 브라우저로 가지 않는다.
      링크: 그 판 원문, 신구법 비교(법령만).
    - 세관장확인: 고시 이름·번호(`regulation_law_versions`의 지금 판)와 그 판 국가법령정보센터 주소.
    - A·B·C: B `https://msds.kosha.or.kr/MSDSInfo/kcic/msdssearchMsds.do`, C `https://hazmat.nfa.go.kr/`(2026-12-01 HTTP 200 확인).
      A(화학물질정보시스템 ncis.nier.go.kr)는 접속을 확인하지 못해 링크 없이 출처 이름만.
- **글자 색(2026-12-02)**: 규제 화면 전체에서 흐린 회색 글자(`text-muted`, `text-faint`)를 쓰지 않는다. 모든 글자는 진한 색(`text-ink`)이고,
  강조는 굵기·크기·남색·배지로 한다. 일부러 남긴 흐린 글자는 "지금 누를 수 없음"을 뜻하는 5곳뿐이다:
  품목 추가 칸의 단추 4개가 비활성일 때(`add-item-form.tsx` `disabled:text-faint`), 페이지 단추의 누를 수 없는 [이전]/[다음](`changes-tab.tsx` `PageLink`, 해외 규제 탭도 같이 씀).
  바꾼 곳 132곳(19개 파일, 목록은 저장소 밖 `../regulation-output/gray-text-list_20261202.txt`). 화면 탭 6개(바뀐 내역·품목·한눈에 보기·관련 법령·해외 규제·알림 받는 사람)에서
  글자 색을 읽어 회색 글자는 해외 규제 1쪽의 누를 수 없는 [이전] 하나뿐임을 확인했다. 새 화면 조각도 `text-muted`·`text-faint`를 쓰지 않는다.
- **공통 모양(품목·관련 법령 탭)**: 본문 14px, 이름 15px 이상 굵게. 보조 설명은 작은 글씨(진한 색).
  구역은 흰 상자 + 옅은 테두리 + 둥근 모서리, 상자 제목 줄은 옅은 바탕 + 남색 굵은 글씨. 휴대폰 폭에서 가로로 넘치지 않게(넓은 표만 상자 안 가로 스크롤).
- `?tab=items` 품목별 현재 규제(`_components/items-tab.tsx`, 화면만 — 자료는 `loadItemDetails` 그대로).
  - 위 줄: 검색 칸(품명·CAS·HS 코드, `&q=`) + [찾기], 보기 전환 [목록] [한눈에 보기](눌린 쪽 채운 남색), 오른쪽 끝 [+ 품목 추가](동작 그대로).
  - **목록 보기**(기본): 왼쪽(330px) 품목 목록 — 번호(작게) · 품명(15px 굵게) · 아래 CAS. 요건 배지와 맨 위 설명 줄은 없앴다(2026-12-02, 요건 수는 오른쪽 상세 카드에).
    "추가 품목"·"알림 꺼짐"·"HS 코드 확인 필요"는 작게. 고른 품목은 옅은 하늘색 바탕 + 왼쪽 남색 막대. 줄마다 링크라 키보드로 고른다.
    목록 상자의 아래 끝은 오른쪽 상세(맨 아래 "조회 설정·기록" 상자 포함, 접힌 상태 기준)의 아래 끝과 같다(같은 grid 줄로 늘어나는 겉 상자 + 안쪽 absolute).
    상세가 짧아도 최소 480px. 목록은 그 높이 안에서만 스크롤(2026-12-02 캡처: 28. HPMC·19. 글리세린 모두 아래 끝 같음).
  - 고른 품목은 주소 `?tab=items&item=번호`(없거나 검색 결과에 없으면 첫 품목, 검색 결과가 1개면 그 품목). 바뀐 내역 탭의 `?item=`과 같은 값이다.
    여러 개(`?item=19,15`)가 들어와도 품목 탭은 첫 번호 하나를 고른 것으로 본다.
    `viewHref`는 어느 탭 주소에나 `item`을 남긴다(예전에는 바뀐 내역 탭 주소에만 써서 품목 탭으로 가면 품목이 사라졌다). 그래서 바뀐 내역 → 품목 탭은 그 품목이 골라진다.
    **단, 탭 버튼으로 바뀐 내역 탭에 갈 때는 `item`을 넘기지 않는다(전체 목록, `tabs.tsx`).** 바뀐 내역 탭에 품목 거르기가 걸리는 것은
    [이 품목 바뀐 내역], 관련 품목 태그(바뀐 내역 목록·관련 법령 탭), 카드의 해당 품목 태그, 품목 체크 목록으로 갈 때뿐이다([전체 해제]로 푼다).
  - 오른쪽 상세: 제목 줄 "19. 글리세린"(26px 굵게) + 추가 품목 표시, 오른쪽 [이 품목 바뀐 내역](`?item=번호&period=all`), 알림 받기 켜기/끄기, 추가 품목이면 [빼기].
    정보 4칸(옅은 바탕): CAS / HS 10자리(여러 개면 줄바꿈) / 용도 / 마지막 확인(그 품목 기준 줄 — 세관장확인·화학물질 출처 — 의 `last_seen_at` 가장 늦은 것, 서울 시간.
    매일 확인이 그대로인 줄도 이 값을 바꾸므로 읽을 수 있다. 아직 없으면 "아직 확인 전").
    숫자 타일 4칸(2026-12-02 바꿈, 넓은 화면 한 줄 · 중간 폭 2×2 · 휴대폰 세로로, 이름·설명 모두 진한 색):
    **필수 요건** N건(세관장확인 '항상' 줄 수) + 아래 작은 글씨 "용도와 상관없이 수입할 때 필요" / **용도별 요건** N건('용도에 따라' 줄 수) + "식품·의약품 등으로 쓸 때만 필요"
    (0건이면 "없음", 위험물 "해당 없음"과 같은 크기) / 위험물(위험물(소방청) '위험물안전관리법 품명'이 '제N류'로 시작하면 그 값, 아니면 "해당 없음") /
    최근 7일 바뀐 내역 N건(요약 카드와 같은 7일, 바뀐 내역 탭에서 그 품목을 고르면 보이는 줄과 같은 셈: 그 품목 규제 줄 + 관련 품목인 법령 줄, `loadRecentItemChangeCounts`. 누르면 그 목록).
    상자 "세관장확인 (수입요건)": HS 코드·법령(굵게)·기관·서류·적용 시작·적용 여부(조회 HS 코드가 하나뿐이면 HS 칸은 뺀다). 적용 시작은 2020-04-06 모양.
    줄은 묶음 순서 **필수 요건('항상') → 용도별 요건('용도에 따라') → 그 밖의 요건(확인 필요·해당 없음 등)**, 묶음마다 작은 제목 줄 "필수 요건 N건"(옅은 바탕 + 남색 굵게).
    0건인 묶음은 제목째 빼고, 묶음 안은 원래 순서. 머리줄 글자도 진한 색.
    2026-12-02 캡처 `147-item-1-detail`(필수 없음·용도별 1), `148-item-5-detail`(필수 1·용도별 1, 두 묶음), `149-item-15-detail`(필수 2·용도별 없음), `150-item-5-mobile`(카드 세로).
    상자 2개 나란히 "화학물질 정보(한국환경공단)", "위험물(소방청)": 왼쪽 항목 이름(보통 굵기) / 오른쪽 값(굵게).
    상자 "MSDS 법적 규제 (안전보건공단)": 해당하는 것만 두 칸, "해당 없음 N개 항목"은 누르면 펼침.
    맨 아래 "조회 설정·기록"(기본 접힘, `item-settings-panel.tsx`): 조회하는 HS 10자리(보기만), 바꾼 기록 5줄.
  - 휴대폰 폭: 목록 대신 맨 위 품목 선택 상자 하나, 그 아래 상세.
  - **HS 10자리 바꾸기·켜기/끄기·원래대로는 없앴다(2026-12-01 팀 결정).** 예전에 바꾼 설정(`code_slots`)이 있으면 그대로 읽어 "예전에 …에서 바꿈"·"예전에 꺼 둠"으로 보여 주고, 지난 기록("코드 변경" 등)도 그대로 보인다.
  - **한눈에 보기**(`?tab=items&view=grid`, `_components/items-grid.tsx`): 품목 × 법령 표 하나. 새 규칙을 짓지 않는다(동그라미는 지금 기준 줄의 applies 그대로).
    - 줄 = 지금 품목 목록(번호 순, 검색어가 있으면 거른 품목만). 첫 칸 "번호 품명"(굵게) + 아래 HS 10자리, 최근 7일 바뀐 내역이 있으면 "● 바뀜"(하늘색).
      줄을 누르면 `?tab=items&item=번호`(목록 보기로 그 품목 상세, 키보드는 첫 칸 이름 링크). 첫 칸은 가로 스크롤 때 고정, 머리줄 옅은 바탕 + 남색 굵게, 줄마다 옅은 줄무늬.
    - 칸 = 세관장확인 지금 기준에 나오는 법령('해당 없음(다른 물질)' 줄은 뺌), 감시 목록 순서(목록에 없는 법령은 뒤에 이름 순). 맨 오른쪽 "위험물"(품명이 '제N류'로 시작하면 "제N류" 남색 작은 상자).
      칸 이름표(화면에만): 마약류 관리에 관한 법률 → 마약류관리법, 수입식품안전관리 특별법 → 수입식품법, 폐기물의 국가 간 이동 및 그 처리에 관한 법률 → 폐기물국가간이동법,
      화학물질의 등록 및 평가 등에 관한 법률 → 화학물질등록평가법, 위험물안전관리법 → 위험물안전법. 나머지는 원래 이름(칸 이름에 마우스를 올리면 원래 이름).
    - 칸 안: 항상 = 채운 남색 동그라미, 확인 필요 = 두꺼운 남색 테두리, 용도에 따라 = 하늘색 테두리, 그 밖(공통 적용 등)은 비움. 같은 칸에 줄이 여러 개면 가장 센 것
      (항상 > 확인 필요 > 용도에 따라). 동그라미 title "법령 · 서류 · 적용 여부 · 적용 2020-04-06". 표 위 범례 한 줄.
    - 2026-12-02 맞춰 봄: 기준 44줄(용도에 따라 37 / 항상 3 / 해당 없음 4) → 칸 7개(화학물질관리법, 마약류관리법, 수입식품법, 약사법, 사료관리법, 화장품법, 폐기물국가간이동법),
      동그라미 항상 3 · 확인 필요 0 · 용도에 따라 25(같은 칸에 겹친 12줄은 하나로). 화면 표와 같음.
- `?tab=laws` 관련 법령(`_components/laws-tab.tsx`, `law-group-row.tsx`, 묶음은 `_lib/law-groups.ts`, 화면만 — 자료는 `loadLawView` 그대로).
  - 감시 33건을 "법률 + 시행령 + 시행규칙" 묶음 한 줄씩(세관장확인 고시는 혼자 한 줄) → 12줄, 감시 목록 순서.
  - 위 줄: [전체] [곧 시행·시행 예정 N](묶음 중 시행일이 오늘 뒤인 판이 있는 것, `?tab=laws&soon=1`), 오른쪽 "마지막 확인 … · 감시 33건".
  - 머리줄: 법령 (법률·시행령·시행규칙 묶음) | 최근 공포 | 시행 | 적용 여부 (i) | 관련 품목 | 원문. 머리줄과 줄이 같은 칸 정의(`view.ts` `LAWS_COLS_MD`).
    - 법령: 펼침 표시(›/⌄) + 이름 굵게 15px, 아래 감시하는 까닭 한 줄.
    - 최근 공포: 묶음 안에서 가장 최근 공포(발령)일 굵게 + 아래 "시행령 · 일부개정"처럼 어느 것·제개정구분.
    - 시행(상태 규칙): 묶음 안에 시행일이 오늘 뒤인 판이 있으면 그중 가장 이른 시행일 기준 — 30일 안이면 "곧 시행 · D-N"(채운 남색), 그 뒤면 "시행 예정"(하늘색 테두리).
      없으면 "시행 중"(옅은 바탕 + 진한 글씨) + 가장 늦은 시행일. 아래에 그 날짜.
    - 적용 여부: 배지 + 공통 적용 법령은 아래 설명 한 줄. 관련 품목: 바뀐 내역 목록과 같은 태그(3개 + "+N", 모든 품목은 태그 하나), 누르면 바뀐 내역 탭 `?item=번호`, "+N"은 그 자리에서 숨은 품목을 펼치고 "접기"로 접는다(줄은 펼치지 않음).
    - 원문: "원문 ↗"(법률 원문).
  - 줄을 누르면(키보드는 이름 단추) 아래로 펼친다: 왼쪽 "법률 · 시행령 · 시행규칙"(각각 공포일·번호, 시행일, 상태 배지, 원문 ↗),
    오른쪽 "2026년 개정 이력"(묶음 전체 개정 이력을 최신 순으로 합쳐 앞에 법률/시행령/시행규칙. 없으면 "불러온 개정 없음"),
    아래 넓게 "관련 품목 N"(그 법령에 걸린 품목 전부, 잘리지 않게 "번호. 이름" + 아래 이유 작게. 이름을 누르면 품목별 현재 규제 탭 `?tab=items&item=번호`.
    모든 품목 법령은 "모든 품목"과 이유, 없으면 "관련 품목 없음").
  - 홀수 줄 옅은 줄무늬, 펼친 줄은 옅은 하늘색 바탕. 휴대폰 폭에서는 칸이 세로로 쌓이고(칸 이름이 앞에 작게) 머리줄은 숨긴다.
- `?tab=overseas` 해외 규제(관련 법령 탭 다음). 아래 "해외 규제" 절 참고.
- `?tab=recipients` 알림 받는 사람: 맨 위 "메일 보내기는 준비 중입니다. 바뀐 내역은 화면에서 볼 수 있습니다.", 추가(형식·중복 검사, 소문자로 저장), 받기 켜기/끄기, 삭제
- 맨 아래(모든 탭): 출처(관세청, 한국환경공단, 한국산업안전보건공단, 소방청, 법제처 국가법령정보센터)와 "참고용이며 법적 효력이 없습니다" 안내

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
| `keco-chemicals/` | A. 한국환경공단 화학물질 정보 (CAS → 물질 분류·함량·고시, 품목 추가 찾기용 영문명 → CAS) |
| `kosha-msds/` | B. 안전보건공단 MSDS (CAS → 법적 규제현황, 유해성 분류, 품목 추가 찾기용 국문명 → CAS) |
| `nfa-hazmat/` | C. 소방청 국가 위험물 정보 (CAS → 위험물 품명, UN 번호) |
| `data-go-kr/` | 위 네 API가 같이 쓰는 도구 (키 가리기, 일시 오류 다시 시도) |
| `email/` | 메일 보내기: 팀에서 방식을 통일한 뒤 붙임. 지금은 모의 발송. 이전 Gmail 작업 보관본: 저장소 밖 `regulation-output/saved-mail-gmail/` |
| `data-go-kr-catalog/` | 공공데이터포털 데이터셋 수정일 (키 없음). 관세청_HS부호(15049722)에 새 파일이 올라왔는지 본다 |
| `law-go-kr/` | 법제처 국가법령정보 OPEN API (키 `REGULATION_LAW_OC`, 없으면 샘플). 시행예정+현행 법령·행정규칙 목록, 지난 판(연혁) |
| `unipass-hs/` | 관세청 UNI-PASS HS부호 조회 API018 (키 `REGULATION_UNIPASS_HS_KEY`, 없으면 샘플). 시험 중이라 `try-unipass-hs.mjs`만 쓴다 |
| `overseas/` | 해외 9곳(키 없음). `common.ts`(사이트 목록·간격·요청 상한·다시 시도, 문서 모양), 사이트마다 `<사이트>/`(types·sample·real·index), `index.ts`(고르기). 아래 "해외 규제" |
| `translator/` | 해외 문서 제목 한국어 번역(Claude API, 키 `ANTHROPIC_API_KEY` — 입찰·뉴스와 같은 팀 키, 없으면 번역하지 않음). types·real·sample(키 없음 = 번역 안 함)·index. 아래 "제목 번역" |

`_components/` (화면 조각)

| 파일 | 내용 |
| --- | --- |
| `summary-cards.tsx`, `tabs.tsx` | 요약 카드 3개(바뀐 규제·바뀐 법령·새 해외 문서, 해당 품목·나라 태그), 탭 |
| `more-toggle.tsx` | 요약 카드 해당 품목 "+N" 펼치기·접기 단추 (클라이언트) |
| `failure-popup.tsx` | 3일 연속 조회 실패 팝업(오른쪽 아래, [자세히] [닫기], 클라이언트) |
| `changes-tab.tsx`, `items-tab.tsx`, `recipients-tab.tsx` | 탭 내용 (바뀐 내역: 기간 버튼, 조건 칩, 목록, 페이지 나누기 / 품목: 목록+상세) |
| `items-grid.tsx`, `grid-row.tsx` | 품목 탭 한눈에 보기(품목 × 법령 표), 표 한 줄 누르기 (클라이언트) |
| `condition-chips.tsx`, `period-range.tsx` | 머리줄 조건 칩 줄(✕로 하나씩 풀기), [기간 설정] 버튼·상자·✕ (클라이언트) |
| `change-item.tsx` | 바뀐 내역 한 줄(관련 품목 태그 포함)과 자세히 보기 (클라이언트, 펼칠 때 `loadChangeDetail`) |
| `applies-info.tsx` | "적용 여부" 칸 이름 옆 (i) 설명 상자 (클라이언트) |
| `header-menu.tsx`, `item-select.tsx`, `item-multi-select.tsx` | 바뀐 내역·해외 규제 머리줄 거르기·정렬 선택 상자(해외 나라·품목은 여러 개 고르기 `multi`), 품목 탭 휴대폰 폭 품목 선택 상자, 바뀐 내역 품목 체크 목록 (클라이언트) |
| `add-item-form.tsx`, `remove-item-button.tsx` | 품목 추가 칸(입력 → [확인] 미리보기 → [저장]), 추가 품목 [빼기](한 번 더 묻기) (클라이언트) |
| `add-recipient-form.tsx` | 받는 사람 추가 칸 (클라이언트, `useActionState`) |
| `applies-badge.tsx`, `view.ts` | 해당 여부 표시(색+모양), 주소(`?tab=`, `?item=`, `?view=`, `?soon=`, `?period=`, `?from=`, `?to=`, `?page=`)·날짜 도구(`shortDateTime` 등), 목록 칸 정의 |
| `item-settings-panel.tsx` | 품목 상세의 알림 받기 스위치(`AlertSwitch`)와 접힌 "조회 설정·기록" 상자 (클라이언트) |
| `notice-banners.tsx`, `banner-rules.ts` | 맨 위 안내 띠와 띄우는 규칙 |
| `laws-tab.tsx`, `law-group-row.tsx` | 관련 법령 탭, 법령 묶음 한 줄과 펼침 (클라이언트) |
| `overseas-tab.tsx` | 해외 규제 탭(나라 버튼, 품목 체크 목록, 기간, 표, 페이지, 출처·라이선스 문구) |

색은 `globals.css`의 색 이름만 쓴다(조건 칩의 옅은 남색은 `brand-navy`에 투명도를 준 것). 빨간색이 없어서 '확인 필요'와 조회 실패 팝업은 가장 진한 `brand-navy`를 쓴다.
코드 미리 보기의 "요건 없음" 노란 경고만 공용 `layout.tsx`의 "로그인 생략 중" 표시와 같은 노란색(`#e0a100`, `#fff7e0`, `#7a5200`)을 쓴다.

`_lib/`

| 파일 | 내용 |
| --- | --- |
| `items.ts` | 기본 관리 품목 28종 설정(고치지 않는다). 실행 코드는 이 파일을 직접 읽지 않고 `item-list.ts`를 쓴다(28종 자체 검사 `check-items.mjs`만 직접 읽음) |
| `item-list.ts` | **지금 품목 목록** `loadItemList(db)` = 기본 28종 + 추가 품목(`regulation_custom_items`, 켜진 것). 표가 없으면 28종 |
| `custom-items.ts` | 품목 추가 미리보기·저장, 빼기 (아래 "관리 품목 추가·빼기") |
| `hs-check.ts` | 매일 HS 점검(UNI-PASS): 켜진 HS 10자리를 관세청 HS부호 조회로 확인 |
| `applicability.ts` | 우리 물질 해당 여부 표 |
| `customs-baseline.ts`, `chem-baseline.ts` | 세관장확인 / A·B·C 조회해 기준표 만들기 |
| `regulation-check.ts` | DB 현재 상태와 비교, 바뀐 내역 만들기·저장 |
| `alert.ts` | 알림 메일 내용 만들기 (조회 실패는 3일 이상 연속인 것만) |
| `failure-streak.ts` | 조회 실패 연속 횟수 세기(실행 기록만 읽음, `FAILURE_STREAK_ALERT = 3`). 화면 팝업·메일이 같이 씀. 해외 9곳은 사이트 하나가 출처("해외 규제 · <사이트>") |
| `overseas-names.ts` | 해외 검색용 품목 외국어 이름(en·zh·ja·vi·de·sv, 근거 Q번호, 영어 보조 이름 enAlt) |
| `overseas-check.ts` | 해외 9곳 찾기 → `regulation_overseas_docs`와 비교·저장 → 사이트마다 `collection_runs` 기록 |
| `overseas-screen.ts` | 해외 규제 탭 자료 읽기(나라·품목·기간 거르기, 나라별 건수, 새 문서 판단), 요약 카드 "새 해외 문서"(`loadOverseasSummary`) |
| `overseas-translate.ts` | 해외 문서 제목 번역: 번역이 빈 줄만, 하루 상한, 20건씩, 저장·실행 기록(`regulation-translate-overseas`) |
| `overseas-doc-kinds.ts` | 해외 문서 종류 화면 이름 "한국어 이름 (원문)"(사이트 + 원문으로 정함, 표에 없으면 원문만), 이름 없는 종류 목록 |
| `recipients.ts` | 알림 받는 사람 읽기·추가·삭제, 보낼 주소 합치기(표 + `REGULATION_ALERT_TO`) |
| `run-check.ts` | 조회 → 비교·저장 → 알림 → `collection_runs` 기록 (실행 파일과 예약 경로가 같이 쓴다) |
| `screen-data.ts` | 화면 자료 읽기 (서버에서만): 요약 숫자, 바뀐 내역 한 페이지, 공통 적용 품목 목록 |
| `actions.ts` | 화면의 서버 동작 (받는 사람 추가·켜기/끄기·삭제, 확인했음은 화면에서 안 씀). 모두 `requireAllowedUser()` 먼저 |
| `detail-actions.ts` | 바뀐 내역 자세히 보기의 서버 동작(읽기만): 제개정 이유 원문 앞부분, 공개 링크. `requireAllowedUser()` 먼저 |
| `law-groups.ts` | 관련 법령 탭 묶음(법률+시행령+시행규칙)과 시행 상태 규칙(화면용 모양 바꾸기) |
| `change-words.ts` | 바뀐 종류 말(신설/삭제/변경, 법령 "개정"), 관련 품목 표시 글자, 출처 이름(화면·메일 이름 한 곳)·공개 주소, 법령 판 글자 읽기. 화면·메일이 같이 씀 |
| `law-items.ts` | 법령 → 관련 품목(번호, 이름, 이유). 아래 "관련 품목" 참고 |
| `item-settings.ts` | 품목 설정: 지금 조회할 코드, 알림 꺼진 품목, HS 코드 점검, 코드 바꿀 때 "기준 다시 저장" |
| `item-actions.ts` | 품목 탭의 서버 동작 (알림 받기, 품목 추가: 이름으로 찾기·HS 6자리로 찾기·미리보기·저장, 빼기). 모두 `requireAllowedUser()` 먼저 |
| `hs-codes.json`, `hs-codes.ts` | HS 10자리 목록(관세청_HS부호 공개 자료에서 우리 6자리 아래만)과 읽는 도구 |
| `hs-codes-all.json` | HS 10자리 전체 목록 `[번호, 한글품목명, 8자리 상위 이름]`(같은 공개 자료, 적용 끝난 번호 뺌). 품목 추가의 "HS 6자리로 찾기"가 쓴다 |
| `law-watch.ts` | 감시 법령 목록(설정): 법률 11 + 시행령 11 + 시행규칙 10 + 세관장확인물품 고시 1 = 33건, 해당 여부와 설명(appliesNote) |
| `law-check.ts` | 법령 개정 확인: 지금 판(가장 최근 공포, 시행 예정 포함) 조회 → `regulation_law_versions`와 비교 → 바뀌면 `regulation_changes`(source = 'law') |
| `law-history.ts` | 감시 법령의 실제 개정 이력 만들기(`load-history.mjs --add-law`가 씀) |
| `customs-history.ts`, `xlsx-lite.ts` | 세관장확인 고시 별표 지난 판 비교(`load-history.mjs --add-customs`가 씀), 패키지 없는 xlsx 읽기 |
| `line-diff.ts` | 긴 값 보여주기: 줄 단위 비교(빠짐/추가 줄), 120자 자르기. 화면과 알림 메일이 같이 쓴다 |
| `*.mjs` | 터미널 실행 파일. `ts-hooks.mjs`는 실행 파일이 TS 파일을 읽게 하는 설정 |

실행 명령어 (저장소 폴더에서, 결과 파일은 저장소 밖 `../regulation-output/`에 저장)

```
node "app/(app)/regulation/_lib/check-items.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-customs-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-chem-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run --simulate --notify
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/hs_2026.csv"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run
```

- `check-items.mjs`: 품목 설정 검사
- `run-customs-baseline.mjs`, `run-chem-baseline.mjs`: 기준표 파일 저장
- `run-regulation-check.mjs`: DB와 비교. `--dry-run`은 DB에 쓰지 않음, `--simulate`는 바뀐 척 시험, `--notify`는 알림 메일(모의 발송). 옵션 없이 실행하면 DB에 저장한다.
- `load-history.mjs`: 실제 개정 이력(법령·세관장확인 고시)을 공식 API에서 불러와 바뀐 내역에 넣기. 아래 "개정 이력 불러오기" 참고
- `demo-changes.mjs`: 화면 시험용 가상 바뀐 내역(`field = '시험용'`)만. `--add`는 3줄 넣기, `--add-law-history`는 실제 개정(바로 전 판 → 지금 판) 3건을
  시험용 줄로 넣기, `--remove`는 `field = '시험용'`인 줄만 지우기. 옛 이름(`--add-law-past` 등)으로 부르면 "load-history.mjs 를 쓰세요" 한 줄 안내
- `run-regulation-check.mjs`는 법령 개정 확인도 함께 한다(collection_runs `regulation-law`). 법령 조회가 실패해도 세관장확인·A·B·C 비교는 계속한다.
  `--simulate`는 메모리 안에서 화학물질관리법의 지난번 판을 바꿔 "■ 바뀐 법령"이 잡히는지도 본다.
- `run-regulation-check.mjs`의 시험 옵션(`--dry-run`과 같이만): `--test-hs-missing=<10자리>`는 HS 목록에서 그 코드를 메모리 안에서만 뺀 것처럼,
  `--test-source-modified=YYYY-MM-DD`는 목록을 만든 파일의 수정일을 메모리 안에서만 바꿔 점검한다. 파일은 바꾸지 않는다.
  `--test-today=YYYY-MM-DD`는 법령 비교의 오늘을 메모리 안에서만 바꾼다.
- `run-overseas-check.mjs`: 해외 규제 확인(아래 "해외 규제"). `run-regulation-check.mjs`와 따로 돈다.
- `update-hs-list.mjs`: HS 10자리 목록(`_lib/hs-codes.json`)과 전체 목록(`_lib/hs-codes-all.json`) 갱신. `--all-only`면 전체 목록만. 아래 "HS부호 목록 갱신 방법" 참고

## 품목 설정 (HS 10자리, 알림 받기)

기본 28종(번호, 품명, CAS, HS 6자리, 기본 후보 10자리)은 `_lib/items.ts`, 화면에서 더한 품목은 `regulation_custom_items`에 있고 `_lib/item-list.ts`가 합친다.
화면에서는 HS 10자리를 바꾸지 않는다(2026-12-01 팀 결정). 번호가 없어지면 추가 품목은 빼고 새 번호로 다시 추가하고, 기본 28종은 관리자가 `items.ts`를 고친다.

| 표 | 뜻 |
| --- | --- |
| `regulation_item_settings` | 품목마다 한 줄. `alerts_enabled`(알림 받기), `code_slots`(items.ts 후보마다 `{default 원래 코드, code 지금 코드, enabled 켜짐}`), `updated_at`, `updated_by`. 줄이 없거나 `code_slots`가 null이면 items.ts 기본값이다. 기본값으로 돌아가면 줄을 지운다 |
| `regulation_item_setting_log` | 바꾼 기록: 언제, 누가, 품목, `코드 변경`·`코드 켜기`·`코드 끄기`·`알림 끄기`·`알림 켜기`·`원래대로`·`품목 추가`·`품목 빼기`, 전 → 후 |
| `regulation_custom_items` | 추가 품목: `item_no`(29부터), `name_ko`, `cas`(unique), `hs6`, `hsk10`(items.ts의 HskCandidate 모양 jsonb), `use`, `note`, `is_active`(빼기 = false), `created_at`, `created_by`, `updated_at` |

- **지금 조회할 코드** = 설정(`code_slots`)의 켜진 코드, 없으면 품목의 후보 전부. 표와 읽는 코드는 그대로라 예전 설정이 있어도 지금처럼 동작한다(지금 바뀐 설정은 0개).
- (없앤 기능) 코드를 바꾸면 새 코드를 바로 조회해 기준을 다시 저장했다("기준 다시 저장"). 같은 upsert 규칙은 품목 추가 저장이 쓴다.
- **알림 꺼진 품목**: 매일 조회·비교·`regulation_changes` 기록은 그대로 하고, 알림 메일과 위쪽 카드 숫자에서만 뺀다. 바뀐 내역 목록에는 "알림 꺼짐"으로 보인다.
- **매일 점검**: 지금 조회할 코드가 `hs-codes.json`에 없으면(파일에 그 앞 6자리가 하나도 없으면 — 파일을 만든 뒤 더한 품목 — 파일로는 판단하지 않고 아래 UNI-PASS 점검에 맡긴다) "HS 코드 확인 필요: 품목 번호·코드"를 collection_runs note와 알림 메일 맨 아래에 적는다(알림 꺼진 품목 포함). 공공데이터포털 메타데이터(`https://www.data.go.kr/catalog/15049722/fileData.json`, 키 없음)의 수정일이 목록을 만든 파일(`sourceModified`)보다 새로우면 "새 HS부호 파일이 올라왔어요"를 note·메일·화면 안내 띠에 적는다. 이 확인이 실패해도 비교는 계속하고 note에만 적는다.

- **매일 HS 점검(UNI-PASS, `_lib/hs-check.ts`)**: 매일 비교 실행 때 지금 품목 목록의 켜진 HS 10자리를 관세청 UNI-PASS HS부호 조회(API018, `koenTp=1`)로 확인한다.
  `tCnt` 0이면 "HS 코드 점검: 없는 번호 품목·코드"를 note·알림 메일 맨 아래·화면 안내 띠에 적는다(위 HS 코드 확인 필요와 같은 곳).
  안내 문구(`hs-check.ts` `hsGoneAdvice`): 추가 품목 "이 번호가 HS 목록에서 없어졌습니다. 관세사·회사 담당자와 새 번호를 확인한 뒤, 품목을 빼고 새 번호로 다시 추가하세요.",
  기본 28종 "이 번호가 HS 목록에서 없어졌습니다. 관리자에게 알려 주세요." (HS부호 파일 점검의 "HS 코드 확인 필요"도 같은 문구)
  조회 실패는 실행 기록 `regulation-hs`(collection_runs)에 실패로 남겨 3일 연속이면 팝업·메일에 "HS 점검(관세청 UNI-PASS)"로 보인다(failure-streak.ts). 호출 수·시간은 note에.
  `--dry-run`에서도 조회하지만 DB에는 쓰지 않는다. 키(`REGULATION_UNIPASS_HS_KEY`)가 없으면 하지 않고 HS부호 파일 점검만 한다. 키는 어디에도 남기지 않는다.
  2026-12-01: 35개 모두 있음, 호출 35번, 12.2초.

## 관리 품목 추가·빼기

화면 "품목별 현재 규제" 탭 맨 위 [품목 추가]. 기본 28종(`items.ts`)은 그대로 두고 추가 품목만 `regulation_custom_items`에 저장한다.
품목이 필요한 실행 코드(매일 비교, 화면, 관련 품목, 품목 거르기, 알림, 품목 설정)는 모두 `item-list.ts` `loadItemList`를 쓴다.

0. **물질 이름으로 찾기**(입력 칸 맨 위, DB 쓰기 없음). 고르면 CAS·HS 칸에 채운다(고른 값도 [확인]에서 같은 검사).
   - CAS 후보: 이름에 **한글이 있으면** 안전보건공단 MSDS API 국문명 검색(`kosha-msds` `searchByKoreanName`, `getChemList001` `searchCnd=0`).
     공식 명세 "검색구분(국문명 : 0, CAS No :1, UN No : 2, KE No : 3, EN No : 4)", 2026-12-01 실제 응답 확인(황산 226건, 구연산 8건).
     이름이 들어간 것을 모두 주므로 앞 300건까지 받아 CAS로 겹친 것을 빼고, 이름(띄어쓰기 무시)이 정확히 같은 것 → 그 말로 시작하는 것 → 짧은 이름 순(최대 20개, "물질명 | CAS").
     MSDS 목록은 정식 이름만 있어 관용명은 안 나온다(예: "가성소다" 0건, "수산화나트륨"은 1건) → "찾은 것이 없습니다. 직접 입력하세요."
     **영문이면** 한국환경공단 화학물질 정보 API(`keco-chemicals` `searchByEnglishName`, 검색 구분 1 영문명·2 CAS·3 고유번호뿐이라 한글은 안 됨). 대소문자에 따라 결과가 달라("sulfuric acid" 39건, "Sulfuric acid" 96건)
     입력 그대로와 첫 글자 대문자로 두 번 찾아 합치고, 영문명이 같은 것을 앞에 둔다(최대 20개, "한글명 · 영문명 | CAS").
   - HS 후보: UNI-PASS HS부호 물품명 검색(`prnm`, `koenTp=1`)을 HS 10자리별로 묶어 "HS 10자리 | 한글품명"(최대 30개).
   - 찾는 번호가 없으면 **HS 6자리로 찾기**: UNI-PASS는 6자리로 찾지 못해서(`tCnt` 0) `hs-codes-all.json`에서 그 6자리 아래 번호를 꺼내 하나씩 UNI-PASS로 확인한다
     (최대 30개, 상위 이름 함께: 예 "2807001010 | 황산 › 반도체 제조용"). UNI-PASS를 쓸 수 없으면 "파일로 확인함".
   - 목록은 단추라 키보드로 고를 수 있다. 결과 0개면 "찾은 것이 없습니다. 직접 입력하세요."
1. 입력: 한글 품명, CAS 번호, HS 10자리(1개 이상, 앞 6자리가 같아야 함, 설명 선택), 용도(미확인·공업·식품·의약·사료), 메모.
2. [확인] = 미리보기(DB 쓰기 없음, `custom-items.ts` `previewNewItem`):
   - CAS 형식·체크숫자. 지금 품목 목록(기본 + 추가)에 같은 CAS가 있으면 그 품목 이름을 보여 주고 막는다. 뺀 추가 품목과 같으면 "되살림".
   - HS 10자리: UNI-PASS HS부호 조회(`koenTp=1`)로 있는 번호인지와 한글품명. 키가 없거나 조회 실패면 HS부호 파일로 확인("파일로 확인함").
     없는 번호이거나 확인하지 못하면 막는다. 같은 6자리 안 다른 10자리 후보(파일 기준, 8개까지).
   - 세관장확인: 세관장확인 API를 바로 조회해 법령·기관·서류·적용 여부(`applicability.ts` 규칙 그대로).
   - A·B·C: CAS로 지금 기준 만들기와 같은 방법(`chem-baseline.ts`)으로 조회한 요약.
   - 감시 목록에 없는 법령(아래).
3. [저장]: 같은 확인을 다시 하고, 조회가 하나라도 실패하면 아무것도 저장하지 않는다(일부만 넣으면 다음 매일 확인에서 빠진 줄이 "신설"로 잡힘).
   품목 저장(같은 CAS의 뺀 품목이면 번호 그대로 되살림) → 그 품목의 세관장확인(같은 줄 기준 upsert, 예전 "기준 다시 저장"과 같은 규칙)·A·B·C(매일 비교와 같은 줄 모양) 지금 기준을
   바로 넣는다(`regulation_changes`에는 넣지 않음) → 기록 "품목 추가". 화면에 넣은 요건 줄 수와 감시 목록에 없는 법령을 보여 준다.
4. [빼기](추가 품목만, 한 번 더 묻기): `is_active = false`, 그 품목의 지금 기준 줄도 `is_active = false`(다른 품목이 쓰는 HS 코드·CAS 줄은 그대로).
   바뀐 내역은 지우지 않는다. 기록 "품목 빼기". 뺀 품목은 목록·거르기·매일 비교에서 빠진다. 기본 28종에는 [빼기]가 없다(알림 끄기는 있음).

- 2026-12-01 시험: 29. 황산(CAS 7664-93-9, HS 2807001090·2807001010) 추가(세관장확인 2줄, A·B·C 26줄) → 빼기. 표에 `is_active = false` 줄로 남아 있어
  같은 CAS로 다시 추가하면 29번으로 되살아난다.
- **적용 여부**: 세관장확인 줄은 지금 규칙 그대로(항상·해당 없음 목록에 없으면 용도에 따라 또는 확인 필요), A·B·C는 항상.
- **관련 품목**(`law-items.ts`): 세관장확인 지금 기준 + 지금 품목 목록에서 읽으므로 추가 품목도 저장하면 바로 들어간다.
- **감시 목록에 없는 법령**: 세관장확인 지금 기준에 나오지만 법령 감시 목록(`law-watch.ts`)에 없는 법령을 품목 추가 미리보기·저장 결과와 화면 안내 띠에 보여 준다.
  자동으로 감시 목록에 넣지는 않는다. 감시 목록은 설정 파일이고 법령마다 정식 이름(국가법령정보와 정확히 같은 이름), 시행령·시행규칙이 있는지, 적용 여부 분류를
  사람이 확인해 적는 구조다. 세관장확인 API의 법령 이름이 정식 이름과 다를 수 있고, DB에서 읽게 하려면 감시 목록 표가 더 필요하다.
  안내가 뜨면 개발자가 `law-watch.ts`의 `LAWS`(또는 `ADMIN_RULES`)에 그 법령을 더하고 `--dry-run`으로 찾아지는지 확인한다(처음 보는 법령은 기준 저장만 한다).

### HS부호 목록 갱신 방법 (1년에 한 번, 1월)

1. 공공데이터포털에서 **관세청_HS부호**(https://www.data.go.kr/data/15049722/fileData.do) 파일을 받는다.
2. 엑셀에서 열어 **다른 이름으로 저장 → CSV UTF-8(쉼표로 분리)** 로 저장한다. 저장소 밖 `../regulation-output/hs/`에 둔다(예: `hs_2027.csv`).
   열 이름 `HS부호`, `한글품목명`, `적용시작일자`, `적용종료일자`를 찾아 쓴다.
3. 저장소 폴더에서 실행한다.
   ```
   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/hs_2027.csv"
   ```
   items.ts 후보 코드 자신의 앞 6자리 아래 10자리만 뽑아 `_lib/hs-codes.json`에 저장하고, 이전 목록과 비교해
   "없어진 코드, 새 코드, 지금 쓰는 코드 중 없어진 것"을 보여 준다. 원본 수정일은 포털 수정일로 적힌다(다르면 `--source-modified=YYYY-MM-DD`).
4. "지금 쓰는 코드 중 없어진 것"이 있으면: 추가 품목은 관세사·회사 담당자와 새 번호를 확인한 뒤 화면에서 그 품목을 [빼기] → 새 번호로 [품목 추가].
   기본 28종은 개발자가 `items.ts`의 후보 코드를 고치고 `check-items.mjs`로 검사한다.
5. `hs-codes.json`을 커밋해 PR로 올린다.

### 6자리가 바뀐 경우 (예: 2028년 국제 HS 개정)

화면에서는 앞 6자리를 바꿀 수 없다.

1. (예전에 화면에서 바꾼 코드가 남아 있으면 그 품목의 설정 줄(`regulation_item_settings`)을 개발자가 지운 뒤 고친다. 2026-12-01 기준 바뀐 설정은 0개.)
2. `_lib/items.ts`의 그 품목 `hs6`와 `hsk10` 후보 코드를 직접 고친다.
3. `node "app/(app)/regulation/_lib/check-items.mjs"`로 검사한다.
4. 위 "HS부호 목록 갱신 방법" 3번을 다시 실행한다(새 6자리 아래 코드가 목록에 들어간다).

## 법령 개정 확인 (국가법령정보)

- 키: 환경 변수 `REGULATION_LAW_OC`(국가법령정보 OPEN API OC 값). 없으면 샘플로 돌고 법령 표에 쓰지 않는다. OC 값은 로그·오류·DB·화면에 나오지 않게 가린다.
- 요청(open.law.go.kr OPEN API 활용가이드): `https://www.law.go.kr/DRF/lawSearch.do`
  - 매일 비교: 법령은 현행법령(시행일) 목록 `target=eflaw&nw=2,3`(시행예정+현행, `sort=ddes`, 100줄 넘으면 다음 페이지 최대 5),
    행정규칙은 `target=admrul`(현행, 기본 nw=1) — `OC`, `type=JSON`, `query`, `display`(최대 100). 검색 12번(법률 검색어 11 + 고시 1, 2026-12-01 모두 1페이지)
  - `target=law`(현행법령 공포일 목록)는 쓰지 않는다: 현행 판만 와서 공포됐지만 아직 시행 전인 판이 빠진다(2026-12-01 확인:
    화장품법 시행령 제36901호(공포 2026-12-01, 시행 2026-12-31)가 `eflaw nw=2`에만 있음). 행정규칙은 시행예정 구분이 없고 시행 전인 판도 현행 목록에 온다(현행연혁구분은 "연혁")
  - 지난 판: 현행법령(시행일) 목록 `target=eflaw&nw=1,2,3`(연혁+시행예정+현행), 행정규칙 `nw=2`(연혁)
- 감시 목록: `_lib/law-watch.ts`. 해당 여부: 공통 적용 법령 → **공통 적용**, 그 밖에는 applicability.ts 기준(항상 목록 법령 → 항상, 용도에 따라 법령 → 용도에 따라, 나머지 → 확인 필요). 시행령·시행규칙은 상위 법률과 같다.
- **공통 적용**(세관장확인 결과에 안 나오는, 품목과 상관없이 수입·화학물질 전반에 적용되는 법)과 설명 한 줄(appliesNote):
  관세법·세관장확인 고시 "모든 수입에 적용", 위험물안전관리법 "위험물로 분류된 품목에 적용: <품목>", 산업안전보건법 "화학물질 취급 전반(MSDS 근거 법)에 적용",
  화평법 "등록 대상 화학물질에 적용: <품목>". <품목>은 화면을 그릴 때 `regulation_chem_facts`(is_active)에서 뽑는다(코드에 품목 이름 없음, `screen-data.ts` `loadCommonAppliesItems`):
  위험물 = source 'C', category '위험물안전관리법 품명', 값이 '제N류'로 시작 / 화평법 = source 'A', category '등록대상기존화학물질', 값이 '해당'으로 시작.
  세관장확인·A·B·C의 '확인 필요' 규칙(applicability.ts)은 그대로다. 이미 있는 줄의 applies는 바꾸지 않았다.
- 순서(화면 정렬·메일 묶음): 항상 → 확인 필요 → 공통 적용 → 용도에 따라 → 해당 없음 (`alert.ts` `APPLIES_ORDER`).
- 본문 조회(자세히 보기의 제개정 이유): 법령 `lawService.do?target=law&MST=<법령일련번호>&type=JSON`의 `제개정이유.제개정이유내용`(시행 예정 판도 열림),
  행정규칙 `lawService.do?target=admrul&ID=<일련번호>`의 같은 칸. `target=eflaw` 본문은 이 OC로 "공동활용 미신청" 안내가 와서 쓰지 않는다.
  판 일련번호는 `regulation_law_versions`(지금 판)에서, 없으면 그 공포일의 지난 판 목록에서 찾는다.
- 공개 주소(OC 없음, `_adapters/law-go-kr/index.ts` `lawVersionUrls`): 그 판 `https://www.law.go.kr/법령/<이름>/(<공포번호>,<YYYYMMDD>)`,
  신구법 비교 `…/법령/신구법비교/<이름>/(…)`, 행정규칙 `…/행정규칙/<이름>/(<발령번호>,<YYYYMMDD>)`. 번호가 틀려도 HTTP 200("한글주소" 안내)이라 API·DB가 준 번호만 쓴다.
- 표: `regulation_law_versions`(감시 법령의 지금 판, 같은 줄 기준 `kind + law_key`).
- **지금 판** = 가장 최근에 공포(발령)된 판(시행 예정 포함). 이름이 같은 줄을 일련번호로 한 판씩 묶고(시행일만 다른 여러 줄이면
  오늘까지 시행된 날 중 가장 늦은 날, 모두 앞으로면 가장 이른 날 — 개정 이력 불러오기와 같은 `law-history.ts` `uniqueVersions`),
  공포일·일련번호가 가장 늦은 판(`law-check.ts` `latestVersion`). 그래서 공포되는 날 바로 잡고, 시행일이 되어 현행이 되어도 같은 판이라 다시 알리지 않는다(시행일만 고침).
- 비교: 법령일련번호 또는 공포일자·공포번호가 바뀌면 `regulation_changes`에 source = 'law', 값 변경, item_no 없음, field '개정',
  before/after "공포 YYYY-MM-DD 제N호 (일부개정) / 시행 YYYY-MM-DD"(행정규칙은 "발령"), 시행일이 오늘보다 뒤면 "(시행 예정)",
  개정일·시행일(revised_on·effective_on) = 새 판의 공포일·시행일. 처음(표가 비어 있을 때)은 기준 저장만.
  조회 실패·못 찾은 법령은 판단하지 않는다. 감시 목록에서 빠진 법령은 `is_active = false`만.
- **기준 보정**: 새 판의 공포(발령)일이 그 법령을 처음 본 날(`first_seen_at`의 서울 날짜)보다 앞이면 감시 시작 전에 나온 판이다.
  바뀐 내역·알림 없이 표의 기준만 고치고, 실행 출력과 collection_runs note에 "기준 보정 N건"으로 적는다.
  (2026-12-01 시행 예정 판까지 보게 바꿀 때 9~10월 공포 판 5건이 이렇게 처리됨. 모두 그때 불러온 개정 이력에 이미 있었음.)
- 시험: `run-regulation-check.mjs --dry-run --test-today=YYYY-MM-DD`는 법령 비교의 오늘만 메모리 안에서 바꾼다(시행 예정 판이 시행된 뒤를 흉내).
- 알림 메일: "■ 바뀐 법령" 묶음(안은 해당 여부 묶음 "■ 공통 적용" 등), 줄마다 "개정"과 원문 링크(그 판 공개 주소). 알림 끈 품목 규칙과는 상관없다.
  규제 줄의 바뀐 종류도 같은 말(신설/삭제/변경). 법령 줄 아래 "관련 품목: …" 한 줄(3개까지 + 외 N개). 메일 맨 끝은 "자세한 내용은 규제 화면(/regulation)에서 볼 수 있습니다."
  (예전의 reviewed를 true로 바꾸라는 안내는 뺐다). 그 밖의 메일 규칙은 그대로다.

### 관련 품목 (`_lib/law-items.ts`)

법령 줄마다 "어떤 품목 때문에 보여주는지". 품목 이름·번호·법령-품목 짝은 코드에 적지 않고 지금 품목 목록과 DB에서 읽어 만든다(품목 추가에 대비).

- 시행령·시행규칙은 상위 법률 이름으로 본다(`law-watch.ts`: 법령의 query = 상위 법률 이름).
- 세관장확인 지금 기준(`regulation_customs_requirements`, is_active)에서 그 법령(law_name)이 나오는 HS 10자리 → 그 코드를 지금 조회하는 품목(items.ts + 품목 설정).
  그 줄의 적용 여부(`applicability.ts` `customsApplies`)가 "해당 없음(다른 물질)"이면 뺀다. 이유 예: "세관장확인 2905450000 · 용도에 따라".
- 공통 적용 법령: `law-watch.ts`의 list가 hazmat/kreach면 `regulation_chem_facts`에서 뽑은 품목(`loadChemLists`, 공통 적용 설명과 같은 규칙),
  list가 없으면(관세법·세관장확인 고시·산업안전보건법) "모든 품목".
- 아무 품목도 없으면 "관련 품목 없음".
- 쓰는 곳: 바뀐 내역 법령 줄·자세히 보기, 품목 거르기(`?item=`), 관련 법령 탭 "관련 품목" 칸, 알림 메일 법령 줄(`run-check.ts`가 읽어 `alert.ts`에 넘김).

### 처음 설치할 때 할 일

바뀐 내역에 올해 바뀐 법령·규제가 보이도록, 처음 한 번 공식 API에서 실제 개정 기록을 불러온다(배포한 실제 DB에서도 같은 명령 한 번).

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-customs --since=2026-01-01
```

두 번 돌려도 같은 줄은 다시 넣지 않는다. 2026-12-01 개발 DB에 실행함(법령 59줄 + 세관장확인 7줄, 화장품법 시행령 제36901호는 매일 비교 줄과 겹쳐 뺌).

### 개정 이력 불러오기 (`load-history.mjs`)

감시 법령 33건과 세관장확인 고시의 `--since` 이후 실제 개정(공식 API 기록)을 바뀐 내역에 넣는다. 업무에 쓰는 실제 기록이다.
줄의 field 앞에 `[과거 이력] `을 붙여 매일 비교 줄과 안에서만 구분한다(지우기 명령이 이것으로 동작한다). 화면에는 이 표시가 보이지 않는다.
알림 메일은 보내지 않고 지금 기준표(`regulation_law_versions`, `regulation_customs_requirements`)는 건드리지 않는다.

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --remove-law
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-customs --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-customs --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --remove-customs
```

- `--since=YYYY-MM-DD`: 공포(발령)일이 이 날 이후인 판만(기본 2025-01-01). `--list-*`, `--add-*`에 쓴다.
- `--list-law`: 법령별 건수·전체·최근 5건만 보여 준다(DB에 쓰지 않음). `--list-customs`: 고시 판 목록과 판 사이 비교 결과 전부(DB에 쓰지 않음).
- `--add-law`: 넣는다. 같은 key + 같은 after_value 줄이 source = 'law'에 이미 있으면(불러온 이력이든 매일 비교 '개정' 줄이든) 넣지 않아서
  두 번 돌려도 같고, 매일 비교가 먼저 잡은 판과 겹치지 않는다. after_value는 판 부분("공포 … 제N호 (구분)")만 비교한다
  (뒤의 "/ 시행 … (시행 예정)"은 만든 날에 따라 달라짐). 150건이 넘으면 넣지 않고 멈춘다(기간을 줄인다).
- `--add-customs`: 넣는다. 같은 줄(같은 key + field + 전·후 값)이 있으면 넣지 않는다.
- `--remove-law` / `--remove-customs`: source가 'law' / 'customs'이고 field가 `[과거 이력] `로 시작하는 줄만 지운다.
- 한 번짜리 정리(2026-12-01 실행함, 다시 돌려도 바꿀 줄이 없으면 0줄): `--migrate-law-past-field`(예전 field '과거 이력' → '[과거 이력] 개정'),
  `--backfill-past-dates`(개정일·시행일 채우기, detected_at은 그대로).

법령:
- 지난 판: 법령 `target=eflaw&nw=1,2,3&ancYd=<since>~오늘`, 행정규칙 `target=admrul&nw=1·2&prmlYd=…` (여러 페이지면 끝까지).
  공포(발령)일자 오름차순으로 놓고 "바로 앞 판 → 그 판"을 한 건으로 본다. 맨 앞 판의 바로 앞 판은 since 전날 이전 판 중 가장 늦은 것.
  같은 판(일련번호)이 시행일만 다르게 여러 줄이면 한 번만, 시행일은 오늘까지 시행된 날 중 가장 늦은 날(현행법령 목록과 같게).
- 넣는 줄: source = 'law', 값 변경, item_no 없음, key = 법령ID, field '[과거 이력] 개정', before/after는 "법령 개정 확인" 형식, applies는 law-watch.ts,
  reviewed = false, 개정일·시행일(revised_on·effective_on) = 그 판의 공포(발령)일·시행일, detected_at = 그 판 공포(발령)일자 09:00(서울).

세관장확인 고시 별표(HSK 10자리별 수입요건 표):
- --since 이후 판과 그 바로 앞 판을 차례로 비교해 우리 코드(items.ts 후보 + 품목 설정의 지금 코드)의 실제 수입요건 변경을 넣는다
  (2026-12-01 기준 --since=2026-01-01이면 7건: 2025-11-24 → 2026-07-16).
- 판 목록: 행정규칙 목록(`target=admrul`, nw=1 현행 + nw=2 연혁)에서 고시 이름이 정확히 같은 판.
- 표 고르기: 행정규칙 본문 조회(`lawService.do?target=admrul&ID=<일련번호>&type=JSON`)의 첨부파일 중
  이름에 "개정전문"과 "HSK 10단위로 연계되는 물품의 수입요건"이 있는 .xlsx. 표 자리는 이름에서 읽는다(2026-07 판 "별표 2의2", 그 전 "별표 2 나. (2)/(3)").
  API가 준 링크만 받고(OC 없음), 받은 파일은 저장소 밖 `../regulation-output/raw/admrul_history/`에 둔다(있으면 다시 받지 않는다).
- 읽기: `_lib/xlsx-lite.ts`(node 내장 zlib, 패키지 없음). 칸은 머리줄의 품목번호·품명·수입요건·관계법령.
- 비교(`_lib/customs-history.ts`): 같은 줄 기준은 HS 10자리 + 관계법령. 비교 칸은 수입요건(셀 원문 전부)과 품명. 해당 여부는 applicability.ts.
- 넣는 줄: source = 'customs', item_no·name_ko는 items.ts, key = HS 10자리, reviewed = false, detected_at = 그 판 발령일 09:00(서울),
  field는 `[과거 이력] ` + 매일 비교 형식의 칸 이름(추가·삭제는 "<법령>", 값 변경은 "<법령> > 수입요건"),
  before/after: 추가·삭제는 "<법령> / 수입요건: <원문>", 값 변경은 원문 그대로. 개정일·시행일 = 그 고시 판의 발령일·시행일.

### UNI-PASS HS부호 조회(시험)

지금 HS 코드 점검(`hs-codes.json`, 공공데이터포털 관세청_HS부호 15049722 파일)을 API로 바꿀 수 있는지 보려는 시험이었다. 지금은 매일 HS 점검(위 "품목 설정")과 품목 추가 미리보기에서 쓴다.

- API: 관세청 UNI-PASS OpenAPI **HS부호 조회(API018)** — MYC_OpenAPI 연계가이드 v4.2
- 주소: `https://unipass.customs.go.kr:38010/ext/rest/hsSgnQry/searchHsSgn` (IP 말고 도메인, TLS 1.2 이상)
  요청 `crkyCn`(인증키), `hsSgn`(HS 10자리, 완전히 같아야 조회) 또는 `prnm`(물품명), `koenTp`(1 한글 / 2 영문).
  **`koenTp`는 `hsSgn`으로 조회할 때도 필수다**(없으면 `ntceInfo` "한영구분(koenTp)은 필수입력입니다.", `tCnt` -1).
  응답 XML: `ntceInfo`(안내, 비어 있으면 정상), `tCnt`(건수), `hsSgnSrchRsltVo`(hsSgn, korePrnm, englPrnm, txrt, txtpSgn, qtyUt, wghtUt). 같은 HS에 세종부호별로 여러 줄.
  없는 코드는 HTTP 200, `tCnt` 0, `ntceInfo` 비어 있음, 결과 줄 없음.
- 환경 변수: `REGULATION_UNIPASS_HS_KEY` (없으면 샘플). 출력·파일에는 `crkyCn=***`로 가린다(공통 도구 `callDataGoKr`).
- 어댑터 `_adapters/unipass-hs/`, 시험 실행 `_lib/try-unipass-hs.mjs`(DB는 품목 설정 읽기만). 결과는 저장소 밖 `../regulation-output/unipass_hs_test_YYYYMMDD.csv`.
- 상업 이용 조건: 확인 중.

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/try-unipass-hs.mjs"
```

- 2026-12-01 결과: 우리 HS 10자리 35개 모두 API와 파일 양쪽에 있고 한글품명이 같음(35/35). 호출 37번, 13.0초, 실패 0.

### 조사 메모 (2026-11-30, 코드·DB 작업 없음)

- 세관장확인 고시 별표: 행정규칙 본문 조회(`lawService.do?target=admrul&ID=<일련번호>&type=JSON`)의 `별표`·`첨부파일`에 판별 파일 링크가 온다(링크에 OC 없음).
  "HSK 10단위로 연계되는 물품의 수입요건" 표는 판마다 **xlsx 첨부**(개정전문)가 있어 패키지 없이 읽을 수 있다(zip + node:zlib).
  2026-07-16(제2026-46호)부터 별표 2의2로 나뉘었고, 그 전 판은 별표 2 나.(2)/(3) 안에 있다. 별표 파일 자체는 hwpx·pdf.
- HS부호 CSV(hs_2026.csv): 지금 유효한 코드만 들어 있다(적용종료일자가 모두 2026-12-31). 과거 판으로 바뀐 코드를 찾을 수 없다.

## 해외 규제 (해외 9곳, 2026-12-02)

해외 9곳 공식 사이트에서 우리 품목과 관련된 규제·법령 문서를 매일 찾아 새로 나온 것을 "해외 규제" 탭에 보여 준다.
**우리가 요약·번역하지 않는다**: 화면에는 원문 제목 그대로 + 원문 링크. `regulation_changes`(바뀐 내역)와 알림 메일에는 넣지 않는다.
한국 쪽 매일 비교(`run-regulation-check.mjs`)와 따로 돈다. 해외가 실패해도 한국 비교는 멈추지 않는다.

### 9곳 (2026-12-01 약관, 2026-12-02 robots.txt·실제 응답 확인. 모두 인증키 없음)

| 열쇠(source) | 나라·출처 | 요청 주소(근거) | 방식 | 간격·상한 | 지킬 것 |
| --- | --- | --- | --- | --- | --- |
| `cn-gov` | 중국 국무원 | `https://www.gov.cn/zhengce/zuixin/ZUIXINZHENGCE.json` (목록 화면이 읽는 파일) | 최신 정책 목록(1,118건) 중 since 이후 줄의 제목에 중국어 이름 | 1초, 3번 | 출처 표기. **공산당 내부 문서 빼기**: 주소가 `/zhengce/content/`(국무원·국무원판공청 발문, "发文机关" 칸)인 것만. `/zhengce/<연월>/`·`/xinwen/`(中共中央·中办 문서, 당·국무원 공동 포함)은 뺀다 |
| `cn-mem` | 중국 응급관리부 | `https://www.mem.gov.cn/gk/tzgg/index.shtml`, `index_1.shtml`, `index_2.shtml` | 통지·공고 목록을 since 전 날짜가 나올 때까지(2026년 6쪽) 제목에 중국어 이름 | 1초, 30번 | 출처 표기. robots.txt 없음 |
| `vn-vanban` | 베트남 정부 법령문서 | `https://vanban.chinhphu.vn/` 검색창 폼 제출(POST, 숨은 칸·쿠키는 첫 화면에서) | 베트남어 이름 검색, 첫 쪽에서 since 이후 전부(다음 쪽은 넘기지 않음). 결과 표가 없는 응답이면 폼을 다시 받아 2번까지 다시 묻는다 | 1초, 100번 | 출처 표기. robots `Allow: /` |
| `jp-egov` | 일본 e-Gov 법령검색 | `https://laws.e-gov.go.jp/api/2/keyword` (명세 `api/2/swagger-ui/lawapi-v2.yaml`) | 일본어 이름으로 법령 본문 검색, 개정 공포일 최신 순 100건씩(next_offset) since 전 날짜까지. 부분 일치뿐인 품목은 뺀다(아래). 0건이면 HTTP 404 `404001` | 1초, 100번 | 출처 표기. 가공(번역)하면 "원자료를 가공했음" 표기. 일본 정부가 만든 것처럼 보이게 하지 않음 |
| `au-frl` | 호주 연방법령등록부 | `https://api.prod.legislation.gov.au/v1/titles?$top=500&$skip=…&$orderby=makingDate desc` (명세 `swagger/v1/swagger.json`) | 제정일 최신 순 500건씩 since 전까지, 제목에 영어 이름(단어 단위). `$skip`은 아직 실제 확인 전(다음 쪽이 같으면 오류로 멈춤) | **10초**(robots Crawl-delay 10), 80번. 현지 08:00~20:00(UTC+10) 피함 | CC BY 4.0: 정해진 문구 + 받은 날짜 + 라이선스 링크. 원문 `https://www.legislation.gov.au/<id>/latest/text` |
| `us-fr` | 미국 연방관보 | `https://www.federalregister.gov/api/v1/documents.json` | 영어 이름 + "CAS" + "HS 6자리(2905.45)"를 `\|`(또는)로, 기관 10곳, 발행일 since 이후 전부(100건씩 쪽). 2·3번은 이름 없이 CAS·HS만 | 1초, 100번 | 출처 표기. robots는 화면 검색(`/documents/search`)만 막음 |
| `uk-leg` | 영국 legislation.gov.uk | `https://www.legislation.gov.uk/secondary/data.feed?text=…&results-count=50&sort=published&page=…` (Atom) | 영어 이름 + "CAS"를 `OR`로, 하위법령 본문 검색. 발행일 최신 순으로 since 전 날짜가 나올 때까지, 제목이 "Correction Slip"(정정표)으로 시작하면 뺌 | **5초**(robots Crawl-delay 5), 100번(사이트 규칙 5분 1,500번, 5초 간격이라 5분 60번) | "영국 공공정보 라이선스(Open Government Licence)에 따른 공공부문 정보를 포함함". `data.pdf`·`data.docx`(robots 막음) 쓰지 않음 |
| `at-ris` | 오스트리아 연방법령정보시스템 | `https://data.bka.gv.at/ris/api/v2.6/Bundesrecht?Applikation=BgblAuth&Suchworte=…&DokumenteProSeite=OneHundred&Seitennummer=…&Kundmachung.Von=<since>` (예제 `Content/Examples.zip`) | 독일어 이름으로 연방관보 본문 검색, 발행일 since 이후 전부(Hits 만큼 쪽) | **2초·동시 1개**(OGD 안내 "초당 0.5회"), 100번. 대량 요청은 현지 밤 20:00~05:00만 | CC BY 4.0, "출처: 오스트리아 연방법령정보시스템". `www.ris.bka.gv.at`는 프로그램 요청에 사람 확인 화면(503)이라 쓰지 않는다(화면 링크만 ELI 주소) |
| `se-riksdag` | 스웨덴 의회 공개데이터 | `https://data.riksdagen.se/dokumentlista/?sok=…&doktyp=sfs&utformat=json&sort=datum&sortorder=desc&sz=200&p=…` | 스웨덴어 이름으로 법령집(SFS) 본문 검색 전부 받아 부제 "t.o.m. SFS 2026:…"(올해 개정) 또는 제정일 since 이후만 | 1초, 100번 | "출처: 스웨덴 의회"(Källa: Sveriges riksdag). 의회 이름·로고를 우리 서비스 이름처럼 쓰지 않음. 시행일은 정부 법령 등록부(rkrattsbaser.gov.se/sfsr, 1초, 문서마다 1번) |

- User-Agent는 `regulation-monitor/1.0`(우리 이름·메일 없음). 요청이 실패하면(네트워크·429·5xx) 2번까지 다시 시도(간격 2배·4배, Retry-After가 있으면 그만큼). 다시 시도도 상한에 센다.
- 미국 기관 10곳(`us-fr/real.ts` `US_AGENCIES`, 2026-12-02 기관 목록에서 확인): EPA, FDA, ITA, USITC, CBP, OSHA, PHMSA, USTR, BIS, AMS.
- 문서 번호(doc_key): 중국 2곳 원문 주소, 베트남 docid, 일본 law_id(개정돼도 같은 문서), 호주 id, 미국 document_number, 영국 id 주소, 오스트리아 ID, 스웨덴 dok_id.
- 제목 맞추기(목록형 3곳): 중국어는 글자 포함, 영어는 단어 단위(앞뒤가 글자·숫자가 아님, 대소문자 무시. "glycerol"이 "Triacylglycerol"에 걸리지 않게).
  검색형 6곳은 사이트 검색 결과 그대로(본문 일치).
- **일본 부분 일치 빼기(2026-12-03 결정)**: "グリセリン"이 "ニトログリセリン"에, "リン酸"이 "ステアリン酸"에도 걸린다. 응답 문장 조각(3개·40자)에서 검색어가 나온 자리마다
  바로 앞 글자가 가타카나(・ 제외)이면 그 품목은 부분 일치뿐이라 그 품목 결과에서 뺀다(`jp-egov/real.ts` `onlyPartialMatch`). 걸린 품목이 모두 부분 일치인 문서만 빠지고,
  진짜 일치가 하나라도 있으면 그 품목으로 남는다. 2026-12-03: 46건 → 40건, 기존 줄 11건은 부분 일치 품목만 관련 품목에서 빠짐.

### 품목 외국어 이름 (`_lib/overseas-names.ts`)

- items.ts는 고치지 않는다. 품목 번호 → `{ en, zh, ja, vi, de, sv, source(근거), enCheck, enAlt?, enAltSource? }`.
- 근거: **Wikidata(CC0)**에서 CAS(속성 P231)로 찾은 항목 하나의 이름표. 2026-12-02 한 번만 조회했다(실행 때 자동으로 찾지 않는다).
  Wikimedia 규칙: User-Agent `regulation-monitor/1.0 (팀 저장소 주소)`(Wikidata 요청에만), 모든 요청에 `maxlag=5`, 한 번에 하나씩 1초 간격,
  maxlag·429면 Retry-After만큼 기다림, `wbgetentities`는 Q번호를 `|`로 묶어 한 번에. 29번 호출(검색 28 + wbgetentities 1), 44.1초.
  (robots.txt는 `/w/`를 막지만 2026-12-02 담당자 결정으로 이 한 번만 API를 썼다.)
- 같은 CAS에 항목이 여러 개면 모두 비움(26. CMC, 27. 포도당). 이름표가 없는 칸도 비움: 13 ja, 14 vi·sv, 23 vi·sv, 24 sv, 28 vi. 빈 칸 19개 → 그 언어 사이트에서 그 품목은 건너뛴다.
- 중국어는 간체(zh-hans) → zh-cn → zh. **2. 요소 중국어는 Wikidata 별칭 "尿素"**(이름표 "脲"은 한 글자라 다른 물질 제목에도 걸려 쓰지 않음, 2026-12-02 결정, 별칭 1번 조회).
- 영어는 한국환경공단 화학물질 정보 API 영문명과 맞춰 봤다(`enCheck`). 다른 6종(4·11·23·24·25·28)은 **환경공단 영문명도 함께 검색**한다(`enAlt`, `;`로 나뉜 것은 하나씩, 근거 "한국환경공단 화학물질 정보 API, 2026-12-02").
- 미국·영국은 이름이 없어도 CAS(미국은 HS 6자리도)로 찾는다(26·27도 여기서는 찾음).
- **추가 품목**(`regulation_custom_items`)은 이 파일에 없으면 해외 이름 검색에서 건너뛴다(미국·영국 CAS 검색만). 사람이 근거와 함께 이 파일에 더한다.

### 표 `regulation_overseas_docs` (`20261202022826_regulation_overseas_docs.sql`)

id, source(9곳 열쇠, check), country(CN·VN·JP·AU·US·GB·AT·SE), doc_key(source와 함께 unique), title(원문), doc_type, issuer, published_on(화면 "공포일"), effective_on(시행일), url,
item_nos(int[]), matched_terms(text[]), first_seen_at, last_seen_at, is_active,
(2026-12-03 `20261203064233_regulation_overseas_effective_detail.sql`) effective_on_multi(시행일 여러 개), effective_source(읽은 원문 문장, 200자 이내), enacted_on(처음 제정일, 스웨덴), version_label(스웨덴 부제). RLS 켜고 정책 없음, `service_role`에게만 권한.

- **수집 기준(2026-12-03, 국내 load-history 와 같은 방식)**: 사이트마다 since(서울 날짜) 이후 문서 전부. 품목당 5건 제한(`PER_ITEM_LIMIT`)은 없앴고 사이트별 요청 상한(maxRequests)만 있다.
  - 올해 이력: PC에서 한 번 `--load-history --since=2026-01-01`(아래 "실행").
  - 매일(예약 06:30): since = 오늘부터 30일 전(서울)만 다시 본다. 300초 안 예상: 품목마다 요청 1번이라 영국 28번×5초 ≈ 140초가 가장 길고(사이트는 동시에), 번역까지 약 150~170초.
- **처음 본 날(first_seen_at) 하나로** 카드 "새 해외 문서"·기간 버튼·"새 문서" 배지를 센다. **기준 저장 예외는 없앴다**(2026-12-03, 전에는 카드가 기준 117건을 빼고 세는데 목록 "최근 7일"은 다 보여 줘 숫자가 달랐다).
  - 매일 실행: 같은 source + doc_key가 처음이면 새 줄(처음 본 날 = 찾은 시각), 이미 있으면 `last_seen_at`만 고친다. 꺼진 줄이 다시 걸리면 켜고 찾은 시각을 처음 본 날로(공포일·시행일·품목도 새 값).
  - 올해 이력: 새 줄의 처음 본 날 = 공포일 09:00(서울), 공포일이 없으면 불러온 시각. 스웨덴은 공포일이 처음 제정일이라 불러온 시각(날짜를 추측하지 않음).
    이미 있던 줄 중 걸린 줄은 같은 규칙으로 처음 본 날·공포일·시행일·관련 품목을 고치고 켠다(스웨덴은 처음 본 날 그대로). 걸리지 않은 줄은 끈다(`is_active=false`, 지우지 않음).
    그 사이트에 실패가 있으면 끄지 않는다.
- 실행 기록 note: "매일/올해 이력 <since> 이후, 호출…, 찾은 문서, 새 문서, 다시 켠 줄, 기존 줄 고침, 끔…".
- **2026-12-02 기준 저장 실행**(그때 규칙): 117줄(베트남 1, 일본 39, 미국 36, 영국 17, 오스트리아 4, 스웨덴 20, 중국 2곳·호주 0), 호출 159번, 137.2초.
- **2026-12-03 올해 이력 불러오기**(호주·오스트리아 빼고, 오스트리아는 현지 낮이라 건너뜀): 호출 147번, 223초, 실패 0(베트남 다시 시도 6).
  | 사이트 | 올해 문서(켜짐) | 새 줄 | 기존 줄 고침 | 끔 |
  | --- | --: | --: | --: | --: |
  | 미국 | 65 | 32 | 33 | 3(2026년 이전) |
  | 일본 | 40 | 16 | 24(품목 바뀜 11) | 15(2026년 이전) |
  | 영국 | 5 | 0 | 5 | 12(2026년 이전) |
  | 스웨덴 | 5 | 0 | 5(처음 본 날 그대로) | 15(올해 개정 아님) |
  | 베트남 | 0 | 0 | 0 | 1(2026년 이전) |
  | 중국 2곳 | 0 | 0 | 0 | 0 |
  | 오스트리아 | (아직) 4줄 그대로 | | | |
  | 호주 | (아직) | | | |
  표 165줄 중 켜진 줄 119(오스트리아 4 포함). 베트남 0건은 이름 표기 문제(아래 "남은 일")로 이번에 고치지 않았다.
  **남은 실행**: 오스트리아는 서울 04:00~13:00(현지 20:00~05:00, 겨울)에 `--load-history --since=2026-01-01 --source=at-ris`(dry-run 예상: 올해 2건 유지, 2026년 이전 2건 끔),
  호주는 서울 19:00~07:00에 `--source=au-frl`(먼저 `--dry-run`으로 `$skip` 확인).
- **시행일 `effective_on`**(2026-12-02, `20261202073344_regulation_overseas_effective_on.sql`, date null. 2026-12-03 본문·등록부 읽기 더함): 사이트·본문·공식 등록부에 적힌 날짜만 채우고, 추측하지 않는다. 못 찾으면 null(화면 "-").
  | 나라 | 어디서 | 추가 요청 |
  | --- | --- | --- |
  | 일본 | e-Gov 검색 응답 `revision_info.amendment_enforcement_date` | 없음(기존 줄 채우기는 `/api/2/laws?law_id=` 1번) |
  | 미국 | 연방관보 검색에 받는 칸 `effective_on`(최종 규칙만, 공고·규칙안은 없음) | 없음(기존 줄 채우기는 `/api/v1/documents/<번호>.json` 1번) |
  | 영국 | 문서 XML `/…/made/data.xml`의 `<ukm:ComingIntoForce>` 날짜(여러 개면 가장 이른 날) | 새 문서마다 1번(5초 간격) |
  | 호주 | `/v1/versions/find(titleid=…,asat=오늘)`의 `start` | 새 문서마다 1번(10초 간격) |
  | 오스트리아 | 관보 본문 HTML `https://ogd.ris.bka.gv.at/Dokumente/BgblAuth/<ID>/<ID>.html`의 "… tritt mit 1. Jänner 2027 in Kraft." 문장 | 새 문서마다 1번(2초 간격). 여러 건은 현지 밤 20:00~05:00(서울 04:00~13:00, 겨울)에만. 403·503·사람 확인 화면이면 바로 멈춘다. 이 주소의 robots.txt 는 ris.bka.gv.at 로 넘어가 503이라 확인하지 못했다(2026-12-03 담당자 결정으로 진행) |
  | 스웨덴 | **정부 법령 등록부**(Regeringskansliets rättsdatabaser, `https://rkrattsbaser.gov.se/sfsr?bet=<SFS 번호>`, robots.txt 없음)에서 가장 최근 올해 개정(부제의 번호)의 "Ikraft". 등록부에 그 개정이 아직 없으면 null | 새 문서·새 개정마다 1번(1초). 기존 줄 채우기는 riksdagen 문서 상태 1번 + 등록부 1번 |
  | 중국 2곳 | (20-2단계에서) 본문 쪽의 시행 문장·표 | 아직 넣지 않음 — null |
  | 베트남 | (아래 "남은 일") | 넣지 않음 — null |
- **날짜 읽는 규칙**(`_lib/effective-text.ts`, 2026-12-03 담당자 결정. 요청 없이 받은 글자만 다룬다):
  - 시행일은 본문(또는 공식 등록부)에서 찾은 문장으로만 정한다. 상대 표현은 아래만 날짜로 바꾸고, 그 밖("3개월 뒤", "별도로 정하는 날" 등)은 null.
    | 표현 | 날짜 |
    | --- | --- |
    | "自公布之日起施行", "自发布之日起施行" | 발표일(쪽 머리 "发布日期") |
    | "mit Ablauf des Tages der Kundmachung", "mit dem der Kundmachung folgenden Tag" | 공포일 다음 날 |
    | "từ ngày ký" | 발행일 |
  - 한 문서에 시행일이 여러 개(응급관리부 표준 목록, 오스트리아 조항별 시행 등)면 effective_on = 오늘 이후 가장 빠른 날, 오늘 이후가 없으면 가장 늦은 날. `effective_on_multi=true`.
  - 읽은 원문 문장은 `effective_source`(200자 이내). 스웨덴은 "SFS 2026:1447 Ikraft: 2027-01-01 överg.best." 모양.
  - 중국(국무원): 첫 "自…起施行" 문장만 본다(개정 결정 뒤에 붙은 옛 조례 전문의 "自发布之日起施行"을 읽지 않게). 통지·의견·비준(批复)은 시행 문장이 없어 null.
  - 중국(응급관리부): 표의 "实施日期" 칸 날짜들. 숫자 사이 공백을 지운다("202 7 年 1 月 1日" → 2027-01-01). 첨부 파일(PDF·WPS)은 읽지 않는다.
  - 오스트리아: "tritt/treten … in Kraft" 구절 안의 날짜("1. Jänner 2027", 독일어·오스트리아 달 이름). "außer Kraft"(효력 상실)는 보지 않는다.
  - 2026-12-03 실제 문장 16개로 시험(국무원 4, 응급관리부 2, 오스트리아 4, 베트남 3, 스웨덴 등록부 3) 모두 맞음.
  추가 요청은 새 문서·다시 켜진 줄·새 개정과 기존 줄 채우기 때만 한다. 실행 기록 note에 "시행일 조회 N번".
  2026-12-02 기존 117줄 채우기(`--backfill-effective`): 시행일 67줄(일본 39/39, 미국 12/36, 영국 16/17), 사이트에 시행일 없음 25줄, 실패 0, 호출 92번, 154초.
  나머지 50줄(오스트리아 4, 스웨덴 20, 베트남 1, 미국 공고 24, 영국 1)은 null.
  2026-12-03 올해 이력 뒤 `--backfill-effective`: 빈 줄 49건(미국 48, 영국 1) 모두 사이트에 시행일 없음(공고·규칙안), 실패 0, 호출 49번, 48초.
  새 일본 16줄은 검색 응답에서 바로 채움.
  2026-12-03 스웨덴 `--backfill-effective --source=se-riksdag`: 5줄 중 시행일 4줄(2014:1434·2020:614 → 2027-01-01, 1998:899 → 2026-08-25, 2020:1180 → 2026-07-01),
  2008:245 는 최근 개정 2026:2012 가 등록부에 아직 없어 null. 실패 0, 호출 10번, 52초. (`--backfill-effective`는 2026-12-03부터 켜진 줄만 본다. 미국 공고·규칙안 47줄은 다시 물어도 없으니 `--source=`로 빼고 돌린다.)
- **스웨덴 날짜 칸**(2026-12-03 담당자 결정):
  - 공포일(`published_on`)은 null(화면 "-"). 올해 개정의 공식 공포일은 법령 공보 svenskforfattningssamling.se "Publicerad"에 있지만, 그 사이트가 Cloudflare 로 우리 User-Agent 요청에 403을 주어 받지 않는다(브라우저 흉내는 하지 않는다).
  - 처음 제정일(riksdagen `datum`)은 `enacted_on`. 화면 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD".
  - 처음 본 날(`first_seen_at`) = riksdagen `publicerad`(의회 사이트에 통합본을 반영한 시각, 스톡홀름 현지 시각으로 읽음). 화면에서 공포일이라고 부르지 않는다. 매일 실행·올해 이력 모두 같은 규칙.
  - `version_label` = 부제(`undertitel`, 예: "t.o.m. SFS 2026:2012"). 매일 실행에서 같은 문서의 값이 바뀌면 새 개정으로 보고 처음 본 날(새 publicerad)·시행일(등록부)·부제를 고친다(화면에서는 "새 문서"로 보인다).
  - 2026-12-03 반영 뒤 처음 본 날(서울): 2008:245 12-02 12:40, 2014:1434 07-09, 2020:614 07-23, 1998:899 08-26, 2020:1180 07-01. 카드 "새 해외 문서" 9 → 5(오스트리아 4, 스웨덴 1) = [최근 7일] 5건.

### 실행 (`_lib/run-overseas-check.mjs`, 로직 `_lib/overseas-check.ts`)

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run --source=us-fr,jp-egov --item=19,2
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --sample
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --backfill-effective --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --backfill-effective --source=se-riksdag --preview
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --translate-titles --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --load-history --since=2026-01-01 --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --load-history --since=2026-01-01 --source=au-frl
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --translate-titles --limit=60
```

- 옵션 없음 = 매일 실행: 오늘부터 30일 전(서울) 이후 문서를 찾아 비교·저장하고, 끝에 번역이 빈 줄을 번역한다.
- `--load-history --since=YYYY-MM-DD`: 올해 이력 불러오기(둘은 같이 쓴다). since 이후 문서 전부를 넣고, 처음 본 날 = 공포일 09:00(서울), 걸리지 않은 기존 줄은 끈다(위 "수집 기준").
  오스트리아는 현지 20:00~05:00(서울 04:00~13:00, 겨울), 호주는 현지(UTC+10) 08:00~20:00 밖(서울 19:00~07:00)에서만 묻고, 아니면 그 사이트만 건너뛰고 "건너뜀"을 출력한다.
  끝에 번역은 하지 않는다(`--translate-titles --limit=N`으로 따로). `--dry-run`과 같이 쓰면 건수(새 줄·고칠 줄·끌 줄)만 보여 준다.
- `--translate-titles --limit=N`: 이번에 많아야 N건 번역(하루 상한 200건이 더 작으면 그만큼).
- `--dry-run`: 찾고 표와 비교만(표는 읽기만, `collection_runs`도 쓰지 않음). `--source=`: 그 사이트만. `--item=`: 그 품목만(`--dry-run`과 같이만).
  `--sample`: 샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음). 옵션 없으면 표에 저장하고 사이트마다 `collection_runs` 한 줄.
  `--backfill-effective`: 이미 저장한 켜진 줄 중 시행일이 빈 줄만 시행일 채우기(일본·미국·영국·호주·오스트리아·스웨덴, 사이트 하나씩 차례로, 사이트 간격 지킴). 새 문서 찾기는 하지 않는다.
  스웨덴은 켜진 줄 전부를 보고 공포일 비우기·처음 제정일·처음 본 날(riksdagen publicerad)·부제(version_label)도 함께 고친다. 오스트리아는 여러 건이면 현지 밤에만(아니면 건너뜀).
  `--dry-run`과 같이 쓰면 사이트에 묻지 않고 대상 수·예상 요청 수·시간만, `--preview`면 묻고 바뀔 값을 전·후로 보여 주되 쓰지 않는다. `--source=`로 사이트를 줄인다.
  다시 돌리면 아직 빈 줄(사이트에 시행일 없는 줄 포함)을 다시 묻는다.
- 9곳을 동시에, 한 사이트 안에서는 위 간격대로 하나씩(동시 요청 없음). 출력: 사이트마다 호출 수(상한, 다시 시도)·시간·품목 수·찾은 문서·새 문서(올해 이력은 기존 줄 고침·끔), 품목마다 사이트별 건수, 합계 시간.
- 실행 기록: `collection_runs` source `regulation-overseas-<열쇠>`(사이트마다), 실패해도 남김, note에 호출 수·시간. 3일 연속 실패면 팝업·메일에 "해외 규제 · <사이트 이름>"(`failure-streak.ts`).
- 결과 문서 목록 파일: 저장소 밖 `../regulation-output/overseas_YYYYMMDD[_history-<since>][_dryrun][_source-…][_item-…].json`.
- (아래 2026-12-02 기록은 품목당 5건·영국 최근 5년 때 결과다.) 2026-12-02 `--dry-run`(28종): 처음 154건(호출 159번, 136초). 잡음 줄이기 결정 뒤(영국 A·B') **124건**(호출 159번, 137초):
  중국 2곳·호주 0건(제목에 품목 이름이 든 문서 없음), 베트남 1, 일본 39, 미국 43, 영국 17(47 → 17), 오스트리아 4, 스웨덴 20.
- **잡음 줄이기 결정(2026-12-02)**: 영국만 A(제목 "Correction Slip"으로 시작하면 뺌, 12건)와 B'(발행일 최근 5년, 2021-12-02 이전 28건).
  쓰지 않은 것: 모든 사이트 날짜 거르기(스웨덴 날짜는 법령이 처음 나온 날이라), 한 문서에 품목 5개 이상이면 빼기(관세정률법·화학제품 시행령 같은 큰 법령은 남김),
  제목에 품목 이름이 있을 때만(154건 중 3건만 남음). 일본 짧은 말(リン酸·尿素)은 그대로.
- 미국 시험(2026-12-02, 요청 3번): 2·3번을 이름 없이 CAS·HS만으로 찾으면 둘 다 0건(지금 걸리는 문서는 모두 영어 이름으로 걸림),
  4번에서 HS를 빼도 결과가 같음(PTMEG 반덤핑 문서는 본문의 "phosphoric acid"로 걸림, HS는 그대로 쓴다).
  **미국 2. 요소·3. 제설용소금은 이름 없이 CAS·HS만으로 찾는다**(2026-12-02 결정, `overseas-names.ts` `NAME_SEARCH_OFF`).
  요소수 배기가스·주사제 문서 7건이 빠지고 두 품목은 미국에서 0건.
- **예약 실행은 따로 PR에 요청**(분야 폴더 밖): `app/api/cron/regulation-overseas/route.ts`(CRON_SECRET 확인 후 `runOverseasCheck`)와 `vercel.json` `schedules`(서울 시간, 한국 7시 30분 실행과 겹치지 않게).

### 제목 번역 (2026-12-02, `_adapters/translator/`, `_lib/overseas-translate.ts`)

해외 문서 제목을 한국어로 옮겨 화면에 같이 보여 준다. 번역은 문서마다 한 번만 하고 표에 저장하며, 화면은 저장한 값만 읽는다(화면을 열 때 API를 부르지 않는다).

- 표 칸(`20261202083040_regulation_overseas_title_ko.sql`): `title_ko`(번역 제목), `title_ko_model`(쓴 모델), `title_ko_at`(번역 시각). 원문 `title`은 그대로.
- 설정(환경 변수):
  | 이름 | 뜻 |
  | --- | --- |
  | `ANTHROPIC_API_KEY` | 팀이 같이 쓰는 키(입찰·뉴스와 같은 이름). **없으면 번역하지 않고 원문만 보여 준다**(지어낸 번역을 저장하지 않음) |
  | `REGULATION_TRANSLATE_MODEL` | (선택) 모델. 없으면 `claude-haiku-5-5` |
  | `REGULATION_TRANSLATE_DAILY_LIMIT` | (선택) 하루 번역 상한(건). 없으면 200. 오늘(서울 날짜) 이미 번역한 수를 빼고 남은 만큼만 |
- 방식: 번역이 빈 줄만 오래된 줄부터 20건씩 한 번에 보낸다(요청 1번 = 20건). 응답 형식을 JSON 스키마(`output_config.format`)로 정해 `{items:[{i, ko}]}`를 받고,
  개수·순서(i)가 하나라도 안 맞거나 응답이 끝까지 오지 않으면(`stop_reason`이 `end_turn`이 아님) 그 묶음은 저장하지 않는다. effort는 `low`(단순한 일).
- 항목 검사: 번역이 원문 제목을 통째로 되풀이하거나(15자 이상), 한글이 없거나, 한자가 남아 있으면 그 항목만 저장하지 않는다(다음 실행에서 다시).
- 번역 지시 요점: 뜻을 더하거나 줄이지 않는다, 한국어로만 쓰고 원문 제목을 되풀이하지 않는다, 일본어·중국어도 한국어로(한자로 두지 않음),
  번호·연도·약어·CAS 같은 짧은 표기만 그대로, 고유명사를 지어내지 않는다(자신 없는 이름은 원래 철자), 한국어 제목은 그대로, 번역문만.
- 실패(키 오류·한도 초과·연결·API 오류·형식·품질)한 줄은 비워 두고 다음 실행에서 다시 한다. 키 오류면 남은 묶음은 보내지 않는다.
- 실행 기록: `collection_runs` source `regulation-translate-overseas`, note에 모델·대상·요청 수·번역·실패 건수와 실패 종류(dry-run·키 없음은 남기지 않음).
  해외 확인(`regulation-overseas-*`)과 이름을 나눠 연속 실패 팝업·해외 "마지막 확인"에 섞이지 않는다.
- 언제: 매일 해외 확인(`run-overseas-check.mjs`, 예약 06:30)이 끝날 때 번역이 빈 문서만(`--dry-run`·`--item`·`--sample` 실행에서는 하지 않음, 번역이 실패해도 해외 확인 결과에는 영향 없음).
  따로: `run-overseas-check.mjs --translate-titles`(`--dry-run`이면 API를 부르지 않고 대상 수·예상 요청 수만).
- 2026-12-02 기존 117건: 처음 지시로 번역했더니 57건이 원문을 되풀이하거나(영국·오스트리아·스웨덴·베트남 38건 "번역 (원문 전체)") 원문이 앞에 와서(일본 19건 "原文 (번역)")
  지시를 고치고 항목 검사를 더한 뒤 **117건 모두 다시 번역**(승인): 번역 114건, 품질 검사에 걸려 비워 둔 3건(일본 1, 미국 2 — 다음 실행에서 다시), 요청 6번, 34초.
- 라이선스 표시(번역은 원자료 가공): 탭 맨 아래에 "문서 제목의 한국어 번역은 원자료를 가공(AI 자동 번역)한 것입니다" 한 줄, 일본 출처 뒤에 "제목 번역은 원자료를 가공(AI 번역)했음",
  호주는 바꾼 내용 문구 "Based on content from the Federal Register of Legislation at <날짜>. For the latest information on Australian Government legislation please go to https://www.legislation.gov.au."(아래 "번역 (나중)" 참고).

### 화면 `?tab=overseas` (`_components/overseas-tab.tsx`, 자료 `_lib/overseas-screen.ts`)

- 위: 나라 버튼 [전체 N] [중국] [베트남] [일본] [호주] [미국] [영국] [오스트리아] [스웨덴](건수 = 지금 종류·품목·기간 조건, 나라 거르기는 뺌). 버튼은 그 나라 하나만 고르고([전체]는 풀기),
  머리줄 "나라 ▾"와 같은 `?country=` 값을 써서 어디서 바꿔도 같이 바뀐다(고른 나라는 모두 눌린 모양).
  품목 체크 목록(바뀐 내역과 같은 `item-multi-select.tsx`, `?item=19,2`), 기간 [최근 7일] [최근 30일] [기간 설정](처음 본 날 first_seen_at, 서울 날짜. **기본 최근 30일**.
  눌린 버튼 한 번 더 = 전체 기간). 오른쪽 "마지막 확인"(해외 실행이 마지막으로 끝난 시각).
- 표: 나라 | 문서(원문 제목 굵게, 아래 작게 사이트 · 발행 기관 · 문서 번호 · 종류 "성령 (MinisterialOrdinance)") | 관련 품목 | **시행일** | **공포일**(2026-12-02 바꿈). 원문 칸은 따로 없다.
  - **문서 칸**(2026-12-02 번역 추가): 첫 줄 한국어 번역 제목(굵게, 누르면 원문 새 탭) + 작은 "자동 번역" 표시(남색 테두리), 둘째 줄 원문 제목(보통 굵기, 진한 글씨, 원문 언어 `lang`),
    그다음 작은 줄(사이트 · 기관 · 번호 · 종류). 번역이 없으면 원문 제목만 굵게(표시 없음). 위쪽 설명에 "제목 번역은 AI 자동 번역이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요."
    해외 규제 탭에는 글자 검색 칸이 없어(나라·문서 종류·품목 거르기만) 번역 제목 검색은 따로 없다. 캡처 `155-overseas-title-ko`, `156-overseas-title-no-translation`, `157-overseas-title-ko-mobile`.
  - 위쪽 제목 줄(2026-12-03 바꿈): "2026년 1월 1일 이후 우리 품목과 관련된 해외 문서입니다."
  - 시행일이 여러 개(`effective_on_multi`)면 날짜 옆 작은 남색 "외" + (i)(`_components/effective-multi-info.tsx`, 마우스를 올리거나 누르면 상자, Esc·바깥 누르면 닫힘):
    "이 문서에는 시행일이 여러 개 있습니다. 가장 빠른 날을 보여 줍니다." + 읽은 원문 문장(`effective_source`). (2026-12-03 지금 표에는 여러 개인 줄이 없다.)
  - (2026-12-03 바꿈) 위쪽 설명 "시행일은 그 나라 사이트나 문서 본문에 적힌 날짜이고, 찾지 못하면 -로 표시합니다." 스웨덴은 공포일 "-", 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD".
  - 시행일·공포일은 YYYY-MM-DD, 값이 없으면 "-". (전에는) 제목 줄 아래 한 줄 "시행일은 그 나라 사이트가 시행일을 줄 때만 나오고, 없으면 -로 표시합니다."
  - 시행일이 오늘 뒤면 날짜 아래 관련 법령 탭과 같은 모양: 30일 안 "곧 시행 · D-N"(채운 남색), 그 뒤 "시행 예정 · D-N"(하늘색 테두리). 오늘이거나 지났으면 없음.
  - "처음 본 날" 칸은 없앴다. 처음 본 날은 "새 문서" 배지와 기간 거르기에만 쓴다.
  - **제목을 누르면 원문(새 탭)**: 제목 자체가 원문 링크(`target="_blank"`, `rel="noopener noreferrer"`), 끝에 작은 남색 ↗, 마우스를 올리면 밑줄(글자는 진한 색 그대로).
  - 관련 품목: 바뀐 내역과 같은 태그(`RelatedTags`, 3개 + "+N"). 태그를 누르면 그 품목으로 거르기, "+N"을 누르면 그 자리에서 숨은 품목을 펼치고 "접기"로 접는다.
  - **머리줄 거르기·정렬**(진한 글씨, 바뀐 내역 탭과 같은 `header-menu.tsx` ▾ 상자, 2026-12-02):
    | 칸 | 동작 | 주소 |
    | --- | --- | --- |
    | 나라 ▾ | 여러 개 고르기(✓, 눌러도 상자가 닫히지 않음), "미국 · 36"처럼 건수 | `?country=JP,US` |
    | 문서 ▾ | 문서 종류 하나. 한국어 이름으로 묶고 건수("시행령 (Verordnung, Förordning) · 14"), 이름 없는 종류는 원문, 종류 없음 | `?dtype=성령`(이름 없는 종류는 원문, 종류 없음은 `-`) |
    | 관련 품목 ▾ | 여러 개 고르기, 위쪽 품목 선택과 같은 값(어디서 바꿔도 같이 바뀜), 건수 | `?item=19,2` |
    | 시행일 ▾ | 최신순 / 오래된순 | `?sort=eff` / `eff_old` |
    | 공포일 ▾ | 최신순(기본) / 오래된순 | (없음) / `?sort=pub_old` |
    **문서 종류 이름**(`_lib/overseas-doc-kinds.ts`, 2026-12-02): 화면 글자는 "한국어 이름 (원문)", DB의 doc_type은 그대로다. 같은 원문도 나라마다 뜻이 달라 사이트와 원문을 같이 본다.
    | 사이트 | 원문 → 한국어 이름 |
    | --- | --- |
    | 일본 jp-egov | Act → 법률, CabinetOrder → 정령, MinisterialOrdinance → 성령, Rule → 규칙 |
    | 미국 us-fr | Rule → 최종 규칙, Proposed Rule → 규칙안, Notice → 공고, Presidential Document → 대통령 문서 |
    | 영국 uk-leg | UnitedKingdomStatutoryInstrument → 행정입법, UnitedKingdomPublicGeneralAct → 법률, NorthernIrelandStatutoryRule → 북아일랜드 행정입법, ScottishStatutoryInstrument → 스코틀랜드 행정입법, WelshStatutoryInstrument → 웨일스 행정입법 |
    | 오스트리아 at-ris | Verordnung → 시행령, Gesetz → 법률, Kundmachung → 공고 (doc_type "BGBl. … · Typ"의 Typ, 앞의 관보 번호는 문서 번호로 따로 보임) |
    | 스웨덴 se-riksdag | 제목 첫 단어의 끝(대소문자 무시)을 앞에서부터: förordning → 시행령 (Förordning), lag → 법률 (Lag), balk → 법전 (Balk, 예: Miljöbalk), kungörelse → 고시 (Kungörelse), 그 밖 → 법령집 (SFS). 예: Avfallsförordning·Klimatrapporteringsförordning → 시행령, Drivmedelslag → 법률 (doc_type "SFS 번호"는 문서 번호로 보임) |
    표에 없는 종류는 원문만 보여 주고 이름을 지어내지 않는다. 실행 결과에 "이름 없는 종류: 사이트 · 원문" 한 줄(`run-overseas-check.mjs`). 베트남(문서 번호만)·중국 2곳은 "종류 없음".
    2026-12-02 표 117줄(영국 3개·스웨덴 끝말 규칙을 더한 뒤): 성령 26, 공고 24, 시행령 21(Verordnung 4 + Förordning 17), 행정입법 15, 정령 10, 최종 규칙 10, 법률 6(Act 3 + Lag 3),
    규칙안 2, 북아일랜드 행정입법 1, 스코틀랜드 행정입법 1, 종류 없음 1(베트남). 이름 없는 종류 0, 법령집(SFS)으로 남은 스웨덴 문서 0. 메뉴 캡처 `144-overseas-doc-kind-menu.png`(이름을 더하기 전).
    메뉴 건수는 그 칸의 거르기만 빼고 나머지 조건을 건 줄 수. 걸린 칸 이름은 굵은 남색. 휴대폰 폭은 머리줄이 숨어 위쪽 나라 버튼·품목 선택만.
  - 기본 정렬: 공포일 최신 순 → id. 시행일로 정렬하면 시행일 → 공포일 최신 → id. 값이 없는 줄("-")은 정렬 방향과 상관없이 늘 맨 뒤(2026-12-02 바꿈, 처음 본 날 정렬은 없앰).
    기간만 DB로 거르고 그 안의 줄의 id·나라·종류·품목·날짜만 읽어 거르기·건수·정렬을 한 뒤 그 페이지 줄만 전부 읽는다.
  처음 본 날이 최근 7일이면 "새 문서"(남색 배지, 카드 "새 해외 문서"·[최근 7일]과 같은 조건). 한 페이지 10줄(2026-12-03). 한 번 실행에서 넣는 줄의 처음 본 시각은 사이트와 상관없이 같다.
  2026-12-02 캡처(저장소 밖 `../regulation-output/screens/127~131-overseas-*`): 처음, 나라 거름(일본 39건), 품목 거름(4. 인산 22건), 맨 아래 출처 문구, 휴대폰 폭 390px.
  시행일 칸 캡처 `152-overseas-effective-default`(공포일 최신), `153-overseas-effective-sort-eff`(시행일 최신: 2027-01-04 시행 예정 · D-33, 2026-12-14 곧 시행 · D-12), `154-overseas-effective-mobile`.
- 조건은 주소에 남아 새로 고침해도 그대로다. 탭 버튼으로 들어오면 해외 탭 기본값(기간 30일, 나라·문서 종류·품목·정렬 없음)으로 돌아간다(`tabs.tsx`). 다른 탭 사이를 오갈 때 기간은 그 탭 기본(바뀐 내역 7일, 해외 30일).
- 비어 있으면 "최근 30일 동안 새로 찾은 해외 문서가 없습니다."(기간에 따라 말이 바뀜). 나라·문서 종류·품목 조건을 걸어 0건이면 "조건에 맞는 문서가 없습니다." + [조건 지우기](그 세 조건만 풂).
  휴대폰 폭은 칸이 세로로 쌓이고 칸 이름이 앞에 작게. 빨간색 없음.
  2026-12-02 캡처 `140~143-overseas-header-*`: 나라 ▾ 일본+미국(75건), 문서 ▾ Rule(미국 10건, 지금은 "최종 규칙 (Rule)"), 발행일 ▾ 오래된순(1967년 스웨덴 법령부터), Rule+스웨덴 0건 안내.
- 탭 맨 아래 출처·라이선스(사이트마다): "각 나라 공식 사이트의 공개 자료를 찾아 연결한 것이며, 참고용입니다." + "문서 제목의 한국어 번역은 원자료를 가공(AI 자동 번역)한 것입니다. …" +
  중국 2곳·베트남·미국 출처, 일본 출처 + "제목 번역은 원자료를 가공(AI 번역)했음", 호주 "Based on content from the Federal Register of Legislation at <받은 날짜>. For the latest information on
  Australian Government legislation please go to https://www.legislation.gov.au."(제목을 번역해 보여 주므로 terms-of-use 의 바꾼 내용 문구, 2026-12-02 바꿈) + CC BY 4.0 링크, 영국 OGL 문구 + 링크, 오스트리아 "출처: 오스트리아 연방법령정보시스템" + CC BY 4.0, 스웨덴 "출처: 스웨덴 의회. 시행일 출처: 스웨덴 정부 법령 등록부(rkrattsbaser.gov.se)"(2026-12-03 더함).
  호주 받은 날짜 = 호주 실행이 마지막으로 성공한 날.

### 남은 일

- **베트남 이름 표기 보완**: Wikidata 베트남어 이름(예: "calci chloride", "natri chloride")이 사이트 표기와 달라 거의 걸리지 않는다(28종 중 1건).
  사이트에서 실제로 쓰는 표기를 근거와 함께 `overseas-names.ts`에 더한다.
- **스웨덴 개정 감지**: 2026-12-03 `version_label`로 만들었다(위 "스웨덴 날짜 칸"). 화면에 따로 "개정됨" 배지는 없고 "새 문서"로 보인다.
- **스웨덴 공식 공포일**: svenskforfattningssamling.se 가 우리 요청을 막는 동안은 받을 수 없다. 사이트가 공개 API·피드를 열면 다시 본다.
- **베트남 시행일(2026-12-03 넣지 않기로 함)**: vanban.chinhphu.vn 상세는 발행일뿐이고 본문은 서명된 PDF다. 법무부 법령 DB vbpl.vn 상세(`/van-ban/chi-tiet/…`, robots 허용)에는
  "Ngày có hiệu lực"(HTML 안 `effFrom`)와 본문 문장이 있고 둘이 같았다(05/2026/TT-TANDTC → 2026-03-10). 하지만 검색 화면은 브라우저에서 `/api/`(robots 막음)로 불러오는 방식이라 쓸 수 없고,
  상세 주소는 sitemap(`/sitemap/1~12.xml`, 각 약 4MB·5,000줄)에서 문서 번호가 든 이름(예: `nghi-dinh-so-427-2026-nd-cp-…`)으로 찾아야 한다.
  - 비용: 새 베트남 문서가 있는 날 sitemap 12번 + 상세 1번, 약 50MB.
  - 시차: 최신 문서(428~432/2026/NĐ-CP, 12/1~2 발행)는 2026-12-03 sitemap 에 아직 없었다.
  - 키릴 문자: vanban.chinhphu.vn 문서 번호에 키릴 "Р"(라틴 P 와 모양이 같음)가 섞여 있어(예: "432/2026/NĐ-CР") 주소 이름과 맞추기 전에 라틴 글자로 바꿔야 한다.
  - 읽기 함수(`readVnEffective`, "từ ngày ký" → 발행일)는 `_lib/effective-text.ts`에 있다.
- **중국 2곳 시행일**: 20-2단계에서 본문 받기와 함께(읽기 함수 `readCnEffective`·`readCnStandardTable`는 이미 있음). 시험: 跨境赌博防治条例 → 2027-01-01, 수정·폐지 결정 "自公布之日起施行" → 발표일, 응급관리부 2026년 제11호 공고 → 2027-06-01 외(2028-01-01).
- **오스트리아·호주 올해 이력**(2026-12-03 남음): 위 "2026-12-03 올해 이력 불러오기"의 남은 실행. 오스트리아는 서울 04:00~13:00에
  `--load-history --since=2026-01-01 --source=at-ris` → `--backfill-effective --source=at-ris`(시행일 본문 읽기) 순서.
- **베트남 쪽 넘기기**: 이름 표기를 보완해 결과가 첫 쪽을 넘으면 폼 postback으로 다음 쪽을 더해야 한다.

### 번역 (규칙)

- **제목 번역은 한다**(2026-12-02, 위 "제목 번역"). 번역문은 원문과 따로 보이게 하고("자동 번역" 표시, 원문 제목 줄 따로), 원문 링크는 그대로.
- 원자료 가공 표시: 일본(e-Gov 공공데이터 이용규약) "원자료를 가공(AI 번역)했음", 호주(CC BY 4.0, terms-of-use) 바꾼 내용 문구 "Based on content from the Federal Register of Legislation at <날짜>",
  나머지도 번역이 원문과 같은 것처럼 보이지 않게 탭 맨 아래 한 줄 "문서 제목의 한국어 번역은 원자료를 가공(AI 자동 번역)한 것입니다".
- 본문 번역·요약은 하지 않는다. 나중에 붙이면 같은 가공 표시를 따른다.

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/regulation.sql`에 추가한다. 표 이름은 `regulation_`로 시작한다.
  지금 표: `regulation_customs_requirements`, `regulation_chem_facts`, `regulation_changes` (`20261130031448_regulation_tables.sql`),
  `regulation_alert_recipients` (`20261130064515_regulation_alert_recipients.sql`),
  `regulation_item_settings`, `regulation_item_setting_log` (`20261130084658_regulation_item_settings.sql`),
  `regulation_law_versions` (`20261130093306_regulation_law_versions.sql`),
  `regulation_changes`에 개정일·시행일 칸 `revised_on`, `effective_on` 추가 (`20261201010823_regulation_changes_dates.sql`),
  `regulation_changes.applies` check 제약에 '공통 적용' 추가 (`20261201023506_regulation_applies_common.sql`),
  `regulation_custom_items` 추가 품목 + 품목 설정·기록 표의 item_no 1~28 제한을 1 이상으로, 기록 action에 '품목 추가'·'품목 빼기' (`20261201083900_regulation_custom_items.sql`),
  `regulation_overseas_docs` 해외 규제 문서 (`20261202022826_regulation_overseas_docs.sql`), 시행일 칸 `effective_on` 추가 (`20261202073344_regulation_overseas_effective_on.sql`), 번역 칸 `title_ko`·`title_ko_model`·`title_ko_at` 추가 (`20261202083040_regulation_overseas_title_ko.sql`)
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다(해외 규제 예약 실행 경로·`vercel.json` 일정도 PR 요청).

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
