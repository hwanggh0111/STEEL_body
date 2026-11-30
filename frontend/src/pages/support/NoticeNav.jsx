import { useNavigate } from 'react-router-dom';

// **공지 본문에서 눌러 그 화면으로 간다** (2026-11-30 · 맵시 · 주인 「모든 기능별로
// 찾아서 네비게이션으로 만들어서 공지로 띄우라는거지」)
//
// ── 왜 생겼나 ──
//
// 공지 본문은 여태 **글자뿐**이었다(굵게 표시와 백틱은 `gen-feed.mjs` 가 걷는다).
// 그래서 「기능이 어디 있나」를 공지로 적으면 **읽고 끝**이다 — 사람은 그 글을 외워
// 찾아가야 한다. 지도를 공지로 띄우라는 것은 **그 자리에서 갈 수 있어야** 뜻이 산다.
//
// ── 무엇만 되나 ──
//
// `[이름](/주소)` 꼴만 본다. 그리고 **앱 안의 주소만** — `/` 하나로 시작하고
// `//` 도 `/\` 도 아닌 것(바깥으로 보내는 길을 공지 글로 열 수 있으면 안 된다.
// `data/afterAuth.js` 의 `safeBackTo` 가 같은 까닭으로 같은 모양을 거른다).
// 그 밖의 글자는 **건드리지 않고 그대로** 남긴다 — 본문을 화면이 삼키면 안 된다
// (`components/Emphasis.jsx` 머리글의 그 선).
//
// 공지에 적은 주소가 앱과 어긋나지 않는지는 `npm run guide` 가 본다 —
// 그 자가 **공지 본문의 링크와 `data/appGuide.js` 의 목록을 맞춰 본다.**

/** 앱 안으로 보내도 되는 주소인가 */
export function 안쪽주소(to) {
  const s = String(to || '');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\');
}

/** 글 한 덩이를 그린다 — `[이름](/주소)` 는 누를 수 있는 줄이 된다 */
export default function NoticeNav({ text }) {
  const navigate = useNavigate();
  const 글 = String(text ?? '');
  // 토막을 가른다: 링크 꼴과 그 밖의 글자
  const 토막 = 글.split(/(\[[^\]\n]+\]\([^)\n]+\))/g);

  return (
    <>
      {토막.map((part, i) => {
        const m = part.match(/^\[([^\]\n]+)\]\(([^)\n]+)\)$/);
        if (!m) return <span key={i}>{part}</span>;
        const [, 이름, 주소] = m;
        // 바깥 주소는 **글자로 남긴다** — 조용히 지우면 본문이 뜻을 잃는다
        if (!안쪽주소(주소)) return <span key={i}>{이름}</span>;
        return (
          <button
            key={i}
            type="button"
            onClick={() => navigate(주소)}
            style={{
              background: 'none', border: 'none', padding: 0, font: 'inherit',
              color: 'var(--accent)', cursor: 'pointer', textAlign: 'left',
              // 글 안에 섞이는 자리라 **밑줄로도 말한다** — 금색만으로는 색이 안
              // 보이는 눈에서 그냥 글자다 (오늘 아홉 자리에서 고친 그 선)
              textDecoration: 'underline', textUnderlineOffset: 2,
            }}
          >{이름}</button>
        );
      })}
    </>
  );
}
