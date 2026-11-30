// **CSRF 가 진짜 막는가 — 진짜 HTTP 로** (2026-11-30 · 정석)
//
//   node scripts/check-csrfhttp.cjs          (포트를 쓴다 — `npm run apis` 가 돈다)
//   node scripts/check-csrfhttp.cjs --되돌려   옛 꼴을 사본에 먹여 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// 9/15 자체 침투 테스트가 **`/api/auth/` 를 통째로 건너뛰던 것**을 잡았다(닉네임을
// CSRF 없이 바꿀 수 있었다). 벼림이 11/30 에 그 교훈을 지키는 자(`check-csrfskip`)를
// 세웠는데 **글자로만 본다** — 건너뛰는 목록과 그 `if` 한 줄을 읽는다.
//
// 그 가운데 **글자로는 끝까지 못 보는 것 하나**가 있다 —
//
//     if (!req.cookies?.sb_access && req.headers.authorization?.startsWith('Bearer '))
//
// 「Bearer 가 있으면 통과」로 두면 안 되는 까닭이 그 줄 위에 적혀 있다: **인증 쿠키가
// 같이 붙어 있으면 `auth` 미들웨어가 쿠키를 먼저 쓰므로, 아무 값이나 담은 Bearer
// 헤더 하나로 CSRF 검사만 건너뛰고 남의 자격으로 요청이 나간다.** 그래서 `!쿠키` 가
// 앞에 붙어 있다. **그 한 글자(`!`)가 지키는 것**이라, 그것이 정말 막는지는
// **쿠키와 헤더를 같이 실어 보내 봐야** 안다.
//
// ── 무엇을 보는가 (진짜 서버 · 임시 DB) ──
//
//   ① 쿠키 + 맞는 `X-CSRF-Token` → 통과 (사람이 쓰는 길이 막히면 더 큰 버그다)
//   ② 쿠키 + 토큰 없음 · ③ 쿠키 + 틀린 토큰 → 403
//   ④ ★ **쿠키 + 아무 값 Bearer** → **403** (Bearer 로 건너뛰지 못한다)
//   ⑤ Bearer 만 (쿠키 없음) → 통과 (안드로이드 앱이 그 길이다)
//   ⑥ 건너뛰는 길(`/auth/login`)은 쿠키가 있어도 토큰 없이 통과
//   ⑦ ★ 그 **접두사로 되돌아가지 않았는가** — `/auth/nickname` 은 로그인 뒤 길이라
//      CSRF 를 타야 한다(9/15 에 뚫린 바로 그 자리다)
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, '.check-csrfhttp.json');
const 되돌려 = process.argv.includes('--되돌려');
const PW = 'csrfhttp12345';
const 메일 = 'csrf@csrfhttp.local';
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';

const 치운다 = require('./_tmpdb.cjs')(TMP);
치운다();

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 되돌리기는 **트리를 안 건드린다** — 사본에 옛 꼴을 먹인다 ──
let SRC = path.join(ROOT, 'src');
let 사본 = null;
if (되돌려) {
  // 사본은 **트리 안**에 둬야 한다 — 밖에 두면 꾸러미를 못 찾아 서버가 안 뜬다
  사본 = path.join(ROOT, '.csrfhttp-old-src');
  fs.rmSync(사본, { recursive: true, force: true });
  fs.cpSync(SRC, 사본, { recursive: true });
  const f = path.join(사본, 'index.js');
  let s = fs.readFileSync(f, 'utf8');
  // 옛 꼴: **「Bearer 가 있으면 통과」** — 쿠키를 안 봤다. 그 한 글자(`!`)를 떼는 것이
  // 9/15 에 뚫렸던 그 꼴이다. 글이 다르면 **거짓 되돌림**이라 그 자리에서 멈춘다
  const 전 = s;
  s = s.replace(
    "if (!req.cookies?.sb_access && req.headers.authorization?.startsWith('Bearer ')) return next();",
    "if (req.headers.authorization?.startsWith('Bearer ')) return next();",
  );
  if (s === 전) {
    console.log('FAIL 되돌릴 자리를 못 찾았다 — 이 자를 손봐야 한다 (그 `if` 줄이 바뀌었다)');
    process.exit(1);
  }
  fs.writeFileSync(f, s);
  SRC = 사본;
  console.log('※ 옛 꼴을 사본에 먹였다 (`!쿠키` 를 떼었다) — **빨개져야 한다**\n');
}

