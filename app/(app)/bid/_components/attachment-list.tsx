import type { NoticeRow } from "../_lib/queries";

/**
 * 공고 첨부파일 목록. 이름을 누르면 나라장터에서 내려받는다.
 * PDF는 '미리보기'로 새 탭에서 바로 볼 수 있다(/bid/file). hwp·hwpx·zip 은 브라우저가 열지 못해 내려받기만 된다.
 */
export function AttachmentList({ notice }: { notice: Pick<NoticeRow, "id" | "files"> }) {
  if (notice.files.length === 0) return <p className="text-[13px] text-faint">첨부파일이 없습니다.</p>;
  return (
    <ul className="space-y-1 text-[13.5px]">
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
          {file.url && /\.pdf$/i.test(file.name) && (
            <a
              href={`/bid/file?id=${notice.id}&n=${index}`}
              target="_blank"
              rel="noreferrer"
              className="flex-none rounded border border-brand-navy/30 bg-white px-1.5 py-px text-[12px] font-bold whitespace-nowrap text-brand-navy hover:bg-brand-sky-pale"
            >
              미리보기
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
