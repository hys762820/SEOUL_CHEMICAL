import { connection } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { JUSO_MESSAGE_TYPE, JUSO_POPUP_PATH } from "../_adapters/juso/popup";

// 도로명주소 팝업 API 연결 창.
//
// 1. 배차 화면이 이 주소를 새 창으로 연다 (GET).
// 2. 이 창이 승인키와 돌아올 주소(returnUrl)를 담아 도로명주소 팝업으로 넘어간다.
// 3. 사용자가 주소를 고르면 도로명주소 사이트가 결과를 이 주소로 보낸다 (POST).
// 4. 이 창이 결과를 배차 화면(부모 창)에 넘기고 닫힌다.
//
// 3번은 다른 사이트에서 들어오는 요청이라 로그인 쿠키가 붙지 않는다. 그래서 proxy.ts 에서
// 이 경로를 로그인 없이 열리게 했다. 이 경로는 DB 를 읽거나 쓰지 않고, 받은 주소를 같은
// 사이트의 부모 창에만 넘긴다.
//
// proxy.ts 가 이 경로를 막지 않으므로, 승인키를 내보내는 1번(GET)은 여기서 로그인과 허용 목록을
// 직접 확인한다. 로그인 없이 열리는 것은 3번(POST)뿐이다.
//
// 승인키: .env.local 의 JUSO_POPUP_KEY. 키를 신청할 때 적은 URL 과 이 앱의 주소가 같아야 한다
// (개발: http://localhost:3000).

const JUSO_POPUP_URL = "https://business.juso.go.kr/addrlink/addrLinkUrl.do";

export async function GET(request: Request) {
  await connection();
  if (!(await getAllowedUser())) {
    return html(
      "주소 검색",
      `<p>로그인이 필요합니다. 이 창을 닫고 배차 화면에서 다시 로그인해 주세요.</p>
       <button onclick="window.close()">닫기</button>`,
      401,
    );
  }
  const key = process.env.JUSO_POPUP_KEY?.trim();
  if (!key) {
    return html(
      "주소 검색",
      `<p>도로명주소 팝업 API 승인키가 없습니다.</p>
       <p><code>.env.local</code>에 <code>JUSO_POPUP_KEY=승인키</code>를 넣고 개발 서버를 다시 켜 주세요.</p>
       <button onclick="window.close()">닫기</button>`,
    );
  }
  const returnUrl = new URL(JUSO_POPUP_PATH, request.url).toString();
  return html(
    "주소 검색",
    `<p>주소 검색 창으로 이동합니다…</p>
     <form id="f" method="post" action="${JUSO_POPUP_URL}">
       <input type="hidden" name="confmKey" value="${attr(key)}">
       <input type="hidden" name="returnUrl" value="${attr(returnUrl)}">
       <input type="hidden" name="resultType" value="4">
     </form>
     <script>document.getElementById("f").submit();</script>`,
  );
}

export async function POST(request: Request) {
  const form = await request.formData();
  const fields: Record<string, string> = {};
  form.forEach((value, name) => {
    if (typeof value === "string") fields[name] = value;
  });

  // 오류가 나면 도로명주소 사이트가 errorCode / errorMessage 를 보낸다.
  const origin = new URL(request.url).origin;
  const payload = JSON.stringify({ type: JUSO_MESSAGE_TYPE, fields })
    // </script> 로 스크립트가 끊기지 않게 < 를 바꾼다.
    .replace(/</g, "\\u003c");

  return html(
    "주소 선택 완료",
    `<p>주소를 배차 화면에 넣는 중입니다…</p>
     <script>
       (function () {
         var data = ${payload};
         if (window.opener && !window.opener.closed) {
           window.opener.postMessage(data, ${JSON.stringify(origin)});
           window.close();
         } else {
           document.body.innerHTML = "<p>배차 화면을 찾지 못했습니다. 이 창을 닫고 다시 시도해 주세요.</p>";
         }
       })();
     </script>`,
  );
}

function attr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function html(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title>
     <style>body{font-family:"Malgun Gothic",system-ui,sans-serif;padding:24px;color:#1b2140;font-size:14px}</style>
     </head><body>${body}</body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
