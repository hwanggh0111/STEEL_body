// ── **빈 포트는 묶어 봐서 고른다** ── (2026-11-30 · 벼림 · 정석 넘김)
//
// 서버를 띄우는 자 다섯(`check-admin-api` · `check-cardio-api` · `check-odd-api` ·
// `check-routinerow` · `check-assets`)이 **같은 손을 각자 복붙**해 들고 있었고,
// 그 손이 이렇게 골랐다 —
//
//     try { await fetch(`http://127.0.0.1:${p}/api/health`, …); } catch { return p; }
//
// 즉 **「`/api/health` 가 안 답하면 빈 포트」**로 본다. 그런데 **우리 앱이 아닌 것이
// 쓰고 있는 포트**는 그 물음에 안 답한다 — 그래서 **빈 줄 알고 집는다.** 11/30 에
// 정석이 그 꼴로 5040 에서 `EADDRINUSE` 를 받아 **「서버가 안 떴다」는 거짓 FAIL** 을
// 봤다(재다가 제 버릇을 잡아 넘겨줬다).
//
// **묶어 보는 것이 답이다** — 그 포트에 실제로 `listen` 해보고, 되면 놓고 그 수를
// 돌려준다. 쓰는 쪽이 우리 앱인지 아닌지 묻지 않아도 된다.
//
// 그리고 **한 자리에 둔다.** 다섯 곳에 복붙하면 **반드시 어긋난다**(이 앱이 여러 번
// 겪었다 — 비밀번호 길이가 네 곳에 있던 것 · 쿠키 지우기가 다섯 곳에 있던 것).
// 자 `check-pickport` 가 다섯이 이 손을 쓰는지 본다.
'use strict';
const net = require('net');

/**
 * `시작`부터 `끝`까지 **묶어 보며** 빈 포트를 고른다. 없으면 `0`.
 *
 * 자리마다 **다른 시작 수**를 쓴다 — 자 둘이 동시에 돌 때 같은 포트를 집지 않게
 * (`check-*-api` 들이 4700 · 4740 · 4762 · 4780 으로 갈라 둔 그 까닭이다).
 */
function 묶어고르기(시작, 끝) {
  return new Promise((resolve) => {
    const 다음 = (p) => {
      if (p > 끝) return resolve(0);
      const s = net.createServer();
      s.once('error', () => 다음(p + 1));
      // **놓고 나서** 그 수를 준다 — 안 놓으면 부르는 쪽이 그 포트를 못 쓴다
      s.once('listening', () => s.close(() => resolve(p)));
      s.listen(p, '0.0.0.0');
    };
    다음(시작);
  });
}

module.exports = { 묶어고르기 };
