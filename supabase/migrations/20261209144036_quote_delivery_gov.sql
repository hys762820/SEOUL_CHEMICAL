-- 배차(quote/delivery) 관공서 표시: 배차 화면 대기 목록 · 배차 목록에서 [🏛 관공서]를 누른 견적번호.
-- 관공서는 혼자 가는 운행이 되고, 큰 차(5톤 넘는 차, 예: 25톤) 기사님에게만 배정한다. 자동으로 고르지 않는다 (담당자가 직접 표시).
-- 줄이 있으면 관공서, 없으면 아님. 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select * from public.quote_delivery_gov order by updated_at desc limit 20;

create table if not exists public.quote_delivery_gov (
  quote_no   text        primary key,  -- 견적번호
  updated_at timestamptz not null default now(),
  updated_by text                      -- 바꾼 담당자 이메일
);
comment on table public.quote_delivery_gov is '배차: 관공서로 표시한 견적번호 (혼자 가는 운행, 큰 차만).';

alter table public.quote_delivery_gov enable row level security;
revoke all on table public.quote_delivery_gov from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_gov to service_role;