let child = null;
let PORT = 0;
let BASE = '';
function 띄운다() {
  child = spawn(process.execPath, [path.join(SRC, 'index.js')], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), DB_FILE: TMP, NODE_ENV: 'test',
      TRUST_PROXY: 'private', DEV_ECHO_CODE: '1',
      JWT_SECRET: 'check-csrfhttp-fixed-secret-0123456789ab',
      VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.적힌것 = [];
  child.stdout.on('data', (d) => child.적힌것.push(String(d)));
  child.stderr.on('data', (d) => child.적힌것.push(String(d)));
}
async function 내린다() {
  if (!child) return;
  const d = new Promise((r) => child.once('exit', r));
  child.kill(); child = null; await d;
}
async function 뜰때까지(ms = 25000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if ((await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(2500) })).ok) return true; } catch { /* 아직 */ }
    await sleep(250);
  }
  return false;
}
let ipSeq = 0;
async function call(method, url, { body, token, cookie, csrf } = {}) {
  const headers = {
    'Content-Type': 'application/json', 'User-Agent': UA,
    'X-Forwarded-For': `198.51.100.${(ipSeq += 1) % 150 + 60}`,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const res = await fetch(BASE + url, {
    method, headers, redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  let json = null;
  try { json = JSON.parse(await res.text()); } catch { /* 글일 수 있다 */ }
  return { status: res.status, body: json, 쿠키: res.headers.getSetCookie?.() || [] };
}
const 끝내기 = async (code) => {
  await 내린다();
  await sleep(300);
  치운다();
  if (사본) fs.rmSync(사본, { recursive: true, force: true });
  process.exit(code);
};

(async () => {
  // ★ **빈 포트는 묶어 봐서 고른다.** `/api/health` 로 물어 「안 답하면 빈 것」으로
  // 보면, **우리 앱이 아닌 것이 쓰고 있는 포트**를 빈 줄 알고 집는다 —
  // 11/30 에 5040 에서 `EADDRINUSE` 로 「서버가 안 떴다」를 받았다
  PORT = await new Promise((resolve) => {
    const net = require('net');
    const 다음 = (p) => {
      if (p > 5080) return resolve(0);
      const s = net.createServer();
      s.once('error', () => 다음(p + 1));
      s.once('listening', () => s.close(() => resolve(p)));
      s.listen(p, '0.0.0.0');
    };
    다음(5040);
  });
  if (!PORT) { console.log('FAIL 빈 포트가 없다'); process.exit(1); }
  BASE = `http://127.0.0.1:${PORT}/api`;
  띄운다();
  if (!await 뜰때까지()) {
    console.log('FAIL 서버가 안 떴다 — 포트 ' + PORT);
    console.log((child?.적힌것 || []).join('').slice(0, 700));
    await 끝내기(1);
  }

  // 계정 하나 — 그리고 **로그인으로 쿠키 한 벌**을 받는다
  const s = await call('POST', '/auth/send-code', { body: { email: 메일 } });
  const reg = await call('POST', '/auth/register', {
    body: {
      email: 메일, password: PW, nickname: '시험', username: 'csrfhttper', code: s.body?.code,
    },
  });
  if (!reg.body?.token) { console.log('FAIL 가입 실패 — ' + JSON.stringify(reg.body)); await 끝내기(1); }
  const 로그인 = await call('POST', '/auth/login', { body: { email: 메일, password: PW } });
  const 쿠키들 = (로그인.쿠키 || []).map((c) => c.split(';')[0]);
  const 쿠키 = 쿠키들.join('; ');
  const csrf = (쿠키들.find((c) => c.startsWith('sb_csrf=')) || '').split('=')[1];
  const 토큰 = 로그인.body?.token;
  ok('로그인이 쿠키 한 벌과 CSRF 값을 준다',
    [로그인.status, /sb_access=/.test(쿠키), !!csrf, !!토큰], [200, true, true, true]);
  if (!csrf || !토큰) { console.log('   (CSRF 쿠키를 못 받아 더 못 본다)'); await 끝내기(1); }

  // 과녁은 **로그인 뒤 길**이고 **해 없는 것**을 고른다 — `PUT /auth/sex` 에 `null`
  const 길 = '/auth/sex';
  const 몸 = { sex: null };

  console.log('\n── 쿠키로 들어온 요청 ──');
  const 판1 = await call('PUT', 길, { body: 몸, cookie: 쿠키, csrf });
  ok('① 쿠키 + 맞는 토큰 → 통과', 판1.status, 200);
  const 판2 = await call('PUT', 길, { body: 몸, cookie: 쿠키 });
  ok('② 쿠키 + 토큰 없음 → 403', [판2.status, 판2.body?.error], [403, 'CSRF token mismatch']);
  const 판3 = await call('PUT', 길, { body: 몸, cookie: 쿠키, csrf: 'wrong-token-value' });
  ok('③ 쿠키 + 틀린 토큰 → 403', 판3.status, 403);

  console.log('\n── ★ 쿠키 + 아무 값 Bearer (9/15 교훈의 그 한 글자) ──');
  const 판4 = await call('PUT', 길, { body: 몸, cookie: 쿠키, token: 'anything-at-all' });
  ok('④ ★ **Bearer 로 CSRF 를 건너뛰지 못한다**', [판4.status, 판4.body?.error], [403, 'CSRF token mismatch']);
  // 진짜 토큰이어도 마찬가지다 — **쿠키가 붙어 있으면** 그 길은 CSRF 를 탄다
  const 판4b = await call('PUT', 길, { body: 몸, cookie: 쿠키, token: 토큰 });
  ok('  진짜 Bearer 를 넣어도 쿠키가 있으면 막는다', 판4b.status, 403);
  // 쿠키 중 **`sb_access` 만** 있어도 막아야 한다 (가르는 것이 그 쿠키다)
  const 판4c = await call('PUT', 길, {
    body: 몸, cookie: 쿠키들.find((c) => c.startsWith('sb_access=')), token: 'anything-at-all',
  });
  ok('  `sb_access` 하나만 붙어도 막는다', 판4c.status, 403);

  console.log('\n── 쿠키 없이 Bearer 만 (안드로이드 앱의 길) ──');
  const 판5 = await call('PUT', 길, { body: 몸, token: 토큰 });
  ok('⑤ Bearer 만 → 통과 (브라우저가 알아서 안 붙인다)', 판5.status, 200);
  const 판5b = await call('PUT', 길, { body: 몸, token: 'anything-at-all' });
  ok('  아무 값 Bearer 는 **인증에서** 막힌다 (CSRF 가 아니라)', 판5b.status, 401);

  console.log('\n── 건너뛰는 길과 그 접두사 ──');
  const 판6 = await call('POST', '/auth/login', { body: { email: 메일, password: PW }, cookie: 쿠키 });
  ok('⑥ `/auth/login` 은 쿠키가 있어도 토큰 없이 통과 (로그인 전 길이다)', 판6.status, 200);
  const 판7 = await call('PUT', '/auth/nickname', { body: { nickname: '바꿔본다' }, cookie: 쿠키 });
  ok('⑦ ★ `/auth/nickname` 은 CSRF 를 탄다 — **9/15 에 뚫린 그 자리다**',
    [판7.status, 판7.body?.error], [403, 'CSRF token mismatch']);
  const 판7b = await call('PUT', '/auth/nickname', { body: { nickname: '바꿔본다' }, cookie: 쿠키, csrf });
  ok('  맞는 토큰이면 바뀐다 (사람 길은 막지 않는다)', 판7b.status, 200);
  const 판7c = await call('POST', '/auth/delete', { body: { password: PW }, cookie: 쿠키 });
  ok('  `/auth/delete` 도 CSRF 를 탄다 (계정을 지우는 길이다)', 판7c.status, 403);

  console.log('');
  if (bad) {
    console.log(`FAIL ${bad}건`);
    if (되돌려) console.log('※ 되돌려서 빨개진 것이다 — **그 한 글자(`!`)가 그것을 막고 있다**');
  } else {
    console.log(되돌려
      ? '★ 되돌렸는데 **통과했다** — 이 자는 그 한 글자를 안 보고 있다'
      : 'CSRF 가 진짜로 막는다 (쿠키 + 아무 값 Bearer 까지 받아봤다)');
  }
  await 끝내기(되돌려 ? (bad ? 0 : 1) : (bad ? 1 : 0));
})();
