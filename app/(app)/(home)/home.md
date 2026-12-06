# 홈

담당 브랜치: `minji`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/` | 홈. 왼쪽 위 로고를 누르면 열린다. 각 분야가 내놓은 값을 모아 보여 준다 | `page.tsx` |

폴더 이름에 괄호가 있어서 주소에는 `(home)`이 나타나지 않는다.

디자인(2026-12-05 담당자 요청): 스크롤 없이 한 화면(1600×900, 노트북 1536×730 에서도)에 모든 정보가 보이게, 보는 순간 예쁘다고 느낄 만큼 세련되게. 강설 예보는 홈에 두지 않는다(담당자 결정, 기상알림 화면에서 본다).

```
[흰 띠 한 줄: 큰 시계 · 날짜 | 관세환율 시세판: 미국 · 중국 · 인도 · 베트남]
[알아둘 소식        ] [규제              ] [나라장터 입찰      ]
[오늘 배차 — 전체 너비, 화면 아래 끝까지                          ]
```

- 맨 위 띠(`hero.tsx`, 한 줄로 낮게): 회사 대시보드 바탕과 같은 결의 차분한 청회색(#eef2f8 → #e6ebf3, 테두리 #dbe2ec) 위에 흰 환율 판. 포인트는 회사 색(남색·하늘색)만(2026-12-06: 남색 칠·파랑 그라데이션·파스텔·흰색·연하늘·아이보리는 맞지 않았다). 화면이 높을수록 띠 위아래 여백과 환율 칸이 커진다(730px 높이 130px · 750px 152px · 900px 이상 175px, 스크롤 없이 한 화면. 2026-12-06 담당자 요청으로 아래로 넓힘). 환율 칸: 위 줄 국기 · 통화 · 나라 + 지난주 대비 알약(▲ 빨강 / ▼ 파랑 바탕), 아래 줄 큰 환율(24px) + 지난주 값. 변동 폭(원)은 마우스를 올리면 보인다. 왼쪽에 시계 카드(`clock.tsx` `ClockCard`, 2026-12-06 담당자 참고 그림대로): 반투명 흰 카드 안에 바늘 시계(눈금 12개 · 남색 시침·분침 · 하늘색 초침, 1초마다) + 큰 숫자 시각(30px 남색)과 날짜 · 서울. 오른쪽 관세환율. 블록 사이 간격은 화면이 높을수록 넓게(16→24px, `page.tsx` `GAP`). 인사말은 두지 않는다(담당자 요청).
- 넓으면(1100px 이상) 가운데 줄 3열(같은 줄 카드는 높이를 맞춘다), 맨 아래 오늘 배차가 남는 높이를 채우고 내용은 고르게 퍼진다(전체 최소 높이 = 화면 높이 − 112px). 좁으면 1열.
- 카드: 흰 바탕 · 둥근 모서리 20px · 얇은 테두리 · 옅은 그림자. 위 줄에 주제 색 아이콘 칸(옅은 바탕 · 진한 아이콘: 뉴스 주황 · 규제 보라 · 입찰 분홍 · 배차 하늘, `ACCENT`) · 이름 · 작은 글씨(기준) · 오른쪽 위 ↗. 숫자는 `Stat`/`Stats`(card.tsx, 가는 세로선으로 나눈 숫자 칸, 칸 가운데 정렬), 색 칸은 쓰지 않는다.
- 카드마다 따로 불러온다(`Suspense`). 불러오는 동안 회색 칸, 실패하면 그 카드(또는 그 부분)만 "…을 불러오지 못했습니다"(빨간 상자), 나머지는 그대로 보인다.
- 홈 폴더 밖(위쪽 메뉴 `app-shell.tsx`, `globals.css`, `public/`, 다른 분야 폴더)은 고치지 않는다.

| 카드 | 보이는 것 |
| --- | --- |
| 알아둘 소식(`news.tsx`) | 주요 소식(뉴스 함수가 주는 최대 3건)을 카드 높이에 고르게. 첫 기사는 신문 머리기사처럼 크게(15.5px 굵게, 두 줄까지), 나머지는 한 줄: 제목을 먼저, 그 아래 옅은 한 줄(중요도 작은 표: 긴급 빨강 · 주의 주황 · 일반 회색, 정부 표, 언론사 · 오늘/어제/N일 전. 국내/해외는 마우스를 올리면 보임). 원문은 새 창. `failed` 면 "뉴스를 불러오지 못했습니다" |
| 규제(`regulation.tsx`) | 숫자 3칸(규제 변경·법령 변경·새 해외 문서, 최근 7일, 누르면 그 탭), 자동 확인 3일 연속 실패면 노란 경고, 숫자 칸에 색 점은 두지 않는다. 가는 선 아래 '가장 가까운 기한' 작은 제목과 한 줄(달력 쪽지: 위 보라 띠에 월, 아래 큰 날짜 · 이름, 그 아래 종류(보라 글자) · 품목 · D-N 알약). 아래 묶음은 card.tsx Foot/FOOT_ROW로 입찰과 같은 모양까지만(담당자: 이 정도 정보면 된다) |
| 나라장터 입찰(`bid.tsx`) | 자리를 적게 차지하게(담당자 요청). **원형 차트**(아주 얇게(선 7px), 작게): 오늘·어제 신규 공고를 **품목별로 색을 나눠**(색 = 품목), 가운데 이틀 합계. 옆에 오늘 신규·어제 신규(`count`)와 "품목별 공고 수" 범례(품목·건수, 3개 넘으면 2열). 아래 마감이 가장 가까운 신규 공고 1건(D-N 알약: 7일 이내 빨강 + 물결, 그 밖 회색). "마지막 수집 MM.DD HH:mm" |
| 오늘 배차(`delivery-today.tsx`) | 맨 아래 전체 너비, 화면 아래 끝까지. 위: 진행 원(끝난 비율, 하늘색→남색 그라데이션) · 배송 끝난 곳 N/전체 | 숫자 4칸(오늘 배송 회전 · 배송할 곳 · 못 한 곳(빨강) · 기사님께 안 보낸 회전(주황)). 아래: **배송 시간대 줄**(기본 08:00~18:00·2시간 눈금): 곳마다 시각 자리에 점(끝남 하늘 · 못 함 빨강 · 남음 흰 점, 다음 배송은 크게), "지금"은 선 위를 달리는 트럭(남색 동그라미, 위에 '지금 HH:mm', 08~18시 사이에만), "다음 배송 HH:mm · 곳". 지금 배차 함수에 곳별 시각이 없어 실제 화면은 눈금과 "지금"만 보인다(배차 담당에 요청). 오늘 배차가 없으면(배차 전) 연동됐을 때의 모습을 예시(가명) 값으로 보여 준다: 제목 옆 '예시', 맨 위 노란 안내 줄 '오늘은 아직 배차가 없어…' + 배차하러 가기(2026-12-05 담당자 요청). 실제 값과 섞지 않는다 |

- 차트 색(`chart.tsx` `SERIES`): 파랑 `#1c96cc`(회사 하늘색) → 분홍 `#e5487a` → 보라 `#6a4ce2` → 주황 `#f47230`(칙칙한 청록은 2026-12-06 담당자 요청으로 뺐다), 5번째부터·10건 목록 밖은 '그 밖' 회색. 색약·일반 시각 구분 검증 통과(흰 바탕 대비가 낮은 색이 있어 범례에 이름·건수를 글자로 함께 쓴다). 색 = 품목(품목 이름 가나다순으로 색을 붙인다). 공고가 한 품목뿐이면 한 색으로 꽉 찬 원.
- '시장 동향' 수입 단가(동향)는 그 분야 `public.ts` 가 들어오면 더한다.
- 관세환율(`fx-strip.tsx`): **홈 최상단** 띠 안. 시세판처럼 흰 판 하나를 가는 선으로 나라마다 나눈다(2026-12-05 다시 디자인). 칸마다 위: 국기 · 통화(USD 등) · 나라 이름, 아래: 큰 환율(1 통화당 원)과 오른쪽에 지난주 대비(▲ 빨강 / ▼ 파랑 글자, 바탕 칠 없음). 넓으면 네 칸 한 줄, 중간은 두 칸씩, 좁으면 한 칸씩. 수입 관세환율(관세청, 한 주(일~토)에 한 번 바뀜). "관세환율 수입 · MM.DD부터"를 누르면 관세청 주간환율(새 창). 인증키가 없으면 샘플 값 + "샘플". 2026-12-05 실제 호출로 값 확인(USD 1,342.82 · CNY 201.42 · INR 14.49 · VND 0.052, 11.29 시작 주).
- 움직임(인터랙션, `home-motion.css` · `motion.tsx` · `delivery-timeline.tsx`). 운영체제 '동작 줄이기'를 켜면 모두 멈춘다.
  - 처음 열 때: 맨 위 띠 → 환율 칸 하나씩 → 뉴스 120 → 규제 200 → 입찰 280 → 배차 360ms 차례로 떠오름, 숫자가 0에서 올라감, 입찰 원형 차트 조각이 그려짐, 배차 진행 원이 차오름.
  - 계속: 시계 쌍점이 깜빡임.
  - 마우스를 올리면: 카드가 살짝 떠오르고 그림자가 짙어짐, 아이콘 칸이 살짝 기울고 오른쪽 위 ↗가 움직임, 환율 칸이 밝아지며 떠오름, 뉴스·공고·기한 줄 바탕이 옅게 칠해지고 뉴스는 ↗ 표시.
  - 입찰 원형 차트: 조각이나 범례 줄에 마우스를 올리면(키보드로 가도) 그 품목만 진하게, 가운데에 품목 이름·건수.
  - 배송 시간대 줄: 지금까지 지난 시간만큼 선이 하늘색으로 차오름, '지금 HH:mm'은 1분마다 움직이고 물결, 다음 배송 점도 물결, 점에 마우스를 올리면 말풍선(시각 · 곳 · 상태).
  - 7일 이내 기한(D-N)은 빨간 알약 + 물결.
  - CSS 모듈(`*.module.css`)은 이 프로젝트에서 클래스 이름이 이어지지 않아, 날씨처럼 보통 CSS 파일에 `home-` 으로 시작하는 이름을 쓴다(`motion-classes.ts`).
