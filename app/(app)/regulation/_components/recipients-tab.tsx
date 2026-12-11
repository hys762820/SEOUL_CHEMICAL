import { isRealSendOn } from "../_adapters/email";
import type { Recipient } from "../_lib/recipients";
import { AddRecipientForm } from "./add-recipient-form";
import { RecipientDeleteButton, RecipientSwitch } from "./recipient-actions";
import { DateBoxes, DetailSection, DetailTags, DetailTitle, MasterDetail, MasterHead, type MasterRow } from "./master-detail";
import { Pager } from "./pager";
import { formatDate } from "@/lib/shared/date-format";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 알림 받는 사람 탭(2026-12-05 왼쪽 표 + 오른쪽 상세, master-detail.tsx). 추가 칸(add-recipient-form.tsx)은 표 위 그대로.
// 왼쪽 표: 받는 사람(이름·메모 굵게, 없으면 메일 주소) + 작은 줄 메일 주소 | 받기 켜짐/꺼짐. 한 쪽 10줄.
// 오른쪽: 고른 사람(?sel=번호, 없으면 첫 줄)의 받기 켜기/끄기, 이름·메모, 메일 주소, 추가한 날짜, 삭제(지금 있는 동작 그대로).
// 111단계: 켜기/끄기·삭제는 recipient-actions.tsx(실패하면 오류 화면 대신 그 자리에 한국어 한 문장).

export function RecipientsTab({ recipients, view }: { recipients: Recipient[]; view: ViewState }) {
  const total = recipients.length;
  const pageCount = Math.max(1, Math.ceil(total / view.size));
  const page = Math.min(view.page, pageCount);
  const pageRows = recipients.slice((page - 1) * view.size, page * view.size);
  const sel = pageRows.find((r) => String(r.id) === view.sel) ?? pageRows[0] ?? null;
  const rows: MasterRow[] = pageRows.map((r) => ({
    key: String(r.id),
    href: viewHref(view, { sel: String(r.id), page }),
    item: null,
    title: r.label || r.email,
    sub: r.label ? r.email : undefined,
    date: r.enabled ? "받기 켜짐" : "받기 꺼짐",
  }));

  return (
    <div>
      {/* 72단계(2026-12-09): 실제 발송이 켜졌는지(isRealSendOn)에 따라 안내 글을 나눈다. 설정 이름 같은 개발자용 글자는 쓰지 않는다 */}
      <p className="mb-3 rounded-md bg-brand-sky-pale px-3 py-2 text-body text-brand-navy">
        {isRealSendOn()
          ? "변경 내역이 있는 날 아침 국내 확인(07:30)이 끝나면 아래 주소로 알림 메일을 보냅니다."
          : "지금은 시험 단계라 알림 메일이 실제로 나가지 않습니다."}
      </p>
      <AddRecipientForm />
      <MasterDetail
        size={view.size}
        page={page}
        noItem
        label="알림 받는 사람 목록"
        head={<MasterHead noItem title="받는 사람" date="받기" />}
        rows={rows}
        selectedKey={sel ? String(sel.id) : null}
        mobileOpenKey={view.sel}
        detail={sel ? <RecipientDetail r={sel} /> : null}
        empty="등록된 받는 사람이 없습니다."
        footer={total > 0 ? <Pager view={view} page={page} pageCount={pageCount} total={total} className="" /> : null}
      />
    </div>
  );
}

function RecipientDetail({ r }: { r: Recipient }) {
  return (
    <article className="text-body text-ink">
      <DetailTags kind="받는 사람" badges={<span className="text-body font-semibold text-brand-navy">{r.enabled ? "받기 켜짐" : "받기 꺼짐"}</span>} />
      <DetailTitle title={r.label || r.email} />
      <DateBoxes boxes={[{ label: "추가한 날짜", value: formatDate(r.createdAt) }]} />
      <DetailSection title="받기">
        <RecipientSwitch id={r.id} enabled={r.enabled} />
      </DetailSection>
      <DetailSection title="이름·메모">
        <p>{r.label || "-"}</p>
      </DetailSection>
      <DetailSection title="메일 주소">
        <p className="break-all">{r.email}</p>
      </DetailSection>
      <RecipientDeleteButton id={r.id} />
    </article>
  );
}
