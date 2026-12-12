-- 배차(quote/delivery) 품목별 출고 창고: '지난번 창고'로 자동으로 채운 줄인지 표시한다.
-- 같은 품목 · 규격을 지난번에 보낸 창고로 미리 채우고(auto = true), 화면에 '지난번 창고'로 보여 담당자가 확인하게 한다.
-- 담당자가 직접 고르면 auto = false. 앱은 서버에서 secret 키로만 이 표를 읽고 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select quote_no, line_key, depot_id, auto, updated_at from public.quote_delivery_line_depots order by updated_at desc limit 20;

alter table public.quote_delivery_line_depots add column if not exists auto boolean not null default false;
comment on column public.quote_delivery_line_depots.auto is '지난번 창고로 자동으로 채운 줄 (담당자가 직접 고르면 false)';
