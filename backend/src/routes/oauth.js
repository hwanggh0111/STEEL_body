const router = require('express').Router();
// ── `axios` 는 **쓸 때 불러온다** ── (2026-10-07, `npm run boot` 으로 잡았다)
//
// 맨 위에서 불러오고 있었다. 이 꾸러미는 **소셜 단추를 누른 사람만** 지난다 —
// 앱을 열기만 한 사람도, 이메일로 들어온 사람도 안 지난다. 그런데 서버가 뜰 때마다
// 그 값을 치르고 있었다.
//
// **재본 값** (`npm run boot`) — 서버가 뜨는 데 걸리는 시간이 이만큼 줄었다.
//
//     전   496ms        후   429ms          (일곱 번 띄운 가운뎃값)
//
// 꾸러미 하나만 따로 재면 **43ms** 다(서버가 이미 올라온 자리에서). 빈 프로세스에서
// 재면 70ms 가까이 나오는데 **그 값을 쓰면 안 된다** — 서버는 express 같은 것을
// 이미 올려둔 상태라, 겹치는 것을 또 치르지 않는다.
//
// Render 무료 판은 **15분 놀면 잠든다.** 다음 사람이 깨우면서 이 값을 같이 기다린다 —
// 하루에 몇 번씩이다. **쓰지도 않을 것을 미리 불러두는 자리**였다.
//
// 두 번째부터는 공짜다 — node 가 한 번 불러온 꾸러미를 들고 있다(`require` 캐시).
// 검사(`npm run oauth`)가 `axios.defaults.adapter` 로 바깥 요청을 가로채는 것도
// **같은 꾸러미 하나**를 보므로 그대로 통한다.
//
// `web-push` 는 **일부러 그대로 뒀다.** 그쪽은 뜰 때 VAPID 열쇠의 모양을 검사한다
// (`setVapidDetails`) — 몇십 ms 를 아끼자고 그 검사를 「처음 알림을 보내는 날」로
// 미루면, 열쇠가 잘못 들어간 것을 **며칠 뒤에** 알게 된다. 알림은 눈으로 확인할 수
// 없는 자리라 더 그렇다.
let _axios = null;
const axios = () => (_axios || (_axios = require('axios')));
// 소셜 가입이 짓는 무작위 비번도 **한 벌로 묶인 자리**를 부른다 (`utils/password.js`)
const 비번 = require('../utils/password');
const db = require('../db');

const { socialNickname } = require('../utils/nickname');
const { issueTokens } = require('../utils/tokens');
// 번호 확인은 가입 쪽에 한 벌만 있다 — 여기에 또 적으면 한쪽만 고치는 날이 온다
const { checkCode, isValidEmail } = require('./auth');

const crypto = require('crypto');
const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';

const IS_PROD = process.env.NODE_ENV === 'production';

// 허용된 frontend origin 목록 (open redirect 방지)
const ALLOWED_FRONTENDS = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
// Render 가 넣어주는 배포 주소. 배포 이름을 바꿔도 로그인이 끊기지 않게 같이 받는다
const RENDER_ORIGIN = (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/$/, '');

// 로그인이 끝난 뒤 돌려보낼 곳. 여기가 헐거우면 열린 리다이렉트가 된다.
//
// 예전에는 `*.onrender.com` 을 통째로 허용했다. Render 는 누구나 배포할 수 있는 곳이라,
// 아무나 띄운 페이지로 로그인한 사람을 실어 보낼 수 있었다는 뜻이다.
// 허용 목록에는 이미 정확한 주소가 들어 있으므로 와일드카드는 필요 없다.
function isAllowedFrontendOrigin(origin) {
  if (!origin) return false;
  const clean = String(origin).replace(/\/$/, '');
  if (ALLOWED_FRONTENDS.includes(clean)) return true;
  if (RENDER_ORIGIN && clean === RENDER_ORIGIN) return true;
  // 개발 환경: localhost / 같은 네트워크 IP
  if (!IS_PROD) {
    try {
      const url = new URL(clean);
      if (url.hostname === 'localhost' || /^127\./.test(url.hostname)) return true;
      if (/^192\.168\.\d+\.\d+$/.test(url.hostname)) return true;
    } catch {}
  }
  return false;
}

// 소셜로 들어온 사람에게도 이메일로 들어온 사람과 **똑같이** 쥐여준다.
//
// 예전에는 이 파일에 쿠키 설정이 통째로 복붙돼 있었다. 값이 같아 보여도 한쪽만 고치는
// 날 두 길이 갈린다 — 「이메일로는 유지되는데 구글로 들어오면 자꾸 풀린다」 같은,
// 원인이 안 보이는 버그가 된다. `utils/tokens.js` 한 곳에서 만든다
const setAuthCookies = issueTokens;

