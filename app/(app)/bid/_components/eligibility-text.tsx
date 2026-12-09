import { Suspense } from "react";
import { getEligibility } from "../_lib/eligibility";
import type { NoticeRow } from "../_lib/queries";
import { PdfPagePreview } from "./pdf-page-preview";

/**
 * '입찰참가자격 원문' 칸. AI 요약이 아니라 공고서 PDF에서 그 항목이 있는 쪽을 그림으로 보여 준다.
 * 제목 옆 단추는 PDF를 그 쪽부터 연다. 쪽은 PDF 글자에서 항목 제목을 찾아 정한다(_lib/eligibility.ts).
 * 처음 열 때 나라장터에서 PDF를 받아 찾으므로 잠깐 걸린다. 그동안 나머지 화면은 먼저 보인다.
 */
type Notice = Pick<NoticeRow, "id" | "files" | "source">;
type Level = "h2" | "h3";

const TITLE = "입찰참가자격 원문";
const headingClass: Record<Level, string> = {
  h2: "text-[15px] font-extrabold text-ink",
  h3: "text-[12.5px] font-extrabold text-brand-navy",
};
/** 그림으로 보여 주는 쪽 수의 한도 */
const MAX_PAGES = 3;
const pdfLink = (noticeId: number, fileIndex: number, page?: number) => `/bid/file?id=${noticeId}&n=${fileIndex}${page ? `#page=${page}` : ""}`;

export function EligibilityText({ notice, heading }: { notice: Notice; heading: Level }) {
  return (
    <Suspense
      fallback={
        <>
          <Header heading={heading} />
          <p className="text-[13px] text-faint">공고서에서 참가자격을 찾는 중…</p>
        </>
      }
    >
      <Body notice={notice} heading={heading} />
    </Suspense>
  );
}

function Header({ heading: Tag, href }: { heading: Level; href?: string }) {
  return (
    <div className={`flex items-center gap-2 ${Tag === "h2" ? "mb-2" : "mb-1.5"}`}>
      <Tag className={headingClass[Tag]}>{TITLE}</Tag>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="ml-auto flex-none rounded border border-brand-navy/30 bg-white px-1.5 py-px text-[12px] font-bold whitespace-nowrap text-brand-navy hover:bg-brand-sky-pale"
        >
          PDF 원문 미리보기 ↗
        </a>
      )}
    </div>
  );
}

async function Body({ notice, heading }: { notice: Notice; heading: Level }) {
  const result = await getEligibility(notice);

  if (result.status === "found") {
    const last = Math.min(result.endPage, result.page + MAX_PAGES - 1);
    const pages = Array.from({ length: last - result.page + 1 }, (_, i) => result.page + i);
    return (
      <>
        <Header heading={heading} href={pdfLink(notice.id, result.fileIndex, result.page)} />
        <PdfPagePreview src={pdfLink(notice.id, result.fileIndex)} pages={pages} fileName={result.fileName} />
        <p className="mt-1.5 text-[12px] text-faint">
          {result.fileName}에서 참가자격이 있는 {result.page === last ? `${result.page}쪽` : `${result.page}~${last}쪽`}입니다. 그림을 누르면 크게 봅니다.
        </p>
      </>
    );
  }

  const message =
    result.status === "not_found"
      ? "공고서에서 참가자격 항목을 찾지 못했습니다."
      : result.status === "scanned"
        ? "글자를 뽑을 수 없는 PDF(스캔본)라 참가자격 쪽을 찾지 못했습니다."
        : result.status === "no_notice"
          ? "PDF 공고서가 없습니다. 공고문이 hwp로만 올라온 공고일 수 있습니다."
          : result.message;
  return (
    <>
      <Header heading={heading} href={result.status === "not_found" ? pdfLink(notice.id, result.fileIndex) : undefined} />
      <p className="text-[13px] text-muted">{message} 첨부파일을 직접 확인해 주세요.</p>
    </>
  );
}
