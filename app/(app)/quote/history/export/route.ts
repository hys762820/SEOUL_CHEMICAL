// 이력관리의 현재 검색 결과를 회사 접수내역 양식의 엑셀(.xlsx)로 내려보낸다. 구글 스프레드시트에서도 열린다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { filterReceipts, readFilters, receiptsSheet } from "../../_lib/history";
import { loadAllReceipts } from "../../_lib/history-db";
import { XLSX_TYPE, buildXlsx } from "../../_lib/xlsx";

export async function GET(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const filters = readFilters(request.nextUrl.searchParams);
  // ids 가 있으면 고른 접수만 내보낸다(검색 조건은 보지 않는다).
  const ids = new Set(
    (request.nextUrl.searchParams.get("ids") ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0)
      .slice(0, 1000),
  );
  try {
    const all = await loadAllReceipts();
    const rows = ids.size ? all.filter((r) => ids.has(r.id)) : filterReceipts(all, filters);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    return new NextResponse(buildXlsx(receiptsSheet(rows)), {
      headers: {
        "content-type": XLSX_TYPE,
        "content-disposition": `attachment; filename="receipts-${today}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "내려받지 못했습니다." }, { status: 500 });
  }
}