// 요청 기반으로 백엔드/프론트엔드 URL 결정 (모바일/터널 지원)
function getUrls(req) {
  let host = req.get('host') || `localhost:${process.env.PORT || 4000}`;
  const protocol = req.get('x-forwarded-proto') || req.protocol;
  // ── 터널(https)로 들어온 것만 그 주소로 답한다 ── (2026-10-09)
  //
  // 메타는 `http://localhost` 를 리디렉션 주소로 **등록조차 못 하게** 막는다.
  // 그래서 인스타를 내 컴퓨터에서 확인하려면 https 터널이 필요한데, 화면(vite)이
  // 프록시하면서 Host 를 `localhost:4000` 으로 바꿔 쓴다 — 그대로 두면 제공자에게
  // **localhost 를 돌아올 주소로 적어 보낸다.**
  //
  // **https 로 들어온 것만** 본다. 평소 개발(localhost:5173, http)은 전과 똑같이
  // `localhost:4000` 으로 짓는다 — 구글 · 네이버 콘솔에 그 주소가 등록돼 있다.
  if (!IS_PROD && protocol === 'https') {
    const fwd = (req.get('x-forwarded-host') || '').split(',')[0].trim();
    if (fwd && /^[a-z0-9.-]+(:\d+)?$/i.test(fwd)) host = fwd;
  }
  // Host 헤더 검증 (SSRF 방지) - 프로덕션에서 유효하지 않으면 기본 URL 사용
  if (IS_PROD) {
    try {
      const backendHost = new URL(process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4000}`).host;
      // 여기도 `*.onrender.com` 을 통째로 믿고 있었다. 실제 배포 호스트만 본다
      const renderHost = RENDER_ORIGIN ? new URL(RENDER_ORIGIN).host : '';
      if (host !== backendHost && (!renderHost || host !== renderHost)) {
        return { backendUrl: process.env.BACKEND_URL || FRONTEND, frontendUrl: FRONTEND };
      }
    } catch { return { backendUrl: FRONTEND, frontendUrl: FRONTEND }; }
  }
  const backendUrl = `${protocol}://${host}`;
  const frontendHost = host.replace(/:\d+$/, ':5173');
  const frontendUrl = IS_PROD ? FRONTEND : `${protocol}://${frontendHost}`;
  return { backendUrl, frontendUrl };
}

// ── **메일 확인을 믿을 수 없는 제공자** ── (2026-11-26 · 정석)
//
// 네이버는 「인증 절차를 거친 값이 아닐 수 있다 · 검증 여부 필드는 없다」고 제 저장소에서
// 답했다(naver/naveridlogin-API #107). **이 목록에 든 길로는 메일만 보고 계정을 잇지 않는다.**
// 다른 길을 켤 때(카카오 · 페북) **그 문서를 보고 여기에 넣을지 정한다** — 넣는 것이
// 기본이고, 「확인된 메일을 보장한다」고 문서에 적혀 있을 때만 뺀다(모를 때는 막는 쪽)
const MAIL_UNTRUSTED = new Set(['naver', 'kakao', 'facebook']);

// 소셜 로그인 공통: 유저 찾거나 생성
async function findOrCreateUser(email, rawNickname, provider, opts = {}) {
  // ── 확인 안 된 이메일로는 계정을 잇지 않는다 ── (2026-09-18)
  //
  // 이 앱은 **이메일 하나로 계정을 잇는다**(`findUserByEmail`). 그래서 제공자가
  // 「이 메일 주소가 이 사람 것인지 확인 안 됐다」고 말해주는데 그걸 안 보면,
  // 남의 메일 주소를 적어둔 계정으로 들어와 **그 사람의 기록을 그대로 받는** 길이 된다.
  // 구글은 `verified_email` 로 알려준다 — **모른다고 할 때가 아니라 아니라고 할 때만** 막는다
  // (필드를 안 주는 제공자도 있어서, 없는 것을 거절로 치면 그쪽이 통째로 막힌다).
  if (opts.emailVerified === false) throw new Error('OAUTH_EMAIL_UNVERIFIED');
  // **이메일이 없으면 계정을 만들지 않는다.**
  //
  // 계정을 찾는 열쇠는 이메일 하나다(`emailKey`). 빈 값이 들어오면 그 열쇠가 `''` 가
  // 되는데, 그러면 이메일 없이 들어온 **서로 다른 사람이 같은 계정 하나로 묶인다.**
  // 남의 운동 기록이 내 화면에 뜬다는 뜻이다. **계정을 만드는 이 한 곳에서** 막는다 —
  // 예전에는 콜백마다 따로 보고 있어서, 안 쓰던 `/google/code` 에만 이 검사가
  // 빠져 있었다(그 길은 10/2 에 걷어냈다). 검사는 길마다가 아니라 자리 하나에 둔다
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    throw new Error('OAUTH_NO_EMAIL');
  }
  // 제공자가 준 이름도 **가입과 같은 손**이다 (`utils/nickname.js`, 2026-11-18 · 정석).
  // 옛 `sanitize().slice(0, 30)` 은 「I'm 강철」을 다르게 남기고 이모지를 반으로 잘랐다
  // 제공자가 이름을 안 주면 **메일 앞부분**을 쓴다 (2026-11-18 · 주인 결정).
  // 여태는 `google_user` · `naver_user` 였다 — 사람이 고른 적도, 알아볼 수도 없는 이름이다.
  // 메일 앞부분도 같은 손을 지난다. 첫 화면 「닉네임 정하기」에서 고쳐 쓴다
  const fromMail = socialNickname(email.split('@')[0], 30, provider + '_user');
  const safeNickname = socialNickname(rawNickname, 30, fromMail);

  // ── ★ **메일로 잇지 않는다 — 제공자의 고유 번호로 잇는다** ── (2026-11-26 · 정석, 전수검사 ②)
  //
  // 이 앱은 여태 메일 하나로 계정을 이었다. 구글은 그 메일이 확인된 것인지 알려주지만
  // (`verified_email`) **네이버는 안 알려주고, 확인되지 않은 주소를 줄 수 있다** —
  // 네이버가 제 저장소에서 그렇게 답했다(까닭과 인용은 `db.findUserByProvider` 머리글).
  // 그러면 남의 메일이 적힌 네이버 계정으로 **그 사람 기록에 들어가는 길**이 열린다.
  //
  // 그래서 셋으로 가른다 —
  //
  //   1. 그 길의 그 번호로 **이미 아는 계정**이면 그 사람이다 (가장 확실한 열쇠)
  //   2. 메일이 **확인된** 제공자면(구글) 여태처럼 메일로 잇는다
  //   3. 확인을 못 믿는 제공자(네이버)인데 그 메일의 계정이 **이미 있다**면 —
  //      · 그 계정이 **비밀번호를 아는 계정**이면 **잇지 않는다**(`OAUTH_EMAIL_TAKEN`).
  //        이것이 막으려는 그 길이다. 사람에게는 「비밀번호로 들어오라」고 말한다
  //      · 비밀번호가 없는 **소셜 계정**이면 그 사람이다 — 그 계정의 메일은 애초에
  //        그 제공자가 준 것이다. **여기서 막으면 쓰던 사람이 잠긴다**(고치는 쪽이
  //        사람을 막아버리는 것이 더 나쁘다). 번호를 적어두고 다음부터는 1번으로 간다
  const pid = opts.providerId != null && String(opts.providerId).trim()
    ? String(opts.providerId).trim().slice(0, 100) : null;
  // 메일 확인을 **믿을 수 있는 제공자**인가. 구글은 값으로 알려준다(위 `emailVerified`).
  // 네이버는 알려주지 않으므로 「모른다」다 — **모를 때는 막는 쪽으로 틀린다**
  const mailTrusted = opts.emailVerified === true || !MAIL_UNTRUSTED.has(provider);

  let user = pid ? db.findUserByProvider(provider, pid) : null;
  if (!user) {
    const byMail = db.findUserByEmail(email);
    if (byMail) {
      if (mailTrusted || db.isSocialAccount(byMail)) user = byMail;
      else throw new Error('OAUTH_EMAIL_TAKEN');
    }
  }
  const created = !user;
  if (!user) {
    // **가입 때 한 번만** 해시한다(그 선은 그대로다 — `config/security.js`).
    // 이 값은 아무도 모르는 48바이트 난수라 사람이 이것으로 로그인할 일이 없다
    const randomPw = await 비번.해시하기(require('crypto').randomBytes(32).toString('hex'));
    const username = provider + '_' + crypto.randomBytes(4).toString('hex');
    // **만들면서 관리자가 되지 않게** 한다 (2026-11-26) — 못 믿는 길로 들어온
    // 메일은 그 주소의 주인이 맞다는 보장이 없다. 아래 승격 자리도 같은 깃발을 본다
    db.createUser(email, randomPw, safeNickname, username, { allowAdmin: mailTrusted });
    user = db.findUserByEmail(email);
    // **소셜이라고 적어 둔다** (2026-10-02). 이 사람은 자기 비밀번호를 모른다
    // (위의 난수다). 여태는 아이디 모양으로 알아봤는데, 아이디를 바꿀 수 있게
    // 되면서 그 증거가 사라질 수 있게 됐다 — `isSocialAccount` 가 보는 값이다
    if (user) db.markSocialAccount(user.id);
  }
  // ── ADMIN_EMAIL 이면 자동 관리자 승격 ──
  //
  // ★ **막힌 계정을 풀어주고 있었다** (2026-11-26 · 정석, 근호 11/25 의심 목록).
  // 막힘은 `role` 로 잡는다(`middleware/auth`: `role === 'blocked'` → 403). 그래서
  // 막힌 계정이 이 자리를 지나면 `role !== 'admin'` 이 참이라 **`'admin'` 으로 덮여
  // 막힘이 사라졌다** — 소셜로 한 번 들어오기만 하면 된다. 11/25 에 고친
  // 「revoke-admin 이 막힌 사람을 풂」(`5af070d`)과 **같은 류**다: 그쪽은 `role` 을
  // 안 보고 `'user'` 로 덮었고, 여기는 `'admin'` 으로 덮는다.
  //
  // 정한 메일 하나만 해당하지만 그 하나가 **관리자 계정**이다. 막힌 계정은 건드리지
  // 않는다 — 풀어주는 자리는 관리자 화면 한 곳이어야 한다(`routes/security.js`)
  //
  // ★ **메일 확인을 못 믿는 길로는 승격하지 않는다** (2026-11-26 · 근호 안전 3 의 남은 자리).
  //
  // 위에서 「확인 안 된 메일로 **있는 계정에** 붙지 않기」는 막혔다(`OAUTH_EMAIL_TAKEN`).
  // 그런데 **그 메일로 계정이 아직 없으면** 막을 것이 없어서 바로 **새로 만들어진다** —
  // 그리고 이 자리를 지나며 `admin` 이 된다. 즉 `ADMIN_EMAIL` 로 아직 가입하지 않은
  // 동안, 그 주소를 제 네이버 계정에 적어둔 사람이 **관리자로 들어올 수 있었다.**
  // (네이버는 메일 확인을 알려주지 않는다 — `MAIL_UNTRUSTED`.)
  //
  // 승격은 **되돌리기 어려운 손**이다. 그래서 「모를 때는 막는 쪽으로」를 여기도 적용한다 —
  // 확인된 메일(구글)이나 비밀번호 로그인(`routes/auth.js` 의 같은 자리)으로만 승격한다.
  // 주인이 네이버로 들어오더라도 **한 번은 다른 길로** 들어오면 그때 승격되고, 그 뒤로는
  // 번호(`providerId`)로 같은 계정을 찾으므로 네이버로도 관리자다
  if (process.env.ADMIN_EMAIL && db.emailKey(user.email) === db.emailKey(process.env.ADMIN_EMAIL)
      && mailTrusted
      && user.role !== 'admin' && user.role !== 'blocked') {
    db.updateUserRole(user.id, 'admin');
    user.role = 'admin';
  }
  // 지우기로 해놓고 다시 들어온 사람은 되살린다. 이메일 로그인만 되살리면
  // **소셜로만 쓰던 사람은 되돌릴 길이 없다** — 그쪽은 비밀번호를 모른다
  //
  // 되살렸다는 것도 **화면까지 가져간다.** 이메일 로그인은 「계정이 되살아났어요」를
  // 띄우는데 소셜은 조용했다 — 지워졌는지 살아 있는지 모르는 채로 앱을 쓰게 된다
  const restored = !!db.cancelUserDeletion(user.id);
  // **그 길의 번호를 적어 둔다** (위 머리글 1번) — 다음부터는 메일을 안 보고 이 번호로
  // 찾는다. 이미 다른 번호가 적혀 있으면 덮지 않는다(`linkProvider`)
  if (pid) db.linkProvider(user.id, provider, pid);
  return { user, nickname: user.nickname, email: user.email, created, restored };
}

// ── 로그인을 끝맺는 자리는 **하나다** ── (2026-10-07)
//
// 제공자마다 콜백 끝에 `findOrCreateUser` → `setAuthCookies` → `successUrl` 을
// 세 줄씩 적어두고 있었다. 거기에 「메일이 없으면 묻는다」가 더해지면 **제공자마다
// 네 줄**이 되고, 하나를 빠뜨리는 날이 온다 — 9/18 에 `startOauth` 를 셋에서
// 빠뜨려 그쪽이 100% 막혔던 것과 같은 모양이다.
//
// 그래서 **끝맺는 것을 함수 하나로** 둔다. 제공자 쪽 코드가 하는 일은
// 「메일 · 이름 · 확인됐나」를 모아 이 함수에 넘기는 것까지다.
async function finishSocial(res, frontendUrl, provider, got, to) {
  // 메일을 받았으면 **묻지 않는다** — 인스타 · X 라도 나중에 주게 되면 그대로 통한다
  if (got.email || !ASK_EMAIL.has(provider)) {
    const info = await findOrCreateUser(got.email, got.nickname, provider,
      // **고유 번호도 넘긴다** (2026-11-26) — 메일이 아니라 이 번호로 계정을 잇는다.
      // 콜백들은 이미 그것을 모아 넘기고 있었고(`providerUserId`) 여기서 버려졌다
      { emailVerified: got.emailVerified, providerId: got.providerUserId });
    // ── ★ **막힌 사람은 여기서 돌려보낸다** ── (2026-11-30 · 벼림)
    //
    //   `issueTokens` 가 막힘을 보고 던진다(`utils/loginBlock`). 그냥 흘리면 부르는
    //   콜백의 `catch` 가 「로그인 실패」로 뭉개서 **왜 못 들어오는지 안 말해준다** —
    //   비밀번호로는 「차단된 계정이에요」를 듣는 그 사람이다. 까닭을 실어 보낸다.
    try {
      setAuthCookies(res, info.user);
    } catch (err) {
      if (!err || !err.loginBlock) throw err;
      // 기록 손은 이 파일의 결대로 **쓸 때 든다**(위 `failCode` 와 같은 꼴)
      try {
        require('./security').addLog('login_blocked',
          `${provider} 로그인 거절(${err.loginBlock.body.code}): u${info.user?.id}`);
      } catch { /* 기록은 곁일이다 */ }
      return res.redirect(`${frontendUrl}/login?error=${err.loginBlock.body.code}`);
    }
    return res.redirect(successUrl(frontendUrl, info, to));
  }
  // 메일이 없다 — **계정을 만들지 않고** 묻는 걸음으로 보낸다
  const token = crypto.randomBytes(32).toString('hex');
  db.putSocialPending(sha256(token), {
    provider,
    // 같은 사람이 다시 들어왔을 때 알아보려고 적어둔다 (지금은 적어두기만 한다)
    providerUserId: got.providerUserId ? String(got.providerUserId) : '',
    // 제공자가 준 이름. 메일만 받으면 이걸로 계정을 만든다 — **이름을 또 묻지 않는다**
    nickname: socialNickname(got.nickname, 30, ''),
  }, PENDING_TTL_MS);
  setPendingCookie(res, token);
  const q = new URLSearchParams({ provider });
  // 메일을 묻는 걸음을 거쳐도 **가려던 자리는 잃지 않는다** (2026-10-20)
  if (to) q.set('to', to);
  // 화면이 「@누구로 들어왔어요」를 띄운다 — 왜 메일을 묻는지가 설명 없이 읽힌다
  if (got.nickname) q.set('name', socialNickname(got.nickname, 30, ''));
  return res.redirect(`${frontendUrl}/oauth/email?${q}`);
}

// 로그인이 끝나고 화면으로 돌려보낼 주소.
//
// `created` 를 같이 보낸다. 화면의 「닉네임 정하기」 단계는 **계정이 방금 만들어졌을
// 때만** 나와야 하는데, 그동안은 소셜로 들어올 때마다 나왔다 — 백 번째 로그인에도
// 이름을 다시 확인시키는 것은 로그인에 한 단계를 더 놓는 것이다
function successUrl(frontendUrl, { nickname, email, created, restored }, to) {
  const q = new URLSearchParams({ oauth: 'success', nickname, email });
  if (created) q.set('created', '1');
  if (restored) q.set('restored', '1');
  // **가려던 자리**. 화면이 한 번 더 거른 뒤에 쓴다 (`data/afterAuth.js`)
  if (to) q.set('to', to);
  return `${frontendUrl}/login?${q}`;
}

// ── state 를 **서버 메모리에 두지 않는다** ── (2026-10-13)
//
// 여태 state 를 프로세스 메모리의 Map 에 담아두고 콜백에서 그 Map 을 찾아봤다.
// **Render 무료 판은 15분만 놀면 잠들고, 배포하면 프로세스가 새로 뜬다.**
// 그때 Map 이 통째로 비니, 자다 깬 서버에서 소셜 단추를 누른 사람도 ·
// 누르는 사이에 배포가 끼어든 사람도 전부 `invalid_state` 로 떨어졌다.
// 폰 앱도 같은 주소를 열기 때문에 앱에서도 똑같이 났다 (10/9 에 찾아 적어둔 자리다).
//
// 이제 담는 곳은 **서명한 쿠키 하나**다. 발급시각 · 돌아갈 곳 · PKCE `verifier` 를
// 그 쿠키에 넣고 HMAC 으로 묶는다 — 서버가 다시 떠도, 서버를 여럿 띄워도 통한다.
// 쿠키는 httpOnly 라 화면이 못 읽고, 손으로 고치면 서명에서 바로 드러난다.
//
// **주소에 실려 나가는 state 는 그대로 무작위 16바이트다.** 서명한 쪽을 쿠키로 둔
// 까닭이 여기 있다 — `verifier` 를 주소에 적으면 제공자도 · 주소를 엿본 쪽도 알게
// 되어 PKCE(「시작한 쪽만 안다」)가 그 자리에서 무너진다.
//
// 한 번만 쓰이는 것은 Map 이 지켜주던 것이 아니라 **쓰고 나면 쿠키를 버리는 것**이
// 지킨다(`clearStateCookie`). 지난 링크를 다시 눌러도 그 쿠키가 없다.

// ── state 를 **브라우저에도 묶는다** ── (2026-09-18)
//
// (담는 곳은 위에서 쿠키로 옮겼다. **쿠키에도 묶는다**는 이 걸음은 그대로다.)
//
// 그때 state 는 서버 메모리에만 있었다. 무작위이므로 남이 맞힐 수는 없는데,
// **이미 제 손에 든 state 를 남의 브라우저에 쓰게 할 수는 있었다** —
// 공격자가 제 구글 계정으로 로그인을 시작해 콜백 주소를 만들어 두고 그 링크를 누르게
// 하면, 그 사람 브라우저에 **공격자 계정의 로그인 쿠키**가 심긴다. 그 뒤로 그 사람이
// 적는 운동이 공격자 계정에 쌓인다 (로그인 CSRF · 세션 고정).
//
// 그래서 발급할 때 **같은 값을 쿠키로도 준다.** 콜백에서 둘이 같아야 통과한다 —
// 남의 브라우저에는 그 쿠키가 없으니 그 길이 막힌다.
//
// `SameSite=Lax` 로 둔다: 구글에서 돌아오는 것은 **주소창을 타는 GET 이동**이라
// Lax 에서도 쿠키가 실려 온다. `Strict` 로 두면 그 순간 안 실려서 로그인이 아예 안 된다.
const STATE_COOKIE = 'sb_oauth';
const STATE_TTL_MS = 10 * 60 * 1000;

// 담기는 것은 state 하나가 아니라 **서명까지 붙인 꾸러미**다 (`startOauth` 가 만든다)
function setStateCookie(res, value) {
  res.cookie(STATE_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    maxAge: STATE_TTL_MS,
    // 이 쿠키가 쓰이는 자리에만 실어 보낸다
    path: '/api/oauth',
  });
}

