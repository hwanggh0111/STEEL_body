import { useState } from 'react';
import { onEnterSpace } from '../data/pressKey';
import NavIcon from '../components/NavIcon';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import SecurityPanel from '../components/SecurityPanel';
import HackingSecurityPanel from '../components/HackingSecurityPanel';
import AiAdminPanel from '../components/AiAdminPanel';
import MaintAdmin from '../components/admin/MaintAdmin';
import ReportAdmin from '../components/admin/ReportAdmin';
import SitePhotoAdmin from '../components/admin/SitePhotoAdmin';
import SecurityScan from '../components/admin/SecurityScan';
import FaqGapAdmin from '../components/admin/FaqGapAdmin';
import ErrorAdmin from '../components/admin/ErrorAdmin';
import ServerErrorAdmin from '../components/admin/ServerErrorAdmin';
import BackupAdmin from '../components/admin/BackupAdmin';
import { usePendingReports } from '../components/usePendingReports';
import { useNewClientErrors } from '../components/useNewClientErrors';

import { isAdmin as checkAdmin } from '../data/admin';

// 관리자.
//
// 예전에는 **탭 일곱 개가 한 줄로 늘어서서 줄바꿈**됐다. 「보안 관리」 · 「해킹 보안」 ·
// 「AI 관리자」 · 「보안 검사」 — 이름만 보고는 어느 것이 무엇을 하는지 알 수 없었고,
// 어디에 손볼 것이 남았는지는 **일곱 개를 다 눌러봐야** 알았다.
//
// 아래 탭바의 「관리자」에는 손볼 제보 수가 뱃지로 붙어 있었는데, 정작 관리자 화면
// 안에는 그 수가 없었다. 여기까지 들어온 사람이 제일 먼저 알아야 할 숫자다.
//
// 다시 짜면서 셋을 바꿨다.
//
// **1. 할 일을 맨 위에 적는다.** 답을 기다리는 제보와 확인 안 한 욕설 신고를 세어
// 머리에 붙인다. 없으면 없다고 말한다 — 빈 목록을 보고 짐작하게 두지 않는다.
// **아직 안 받아온 0 과 정말 0 은 다르다**. 받아오기 전에는 아무 말도 안 한다.
//
// **2. 항목마다 무엇을 하는 곳인지 한 줄씩.** 측정 시스템을 다시 만들 때와 같은
// 방법이다 — 이름만으로 구별이 안 되는 것들이라 설명이 이름보다 중요하다.
//
// **3. 두 무리로 나눈다.** 사람이 기다리는 것(제보 · 못 찾은 말 · 점검)과
// 지켜보는 것(보안 넷). 앞의 셋은 안 보면 사람이 기다리고, 뒤의 넷은 아무 일
// 없으면 안 열어도 된다. 성격이 다른 것을 한 줄에 섞어놨었다.
//
// 열리는 탭은 그대로 제보다 — 사람이 기다리고 있는 목록이라 한 번도 안 눌러서 닿아야
// 한다 (8/24 에 고객센터를 앱에 붙이면서 maint 에서 바꿨다). 나머지는 「관리 항목」에서 고른다.
const GROUPS = [
  {
    title: '사람이 기다리는 것',
    items: [
      { key: 'report', label: '제보 관리', icon: 'inbox', desc: '들어온 제보에 답하고, 욕설·비하로 걸린 기록을 판정한다' },
      { key: 'faqgap', label: '못 찾은 말', icon: 'question', desc: '고객센터에서 답을 못 찾고 나간 검색어' },
      { key: 'maint', label: '점검 스케줄', icon: 'wrench', desc: '점검 시각을 예약하고 안내 화면을 띄운다' },
      // 홈페이지에 거는 사진 (2026-09-16). **올리는 사람은 여기 들어온 관리자 하나뿐**이라
      // 신고도 내리기도 없다 — 여럿이 올리는 자리를 만들면 그 셋이 전부 따라온다
      { key: 'photos', label: '홈페이지 사진', icon: 'camera', desc: '홈페이지(/site)에 걸리는 사진을 올리고 · 설명을 붙이고 · 차례를 바꾼다' },
    ],
  },
  {
    title: '지켜보는 것',
    items: [
      { key: 'security', label: '보안 관리', icon: 'shield', desc: '가입자 목록 · 차단 · 해제, JWT · CORS 설정' },
      { key: 'hacking', label: '해킹 보안', icon: 'lock', desc: '로그인 실패 · 차단된 요청 · 보안 로그' },
      { key: 'ai', label: 'AI 관리자', icon: 'robot', desc: '자동으로 막힌 IP 를 보고 풀거나 더 막는다' },
      { key: 'scan', label: '보안 검사', icon: 'search', desc: '지금 한 번 훑어서 약한 곳을 찾는다' },
      // 흰 화면이 된 자리 (2026-10-01). 보내는 쪽도 받는 쪽도 9월부터 있었는데
      // **여는 화면만 없었다** — 26건이 한 달 동안 아무도 모르게 쌓여 있었다.
      // 「지켜보는 것」이 맞는 자리다: 사람이 기다리는 일이 아니고, 아무 일 없으면 안 열어도 된다
      { key: 'errors', label: '화면 오류', icon: 'bug', desc: '흰 화면이 된 자리. 같은 말은 묶어서 몇 번 났는지로 본다' },
      // 서버가 거절한 것 (2026-11-27). 적는 길과 꺼내는 길은 11/26 에 났는데
      // (`utils/errorLog.js` · `GET /api/security/errors`) **여는 화면만 없었다** —
      // `npm run errors`(고치는 쪽 컴퓨터)와 주소를 손으로 치는 것, 둘뿐이었다.
      // 10/01 의 「화면 오류」와 같은 꼴을 또 두지 않는다. 바로 위에 붙여 둔다 —
      // 둘은 **흰 화면(브라우저)** 과 **거절(서버)** 로 갈리는 한 쌍이다
      { key: 'servererrors', label: '서버 오류', icon: 'server', desc: '서버가 거절한 것(500). 사람에게는 「문제가 생겼어요」만 가고 그 뒤가 여기 남는다' },
      // 통째로 떠받기 (2026-10-01). 기록 전부가 파일 두 장에 있는데 떠둘 길이
      // 아무 데도 없었다 — 파일 하나가 잘못되면 아홉 사람의 기록이 한 번에 사라진다
      { key: 'backup', label: '통째로 떠받기', icon: 'stack', desc: '기록 전부를 한 장으로 받는다. 배포 전과 큰 것을 고치기 전에' },
    ],
  },
];

