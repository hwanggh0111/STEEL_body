import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 묶음들, 첫걸음, 안내봤다적기 } from '../data/appGuide';
import { useModalFocus } from '../data/useModalFocus';
import { LAYER } from '../data/layers';

// **들어오자마자 사람 앞에 서는 기능 지도** (2026-11-30 · 맵시 · 주인 「홈화면 바로
// 뜨게 들어가자 마자 사용자 앞에 나오게 그리고 확인버튼까지」)
//
// ── 왜 화면이 아니라 덮개인가 ──
//
// 앞서 두 번 어긋났다. ⑴ 별도 화면으로만 만들었고(주인은 공지라고 했다) ⑵ 공지로
// 올렸더니 **고객센터까지 가서 펼쳐야** 보였다 — 처음 온 사람은 거기를 안 간다.
// 알려야 하는 글은 **알려야 할 때 눈앞에** 서야 한다. 그래서 홈에 들어오면 이 덮개가
// 뜨고, **「확인」 하나**로 닫힌다. 공지(고정)와 지도 화면(`/support/guide`)은 그대로
// 남는다 — 나중에 다시 찾는 자리다. **셋이 같은 목록**(`data/appGuide.js`)을 본다.
//
// ── 한 번만 뜬다 ──
//
// 「봤다」는 사람의 것이고(`GUIDE_SEEN_KEY` → `PER_USER_KEYS`) 로그아웃하면 지워진다.
// **닫는 길 셋이 다 「봤다」를 적는다** — 확인 · Esc · 바깥 누르기. 하나라도 안 적으면
// 그 길로 닫은 사람에게 **다음에 또 뜬다**(알림이 아니라 방해가 된다).
// 줄을 눌러 그 화면으로 나가는 것도 **본 것**으로 친다.
export default function GuideModal({ onClose }) {
  const navigate = useNavigate();
  const 상자 = useRef(null);
  const 확인단추 = useRef(null);

  const 닫기 = () => {
    안내봤다적기();
    onClose();
  };

  // 뒤 화면을 가두고 · 자판을 가두고 · Esc 로 닫고 · 닫으면 왔던 자리로 돌려준다.
  // 첫 포커스는 **「확인」**에 준다 — 이 덮개에서 사람이 할 일은 그것 하나다
  useModalFocus(상자, true, { onClose: 닫기, initialFocus: () => 확인단추.current });

  const 가기 = (주소) => { 안내봤다적기(); onClose(); navigate(주소); };

  return (
    <div
      // 바깥을 누르면 닫는다. **안쪽에서 올라온 누름은 무시한다** —
      // 줄을 누르려다 손가락이 미끄러지면 덮개가 닫혀버린다
      onMouseDown={(e) => { if (e.target === e.currentTarget) 닫기(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: LAYER.모달,
        background: 'rgba(0,0,0,0.72)',
        display: 'flex',
        // ── **글자를 키우면 잘린다** ── (오늘 스플래시 · 잠금에서 고친 그 꼴)
        // 가운데 맞춤을 `justifyContent` 로 하면 넘친 위쪽에 영영 못 닿는다.
        // 넘치면 굴리고 가운데 맞춤은 **안쪽의 `margin: auto`** 가 한다
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        padding: 14,
      }}
    >
      <div
        ref={상자}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-modal-title"
        className="card"
        style={{
          margin: 'auto', width: '100%', maxWidth: 420, padding: 18,
          // ── **내용이 화면보다 길다** ── (`check-modal` 이 잡았다)
          //
          // 이 덮개는 줄이 열일곱이라 **기본 글자에서도** 작은 폰을 넘는다. 상자가
          // 제 키를 안 묶으면 위아래가 잘린 채로 서고, 바깥에서만 굴러서 **「확인」에
          // 못 닿는 자리**가 생긴다(글자 150~200% 면 더). 상자 안에서 굴린다 —
          // 집안 규칙이 그것이고 자가 그것을 센다
          maxHeight: '85vh', overflowY: 'auto', WebkitOverflowScrolling: 'touch',
        }}
      >
        <div
          id="guide-modal-title"
          style={{
            fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
            fontSize: 22, letterSpacing: 2, color: 'var(--accent)', lineHeight: 1.2,
            marginBottom: 6,
          }}
        >어디에 뭐가 있나</div>
        <p style={{ fontSize: 13, lineHeight: 1.8, color: 'var(--text-secondary)', margin: '0 0 4px' }}>
          이 앱이 할 수 있는 것 <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>전부</b>와
          그것이 있는 자리입니다. <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>누르면 그 자리로 갑니다.</b>
        </p>
        <p style={{ fontSize: 11, lineHeight: 1.75, color: 'var(--text-muted)', margin: '0 0 16px' }}>
          「아래 탭」이 붙은 넷은 화면 아래 줄에 늘 있고, 나머지는 머리의
          <b style={{ color: 'var(--text-secondary)' }}> 내 계정</b>과 기어 안에 있습니다.
          이 장은 <b style={{ color: 'var(--text-secondary)' }}>고객센터</b>와
          <b style={{ color: 'var(--text-secondary)' }}> 설정함</b>에 늘 있습니다.
        </p>

        {묶음들.map((g) => (
          <div key={g.갈래} style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 11, letterSpacing: 2, color: 'var(--text-muted)' }}>{g.갈래}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 7, opacity: 0.85 }}>
              {g.설명}
            </div>
            {g.줄들.map((t) => (
              <Row key={t.주소} 이름={t.이름} 줄={t.줄} 탭={t.탭} onClick={() => 가기(t.주소)} />
            ))}
          </div>
        ))}

        <div style={{ fontSize: 11, letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 8 }}>
          처음이라면 이 순서
        </div>
        <ol style={{
          margin: '0 0 20px', padding: 0, listStyle: 'none',
          fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.75,
        }}>
          {첫걸음.map((걸음, i) => (
            <li key={걸음.주소 + i} style={{ display: 'flex', gap: 8, marginBottom: 5 }}>
              <span style={{
                fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
                color: 'var(--accent)', fontSize: 14, lineHeight: 1.5, flexShrink: 0,
              }}>{i + 1}</span>
              <span>{걸음.글}</span>
            </li>
          ))}
        </ol>

        {/* **단추는 하나다.** 「다시 안 보기」를 따로 두지 않는다 — 한 번 본 사람에게
            다시 안 뜨는 것이 기본이고, 그래서 이 단추가 그 일을 같이 한다 */}
        <button ref={확인단추} className="btn-primary" style={{ width: '100%' }} onClick={닫기}>
          확인
        </button>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 9 }}>
          이 안내는 한 번만 뜹니다 — 고객센터에서 다시 볼 수 있어요
        </div>
      </div>
    </div>
  );
}

// 한 줄. **글자를 키워도 잘리지 않게** 이름과 설명을 세로로 쌓는다
function Row({ 이름, 줄, 탭, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%',
        padding: '9px 0', background: 'none', border: 'none',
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
          {/* **금색으로만 말하지 않는다** — 아래 탭에 있다는 사실을 글자로도 적는다 */}
          {탭 && <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}> · 아래 탭</span>}
        </span>
        <span style={{
          display: 'block', fontSize: 11, lineHeight: 1.6, color: 'var(--text-muted)',
          wordBreak: 'break-word',
        }}>{줄}</span>
      </span>
      <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: 13, flexShrink: 0 }}>&rsaquo;</span>
    </button>
  );
}
