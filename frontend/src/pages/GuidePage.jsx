import { useNavigate, useLocation } from 'react-router-dom';
import { 묶음들, 첫걸음, 안내봤다적기 } from '../data/appGuide';

// **어디에 뭐가 있나** — 이 앱의 기능 전부를 갈래로 묶어 한 장에 세운 지도.
// (2026-11-30 · 맵시 · 주인 「모든 기능별로 찾아서 네비게이션으로 만들어서 공지로」)
//
// 알맹이는 `data/appGuide.js` 에 있다 — **까닭은 그 파일 머리글에** 적었다
// (**공지 본문** · 이 화면 · 첫 로그인이 같은 목록을 보고 `npm run guide` 가 지킨다).
//
// ── 두 가지 일을 **한 화면으로** 한다 ──
//
//   · 가입하고 처음 들어온 사람 — 아래 「시작하기」가 「봤다」를 적고 오늘로 보낸다
//   · 공지 · 고객센터 · 설정함에서 온 사람 — 그때는 **돌아가기**다(`state.다시보기`)
//
// 이 집 선 하나를 지킨다 — **없는 것을 크게 안 띄운다.** 그림도 애니메이션도 없고
// 줄마다 한 문장이다.
export default function GuidePage() {
  const navigate = useNavigate();
  const location = useLocation();
  // 처음 온 사람의 「한 번」을 남이 대신 써버리면 안 된다
  const 다시보기 = location.state?.다시보기 === true;

  const 가기 = (주소) => {
    // 안내에서 어디로든 **한 번 나가면** 본 것으로 친다. 「시작하기」를 안 누르고
    // 「운동 적기」로 나간 사람에게 다음 로그인에 또 띄우면 안내가 아니라 방해다
    if (!다시보기) 안내봤다적기();
    navigate(주소);
  };

  return (
    <div>
      <div className="section-title">
        <div className="accent-bar" />
        어디에 뭐가 있나
      </div>

      <p style={{ fontSize: 13, lineHeight: 1.85, color: 'var(--text-secondary)', margin: '0 0 6px' }}>
        이 앱이 할 수 있는 것 <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>전부</b>와
        그것이 있는 자리입니다. <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>누르면 그 자리로 갑니다.</b>
      </p>
      <p style={{ fontSize: 11, lineHeight: 1.8, color: 'var(--text-muted)', margin: '0 0 20px' }}>
        「아래 탭」이 붙은 넷은 화면 아래 줄에 늘 있고, 나머지는 머리의
        <b style={{ color: 'var(--text-secondary)' }}> 내 계정</b>과 각 화면에서 들어갑니다.
        이 장은 <b style={{ color: 'var(--text-secondary)' }}>고객센터</b>와
        <b style={{ color: 'var(--text-secondary)' }}> 설정함</b>에 늘 있습니다.
      </p>

      {묶음들.map((g) => (
        <div key={g.갈래} style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 2 }}>
            {g.갈래}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 9, opacity: 0.85 }}>
            {g.설명}
          </div>
          {g.줄들.map((t) => (
            <Row key={t.주소} 이름={t.이름} 줄={t.줄} 탭={t.탭} onClick={() => 가기(t.주소)} />
          ))}
        </div>
      ))}

      <div style={{ fontSize: 11, letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 10 }}>
        처음이라면 이 순서
      </div>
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
            {/* ★ 이 「홈으로」는 **들어오는 길의 끝**이다 — `check-afterauth` 의 비킴에
                그 까닭이 적혀 있다(벼림 · 11/30). 「건너뛰기」를 따로 두지 않는다 —
                넘길 장이 없으니 건너뛸 것도 없고, 이 단추가 그 일을 한다 */}
            <button
              className="btn-primary"
              style={{ width: '100%' }}
              onClick={() => { 안내봤다적기(); navigate('/home', { replace: true }); }}
            >시작하기</button>
            <div style={{
              fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 10,
            }}>바로 적으려면 눌러서 닫으세요</div>
          </>
        )}
      </div>
    </div>
  );
}

// 한 줄. **글자를 키워도 잘리지 않게** 이름과 설명을 세로로 쌓는다 —
// 한 줄에 나란히 두면 320 에서 설명이 세 자만 남는다(오늘 쉬는 띠에서 잰 그 꼴이다)
function Row({ 이름, 줄, 탭, onClick }) {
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
          color: 탭 ? 'var(--accent)' : 'var(--text-primary)',
          fontWeight: 탭 ? 600 : 400,
        }}>
          {이름}
          {/* **금색으로만 말하지 않는다** — 아래 탭에 있다는 사실을 글자로도 적는다
              (오늘 아홉 자리에서 고친 그 선 · `check-aria`) */}
          {탭 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}> · 아래 탭</span>
          )}
        </span>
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