- 예시 화면(`?preview=1`, `_lib/preview.ts`, `preview-notice.tsx`): 입찰·배차를 가짜 값(가명 A-1 아파트, A시청 등)으로 보여 준다. 데이터가 없을 때 모양 확인용. 맨 위에 "예시 화면입니다" 띠, 카드 제목 옆 "예시". 실제 값과 섞지 않는다.
- 환경설정 톱니바퀴(`settings-gear.tsx`): 홈은 왼쪽 메뉴가 없어 공용 화면 틀의 톱니바퀴가 나오지 않으므로, 같은 버튼을 홈에서 그린다. 왼쪽 메뉴가 있는 화면과 같은 자리(왼쪽·아래 20px, 좁은 화면도 같음).

## 다른 분야에서 받는 것

각 분야 담당이 자기 폴더의 `_lib/public.ts`에 홈에 보여 줄 값을 돌려주는 함수를 만든다. 홈은 그 함수만 불러 쓰고, 배치와 디자인은 홈이 정한다. 함수가 develop에 들어오면 아래 표에 한 줄씩 적는다.

| 분야 | 함수 | 위치 | 돌려주는 값 |
| --- | --- | --- | --- |
| 뉴스 | `getNewsHomeSummary()` | `app/(app)/news/_lib/public.ts` | `{ items, lastCollectedAt, failed }`. items 최대 3건(`title, url, press, publishedAt, importance, region, isGov`). 오류를 던지지 않고 `failed: true` 로 알린다 |
| 규제 | `getRegulationSummary()` | `app/(app)/regulation/_lib/public.ts` | `{ cards, checkFailing, failingSources }`. cards: `key, title, count, basis, href` |
| 규제 | `getRegulationDeadlines(days = 30)` | `app/(app)/regulation/_lib/public.ts` | 가까운 날짜순 목록: `kind, name, items, date, dDay, href`. 없으면 빈 목록 |
| 입찰 | `getBidNewNotices()` | `app/(app)/bid/_lib/public.ts` | `{ today, yesterday, lastCollectedAt, isSample }`. today·yesterday: `{ date, count, notices(10건까지) }`. 건수는 `count` 를 쓴다 |
| 배차 | `getDeliveryToday()` | `app/(app)/quote/delivery/_lib/public.ts` | `{ date, href, planned, routes, stops, done, failed, unsent }` |

