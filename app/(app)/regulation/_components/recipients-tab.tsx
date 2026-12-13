import { isRealSendOn } from "../_adapters/email";
import type { Recipient } from "../_lib/recipients";
import { AddRecipientForm } from "./add-recipient-form";
import { RecipientList } from "./recipient-list";

// 알림 받는 사람 탭(2026-12-13, 환경설정 품목 목록과 같은 모양). 안내 띠 → 추가 칸(오른쪽 끝 인원수) → 두 칸 펼침 목록(recipient-list.tsx).
// 사람이 많지 않아 쪽 넘김 없이 모두 보인다.

export function RecipientsTab({ recipients }: { recipients: Recipient[] }) {
  return (
    <div>
      {/* 72단계(2026-12-09): 실제 발송이 켜졌는지(isRealSendOn)에 따라 안내 글을 나눈다. 설정 이름 같은 개발자용 글자는 쓰지 않는다 */}
      <p className="mb-3 rounded-md bg-brand-sky-pale px-3 py-2 text-body text-brand-navy">
        {isRealSendOn()
          ? "변경 내역이 있는 날 아침 국내 확인(07:30)이 끝나면 아래 주소로 알림 메일을 보냅니다."
          : "지금은 시험 단계라 알림 메일이 실제로 나가지 않습니다."}
      </p>
      <AddRecipientForm on={recipients.filter((r) => r.enabled).length} total={recipients.length} />
      <RecipientList recipients={recipients} />
    </div>
  );
}
