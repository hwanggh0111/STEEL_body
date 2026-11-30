// ── **막힘은 한 손으로 본다** ── (2026-11-30 · 벼림 · 정석 「같은 류의 나머지」 넘김)
//
// 11/30 에 정석이 **막힌 계정이 로그인으로 그냥 들어오던 것**을 고쳤다(`0c9b94a`).
// 비밀번호 길(`routes/auth.js`)과 갱신 길에 가림을 넣었다 — 축이 **둘**이다:
//
//   ① `role === 'blocked'`  — 관리자가 내린 차단 (면제 없다)
//   ② `db.getSuspension()`  — 정지 표 (관리자 · `ADMIN_EMAIL` 주인은 면제)
//
// **소셜 두 길에는 그 둘이 하나도 없었다.** `routes/oauth.js` 의 `finishSocial`
// (제공자 콜백)과 메일 번호로 들어오는 길은 `findOrCreateUser` 뒤에 바로
// `setAuthCookies` 를 불렀다 — 막힌 사람이 **구글로 들어오면 열쇠를 받았다.**
// 비밀번호로는 「차단된 계정이에요」를 듣는 그 사람이, 소셜로는 들어가서
// **빈 화면과 403 만** 만난다(미들웨어가 그 뒤에 막기 때문이다).
//
// `utils/tokens.js` 머리글이 적어둔 그 까닭이 여기서 또 났다 — 「쿠키 설정이 양쪽에
// 복붙돼 있었다 … 한 곳에 둔다. 고치면 두 길이 같이 바뀐다」. **가림도 같다.**
// 그래서 판정을 이 손 하나에 두고, **열쇠를 찍는 자리**(`issueTokens`)가 이것을
// 본다. 앞으로 들어오는 길이 하나 더 늘어도 그 길은 가림을 들고 태어난다.
//
// **말까지 여기서 짓는다.** 비밀번호 길이 주는 말과 소셜 길이 주는 말이 갈리면
// 같은 사람이 길에 따라 다른 까닭을 듣는다 — `routes/auth.js` 의 그 꼴 그대로다
// (자 `check-tokenblock` 이 두 손의 답을 견준다).
'use strict';
const db = require('../db');

/**
 * 이 사람에게 **열쇠를 주면 안 되는가.**
 *
 * 막을 까닭이 없으면 `null`. 막아야 하면 `{ status, body }` — 그대로 답하면 된다.
 * 리다이렉트로 답하는 길(제공자 콜백)은 `body.code` 를 `?error=` 에 실어 보낸다.
 */
function loginBlockOf(user) {
  if (!user) return null;

  // ① 차단 — **면제가 없다.** 사람이 내린 손이고 푸는 자리는 관리자 화면 한 곳이다
  if (user.role === 'blocked') {
    return {
      status: 403,
      body: { code: 'blocked', error: '차단된 계정이에요. 고객센터로 알려주세요' },
    };
  }

  // ② 정지 — 관리자와 `ADMIN_EMAIL` 주인은 면제다(제 손으로 풀러 들어와야 한다)
  const 주인메일 = !!process.env.ADMIN_EMAIL
    && db.emailKey(user.email) === db.emailKey(process.env.ADMIN_EMAIL);
  const 정지 = (user.role === 'admin' || 주인메일) ? null : db.getSuspension(user.id);
  if (!정지) return null;

  const body = {
    code: 'suspended',
    error: '계정이 정지되었습니다.',
    level: 정지.level,
    reason: 정지.ai_reason,
  };
  if (정지.expires_at !== 'permanent') {
    body.expiresAt = 정지.expires_at;
    body.message = `정지 해제일: ${정지.expires_at}`;
  } else {
    body.message = '영구 정지되었습니다.';
  }
  return { status: 403, body };
}

module.exports = { loginBlockOf };