- 아직 없는 분야: 견적(접수). 기상알림(강설 예보)은 홈에 두지 않기로 했다(2026-12-05 담당자). 관세환율은 다른 분야가 아니라 홈이 관세청에서 직접 읽는다(`_adapters/customs-fx/`).

### 다른 분야에 요청한 것(2026-12-05)

| 분야 | 요청 | 쓰는 곳 |
| --- | --- | --- |
| 배차 | `getDeliveryToday()` 에 곳별 배송 시각·상태 목록 추가(예: `stops: { time: "HH:mm", place: string, status: "done" \| "failed" \| "pending" }[]`, 시각 순) | 오늘 배차 카드의 배송 시간대 줄. 받으면 `delivery-today.tsx` 에서 `stops_` 대신 쓴다 |
| 뉴스 | `getNewsHomeSummary()` 가 3건보다 많이 줄 수 있게(예: `getNewsHomeSummary({ limit: 5 })`) | 알아둘 소식 카드(지금은 최대 3건이라 카드 높이에 고르게 나눠 보여 줌) |
- 다른 분야의 표와 `public.ts` 밖의 파일은 직접 읽지 않는다.
- 값이 더 필요하면 `public.ts`를 고치지 말고 그 분야 담당에게 알린다.
- 한 분야의 값을 못 불러와도 나머지는 보이게 한다(뉴스는 `failed`, 나머지는 오류를 잡아 그 카드만 "불러오지 못함").
- 값을 보여 주기 전에 `requireAllowedUser()`로 로그인과 허용 목록을 확인한다(`page.tsx`).
- 모든 함수는 서버에서만 부른다(secret 키로 DB 를 읽는다). `"use client"` 파일에서 부르지 않는다.
- 시각(ISO)은 서울 시간으로 바꿔 보여 준다(`_lib/format.ts`). `date`(YYYY-MM-DD)는 이미 서울 날짜라 그대로 쓴다.

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `page.tsx` | 로그인 확인 뒤 맨 위 흰 띠(관세환율 포함), 가운데 뉴스·규제·입찰, 맨 아래 배차(`Suspense` 로 따로)를 그린다 |
| `_components/hero.tsx` | 맨 위 흰 띠(`Hero`): 큰 시계 · 날짜, 안에 관세환율 |
| `_components/clock.tsx` | 시계(`Clock`), 브라우저에서 1초마다 |
| `_components/news.tsx` | 알아둘 소식 카드(`getNewsHomeSummary`) |
| `_components/regulation.tsx` | 규제 카드(`getRegulationSummary`·`getRegulationDeadlines`) |
| `_components/bid.tsx` | 나라장터 입찰 카드(`getBidNewNotices`, 품목별 원형 차트) |
| `_components/delivery-today.tsx` | 오늘 배차 카드(`getDeliveryToday`, 진행 원·숫자 4칸·배송 시간대 줄). 왼쪽 칸(진행 원 / 배송 시간대 이름·다음 배송·범례)은 같은 너비(`delivery-layout.ts` `LEFT_COL`)로 세로를 맞춘다. 범례는 점이 있을 때만 |
| `_components/fx-strip.tsx` | 관세환율 시세판(`FxStrip`, 불러오는 중 `FxStripLoading`). 맨 위 띠 안, 판 하나를 나라마다 선으로 나눔 |
| `_components/flags.tsx` | 관세환율 칸의 작은 국기 그림(미국·중국·인도·베트남) |
| `_components/preview-notice.tsx` | 예시 화면(`?preview=1`) 안내 띠 |
| `_lib/preview.ts` | 예시 화면의 가짜 값(입찰 공고·배차 곳, 가명). 배송 시간대 한 곳의 모양(`DeliveryStop`) |
| `_components/settings-gear.tsx` | 환경설정 톱니바퀴(`settings` 의 `SettingsButton`, 왼쪽 아래 고정) |
| `_adapters/customs-fx/` | 관세청 관세환율 연결: `types.ts`(인터페이스), `sample.ts`(샘플), `real.ts`(실제: 공공데이터포털 `apis.data.go.kr/1220000/retrieveTrifFxrtInfo/getRetrieveTrifFxrtInfo`, `serviceKey`·`aplyBgnDt`·`weekFxrtTpcd=2`, `use cache` 몇 시간), `index.ts`(키 있으면 실제) |
| `_components/chart.tsx` | 차트 색 순서(`SERIES`, `OTHER`) |
| `_components/motion.tsx` | 움직이는 조각(브라우저): 올라가는 숫자(`CountUp`), 차오르는 진행 원(`AnimatedRing`), 품목 원형 차트(`InteractiveDonut`) |
| `_components/delivery-timeline.tsx` | 배송 시간대 줄(브라우저): 지금 표시·차오르는 선·점 말풍선 |
| `_components/snow.tsx` | 눈 예보 표시(서버, 기상 `getWeatherHomeSummary`): 해당 지역이 있을 때만 띠 위 눈 10초 + 오른쪽 위 '눈 예보 · 지역 N% 외 N곳' 알림. 샘플·실패면 그리지 않음, 예시 화면은 늘 보임 |
| `_components/snow-fall.tsx` | 눈 내리는 효과(브라우저): 60송이, 10초 뒤 옅어지며 사라짐, 동작 줄이기면 안 보임 |
| `_components/delivery-layout.ts` | 배차 카드 왼쪽 칸 너비(서버·브라우저 조각이 함께 씀) |
| `_components/home-motion.css`, `motion-classes.ts` | 움직임 CSS(`home-` 이름)와 클래스 이름 |
| `_components/card.tsx` | 카드 틀(`Card`, `SHELL`, ↗ `OpenLink`), 불러오는 중(`CardSkeleton`), 숫자 칸(`Stat`·`Stats`), 실패·없음·D-N 표시, 아이콘 |
| `_lib/attempt.ts` | 다른 분야 함수 오류를 잡아 그 카드만 "불러오지 못함"으로(`attempt`) |
| `_lib/format.ts` | 서울 시간 표시(`monthDayTime`, `shortDate`, `todayFullLabel`, `daysLeft`, `relativeDay`), 숫자 쉼표 |

홈 전용 표는 만들지 않는다.

## 폴더 밖

- 메뉴 등록, 공용 코드 변경은 고치지 말고 PR에 적는다.
- 환경 변수: `HOME_UNIPASS_FXRT_KEY` = 공공데이터포털 **관세청_관세환율정보(GW)**(data.go.kr/data/15101230) 활용신청 일반 인증키(Decoding). 팀 `.env.local` 과 Vercel 에 추가가 필요하다(PR 에 적는다). 없으면 샘플 값. (UNI-PASS 직접 주소는 UNI-PASS 전용 키가 따로 필요해 쓰지 않는다)

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 받는 함수가 바뀌면 이 파일을 고친다.
