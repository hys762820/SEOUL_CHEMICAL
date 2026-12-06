// 공고에 첨부된 PDF를 브라우저에서 바로 볼 수 있게 넘겨준다(미리보기).
// 나라장터 주소는 누르면 바로 저장되므로, 서버가 대신 받아 '화면에 보여 주기'로 내려보낸다.
// 주소를 받지 않고 공고 번호와 첨부 순서만 받는다. 그래서 공고에 실제로 붙은 파일만 열 수 있다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { downloadAttachment, isPdfBytes } from "../_lib/attachment";
import { getNotice } from "../_lib/queries";

function fail(message: string, status: number) {
  return new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(request: NextRequest) {
  if (!(await getAllowedUser())) return fail("로그인이 필요합니다.", 401);

  const id = Number(request.nextUrl.searchParams.get("id"));
  const index = Number(request.nextUrl.searchParams.get("n"));
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(index) || index < 0) return fail("주소가 맞지 않습니다.", 400);

  const notice = await getNotice(id);
  const file = notice?.files[index];
  if (!file?.url) return fail("첨부파일을 찾지 못했습니다.", 404);
  if (!/\.pdf$/i.test(file.name)) return fail("PDF 파일만 미리 볼 수 있습니다.", 415);

  let bytes: Uint8Array;
  try {
    bytes = await downloadAttachment(file.url);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "첨부파일을 받지 못했습니다.", 502);
  }
  // 이름만 pdf 이고 내용이 다른 파일은 화면에 띄우지 않는다.
  if (!isPdfBytes(bytes)) return fail("PDF 파일이 아니어서 미리 볼 수 없습니다. 내려받아 확인해 주세요.", 415);

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "content-length": String(bytes.length),
      "x-content-type-options": "nosniff",
      // 같은 파일을 다시 열 때 나라장터에서 또 받지 않게 잠깐 브라우저에만 둔다.
      "cache-control": "private, max-age=300",
    },
  });
}
