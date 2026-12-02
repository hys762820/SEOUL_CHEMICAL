-- 규제: 해외 문서 제목의 한국어 번역 칸 추가
-- 번역은 문서마다 한 번만 하고(Claude API, 키 ANTHROPIC_API_KEY), 결과를 이 칸에 저장한다. 화면은 저장한 값만 읽는다.
-- 키가 없거나 번역에 실패하면 비워 두고(null) 다음 실행에서 다시 시도한다. 원문 제목(title)은 그대로 둔다.

alter table public.regulation_overseas_docs
  add column if not exists title_ko text,
  add column if not exists title_ko_model text,
  add column if not exists title_ko_at timestamptz;

comment on column public.regulation_overseas_docs.title_ko is '한국어 번역 제목(AI 자동 번역, 없으면 null)';
comment on column public.regulation_overseas_docs.title_ko_model is '번역에 쓴 모델';
comment on column public.regulation_overseas_docs.title_ko_at is '번역한 시각';
