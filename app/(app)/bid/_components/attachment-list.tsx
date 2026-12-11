import type { NoticeRow } from "../_lib/queries";

/**
 * 공고 첨부파일 목록. 이름을 누르면 나라장터에서 내려받는다.
 * PDF 공고서는 위 '입찰참가자격 원문'의 'PDF 원문 전체 미리보기'로 본다. 목록의 '미리보기' 단추는 뺐다(2026-12-11 결정).
 */
export function AttachmentList({ notice }: { notice: Pick<NoticeRow, "id" | "files"> }) {
  if (notice.files.length === 0) return <p className="text-body text-faint">첨부파일이 없습니다.</p>;
  return (
    <ul className="space-y-1 text-body">
      {notice.files.map((file, index) => (
        <li key={index} className="flex items-start gap-2">
          <span className="min-w-0 flex-1 break-words">
            {file.url ? (
              <a href={file.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-navy hover:underline">
                {file.name}
              </a>
            ) : (
              file.name
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
