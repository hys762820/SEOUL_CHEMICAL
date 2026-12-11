-- 규제 110단계(2026-12-11): 품목 기록표에 "화학 전반 맞추기" 줄을 남길 수 있게 한다.
-- 품목을 더할 때 화학 전반 줄을 새 품목으로 다시 맞추면(58단계) 어떤 줄을 고쳤는지와 그 줄의 원래 matched_terms 를 한 줄로 적어 두고,
-- 그 품목을 빼면 이 기록을 읽어 item_nos 에서 품목 번호를 빼고 원래 matched_terms 로 되돌린다.
-- 다시 실행해도 된다(같은 이름의 제약을 지우고 다시 만든다).

alter table public.regulation_item_setting_log
  drop constraint if exists regulation_item_setting_log_action_check;

alter table public.regulation_item_setting_log
  add constraint regulation_item_setting_log_action_check
  check (action in ('코드 변경', '코드 켜기', '코드 끄기', '알림 끄기', '알림 켜기', '원래대로', '품목 추가', '품목 빼기', '화학 전반 맞추기'));
