import { Suspense } from "react";
import { getEligibility } from "../_lib/eligibility";
import type { NoticeRow } from "../_lib/queries";
import { PdfPagePreview } from "./pdf-page-preview";

/**
 * '입찰참가자격 원문' 칸. AI 요약이 아니라 공고서 PDF에서 그 항목이 있는 쪽을 그림으로 보여 준다.
 * 제목 옆 'PDF 원문 전체 미리보기'는 같은 창에 PDF의 모든 쪽을 1쪽부터 띄운다(pdf-page-preview.tsx).
 * 쪽은 PDF 글자에서 항목 제목을 찾아 정한다(_lib/eligibility.ts).
 * 미리보기에 key 로 PDF 주소를 준다. 다른 공고로 넘어가면 받아 둔 PDF와 그림을 버리고 새로 그리게 하려는 것이다.
 * 처음 열 때 나라장터에서 PDF를 받아 찾으므로 잠깐 걸린다. 그동안 나머지 화면은 먼저 보인다.
 */
type Notice = Pick<NoticeRow, "id" | "files" | "source">;
type Level = "h2" | "h3";

const TITLE = "입찰참가자격 원문";
const headingClass: Record<Level, string> = {
  h2: "text-body font-bold text-ink",
  h3: "text-body font-bold text-brand-navy",
};
/** 그림으로 보여 주는 쪽 수의 한도 */
const MAX_PAGES = 3;
const pdfLink = (noticeId: number, fileIndex: number) => `/bid/file?id=${noticeId}&n=${fileIndex}`;

export function EligibilityText({ notice, heading }: { notice: Notice; heading: Level }) {
  return (
    <Suspense
      fallback={
        <>
          <Header heading={heading} />
          <p className="text-body text-faint">공고서에서 참가자격을 찾는 중…</p>
        </>
      }
    >
      <Body notice={notice} heading={heading} />
    </Suspense>
  );
}

function Title({ heading: Tag }: { heading: Level }) {
  return <Tag className={headingClass[Tag]}>{TITLE}</Tag>;
}

function Header({ heading }: { heading: Level }) {
  return (
    <div className={heading === "h2" ? "mb-2" : "mb-1.5"}>
      <Title heading={heading} />
    </div>
  );
}

async function Body({ notice, heading }: { notice: Notice; heading: Level }) {
  const result = await getEligibility(notice);

  if (result.status === "found") {
    const last = Math.min(result.endPage, result.page + MAX_PAGES - 1);
    const pages = Array.from({ length: last - result.page + 1 }, (_, i) => result.page + i);
    return (
      <PdfPagePreview key={pdfLink(notice.id, result.fileIndex)} src={pdfLink(notice.id, result.fileIndex)} pages={pages} fileName={result.fileName} header={<Title heading={heading} />} />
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
  if (result.status === "not_found")
    return (
      <>
        <PdfPagePreview key={pdfLink(notice.id, result.fileIndex)} src={pdfLink(notice.id, result.fileIndex)} pages={[]} fileName={result.fileName} header={<Title heading={heading} />} />
        <p className="text-body text-muted">{message} 전체 미리보기로 직접 확인해 주세요.</p>
      </>
    );
  return (
    <>
      <Header heading={heading} />
      <p className="text-body text-muted">{message} 첨부파일을 직접 확인해 주세요.</p>
    </>
  );
}
