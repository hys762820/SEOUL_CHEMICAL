/**
 * 입찰 화면 전체에 한글 낱말 단위 줄바꿈을 건다.
 * 기본값은 한글을 글자마다 끊어 '단가'가 '단 / 가'처럼 잘려 보인다. keep-all 은 띄어쓰기에서만 끊는다.
 * 칸보다 긴 낱말(긴 기관명, 공고번호)은 넘치지 않게 break-words 로 그 낱말 안에서만 끊는다.
 * contents 라서 상자를 하나 더 만들지 않고 줄바꿈 설정만 물려준다.
 */
export default function BidLayout({ children }: { children: React.ReactNode }) {
  return <div className="contents break-keep break-words">{children}</div>;
}
