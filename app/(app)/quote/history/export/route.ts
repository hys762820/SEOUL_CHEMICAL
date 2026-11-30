// 접수 이력의 현재 검색 결과를 엑셀(.xlsx)로 내려보낸다. 구글 스프레드시트에서도 열린다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { readFilters, receiptsSheet, searchPayload } from "../../_lib/history";
import { searchReceipts } from "../../_lib/history-db";
import { XLSX_TYPE, buildXlsx } from "../../_lib/xlsx";

export async function GET(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const filters = readFilters(Object.fromEntries(request.nextUrl.searchParams));
  try {
    const { rows } = await searchReceipts({ ...searchPayload(filters), limit: 20000 });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    return new NextResponse(buildXlsx(receiptsSheet(rows)), {
      headers: {
        "content-type": XLSX_TYPE,
        "content-disposition": `attachment; filename="quote-history-${today}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "내려받지 못했습니다." }, { status: 500 });
  }
}
