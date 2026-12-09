-- 배차(quote/delivery) 도착 위치 확인을 기사님마다 켜고 끈다 (운영 관리 → 기사 관리 카드).
-- 위치를 읽는 조건: arrive_check = true 이고 location_consent_on(위치 수집 동의한 날)이 있을 때만.
-- 켜져 있는데 동의가 없으면 기사 화면을 열 때 동의 확인 화면을 띄우고, [동의합니다]를 누르면 그날 날짜를 넣는다.
-- 회사 전체 켜기/끄기(quote_delivery_settings 의 arrive_check_on)는 더 쓰지 않는다. 기준 거리(arrive_check_km)는 그대로.

alter table public.quote_delivery_drivers
  add column if not exists arrive_check boolean not null default false;
comment on column public.quote_delivery_drivers.arrive_check is '도착 위치 확인 켜짐 (동의한 날이 있어야 위치를 읽음)';

delete from public.quote_delivery_settings where key = 'arrive_check_on';
