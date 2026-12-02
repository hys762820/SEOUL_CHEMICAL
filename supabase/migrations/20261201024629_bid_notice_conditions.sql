-- 공고 목록 응답에 이미 들어 있던 조건(낙찰하한율 등)과, 따로 받는 참가 제한·기초금액을 저장한다.
alter table public.bid_notices
  add column if not exists award_floor_rate numeric,
  add column if not exists qualify_deadline timestamptz,
  add column if not exists delivery_days integer,
  add column if not exists delivery_condition text,
  add column if not exists joint_method text,
  -- 참가 가능 지역과 면허 제한. null 은 아직 받지 않음, 빈 배열은 제한 없음.
  add column if not exists regions jsonb,
  add column if not exists licenses jsonb,
  add column if not exists limits_checked_at timestamptz,
  -- 개찰 전에 공개되는 기초금액. 입찰 분류마다 한 줄. null 은 아직 공개 전.
  add column if not exists basis jsonb,
  add column if not exists basis_checked_at timestamptz,
  -- 자동 요약을 시도한 시각. 실패한 공고를 되풀이해 요약하지 않으려고 적는다.
  add column if not exists summary_tried_at timestamptz;

-- 참가자격 요약을 문장 대신 칸으로 저장한다.
alter table public.bid_notice_summaries
  add column if not exists fields jsonb,
  add column if not exists notes jsonb;
