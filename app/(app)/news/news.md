# 뉴스

담당 브랜치: `gaeun`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/news` | 뉴스 | `page.tsx` |
| `/news/settings` | 품목·키워드 | `settings/page.tsx` |

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 이 분야만 쓰는 화면 조각 |
| `_lib/` | 로직 |
| `_adapters/<서비스>/` | 외부 서비스 연결(인터페이스, 샘플 구현, 실제 구현) |

필요한 폴더는 처음 파일을 만들 때 함께 만든다.

### 지금 있는 파일

| 파일 | 하는 일 |
| --- | --- |
| `page.tsx` | 뉴스 화면. 로그인 확인 뒤 DB에 저장된 기사를 읽어 게시판에 넘긴다 |
| `_components/news-board.tsx` | 게시판: 탭(품목 뉴스 / 국내 무역 이슈 / KOTRA 소식), 제목 검색, 품목·분류·나라 버튼, "지금 수집" 버튼 |
| `_lib/actions.ts` | "지금 수집" 버튼의 서버 동작. 로그인 확인, 최근 10분 안에 수집했으면 막음 |
| `_lib/keywords.ts` | 회사 품목 28종(사용 여부 enabled, 국내·해외 검색어), 제외어, 국내 무역 이슈 4분류, KOTRA 나라. 지금 꺼 둔 품목: 포도당, 고체연료 |
| `_lib/importance.ts` | 제목 단어로 긴급·주의·일반 판단 |
| `_lib/collect.ts` | 세 출처에서 기사를 받아 모양을 맞추고 거르고 같은 제목을 합친다 (받아 오기만). 국내는 무역 이슈 + 품목별 |
| `_lib/store.ts` | `news_articles` 표 읽기·쓰기, 21일 지난 네이버 기사 지우기 |
| `_lib/run-collection.ts` | 수집 한 번: 받아 오기 → 저장 → 해외 제목 번역 → `collection_runs` 기록 (출처마다 한 줄) |
| `_lib/cron.ts` | 예약 실행 요청 처리: `CRON_SECRET` 확인(틀리면 401) 뒤 수집 실행 |
| `_lib/screen-data.ts` | 화면용 기사 준비: DB에 저장된 기사. 실제 키로 수집한 적이 없는 출처만 샘플 |
| `_lib/text.ts` | 태그·HTML 기호 지우기, 서울 시간 날짜 표시 |
| `_adapters/naver-news/` | NAVER API HUB 뉴스 검색 |
| `_adapters/newsdata/` | NewsData.io 최신 뉴스 (영어, 무료는 최근 48시간). 제목·본문 검색 뒤 관련 기사만 남김 |
| `_adapters/kotra/` | KOTRA 단신속보뉴스 (공공데이터포털). 최신순으로 받아 최근 30일·중국·인도·베트남·미국만 남김 |
| `_adapters/kotra-market/` | KOTRA 해외시장뉴스 (공공데이터포털 15034831). 나라·기간으로 검색 |
| `_adapters/data-go-kr/fetch.ts` | 공공데이터포털 요청. 일시 오류면 최대 3번 다시 시도 |
| `_adapters/translator/` | 해외 기사 제목 한국어 번역 (Claude API, `@anthropic-ai/sdk`) |

각 `_adapters/<서비스>/` 안: `types.ts`(인터페이스), `sample.ts`(가짜 기사 5건), `real.ts`(실제 요청), `index.ts`(키가 있으면 실제, 없으면 샘플).

## 외부 서비스

| 서비스 | 환경 변수 | 화면 표시 의무 |
| --- | --- | --- |
| NAVER API HUB 뉴스 검색 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 다른 출처와 섞지 않음, 네이버 순서 그대로, 번역·요약 금지, "출처: NAVER" |
| NewsData.io | `NEWSDATA_API_KEY` | "Powered by NewsData.io API" (https://newsdata.io 링크) |
| KOTRA 해외시장뉴스 · 단신속보뉴스 | `DATA_GO_KR_KEY` (두 서비스 모두 활용신청 필요) | "출처: KOTRA 해외시장뉴스 · KOTRA 단신속보뉴스" |
| Claude API (제목 번역) | `ANTHROPIC_API_KEY` | 해외 기사만 번역. 네이버 기사는 절대 넣지 않음 |

- 화면은 외부 API를 부르지 않고 DB(`news_articles`)에 저장된 기사만 읽는다. 실제 키로 수집한 적이 없는 출처는 샘플을 보여 주고 "샘플 데이터"를 표시한다.
- 해외 기사는 수집 때 제목을 한국어로 번역해 `translated_title` 에 저장한다. 화면은 번역 제목을 크게, 영어 원문을 아래에 작게 보인다. 번역이 실패한 제목은 다음 수집 때 다시 번역한다.
- 예약 실행 때 키가 없는 출처는 샘플로 동작하며, 가짜 기사는 저장하지 않는다.
- 네이버 기사는 저장 후 21일이 지나면 예약 실행이 지운다. 번역·요약 등 AI 처리를 하지 않는다 (표에도 막아 둠).

## 기사 고르는 규칙 (keywords.ts 에서 고친다)

- 국내 품목 뉴스: 제목에 품목 이름이 있으면 남긴다. 요약에만 있으면 제목에 가격·수급·관세·가동 중단 같은 업계 말이 있어야 남긴다. 품목마다 제외어(생활·의약·화장품 기사)가 있다.
- 해외 뉴스: 제목에 품목 영어 이름이 있으면 남긴다. 요약에만 있으면 제목에 price·export·subsidy 같은 업계 말이 있어야 남긴다. 청소·요리·미용 같은 생활 기사는 뺀다. 영어 낱말은 통째로만 비교한다 ("stain" 이 "sustainability" 에 걸리지 않게).
- 같은 보도자료를 여러 언론사가 실은 경우처럼 제목이 거의 같은 기사(두 글자씩 잘라 60% 이상 겹침)는 하나만 남긴다.
- 화학물질 규제 분류는 제목에 법·규제·개정·기준 같은 제도 말이 있어야 남긴다.
- 뉴스가 아닌 것(학술지 논문 "Vol. 18, Pages …", 주식 매매 자동 기사 "(NYSE:…)"·"$OXY"·"Buys … Shares", 쇼핑 할인 글)은 수집하지 않고, 이미 저장된 것도 화면에 보이지 않는다. (`NON_NEWS_SOURCES`, `NON_NEWS_TITLE_PATTERNS`)
- 품목 뉴스 탭의 품목 버튼은 기사가 있는 품목만 보인다. 기사가 들어오면 버튼이 생긴다.
- KOTRA 나라는 `KOTRA_COUNTRIES` (지금: 중국·인도·베트남·미국).

## 표

| 표 | 파일 | 내용 |
| --- | --- | --- |
| `news_articles` | `supabase/migrations/20261130063543_news_tables.sql` | 수집한 기사 |
| (변경) | `supabase/migrations/20261130070653_news_articles_link_category.sql` | 같은 기사 기준을 `link` → `link` + `category` 로 변경. 한 기사가 품목 뉴스와 무역 이슈에 함께 저장될 수 있다 |

수집 기록은 공용 표 `collection_runs` 에 `news-naver`, `news-newsdata`, `news-kotra` 로 남는다.

## 예약 실행 (병합 담당자에게 요청)

`app/api/cron/` 은 공용 위치라 이 분야에서 만들지 않는다. 병합 담당자가 아래 두 가지를 넣는다.

`app/api/cron/collect-news/route.ts`:

```ts
import { handleCollectNewsCron } from "@/app/(app)/news/_lib/cron";

// 세 출처를 차례로 부르므로 넉넉히 둔다 (초)
export const maxDuration = 300;

export function GET(request: Request) {
  return handleCollectNewsCron(request);
}
```

`vercel.json` 의 `schedules` 에 추가 (매일 아침 7시, 서울 시간):

```json
"collect-news": {
  "schedule": "0 7 * * *", "timezone": "Asia/Seoul",
  "path": "/api/cron/collect-news", "requestMethod": "GET"
}
```

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/news.sql`에 추가한다. 표 이름은 `news_`로 시작한다.
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