const ALL = GROUPS.flatMap(g => g.items);

const PANELS = {
  report: ReportAdmin,
  photos: SitePhotoAdmin,
  maint: MaintAdmin,
  faqgap: FaqGapAdmin,
  security: SecurityPanel,
  hacking: HackingSecurityPanel,
  ai: AiAdminPanel,
  scan: SecurityScan,
  errors: ErrorAdmin,
  servererrors: ServerErrorAdmin,
  backup: BackupAdmin,
};

function Todo({ pending, onGo }) {
  if (!pending.loaded) return null;

  const none = pending.total === 0;
  return (
    <div
      className={none ? 'card' : 'card clickable'}
      role={none ? undefined : 'button'}
      tabIndex={none ? undefined : 0}
      onClick={none ? undefined : onGo}
      onKeyDown={none ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGo(); } }}
      style={{
        marginBottom: 20,
        borderColor: none ? 'var(--border)' : 'var(--accent)',
        display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
      }}
    >
      {none ? (
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>지금 손볼 것은 없어요.</div>
      ) : (
        <>
          {pending.open > 0 && (
            <div>
              <div style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 26, letterSpacing: 2, color: 'var(--accent)', lineHeight: 1 }}>
                {pending.open}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>답을 기다리는 제보</div>
            </div>
          )}
          {pending.abuse > 0 && (
            <div>
              <div style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 26, letterSpacing: 2, color: 'var(--danger)', lineHeight: 1 }}>
                {pending.abuse}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>확인 안 한 욕설 신고</div>
            </div>
          )}
          <div style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)' }}>
            제보 관리로 ›
          </div>
        </>
      )}
    </div>
  );
}

