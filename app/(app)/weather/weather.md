# 기상

담당 브랜치: `yoonsu`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/weather` | 강설 예보 | `page.tsx` |
| `/weather/alerts` | 내부 알림 (최근 7일 알림 · 확인한 사람 · 확인 시각) | `alerts/page.tsx` |
| `/weather/history` | 발송 이력 | `history/page.tsx` |
| `/weather/settings` | 알림 설정 | `settings/page.tsx` |

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 이 분야만 쓰는 화면 조각 |
| `_lib/` | 로직 |
| `_adapters/<서비스>/` | 외부 서비스 연결(인터페이스, 샘플 구현, 실제 구현) |

필요한 폴더는 처음 파일을 만들 때 함께 만든다.

## 다른 분야에 내놓는 값

홈과 다른 분야는 `_lib/public.ts`의 함수만 불러 쓴다. 이름이나 돌려주는 값을 바꿀 때는 쓰는 쪽 담당에게 먼저 알린다.

| 함수 | 돌려주는 값 |
| --- | --- |
| `getWeatherHomeSummary()` | 강설 예보 현황: 눈 강수확률 70% 이상이거나 대설특보가 발령된 시·도 목록(이름·눈 강수확률·대설특보 종류), 기상청 발표 시각, 샘플 예보 여부, 이동 주소, 읽기 실패 여부. '샘플로 보기'와 상관없이 실제 기상청 예보를 쓴다 |

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/weather.sql`에 추가한다. 표 이름은 `weather_`로 시작한다.
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.
- 내부 알림 종 버튼(`_components/global-bell.tsx`)은 공용 화면 틀 `app/(app)/app-shell.tsx`에 한 줄로 들어가 기상알림 밖의 모든 탭에서도 보인다 (2026-12-05, PM 승인). 기상알림 안에서는 `alert-popup.tsx`의 종이 보인다.

## 메일 발송 (2026-12-06, 병합 담당 승인)

- 공용 발송 어댑터 `lib/adapters/sender/`에 메일 실제 발송을 붙였다 (`mail.ts`, `real.ts`의 mail). 팩스·문자·알림톡은 아직 실제 발송이 없다.
- 유료 서비스 없이 메일 계정의 SMTP로 보낸다. 패키지 `nodemailer`.
- 환경 변수: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`(Gmail은 앱 비밀번호), `MAIL_FROM`. 개발 중에는 개인 Gmail, 회사로 넘길 때는 이 값만 회사 메일로 바꾼다.
- 거래처 발송은 지금처럼 `REAL_SEND_ENABLED=true`일 때만 실제로 나간다. 샘플 예보로 승인한 건은 언제나 모의 발송.
- 알림 설정 > 메일 연동의 '테스트 메일 보내기'는 테스트 받는 주소 한 곳에만 실제로 한 통 보낸다 (SMTP 설정 필요).

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
