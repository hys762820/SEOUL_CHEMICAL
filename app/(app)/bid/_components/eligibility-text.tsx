import { Suspense } from "react";
import { getEligibility } from "../_lib/eligibility";
import type { NoticeRow } from "../_lib/queries";
import { PdfPagePreview } from "./pdf-page-preview";

/**
 * 공고서의 '입찰참가자격' 원문. AI 요약이 아니라 PDF의 글자를 그대로 보여 준다.
 * 처음 열 때 나라장터에서 PDF를 받아 찾으므로 잠깐 걸린다. 그동안 나머지 화면은 먼저 보인다.
 */
export function EligibilityText({ notice }: { notice: Pick<NoticeRow, "id" | "files" | "source"> }) {
  return (
    <Suspense fallback={<p className="text-[13px] text-faint">공고서에서 참가자격을 찾는 중…</p>}>
      <Body notice={notice} />
    </Suspense>
  );
}

/** 그림으로 보여 주는 쪽 수의 한도 */
const MAX_PAGES = 3;
const pdfLink =(noticeId: number, fileIndex: number, page?: number) => `/bid/file?id=${noticeId}&n=${fileIndex}${page ? `#page=${page}` : ""}`;
const linkClass = "font-bold text-brand-navy hover:underline";

async function Body({ notice }: { notice: Pick<NoticeRow, "id" | "files" | "source"> }) {
  const result = await getEligibility(notice);

  if (result.status === "found") {
    const pages = Array.from({ length: Math.min(result.endPage, result.page + MAX_PAGES - 1) - result.page + 1 }, (_, i) => result.page + i);
    return (
      <div>
        <div className="mb-2">
          <PdfPagePreview src={pdfLink(notice.id, result.fileIndex)} pages={pages} fileName={result.fileName} />
        </div>
        <div className="max-h-[420px] overflow-y-auto rounded-lg border border-line bg-canvas px-3 py-2.5">
          <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink">{result.text}</p>
        </div>
        <p className="mt-1.5 text-[12px] text-faint">
          {result.fileName} {result.page}쪽의 글자를 그대로 옮겼습니다(AI 요약 아님). 표는 줄이 흐트러질 수 있습니다.{" "}
          <a href={pdfLink(notice.id, result.fileIndex, result.page)} target="_blank" rel="noreferrer" className={linkClass}>
            PDF {result.page}쪽 보기 ↗
          </a>
        </p>
      </div>
    );
  }

  const message =
    result.status === "not_found"
      ? "공고서에서 참가자격 항목을 찾지 못했습니다."
      : result.status === "scanned"
        ? "글자를 뽑을 수 없는 PDF(스캔본)입니다."
        : result.status === "no_notice"
          ? "PDF 공고서가 없습니다. 공고문이 hwp로만 올라온 공고일 수 있습니다."
          : result.message;
  return (
    <p className="text-[13px] text-muted">
      {message} 첨부파일을 직접 확인해 주세요.
      {result.status === "not_found" && (
        <>
          {" "}
          <a href={pdfLink(notice.id, result.fileIndex)} target="_blank" rel="noreferrer" className={linkClass}>
            {result.fileName} 보기 ↗
          </a>
        </>
      )}
    </p>
  );
}
