// 접수 이력의 현재 검색 결과를 CSV 로 내려보낸다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { readFilters, receiptsCsv, searchPayload } from "../../_lib/history";
import { searchReceipts } from "../../_lib/history-db";

export async function GET(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const filters = readFilters(Object.fromEntries(request.nextUrl.searchParams));
  try {
    const { rows } = await searchReceipts({ ...searchPayload(filters), limit: 20000 });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    return new NextResponse(receiptsCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="quote-history-${today}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "내려받지 못했습니다." }, { status: 500 });
  }
}
