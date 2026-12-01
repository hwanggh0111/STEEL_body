import { Component } from 'react';

// 화면이 죽었을 때 사람에게 보이는 것.
//
// **이 앱에는 에러 경계가 하나도 없었다.** 어느 화면에서든 렌더가 한 번 던지면
// React 는 트리를 통째로 버린다 — 남는 것은 **흰 화면**이다. 아무 글자도, 버튼도
// 없다. 쓰는 사람은 앱이 망가졌다고 생각하고 지운다. 우리는 무슨 일이 있었는지
// 영영 모른다.
//
// 여기서 하는 일은 셋이다.
//   1. 흰 화면 대신 무슨 일인지 한 줄로 말한다
//   2. 사람이 지금 할 수 있는 것을 준다 — 새로고침 · 홈으로
//   3. 「앱이 새 판으로 바뀐 것」은 잘못이 아니라 안내다. 그건 저절로 고친다
//
// 배포 직후가 그렇다. 화면은 옛 판을 들고 있는데 서버에는 새 파일만 있다. 안 열어본
// 탭을 누르는 순간 그 조각을 못 받아온다 — 잘못된 것이 아니라 **오래된 것**이다.

// 조각(청크)을 못 받아온 것인가. 브라우저마다 말이 달라서 넓게 본다
export function isStaleChunk(err) {
  const msg = String(err?.message || err || '');
  return /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Failed to fetch/i.test(msg);
}

// 새로고침을 한 번만 한다. 새로 받아도 같은 오류면 고리에 갇힌다 —
// 그때는 안내를 띄우고 사람에게 넘긴다
const RELOAD_KEY = 'sb_reloaded_for_error';

// ── **「한 세션에 한 번」이 아니라 「한 사고에 한 번」이다** ── (2026-12-01 · 맵시)
//
// 표에 `'1'` 을 적고 **세션 내내** 그것만 봤다. 그래서 **낫고 난 뒤에도 표가 남아**
// 같은 세션의 **두 번째 배포에서는 저절로 안 나았다** — 사람은 오류 화면을 본다.
//
// 드문 꼴이 아니다. ⑴ 이 앱은 **운동하면서 켜 둔다**(탭이 한 시간씩 산다)
// ⑵ `render.yaml` 이 `autoDeploy: true` 라 **push 마다 라이브가 지어진다** —
// 12/1 오전에만 세 번 나갔다. ⑶ 배포가 나가면 **옛 조각 주소는 404 가 된다**
// (그날 받아서 확인했다: `/assets/index-BcyKdicx.js` → 404). 안 열어본 탭을 누르는
// 순간이 그 자리다.
//
// 그래서 **시각을 적고 창으로 본다.** 고리는 「새로고침하자마자 또 터지는 것」이라
// **창 안**이고, 두 번째 배포는 **창 밖**이다. 창을 1분으로 둔다 — 새로 받아 뜨는 데
// 1분이 걸리는 망은 없고, 사람이 배포 둘을 1분 안에 만나는 일도 없다.
const RELOAD_WINDOW_MS = 60_000;

function reloadedAlready() {
  try {
    const 적힌것 = sessionStorage.getItem(RELOAD_KEY);
    if (!적힌것) return false;
    // ★ **옛 판이 적어둔 `'1'` 이 남아 있을 수 있다** — 판이 바뀌는 바로 그 세션이
    // 이 손을 가장 많이 쓰는 세션이다. `Number('1')` 은 **수로는 멀쩡해서**
    // 1970년으로 읽히고, 그러면 「창 밖」이 되어 **새로고침을 허락한다** — 고리다.
    // (내 자가 이 구멍을 잡았다: `--되돌려` 의 `'1'` 꼴이 2번·3번을 냈다.)
    // 그래서 **시각으로 말이 되는 수**만 시각으로 본다. 아니면 **했다고 본다** —
    // 고리에 갇히는 쪽보다 안내를 보는 쪽이 낫다
    const 때 = Number(적힌것);
    const 시각인가 = Number.isFinite(때) && 때 > 1_577_836_800_000;   // 2020-01-01 보다 뒤
    if (!시각인가) return true;
    return Date.now() - 때 < RELOAD_WINDOW_MS;
  } catch {
    // 저장소를 막아둔 브라우저. 확인할 길이 없으면 새로고침을 안 한다 —
    // 고리에 갇히는 것보다 안내를 보는 편이 낫다
    return true;
  }
}

