import { useNavigate, useLocation } from 'react-router-dom';
import { 탭넷, 서랍, 기어, 첫걸음, 안내봤다적기 } from '../data/appGuide';

// **어디에 뭐가 있나** — 새 계정이 처음 들어오면 한 번 뜨는 한 장.
// (2026-11-30 · 맵시 · 시안 `/dev/sian/1130-rest/` B안 · 주인이 골랐다)
//
// 알맹이는 `data/appGuide.js` 에 있다 — **까닭은 그 파일 머리글에** 적었다
// (안내가 앱과 어긋나는 것을 `npm run guide` 가 본다).
//
// ── 두 가지 일을 **한 화면으로** 한다 ──
//
//   · 가입하고 처음 들어온 사람 — 아래 「시작하기」가 「봤다」를 적고 오늘로 보낸다
//   · 나중에 다시 보러 온 사람(고객센터 · 설정함) — 그때는 **「시작하기」 대신
//     돌아가기**다. 들어온 길로 가른다(`state.다시보기`)
//
// 이 집 선 하나를 지킨다 — **없는 것을 크게 안 띄운다.** 그래서 그림도 애니메이션도
// 없고, 줄마다 한 문장이다. 읽는 데 20초를 넘기지 않게 썼다.
export default function GuidePage() {
  const navigate = useNavigate();
  const location = useLocation();
  // 고객센터 · 설정함에서 열면 「다시 보기」다. 그때는 「봤다」를 건드리지 않는다 —
  // 처음 들어온 사람의 「한 번」을 남이 대신 써버리면 안 된다
  const 다시보기 = location.state?.다시보기 === true;

  const 가기 = (주소) => {
    // 안내에서 어디로든 **한 번 나가면** 본 것으로 친다. 「시작하기」를 안 누르고
    // 「운동」 줄을 눌러 나간 사람에게 다음 로그인에 또 띄우면 안내가 아니라 방해다
    if (!다시보기) 안내봤다적기();
    navigate(주소);
  };

  return (
    <div>
      <div className="section-title">
        <div className="accent-bar" />
        어디에 뭐가 있나
      </div>

      <p style={{
        fontSize: 13, lineHeight: 1.85, color: 'var(--text-secondary)',
        margin: '0 0 22px',
      }}>
        누르면 그 자리로 갑니다. 지금 안 봐도
        <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}> 고객센터</b>에 늘 있습니다.
      </p>

      <Sec>아래 탭 넷 — 늘 쓰는 것</Sec>
      {탭넷.map((t) => (
        <Row key={t.주소} 이름={t.이름} 줄={t.줄} onClick={() => 가기(t.주소)} 금 />
      ))}

      <Sec style={{ marginTop: 26 }}>머리의 「내 계정」 — 가끔 쓰는 것</Sec>
      {/* **서랍은 아무 표시가 없는 자리다.** 눌러보지 않으면 다섯을 영영 못 찾는다 —
          이 안내를 만든 까닭의 절반이 여기다 */}
      {서랍.map((t) => (
        <Row key={t.주소} 이름={t.이름} 줄={t.줄} onClick={() => 가기(t.주소)} />
      ))}

      <Sec style={{ marginTop: 26 }}>머리의 기어</Sec>
      <Row 이름={기어.이름} 줄={기어.줄} onClick={() => 가기(기어.주소)} />

      <Sec style={{ marginTop: 26 }}>처음이라면 이 순서</Sec>
      <ol style={{
        margin: 0, padding: 0, listStyle: 'none',
        fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8,
      }}>
        {첫걸음.map((걸음, i) => (
          <li key={걸음.주소 + i} style={{ display: 'flex', gap: 9, marginBottom: 7 }}>
            <span style={{
              fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
              color: 'var(--accent)', fontSize: 16, lineHeight: 1.45, flexShrink: 0,
            }}>{i + 1}</span>
            <span>{걸음.글}</span>
          </li>
        ))}
      </ol>

      <div style={{ marginTop: 28 }}>
        {다시보기 ? (
          <button className="btn-secondary" style={{ width: '100%' }} onClick={() => navigate(-1)}>
            돌아가기
          </button>
        ) : (
          <>
            <button
              className="btn-primary"
              style={{ width: '100%' }}
              onClick={() => { 안내봤다적기(); navigate('/home', { replace: true }); }}
            >시작하기</button>
            {/* 「건너뛰기」를 따로 두지 않는다 — **「시작하기」가 그 일을 한다.**
                넘길 장이 없으니 건너뛸 것도 없다 (시안 A안과 갈리는 자리) */}
            <div style={{
              fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 10,
            }}>바로 적으려면 눌러서 닫으세요</div>
          </>
        )}
      </div>
    </div>
  );
}

function Sec({ children, style }) {
  return (
    <div style={{
      fontSize: 11, letterSpacing: 2, color: 'var(--text-muted)',
      marginBottom: 10, ...style,
    }}>{children}</div>
  );
}

// 한 줄. **글자를 키워도 잘리지 않게** 이름과 설명을 세로로 쌓는다 —
// 한 줄에 나란히 두면 320 에서 설명이 세 자만 남는다(오늘 쉬는 띠에서 잰 그 꼴이다)
function Row({ 이름, 줄, onClick, 금 }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 11, width: '100%',
        padding: '11px 0', background: 'none', border: 'none',
        borderTop: '1px solid var(--border)',
        fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
      }}
    >
      <span style={{ flexGrow: 1, minWidth: 0 }}>
        <span style={{
          display: 'block', fontSize: 13, lineHeight: 1.5,
          color: 금 ? 'var(--accent)' : 'var(--text-primary)',
          fontWeight: 금 ? 600 : 400,
        }}>{이름}</span>
        <span style={{
          display: 'block', fontSize: 11, lineHeight: 1.6, color: 'var(--text-muted)',
          wordBreak: 'break-word',
        }}>{줄}</span>
      </span>
      {/* 집안 꼴을 그대로 쓴다 — 설정함의 `GoRow` 도 이 글자다 */}
      <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: 13, flexShrink: 0 }}>&rsaquo;</span>
    </button>
  );
}
