import { Panel } from "@/app/(app)/page-frame";
import { deleteRecipientAction, setRecipientEnabledAction } from "../_lib/actions";
import type { Recipient } from "../_lib/recipients";
import { AddRecipientForm } from "./add-recipient-form";
import { seoulDay } from "./view";

// 알림 받는 사람 탭. 목록(주소, 이름·메모, 받기 켜기/끄기, 추가한 날짜, 삭제) + 추가 칸.

export function RecipientsTab({ recipients }: { recipients: Recipient[] }) {
  return (
    <Panel>
      <p className="mb-3 rounded-md bg-brand-sky-pale px-3 py-2 text-[12.5px] text-brand-navy">
        지금은 <b>모의 발송</b>입니다. 실제 메일 서비스가 정해지면 이 목록으로 보냅니다.
      </p>

      <AddRecipientForm />

      {recipients.length === 0 ? (
        <p className="py-8 text-center text-muted">등록된 받는 사람이 없습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-faint">
                <th className="py-1.5 pr-3 font-semibold">메일 주소</th>
                <th className="py-1.5 pr-3 font-semibold">이름·메모</th>
                <th className="py-1.5 pr-3 font-semibold">받기</th>
                <th className="py-1.5 pr-3 font-semibold">추가한 날짜</th>
                <th className="py-1.5 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {recipients.map((r) => (
                <tr key={r.id} className={`border-b border-line-soft ${r.enabled ? "" : "text-faint"}`}>
                  <td className="py-2 pr-3 font-semibold">{r.email}</td>
                  <td className="py-2 pr-3">{r.label || <span className="text-faint">-</span>}</td>
                  <td className="py-2 pr-3">
                    <form action={setRecipientEnabledAction.bind(null, r.id, !r.enabled)}>
                      <button
                        type="submit"
                        role="switch"
                        aria-checked={r.enabled}
                        className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink"
                      >
                        <span className={`inline-block h-4 w-7 rounded-full p-0.5 ${r.enabled ? "bg-brand-sky" : "bg-line"}`}>
                          <span className={`block h-3 w-3 rounded-full bg-white ${r.enabled ? "translate-x-3" : ""}`} />
                        </span>
                        {r.enabled ? "켜짐" : "꺼짐"}
                      </button>
                    </form>
                  </td>
                  <td className="py-2 pr-3 text-muted tabular-nums">{seoulDay(r.createdAt)}</td>
                  <td className="py-2 text-right">
                    <form action={deleteRecipientAction.bind(null, r.id)}>
                      <button
                        type="submit"
                        className="rounded-md border border-line px-2 py-1 text-[12.5px] text-muted hover:border-brand-navy hover:text-brand-navy"
                      >
                        삭제
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