// 새로 쌓인 화면 오류 (2026-10-01).
//
// **위의 할 일 카드와 한 칸에 안 넣는다.** 제보는 사람이 답을 기다리는 일이고
// 이것은 아니다 — 한 카드에 숫자 둘을 나란히 놓으면 급한 정도가 같아 보인다.
// 줄을 나누고 색을 달리한다(노랑: 봐야 하지만 사람을 기다리게 하진 않는다).
//
// 센 것은 **「새」뿐이다.** 한 번 열어보면 빠진다 — 안 그러면 숫자가 안 줄어들고,
// 안 줄어드는 숫자는 곧 아무 말도 안 하는 숫자가 된다.
function NewErrors({ count, loaded, onGo }) {
  if (!loaded || count === 0) return null;
  return (
    <div
      className="card clickable"
      onClick={onGo}
      role="button"
      tabIndex={0}
      onKeyDown={onEnterSpace(() => { onGo(); })}
      style={{
        marginBottom: 20, borderLeft: '2px solid var(--warning)',
        display: 'flex', alignItems: 'center', gap: 12,
      }}
    >
      <div style={{
        fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 24, letterSpacing: 1.5,
        color: 'var(--warning)', lineHeight: 1,
      }}>{count}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>새 화면 오류</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          흰 화면이 된 자리예요. 사람을 기다리게 하진 않아요
        </div>
      </div>
      <div style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)', flexShrink: 0 }}>
        화면 오류로 ›
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { nickname } = useAuthStore();
  const navigate = useNavigate();
  const pending = usePendingReports();
  const newErrors = useNewClientErrors();
  const [tab, setTab] = useState('report');
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = checkAdmin();

  if (!isAdmin) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px' }}>
        {/* 이모지 그림은 폰 만든 회사 것이고 폰마다 다르게 나온다 — 직접 그린 선을 쓴다 */}
        <div style={{ color: 'var(--text-muted)', marginBottom: 16, display: 'flex', justifyContent: 'center' }} aria-hidden="true">
          <NavIcon name="lock" size={48} />
        </div>
        <div style={{
          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 22,
          letterSpacing: 2, color: 'var(--danger)', marginBottom: 8,
        }}>ACCESS DENIED</div>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
          관리자 전용 페이지입니다.
          <br />접근 권한이 없습니다.
        </div>
        <button
          onClick={() => navigate('/home')}
          className="btn-primary"
          style={{ width: 'auto', padding: '10px 24px' }}
        >홈으로 돌아가기</button>
      </div>
    );
  }

  const current = ALL.find(t => t.key === tab);
  const Panel = PANELS[tab];
  // 뱃지는 **그 탭에서 할 일만** 센다. 딴 탭 일을 얹으면 눌러 들어가도 없다
  const badgeOf = (key) => {
    if (key === 'report') return pending.open + pending.abuse;
    // 화면 오류도 **그 탭에서 볼 것**이므로 같은 규칙이 그대로 선다
    if (key === 'errors') return newErrors.loaded ? newErrors.count : 0;
    return 0;
  };

  const open = (key) => {
    setTab(key);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{
            fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 22,
            letterSpacing: 2, color: 'var(--accent)', margin: '0 0 4px',
          }}>ADMIN</h2>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
            제보 · 점검 · 보안
          </p>
        </div>
        {/* 예전에는 이 닉네임을 꺼내놓고 어디에도 안 썼다.
            관리자 계정이 둘 이상일 수 있으니 지금 누구로 보고 있는지는 적혀 있어야 한다 */}
        {nickname && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', flexShrink: 0 }}>
            {nickname} 님으로 보는 중
          </div>
        )}
      </div>

      <Todo pending={pending} onGo={() => open('report')} />
      <NewErrors count={newErrors.count} loaded={newErrors.loaded} onGo={() => open('errors')} />

      {/* 지금 보고 있는 것 + 항목 고르기 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button
          className="btn-secondary"
          style={{ flexShrink: 0 }}
          onClick={() => setMenuOpen(v => !v)}
          aria-expanded={menuOpen}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <NavIcon name={menuOpen ? 'ban' : 'menu'} size={16} />
            {menuOpen ? '닫기' : '관리 항목'}
          </span>
        </button>
        <div style={{
          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 16, letterSpacing: 1.5,
          // 가로 flex 자식이라 `minWidth: 0` 이 없으면 말줄임이 안 든다 (11/17 · 맵시)
          color: 'var(--accent)', minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{current?.label}</div>
      </div>

      {menuOpen && (
        <div style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {GROUPS.map(group => (
            <div key={group.title}>
              <div className="label" style={{ marginBottom: 8 }}>{group.title}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {group.items.map(t => {
                  const active = t.key === tab;
                  const badge = badgeOf(t.key);
                  return (
                    <button
                      key={t.key}
                      aria-pressed={active}
                      onClick={() => open(t.key)}
                      className="card clickable"
                      style={{
                        textAlign: 'left', minHeight: 84, cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4,
                        fontFamily: "'Barlow', 'BI Sans KR', sans-serif",
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span aria-hidden="true" style={{ display: 'flex', color: 'inherit' }}>
                          <NavIcon name={t.icon} size={18} />
                        </span>
                        <span style={{
                          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 14, letterSpacing: 1.5,
                          color: active ? 'var(--accent)' : 'var(--text-primary)',
                        }}>{t.label}</span>
                        {badge > 0 && <span className="badge badge-accent">{badge}</span>}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {Panel && <Panel />}
    </div>
  );
}