function clearStateCookie(res) {
  res.clearCookie(STATE_COOKIE, { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/api/oauth' });
}

// 서명 열쇠는 JWT 와 같은 것을 쓴다. 열쇠가 없는 개발 환경에서도 돌아야 하니
// 그때만 프로세스마다 하나 만들어 쓴다 (서버를 다시 띄우면 그 전 링크는 죽는다)
let _devStateKey = null;
function stateKey() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (!_devStateKey) _devStateKey = crypto.randomBytes(32).toString('hex');
  return _devStateKey;
}
const signState = (body) =>
  crypto.createHmac('sha256', stateKey()).update(body).digest('base64url');

/**
 * 로그인을 시작한다 — state 를 만들고, 시작할 때 아는 것을 **서명해 쿠키에 담는다.**
 *
 * 만들기와 담기를 따로 두면 한쪽을 빠뜨린다. 예전에 구글만 등록 줄을 갖고 있어서
 * 네이버 · 페이스북 · 인스타그램이 **100% `invalid_state`** 였던 적이 있다.
 */
// 로그인이 끝나고 **가려던 자리**. 화면이 `?to=/map` 으로 알려준다 (2026-10-20).
//
// 홈페이지에 「가입하고 열기 — 「몸 지도」 화면」이라고 적어뒀는데, 소셜로 들어온
// 사람만 **「오늘」로** 갔다 — 이 길은 서버를 거쳐 돌아오느라 가려던 자리를 들고
// 갈 칸이 없었다. 이제 state 쿠키에 같이 담는다(주소에 안 싣는다 — 서명된 쿠키라
// 손댈 수 없고, 10분이면 식는다).
//
// **여기서도 거른다.** 규칙이 사는 곳은 화면(`frontend/src/data/afterAuth.js`)이고
// 거기서 한 번 더 거르지만, 우리가 만들어 보내는 주소에 남이 넣은 글이 그대로
// 실려 나가게 둘 이유가 없다 — `//남의사이트.com` 은 브라우저가 다른 집으로 읽는다.
function safeTo(value) {
  const to = typeof value === "string" ? value : "";
  if (to.length > 200) return "";
  if (!to.startsWith("/") || to.startsWith("//") || to.startsWith("/\\")) return "";
  // 로그인·가입으로 되돌리면 그 자리를 맴돈다
  if (to.startsWith("/login") || to.startsWith("/register")) return "";
  // 줄바꿈·따옴표가 든 것은 주소에 실을 것이 아니다
  if (/[\s"'<>]/.test(to)) return "";
  return to;
}

function startOauth(req, res, extra = {}) {
  const state = crypto.randomBytes(16).toString('hex');
  // `extra` 는 지금 PKCE 검증값(`verifier`)을 담는다 — 트위터(X)가 요구한다.
  // state 와 **같은 수명**이어야 하므로 따로 두지 않고 여기 같이 넣는다
  const body = Buffer.from(JSON.stringify({
    s: state, t: Date.now(), r: req.get('referer') || '', ...extra,
  })).toString('base64url');
  setStateCookie(res, `${body}.${signState(body)}`);
  return state;
}

/**
 * **PKCE** — 트위터(X)가 요구한다.
 *
 * 쓰는 말로 하면 「가져간 코드를 **시작한 쪽만** 바꿀 수 있게」 하는 장치다.
 * 시작할 때 무작위 `verifier` 를 만들어 **그 해시만** X 에 보내고, 코드를 토큰으로
 * 바꿀 때 원본을 같이 낸다. 중간에서 코드를 가로챈 쪽은 원본을 모르니 못 바꾼다.
 *
 * `verifier` 는 state 와 같이 **서명한 쿠키**에 둔다 — 주소에는 안 싣는다.
 */
function makePkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

/**
 * 돌아온 것이 **그 브라우저에서 시작한 것인가.** 맞으면 시작할 때 넣어둔 것을
 * (`r` 돌아갈 곳 · `verifier`) 돌려주고, 아니면 `null` 이다.
 *
 * 보는 것 넷 — 쿠키의 서명이 우리 열쇠로 맞는가 · 쿠키에 적힌 state 가 **주소로 돌아온
 * state 와 같은가** · 10분이 안 지났는가 · 쿠키가 아예 있는가.
 *
 * 쿠키를 아예 안 보내는 자리(쿠키를 막아둔 브라우저 · 일부 인앱 브라우저)에서는
 * 로그인이 통째로 막힌다. 그런데 이 앱은 **로그인 쿠키로 도는 앱**이라 그 브라우저에서는
 * 어차피 못 쓴다 — 여기서 느슨하게 받아도 다음 걸음에서 막힌다. 그래서 여기서 막는다.
 */
function readState(req) {
  const raw = req.cookies?.[STATE_COOKIE];
  const got = req.query.state;
  if (!raw || !got) return null;
  const [body, mac] = String(raw).split('.');
  if (!body || !mac) return null;
  const want = signState(body);
  // 길이가 다르면 timingSafeEqual 이 던진다 — 먼저 본다.
  // ★ **바이트로 잰다** (2026-11-25 · 근호). 여태 `mac.length`(글자 수)로 쟀는데 쿠키에
  // `é` · 한글 같은 여러 바이트 글자를 넣으면 글자 수는 같고 바이트 수가 달라 **던졌다** —
  // 이 손은 async 라 잡는 곳이 없어 unhandledRejection 으로 **서버가 통째로 죽었다**
  // (로그인 없이 콜백 주소 한 번이면 됐다). 그 경우에도 던지지 않게 한 번 더 감싼다
  const macBuf = Buffer.from(mac);
  const wantBuf = Buffer.from(want);
  if (macBuf.length !== wantBuf.length) return null;
  let same = false;
  try { same = crypto.timingSafeEqual(macBuf, wantBuf); } catch { return null; }
  if (!same) return null;
  let data = null;
  try { data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!data || data.s !== got) return null;
  if (!data.t || Date.now() - data.t > STATE_TTL_MS) return null;
  return data;
}

// ── 왜 안 됐는지는 **제공자마다 똑같이** 구분한다 ── (2026-10-07)
//
// 구글만 이 갈래를 갖고 있었고 네이버 · 페이스북 · 인스타그램은 `naver_failed` 하나로
// 뭉갰다. 「다시 시도해주세요」는 **다시 눌러도 영영 안 되는 일**(메일 미확인 ·
// 메일 미제공)에 하면 틀린 말이 된다 — 그 사람이 할 일은 다시 누르기가 아니라
// 제공자 쪽에서 동의를 켜는 것이다. 갈래를 **한 곳에 두어** 제공자를 더할 때
// 빠뜨릴 수 없게 한다.
// ── 메일을 **안 주는** 제공자 ── (2026-10-07)
//
// 인스타그램과 트위터(X)는 메일 주소를 주지 않는다. 이 앱이 계정을 잇는 열쇠는
// 이메일 하나라(`emailKey`), 그 둘은 **그냥 붙일 수가 없다.**
//
// 전임 코드는 `ig_<번호>@instagram.com` 을 지어냈다. 그러면 계정은 만들어지지만
// 비밀번호 찾기가 영구히 막히고, 그 사람이 나중에 진짜 메일로 가입하면 **기록이
// 두 계정으로 갈라진다.** 그래서 지어내지 않고 **사람에게 한 번 묻는다.**
//
// 묻는 동안 계정을 만들지 않는다 — `db.socialPending` 이 그 사이를 들고 있고,
// 번호가 맞으면 그때 만든다(`POST /api/oauth/email`).
const ASK_EMAIL = new Set(['instagram', 'twitter']);
const PENDING_COOKIE = 'sb_social';
const PENDING_TTL_MS = 15 * 60 * 1000;   // 메일을 받아 번호를 넣는 데 드는 시간
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

function setPendingCookie(res, token) {
  res.cookie(PENDING_COOKIE, token, {
    httpOnly: true,
    // 이 쪽지는 **우리 화면이 부르는 POST** 에 실려야 한다. Lax 는 남의 사이트가
    // 보내는 POST 에는 안 실리므로 그대로 CSRF 방어가 된다
    sameSite: 'lax',
    secure: IS_PROD,
    maxAge: PENDING_TTL_MS,
    path: '/api/oauth',
  });
}
function clearPendingCookie(res) {
  res.clearCookie(PENDING_COOKIE, { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/api/oauth' });
}

// ── 「취소」를 「실패」로 말하지 않는다 ── (2026-10-09)
//
// 제공자 동의 화면에서 **취소를 누르면** `code` 없이 `?error=access_denied` 로
// 돌아온다. 지금까지는 그 길이 따로 없어서 `code: undefined` 로 토큰 교환을
// 때리고 실패해 **「인스타그램 로그인에 실패했어요. 다시 시도해주세요」**를 들었다.
//
// 본인이 취소한 사람에게 「실패했다」는 **틀린 말**이고, 「다시 시도」는 시킬 일이
// 아니다. 게다가 제공자에게 쓸모없는 요청을 한 번 더 보낸다.
//
// 인스타는 `error=access_denied`, X 는 `error=access_denied`, 구글은
// `error=access_denied`, 네이버는 `error=access_denied` 로 같다 (네이버는
// `error_description` 에 한글이 실린다).
// ── **취소와 고장을 가른다** ── (2026-10-24)
//
// 여태 `error` 가 **무엇이든** 「그만뒀어요」로 말했다(`return true`). 그런데
// 제공자가 보내는 `error` 는 취소만이 아니다 — `server_error` ·
// `temporarily_unavailable` · `invalid_scope` · `invalid_client` 도 같은 칸으로 온다.
//
// 그러면 두 가지가 나쁘다. **본인이 그만두지 않았는데 그만뒀다고 듣고**(그 사람은
// 다시 눌러야 하는데 「다시 하려면 눌러주세요」가 취소 안내로 묻힌다), **운영자는
// 설정이 틀어진 것을 영영 못 본다** — 「취소한 사람이 많네」로 읽힌다.
//
// 취소를 뜻하는 글자만 취소로 본다. 나머지는 **실패**로 돌려보내고, 날것 그대로
// 보안 기록에 남긴다 — 관리자 화면에서 그 글자를 봐야 어디가 틀어졌는지 안다.
const CANCEL_CODES = new Set([
  'access_denied',          // 구글 · 네이버 · 인스타 · X 공통
  'user_denied',            // 인스타가 때때로 이렇게 준다
  'user_cancelled_login',
  'user_cancelled_authorize',
  'consent_required',
]);

function providerDenied(req, provider) {
  const e = String(req.query.error || '');
  if (!e) return null;
  const desc = String(req.query.error_description || '').slice(0, 200);
  const cancelled = CANCEL_CODES.has(e);
  // **까닭을 적어둔다.** 취소도 적는다 — 어느 걸음에서 멈추는지 보려면 수가 필요하다.
  //
  // 종류는 **글자 그대로** 쓴다(변수로 넘기지 않는다). 관리자 화면이 종류마다
  // 한국어 이름표를 달고, `npm run logtypes` 가 **양쪽을 세어 견준다** — 변수로
  // 넘기면 그 검사가 못 보고, 화면에는 영문 키가 그대로 뿌려진다
  const detail = `${provider} 로그인 ${cancelled ? '취소' : '실패'}: error=${e}${desc ? ` (${desc})` : ''}`;
  try {
    const { addLog } = require('./security');
    if (cancelled) addLog('oauth_cancelled', detail);
    else addLog('oauth_error', detail);
  } catch { /* 기록이 안 남아도 로그인 길은 그대로 간다 */ }
  return cancelled ? 'cancelled' : 'failed';
}

function failCode(provider, err) {
  if (err?.message === 'OAUTH_EMAIL_UNVERIFIED') return provider + '_unverified';
  if (err?.message === 'OAUTH_NO_EMAIL') return provider + '_no_email';
  // 그 메일로 **비밀번호를 아는 계정**이 이미 있다 (2026-11-26 · 전수검사 ②).
  // 「실패」로 뭉개면 다시 눌러보게 되는데, 다시 눌러도 영영 안 된다 — 할 일을 말해준다
  if (err?.message === 'OAUTH_EMAIL_TAKEN') return provider + '_mail_taken';
  return provider + '_failed';
}

// Google 리다이렉트 방식 (요청 호스트 기반 — 터널/localhost 모두 지원)
// 어느 소셜 로그인이 쓸 수 있는 상태인가.
//
// 제공자마다 열쇠가 따로 있고, 없으면 눌러봐야 `?error=..._not_configured` 로
// 되돌아온다. **못 하는 것을 누를 수 있게 두지 않으려고** 화면이 먼저 물어본다.
// 열쇠 값은 안 돌려준다 — 설정됐는지 여부만이다.
router.get('/providers', (req, res) => {
  res.json({
    google: !!process.env.GOOGLE_CLIENT_ID,
    naver: !!process.env.NAVER_CLIENT_ID,
    // ── 인스타그램은 **안 한다** ── (2026-10-09, 본인 판단)
    //
    // 10/9 에 열쇠까지 받아 꽂았다. 거기서 인스타가 **「개발자 권한이 없다」**로
    // 막았다 — 앱이 심사 전이라 **역할에 등록된 계정만** 들어오고, 그 등록은
    // 콘솔과 인스타 앱 양쪽에서 수락을 받아야 한다. 게다가 끝까지 가도
    // **프로페셔널 계정만** 통과한다(개인 계정은 콘솔을 아무리 맞춰도 못 들어온다).
    //
    // **쓰는 사람에게 그걸 시킬 수 없다.** 기술로 뚫을 자리가 아니라서 접었다.
    // 길 · PKCE · 메일 묻는 걸음은 그대로 살아 있다 — `npm run oauth` 가 그 둘을
    // 끝까지 돌려보는 검사를 계속 돌린다. 되살리려면 이 줄 하나를 되돌린다.
    //   instagram: !!process.env.INSTAGRAM_APP_ID,
    //   twitter: !!process.env.TWITTER_CLIENT_ID,
    //
    // X 도 **10/9 에 접었다** (본인 판단). 인스타와 달리 막힌 것은 없다 —
    // 열쇠를 받는 데 드는 손을 안 쓰기로 한 것이다. 길은 그대로 살아 있다.
  });
});

router.get('/google', (req, res) => {
  // **구글만 이 가드가 없었다.** 네이버 · 페이스북 · 인스타그램은 열쇠가 없으면
  // `?error=..._not_configured` 로 되돌려 보내는데, 구글은 `client_id=undefined` 인
  // 채로 구글에 보내고 있었다 — 사람은 구글의 영어 오류 화면을 만나고,
  // 거기에는 앱으로 돌아오는 길이 없다
  if (!process.env.GOOGLE_CLIENT_ID) return res.redirect(`${FRONTEND}/login?error=google_not_configured`);
  const { backendUrl } = getUrls(req);
  // state 에 프론트엔드 referer 를 같이 담아둔다 (콜백에서 돌아갈 곳을 정하는 데 쓴다)
  const state = startOauth(req, res, { to: safeTo(req.query.to) });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${backendUrl}/api/oauth/google/callback`,
    response_type: 'code',
    scope: 'email profile',
    access_type: 'offline',
    state,
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

router.get('/google/callback', async (req, res) => {
  const { backendUrl } = getUrls(req);
  const st = readState(req);
  clearStateCookie(res);
  if (!st) {
    // 다른 오류는 아래에서 정한 frontendUrl 로 돌아가는데 여기만 FRONTEND 였다.
    // 개발용 IP(192.168.x)나 터널로 들어온 사람은 **다른 주소로 튕겨** 로그인 화면이
    // 아니라 낯선 곳에 떨어진다
    return res.redirect(`${getUrls(req).frontendUrl}/login?error=invalid_state`);
  }
  // referer 기반 frontend origin — 화이트리스트 검증 (open redirect 방지)
  let frontendUrl = ALLOWED_FRONTENDS[0] || FRONTEND;
  if (st.r) {
    try {
      const candidate = new URL(st.r).origin;
      if (isAllowedFrontendOrigin(candidate)) frontendUrl = candidate;
    } catch {}
  }
  // 취소는 실패가 아니다 — 돌아갈 곳(`frontendUrl`)을 정한 **뒤에** 본다
  {
    // 취소면 「그만뒀어요」, 고장이면 「실패」다 — `providerDenied` 에 까닭을 적어뒀다
    const denied = providerDenied(req, 'google');
    if (denied) return res.redirect(`${frontendUrl}/login?error=google_${denied}`);
  }
  try {
    const { data: tokens } = await axios().post('https://oauth2.googleapis.com/token', {
      code: req.query.code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${backendUrl}/api/oauth/google/callback`,
      grant_type: 'authorization_code',
    });
    const { data: profile } = await axios().get('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    // **이메일이 있는지는 한 곳에서만 본다** (`findOrCreateUser`).
    // 여기서 따로 던지면 이유가 뭉개져서(`google_failed`) 「다시 시도해주세요」가 되고,
    // 그건 다시 눌러도 영영 안 되는 일에 하는 말이다 (2026-09-18 에 검사가 잡았다)
    await finishSocial(res, frontendUrl, 'google', {
      email: profile?.email, nickname: profile?.name,
      emailVerified: profile?.verified_email, providerUserId: profile?.id,
    }, st.to);
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') console.error('OAuth error:', err.message);
    // **왜 안 됐는지 구분해서 보낸다** — 갈래는 `failCode` 한 곳에 있다
    res.redirect(`${frontendUrl}/login?error=${failCode('google', err)}`);
  }
});

// 「앱에서 코드를 받아 교환하는 길」은 **없다** (2026-10-02 에 걷어냄).
//
// `POST /google/code` 가 있었다. 「모바일 지원」이라고 적혀 있었는데, **앱에서
// 부르는 데가 한 곳도 없었다** — `frontend/src` 어디에서도 안 부르고, 네이티브
// 구글 로그인 플러그인도 깔려 있지 않다. 폰에서도 웹과 같은 길(`GET /google`)로 돈다.
//
// 안 쓰는 길은 **고칠 때 잊히는 길**이다. 이 자리가 바로 그 증거였다 — 콜백에는
// 「확인 안 된 메일」 검사가 있는데 **이 길에만 없었던** 적이 있다(README 의 9/18 일지).
// 로그인 없이 부를 수 있고 계정을 만드는 길이면 더 그렇다.
//
// 10/1 에 걷어낸 `POST /auth/verify-code` 와 같은 까닭이다.
// 네이티브 로그인을 붙일 날이 오면 **그때 다시 만든다** — 그때는 부르는 데가 있다.

// ─── Naver ────────────────────────────
router.get('/naver', (req, res) => {
  if (!process.env.NAVER_CLIENT_ID) return res.redirect(`${FRONTEND}/login?error=naver_not_configured`);
  const { backendUrl } = getUrls(req);
  const params = new URLSearchParams({
    client_id: process.env.NAVER_CLIENT_ID,
    redirect_uri: `${backendUrl}/api/oauth/naver/callback`,
    response_type: 'code',
    state: startOauth(req, res, { to: safeTo(req.query.to) }),
  });
  res.redirect(`https://nid.naver.com/oauth2.0/authorize?${params}`);
});

router.get('/naver/callback', async (req, res) => {
  const { backendUrl, frontendUrl } = getUrls(req);
  const st = readState(req);
  clearStateCookie(res);
  if (!st) {
    return res.redirect(`${frontendUrl}/login?error=invalid_state`);
  }
  {
    // 취소면 「그만뒀어요」, 고장이면 「실패」다 — `providerDenied` 에 까닭을 적어뒀다
    const denied = providerDenied(req, 'naver');
    if (denied) return res.redirect(`${frontendUrl}/login?error=naver_${denied}`);
  }
  try {
    const { data: tokens } = await axios().post('https://nid.naver.com/oauth2.0/token', null, {
      params: {
        grant_type: 'authorization_code',
        client_id: process.env.NAVER_CLIENT_ID,
        client_secret: process.env.NAVER_CLIENT_SECRET,
        code: req.query.code,
        state: req.query.state,
      },
    });
    const { data: profileRes } = await axios().get('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = profileRes?.response;
    // **메일이 없는 것을 「실패」로 뭉개지 않는다** (2026-10-07). 네이버에서 메일은
    // 선택 동의라 안 하면 이 칸이 비어 온다. 여기서 던지면 `naver_failed` 가 되어
    // 「다시 시도해주세요」를 듣는데, 다시 눌러도 **동의를 켜지 않으면 영영 안 된다.**
    // 메일이 있는지는 `findOrCreateUser` 한 곳에서 보고 `naver_no_email` 로 나간다
    if (!profile) throw new Error('Naver profile missing');
    await finishSocial(res, frontendUrl, 'naver', {
      email: profile.email, nickname: profile.nickname || profile.name, providerUserId: profile.id,
    }, st.to);
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') console.error('OAuth error:', err.message);
    res.redirect(`${frontendUrl}/login?error=${failCode('naver', err)}`);
  }
});

// 「카카오」는 **없다** (2026-10-07 에 넣었다가 그날 뺐다).
//
// 코드도 검사도 다 됐었다 — 뺀 까닭은 기술이 아니라 **본인이 쓰기 불안하다고 했기
// 때문**이다. 되살리려면 이 커밋 둘을 되돌리면 된다. 카카오는 메일을 주고
// `is_email_verified` 까지 주므로 **이 앱에 제일 잘 맞는 제공자**였다.

// ─── Instagram ────────────────────────
//
// **메일을 주지 않는다.** 그래서 콜백 끝에서 `finishSocial` 이 「메일을 묻는
// 걸음」으로 보낸다 (`ASK_EMAIL`). 지어낸 주소로 계정을 만들던 전임 코드는
// 10/07 아침에 걷어냈다 — 까닭은 `ASK_EMAIL` 자리에 적어뒀다.
//
// **알고 둘 것:** 스코프가 `instagram_business_basic` 이다. 인스타의 옛 로그인
// (Basic Display) 이 닫히면서 이것만 남았고, 그래서 **비즈니스 · 크리에이터
// 계정만** 들어온다. 개인 계정으로 누르면 인스타 쪽에서 막는다 — 우리 쪽에서
// 해줄 수 있는 것이 없다.
router.get('/instagram', (req, res) => {
  if (!process.env.INSTAGRAM_APP_ID) return res.redirect(`${FRONTEND}/login?error=instagram_not_configured`);
  const { backendUrl } = getUrls(req);
  const params = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID,
    redirect_uri: `${backendUrl}/api/oauth/instagram/callback`,
    scope: 'instagram_business_basic',
    response_type: 'code',
    state: startOauth(req, res, { to: safeTo(req.query.to) }),
  });
  res.redirect(`https://www.instagram.com/oauth/authorize?${params}`);
});

router.get('/instagram/callback', async (req, res) => {
  const { backendUrl, frontendUrl } = getUrls(req);
  const st = readState(req);
  clearStateCookie(res);
  if (!st) {
    return res.redirect(`${frontendUrl}/login?error=invalid_state`);
  }
  // 취소하고 돌아왔다 — 토큰 교환을 때리지 않는다 (`providerDenied` 에 까닭을 적어뒀다)
  {
    // 취소면 「그만뒀어요」, 고장이면 「실패」다 — `providerDenied` 에 까닭을 적어뒀다
    const denied = providerDenied(req, 'instagram');
    if (denied) return res.redirect(`${frontendUrl}/login?error=instagram_${denied}`);
  }
  try {
    const { data: tokens } = await axios().post('https://api.instagram.com/oauth/access_token',
      new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID,
        client_secret: process.env.INSTAGRAM_APP_SECRET,
        grant_type: 'authorization_code',
        redirect_uri: `${backendUrl}/api/oauth/instagram/callback`,
        // 인스타는 돌려보낼 때 주소 끝에 **`#_` 를 붙인다** (메타 문서가 「떼어내라」고
        // 적어뒀다). 우물 표시 뒤는 서버까지 안 오지만, 어딘가에서 한 번 더 감싸
        // 들어오면 코드에 붙어 온다 — 들어오는 자리에서 떼는 것이 싸다
        code: String(req.query.code || '').replace(/#_$/, ''),
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    // ── 누구인지는 **토큰 응답이 이미 알려준다** ── (2026-10-09)
    //
    // 이 교환의 응답에 `user_id` 가 실려 온다. 전에는 그걸 안 쓰고 `/me` 가 준
    // `user_id` 만 믿어서, **`/me` 의 모양이 바뀌면 로그인 자체가 실패**했다.
    // 메타가 작년에 이 API 를 통째로 갈아엎은 자리다 — 거기에 로그인을 걸지 않는다.
    const providerUserId = tokens?.user_id;
    if (!tokens?.access_token || !providerUserId) throw new Error('Instagram token missing');

    // 이름은 **있으면 좋은 것**이다. 없으면 메일 묻는 화면이 「@누구로 들어왔어요」를
    // 못 쓰는 것뿐이고, 계정은 그대로 만들 수 있다 — 그래서 실패시키지 않는다
    let username = '';
    try {
      const { data: profile } = await axios().get('https://graph.instagram.com/v21.0/me', {
        params: { fields: 'user_id,username', access_token: tokens.access_token },
      });
      username = profile?.username || '';
    } catch (e) {
      if (process.env.NODE_ENV !== 'production') console.error('[instagram] /me 를 못 읽었다 (로그인은 계속한다):', e.message);
    }

    // 메일 칸을 **비워서** 넘긴다 — 인스타는 주지 않는다. 지어내지 않는다
    await finishSocial(res, frontendUrl, 'instagram', {
      email: '', nickname: username, providerUserId,
    }, st.to);
  } catch (err) {
    // ── 인스타의 거절 까닭은 **몸통에 있다** ── (2026-10-09)
    //
    // 열쇠 · 리디렉션 주소가 한 글자만 달라도 인스타는 400 에 `error_message` 로
    // 무엇이 틀렸는지 적어 보낸다. `err.message` 만 찍으면 그게 전부 날아가고
    // 「Request failed with status code 400」만 남는다 — 콘솔을 다시 열어
    // 한 줄씩 대보는 수밖에 없어진다 (10/7 에 네이버에서 그 한 바퀴를 돌았다)
    if (process.env.NODE_ENV !== 'production') {
      console.error('OAuth error:', err.message);
      if (err.response?.data) console.error('[instagram] 인스타가 한 말:', JSON.stringify(err.response.data));
    }
    res.redirect(`${frontendUrl}/login?error=${failCode('instagram', err)}`);
  }
});

// ─── Twitter (X) ──────────────────────
//
// **메일을 주지 않는다** (기본 스코프로는). 「다름 승인」을 따로 받으면 준다는데
// 그건 심사를 거쳐야 하므로, 받기 전까지는 인스타와 같이 **메일을 묻는 걸음**으로 간다.
// 나중에 승인이 나서 메일이 실려 오면 `finishSocial` 이 그대로 통과시킨다 —
// 고칠 데가 없다.
//
// **X 는 PKCE 를 요구한다** — `makePkce` 에 왜 필요한지 적어뒀다.
router.get('/twitter', (req, res) => {
  if (!process.env.TWITTER_CLIENT_ID) return res.redirect(`${FRONTEND}/login?error=twitter_not_configured`);
  const { backendUrl } = getUrls(req);
  const { verifier, challenge } = makePkce();
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.TWITTER_CLIENT_ID,
    redirect_uri: `${backendUrl}/api/oauth/twitter/callback`,
    // `users.read` 만으로는 X 가 거절한다 — `tweet.read` 를 같이 요구한다
    scope: 'users.read tweet.read',
    state: startOauth(req, res, { verifier, to: safeTo(req.query.to) }),
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  res.redirect(`https://x.com/i/oauth2/authorize?${params}`);
});

router.get('/twitter/callback', async (req, res) => {
  const { backendUrl, frontendUrl } = getUrls(req);
  const st = readState(req);
  clearStateCookie(res);
  // `verifier` 는 시작할 때 쿠키에 같이 서명해 넣었다 (주소에는 안 실었다)
  const verifier = st?.verifier;
  if (!st || !verifier) {
    return res.redirect(`${frontendUrl}/login?error=invalid_state`);
  }
  {
    // 취소면 「그만뒀어요」, 고장이면 「실패」다 — `providerDenied` 에 까닭을 적어뒀다
    const denied = providerDenied(req, 'twitter');
    if (denied) return res.redirect(`${frontendUrl}/login?error=twitter_${denied}`);
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: req.query.code,
      redirect_uri: `${backendUrl}/api/oauth/twitter/callback`,
      code_verifier: verifier,
      client_id: process.env.TWITTER_CLIENT_ID,
    });
    // X 는 앱을 둘로 나눈다. **열쇠(SECRET)가 있는 앱**은 아이디·열쇠를 헤더로
    // 보내야 하고, 없는 앱(`Public client`)은 본문의 `client_id` 만으로 받는다.
    // 둘을 섞으면 `invalid_client` 로 떨어진다 — 그래서 있을 때만 헤더를 붙인다
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (process.env.TWITTER_CLIENT_SECRET) {
      const basic = Buffer.from(
        `${process.env.TWITTER_CLIENT_ID}:${process.env.TWITTER_CLIENT_SECRET}`
      ).toString('base64');
      headers.Authorization = `Basic ${basic}`;
    }
    const { data: tokens } = await axios().post('https://api.x.com/2/oauth2/token', body, { headers });
    const { data: me } = await axios().get('https://api.x.com/2/users/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = me?.data;
    if (!profile || !profile.id) throw new Error('Twitter profile missing');
    // 승인을 받은 앱이면 `confirmed_email` 이 실려 온다. 없으면 빈 칸으로 넘어가고
    // `finishSocial` 이 묻는 걸음으로 보낸다
    await finishSocial(res, frontendUrl, 'twitter', {
      email: profile.confirmed_email || '',
      nickname: profile.username || profile.name,
      providerUserId: profile.id,
    }, st.to);
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') console.error('OAuth error:', err.message);
    res.redirect(`${frontendUrl}/login?error=${failCode('twitter', err)}`);
  }
});

// 「페이스북」은 **없다** (2026-10-07 에 걷어냈다).
//
// 길은 멀쩡했다 — 그날 아침에 지어낸 메일을 걷어내고 까닭 갈래까지 붙여뒀다.
// 뺀 까닭은 **고른 셋이 네이버 · 인스타 · X** 이기 때문이고, 쓰지 않는 길을 두면
// 고칠 때 잊히기 때문이다(10/2 에 `POST /google/code` 를 걷어낸 것과 같은 까닭).
//
// 되살리려면 이 커밋을 되돌린다. 페북은 `email` 에 동의하면 메일을 주므로
// 인스타 · X 와 달리 **묻는 걸음이 필요 없다.**

// ─── 메일을 받는 걸음 ─────────────────
//
// 인스타 · X 로 들어왔지만 메일이 없는 사람이 여기로 온다. 화면은 `/oauth/email`.
//
// **어떻게 안전한가** — 세 가지가 한꺼번에 맞아야 계정이 생긴다.
//
//   1. **그 브라우저가 방금 제공자를 거쳐 왔는가** — httpOnly 쪽지(`sb_social`)를
//      서버가 발급한 것과 맞춘다. 쪽지 없이 이 길을 부르면 아무 일도 안 일어난다
//   2. **적은 메일의 주인인가** — 인증번호. 가입과 **같은 틀**이다(`checkCode`)
//   3. **15분 안인가** — 그 사이가 지나면 다시 로그인부터
//
// **이미 쓰는 메일이면 그 계정으로 들어간다** (새로 만들지 않는다). 번호가 맞았다는
// 것은 그 주소의 주인이라는 뜻이고, 이 앱은 이메일 하나로 계정을 잇는다 —
// 여기서 새 계정을 만들면 **같은 사람의 기록이 둘로 갈라진다.**
router.post('/email', async (req, res) => {
  const token = req.cookies?.[PENDING_COOKIE];
  const row = token ? db.getSocialPending(sha256(token)) : null;
  if (!row) {
    clearPendingCookie(res);
    // ── **401 로 답하면 안 된다** ── (2026-10-07, 코드 검토에서 잡혔다)
    //
    // 처음에 401 로 적었다. 뜻으로는 맞는 말 같았는데, **앱 전체가 401 을 「세션이
    // 끊겼다」로 읽는다** — `api/client.js` 가 모든 401 을 가로채서 토큰 갱신을
    // 해보고, 실패하면 **「세션이 만료되었어요」를 띄우며 통째로 새로고침**한다.
    //
    // 그런데 이 길로 오는 사람은 **세션을 가진 적이 없다.** 인스타 · X 로 막
    // 들어와 메일을 적고 있던 사람이다. 15분이 지나 제출하면 —
    //
    //   ① 갱신 쪽지가 없으니 `/auth/refresh` 가 401
    //   ② 화면이 **하드 리로드**로 `/login` 에 떨어진다
    //   ③ 가진 적도 없는 「세션이 만료되었어요」를 읽는다
    //
    // 게다가 화면이 `restart` 를 보고 부드럽게 안내하려고 적어둔 길
    // (`OauthEmailPage` 의 `res?.restart`)은 **영영 안 지난다** — 가로채는 쪽이
    // 원래 응답이 아니라 갱신 실패를 돌려주기 때문이다.
    //
    // **410 Gone 이 맞는 말이다** — 그 쪽지가 있었는데 지금은 없다는 뜻이고,
    // 가로채는 자리를 건드리지 않는다.
    return res.status(410).json({ error: '시간이 지났어요. 다시 로그인해주세요', restart: true });
  }
  const { email, code } = req.body || {};
  if (!email || !isValidEmail(email)) {
    return res.status(400).json({ error: '올바른 이메일을 입력해주세요' });
  }
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ error: '이메일로 받은 인증번호를 입력해주세요' });
  }
  const bad = checkCode(email, code);
  if (bad) return res.status(bad.status).json({ error: bad.error });
  try {
    // 번호가 맞았다 = **그 주소의 주인이다.** 그래서 `emailVerified: true` 다 —
    // 제공자가 확인해 준 것이 아니라 **우리가 직접 확인했다**
    // 번호를 물어 확인한 길이라 메일은 믿을 수 있다. **그 길의 고유 번호도 같이 적어둔다** —
    // 메일을 묻는 걸음에서 이미 들고 있었다(`putSocialPending` 의 `providerUserId`)
    const info = await findOrCreateUser(email, row.nickname, row.provider,
      { emailVerified: true, providerId: row.providerUserId });
    // 쓰고 난 것은 **둘 다** 버린다. 번호를 남기면 그 번호로 또 들어올 수 있다
    db.clearSocialPending(sha256(token));
    db.clearVerifyCode(email);
    clearPendingCookie(res);
    setAuthCookies(res, info.user);
    res.json({
      ok: true, nickname: info.nickname, email: info.email,
      created: info.created, restored: info.restored,
    });
  } catch (err) {
    // ── ★ **막힘은 「계정을 만들지 못했어요」가 아니다** ── (2026-11-30 · 벼림)
    //
    //   `issueTokens` 가 막힌 사람에게 던진다(`utils/loginBlock`). 이 `catch` 가
    //   그것을 400 으로 덮으면 **까닭이 사라지고 말까지 틀린다** — 계정은 이미 있다.
    //   비밀번호 길이 주는 그 말을 **그대로** 준다(판정도 말도 한 손에서 온다).
    if (err && err.loginBlock) {
      try {
        require('./security').addLog('login_blocked',
          // **메일은 안 적는다** — 기록에 친 그대로 남기지 않는 그 선이다(11/26 안전 ⑥)
          `${row.provider} 메일 확인 로그인 거절(${err.loginBlock.body.code})`);
      } catch { /* 기록은 곁일이다 */ }
      return res.status(err.loginBlock.status).json(err.loginBlock.body);
    }
    if (process.env.NODE_ENV !== 'production') console.error('OAuth email error:', err.message);
    res.status(400).json({ error: '계정을 만들지 못했어요. 다시 시도해주세요' });
  }
});

module.exports = router;

// 검사가 떼어 쓴다 (`npm run check`). 라우터를 띄우지 않고 이 둘만 돌려본다 —
// 구글 열쇠가 없는 자리에서도 볼 수 있는 것은 봐둔다
module.exports.successUrl = successUrl;
module.exports.findOrCreateUser = findOrCreateUser;
module.exports.failCode = failCode;
module.exports.ASK_EMAIL = ASK_EMAIL;
