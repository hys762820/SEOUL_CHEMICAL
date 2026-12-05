// 홈 움직임 클래스 이름(home-motion.css). 이 파일을 불러오면 CSS 도 함께 들어온다.
import "./home-motion.css";

export const styles = {
  /** 아래에서 떠오르며 나타남(animationDelay 로 차례를 준다) */
  reveal: "home-reveal",
  /** 마우스를 올리면 살짝 떠오름 */
  lift: "home-lift",
  /** 하늘색 물결(다음 배송·지금) */
  pulseSky: "home-pulseSky",
  /** 빨간 물결(7일 이내 기한) */
  pulseRed: "home-pulseRed",
  /** 말풍선 나타남 */
  pop: "home-pop",
} as const;