function markReloaded() {
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export function clearReloadMark() {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch { /* 막혀 있으면 그냥 둔다 */ }
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { err: null, stale: false };
  }

  static getDerivedStateFromError(err) {
    return { err, stale: isStaleChunk(err) };
  }

  componentDidCatch(err, info) {
    // 오래된 조각이면 한 번은 저절로 새로 받는다. 사람이 뭘 잘못한 게 아니다
    if (isStaleChunk(err) && !reloadedAlready() && markReloaded()) {
      window.location.reload();
      return;
    }
    // **무엇이 터졌는지를 서버로 한 줄 보낸다.**
    //
    // 이 안내를 본 사람 열에 아홉은 제보를 안 적고 그냥 나간다. 그러면 우리는
    // 흰 화면이 났다는 것조차 모른다 — 오늘 그것 때문에 두 번 헤맸다.
    // **사람이 적은 글이나 기록은 안 붙인다.** 무엇이 터졌는지와 어느 화면인지만 보낸다.
    // 실패해도 조용히 넘어간다 (이미 터진 화면에서 또 터지면 안 된다)
    //
    // **내 컴퓨터에서 만들다 난 것은 안 보낸다** (2026-10-01).
    //
    // 9월 한 달 동안 26건이 쌓였는데 **전부 내가 고치면서 낸 것**이었다 —
    // 「useMemo is not defined」처럼 import 를 빠뜨린 것들이고, 그날 바로 고쳤다.
    // 그런 줄이 섞여 있으면 **진짜로 사람이 만난 오류를 못 알아본다.**
    // 만들다 난 것은 터미널에 이미 빨갛게 찍힌다 — 서버까지 보낼 이유가 없다.
    if (import.meta.env.DEV) return;
    try {
      const baseURL = import.meta.env.VITE_API_URL || '/api';
      fetch(`${baseURL}/client-error`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: String(err?.message || err),
          stack: String(err?.stack || info?.componentStack || ''),
          path: typeof window !== 'undefined' ? window.location.pathname : '',
        }),
      }).catch(() => {});
    } catch { /* 여기서 또 터지면 안 된다 */ }
  }

  render() {
    const { err, stale } = this.state;
    if (!err) return this.props.children;

    const title = stale ? '앱이 새 판으로 바뀌었어요' : '이 화면을 그리지 못했어요';
    const desc = stale
      ? '새로 받아야 합니다. 아래를 누르면 바로 됩니다 — 저장하신 기록은 그대로 있습니다.'
      : '저장하신 기록은 그대로 있습니다. 새로고침으로 대개 돌아옵니다. 그래도 안 되면 고객센터에 남겨주세요.';

    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        minHeight: '70vh', padding: 24, textAlign: 'center', gap: 12,
      }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, maxWidth: 380 }}>
          {desc}
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button
            className="btn-primary"
            onClick={() => { clearReloadMark(); window.location.reload(); }}
          >새로고침</button>
          <button
            className="btn-secondary"
            onClick={() => { clearReloadMark(); window.location.href = '/home'; }}
          >홈으로</button>
        </div>

        {/* 무슨 일인지 궁금한 사람에게만. 제보에 붙여주시면 우리가 찾기 쉽다 */}
        {!stale && (
          <details style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)', maxWidth: 380 }}>
            <summary style={{ cursor: 'pointer' }}>무슨 일인지 보기</summary>
            <pre style={{
              whiteSpace: 'pre-wrap', wordBreak: 'break-word', textAlign: 'left',
              marginTop: 8, fontSize: 11, lineHeight: 1.6,
            }}>{String(err?.message || err)}</pre>
          </details>
        )}
      </div>
    );
  }
}
