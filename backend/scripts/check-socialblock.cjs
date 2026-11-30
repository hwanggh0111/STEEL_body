// **막힌 계정이 소셜로 들어오면 열쇠를 받는가 — 진짜 HTTP 로** (2026-11-30 · 정석)
//
//   node scripts/check-socialblock.cjs          (포트를 쓴다 — `npm run apis` 가 돈다)
//   node scripts/check-socialblock.cjs --되돌려   옛 꼴을 사본에 먹여 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// 11/30 에 「막힌 계정이 **비밀번호 로그인**으로 그냥 들어오던 것」을 고치고(`0c9b94a`),
// 그 「같은 류의 나머지」로 **소셜 두 길**이 나왔다(`5914ade` — 제공자 콜백과 메일 번호
// 길이 가림 없이 `setAuthCookies` 를 불렀다). 고친 쪽은 **단위 + 글자**로 멈췄다 —
// 제공자 콜백을 흉내 낼 길이 없어서다.
//
// 그런데 **사람이 겪는 그 자리는 「열쇠 세 장이 응답에 실려 나가는가」**이고,
// 그것은 **진짜 HTTP** 로만 보인다. 제공자만 `--require` 로 가짜를 끼우면
// (`scripts/_fakeprovider.cjs`) 서버는 진짜로 뜨고 나머지는 전부 진짜 코드다.
//
// 되돌려 보면 그 재현이 그대로 나온다 — 막힌 사람이 `sb_access` · `sb_refresh` ·
// `sb_csrf` **세 장을 받고 성공 화면까지 간다.** 그 뒤 미들웨어가 403 을 주니
// 그 사람 눈에는 **빈 화면과 오류만** 남는다.
//
// ── 무엇을 보는가 ──
//
//   ① 제공자 콜백 — 막힌 사람에게 열쇠를 안 주고, 까닭을 달아 로그인으로 돌려보낸다
//   ② **메일을 안 주는 제공자**(X)의 묻는 걸음 → `POST /api/oauth/email`. 거기도
//      열쇠를 찍는 자리다. **구글로는 이 길을 열 수 없다** — 구글은 메일을 늘
//      주므로 없으면 오류로 간다(`google_no_email`). 메일을 안 주는 쪽은
//      `ASK_EMAIL` 에 적힌 둘(인스타 · X)이고, 인스타는 접었다
//   ③ 멀쩡한 사람은 **그대로 들어온다** — 가림이 사람을 막으면 그게 더 큰 버그다
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const ROOT = require('path').join(__dirname, '..');

const TMP = path.join(ROOT, '.check-socialblock.json');
const 되돌려 = process.argv.includes('--되돌려');
const PW = 'socialhttp12345';
const 막힐메일 = 'blockedsocial@fake.local';
const 멀쩡메일 = 'goodsocial@fake.local';
const ADMIN = 'boss@fake.local';
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 치우는 것은 **공용 손**을 쓴다 (`check-tidy` 가 그것을 지킨다) — 제 목록을 들고
// 있으면 꼴이 하나 빠지고(`.writing.sync`), 끊겼을 때 트리에 찌꺼기가 남는다.
// 11/30 에 제 목록으로 적었다가 `check-tidy` 가 바로 짚었다
const 치운다 = require('./_tmpdb.cjs')(TMP);

// ── 되돌리기는 **트리를 안 건드린다** — 사본에 옛 꼴을 먹인다 ──
let SRC = path.join(ROOT, 'src');
let 사본 = null;
if (되돌려) {
  // ★ 사본은 **트리 안**에 둔다 — 밖에 두면 `node_modules` 를 못 찾아 서버가 안 뜬다
  // (11/30 에 그래서 「안 떴다」를 두 판 받았다). 끝에 지운다
  사본 = path.join(ROOT, '.socialblock-old-src');
  fs.rmSync(사본, { recursive: true, force: true });
  fs.cpSync(SRC, 사본, { recursive: true });
  const f = path.join(사본, 'utils', 'tokens.js');
  let s = fs.readFileSync(f, 'utf8');
  // 옛 꼴: **열쇠를 찍는 자리가 막힘을 안 봤다.** 벼림의 그 던지기 다섯 줄만
  // 정확히 뺀다 — 통째로 긁으면 파일이 깨지고, 그러면 「빨개졌다」가 **고침을
  // 되돌려서인지 내가 깨뜨려서인지** 구별되지 않는다 (11/30 에 그렇게 한 판 돌았다)
  const 전 = s;
  const 뺄것 = new RegExp(
    '[ \\t]*const 막힘 = loginBlockOf\\(user\\);\\r?\\n'
    + '[ \\t]*if \\(막힘\\) \\{\\r?\\n'
    + '(?:[^\\n]*\\r?\\n){3}'
    + '[ \\t]*\\}\\r?\\n',
  );
  s = s.replace(뺄것, '');
  if (s === 전) {
    // 글이 다르면 **거짓 되돌림**이다 — 그대로 돌리면 「통과」가 거짓이 된다
    console.log('FAIL 되돌릴 자리를 못 찾았다 — 이 자를 손봐야 한다 (tokens.js 가 바뀌었다)');
    process.exit(1);
  }
  fs.writeFileSync(f, s);
  SRC = 사본;
  console.log('※ 옛 꼴을 사본에 먹였다 — **빨개져야 한다**\n');
}

let child = null;
let PORT = 0;
let BASE = '';
function 띄운다(prod, 메일, 더 = {}) {
  child = spawn(process.execPath, ['--require', path.join(__dirname, '_fakeprovider.cjs'), path.join(SRC, 'index.js')], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), DB_FILE: TMP,
      NODE_ENV: prod ? 'production' : 'test',
      TRUST_PROXY: 'private',
      JWT_SECRET: 'socialhttp-fixed-secret-0123456789abcd',
      ADMIN_EMAIL: ADMIN,
      VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '',
      // 가짜 제공자를 켠다
      GOOGLE_CLIENT_ID: 'fake-client', GOOGLE_CLIENT_SECRET: 'fake-secret',
      FRONTEND_URL: 'http://127.0.0.1:5173',
      FAKE_EMAIL: 메일,
      ...(prod ? {} : { DEV_ECHO_CODE: '1' }),
      ...더,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.적힌것 = [];
  child.stdout.on('data', (d) => child.적힌것.push(String(d)));
  child.stderr.on('data', (d) => child.적힌것.push(String(d)));
}
async function 내린다() {
  if (!child) return '';
  const done = new Promise((r) => child.once('exit', r));
  const c = child; child = null;
  c.kill();
  await done;
  return c.적힌것.join('');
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
const nextIp = () => `198.51.100.${(ipSeq += 1) % 170 + 40}`;
async function call(method, url, body, token, cookie = null, redirect = 'manual') {
  const headers = { 'Content-Type': 'application/json', 'X-Forwarded-For': nextIp(), 'User-Agent': UA };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + url, {
    method, headers, redirect,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  let json = null; let text = '';
  try { text = await res.text(); json = JSON.parse(text); } catch { /* 글일 수 있다 */ }
  return {
    status: res.status, body: json, text,
    위치: res.headers.get('location') || '',
    쿠키: res.headers.getSetCookie?.() || [],
  };
}
const 열쇠쿠키 = (쿠키들) => 쿠키들
  .map((c) => c.split('=')[0])
  .filter((n) => /^sb_(access|refresh|csrf)/.test(n));

(async () => {
  치운다();
  for (let p = 4985; p <= 5000; p += 1) {
    try { await fetch(`http://127.0.0.1:${p}/api/health`, { signal: AbortSignal.timeout(400) }); } catch { PORT = p; break; }
  }
  BASE = `http://127.0.0.1:${PORT}/api`;

  // ── ① 판을 만든다 (시험 모드 — 배포판은 번호를 안 알려준다) ──
  띄운다(false, 막힐메일);
  if (!await 뜰때까지()) { console.log('FAIL 서버가 안 떴다'); process.exit(1); }
  const 가입 = async (email) => {
    const s = await call('POST', '/auth/send-code', { email });
    const code = s.body?.code;
    if (!code) return null;
    const r = await call('POST', '/auth/register', {
      email, password: PW, nickname: '시험',
      username: 'sh' + email.replace(/[^a-z0-9]/g, '').slice(0, 12), code,
    });
    return r.body?.token || null;
  };
  const boss = await 가입(ADMIN);
  const 막힐이 = await 가입(막힐메일);
  const 멀쩡이 = await 가입(멀쩡메일);
  await sleep(2500);                       // 모아 쓰기를 기다린다 (윈도는 kill 에 손이 안 돈다)
  if (!boss || !막힐이 || !멀쩡이) { console.log('FAIL 판을 못 만들었다'); await 내린다(); 치운다(); process.exit(1); }
  const 사람들 = (await call('GET', '/security/users', undefined, boss)).body;
  const id막힐 = (사람들 || []).find((u) => u.email === 막힐메일)?.id;
  const 막기 = await call('POST', `/security/block-user/${id막힐}`, {}, boss);
  await sleep(2000);
  ok('판을 세우고 한 사람을 막았다', [typeof id막힐, 막기.status], ['number', 200]);
  await 내린다();
  await sleep(700);

  // ── ② 막힌 사람으로 **소셜 한 바퀴** (진짜 HTTP) ──
  console.log('\n── 막힌 계정이 구글로 들어오면 ── (진짜 HTTP · 제공자만 가짜)');
  띄운다(false, 막힐메일);
  if (!await 뜰때까지()) { console.log('FAIL 서버가 안 떴다'); 치운다(); process.exit(1); }
  const 시작 = await call('GET', '/oauth/google');
  const state = new URL(시작.위치).searchParams.get('state');
  const 상태쿠키 = (시작.쿠키 || []).map((c) => c.split(';')[0]).join('; ');
  ok('구글로 보내준다 (state 와 쿠키를 쥔다)',
    [시작.status, /accounts\.google\.com/.test(시작.위치), !!state, /sb_oauth/.test(상태쿠키)],
    [302, true, true, true]);

  const 콜백 = await call('GET', `/oauth/google/callback?code=fake-code&state=${state}`, undefined, null, 상태쿠키);
  const 받은열쇠 = 열쇠쿠키(콜백.쿠키 || []);
  ok('★ 막힌 사람에게 **열쇠를 안 준다**', 받은열쇠, []);
  ok('★ 로그인 화면으로 **까닭을 달아** 돌려보낸다',
    [콜백.status, /\/login\?error=blocked/.test(콜백.위치)], [302, true]);
  // 성공은 `?oauth=success` 로 돌려보낸다(`successUrl`) — **그 글자**로 본다.
  // 11/30 에 처음엔 `oauth/success` 를 찾아서 **되돌려도 통과**했다 — 제 몫을 못 하는
  // 줄은 통과가 아니라 장식이다
  ok('  성공 쪽으로 안 보낸다', /oauth=success/.test(콜백.위치), false);
  await 내린다();
  await sleep(700);

  // ── ②-2 **메일을 안 주는 제공자**의 묻는 걸음 → `POST /api/oauth/email` ──
  //
  // 인스타 · X 는 메일을 안 준다. 그때 앱은 **계정을 만들지 않고** 메일을 묻는 걸음으로
  // 보내고(`/oauth/email`), 그 답을 받는 길이 또 **열쇠를 찍는 자리**다.
  // 고친 쪽이 「HTTP 로 받아볼 수 있을 것」이라 넘긴 자리다
  console.log('\n── 메일을 안 주는 제공자로 들어와 **번호를 맞게 대면** ──');
  // ★ **제공자 번호를 새로 준다.** ② 에서 그 번호가 이 계정에 묶였으므로(`linkProvider`),
  // 같은 번호로 또 들어오면 메일을 묻지 않고 바로 그 계정을 찾는다 — 묻는 걸음이
  // 안 열린다(11/30 에 그래서 410 을 받았다)
  띄운다(false, 막힐메일, {
    FAKE_NO_EMAIL: '1', FAKE_PROVIDER_ID: 'fake-noemail-9999',
    TWITTER_CLIENT_ID: 'fake-x-client', TWITTER_CLIENT_SECRET: 'fake-x-secret',
  });
  if (!await 뜰때까지()) { console.log('FAIL 서버가 안 떴다'); 치운다(); process.exit(1); }
  const 시작3 = await call('GET', '/oauth/twitter');
  const state3 = new URL(시작3.위치).searchParams.get('state');
  const 상태쿠키3 = (시작3.쿠키 || []).map((c) => c.split(';')[0]).join('; ');
  const 콜백3 = await call('GET', `/oauth/twitter/callback?code=fake-code&state=${state3}`, undefined, null, 상태쿠키3);
  const 묻는쿠키 = (콜백3.쿠키 || []).map((c) => c.split(';')[0]).filter((c) => c.startsWith('sb_social')).join('; ');
  ok('메일을 묻는 걸음으로 보낸다 (계정을 안 만든다)',
    [/\/oauth\/email\?/.test(콜백3.위치), !!묻는쿠키, 열쇠쿠키(콜백3.쿠키 || [])],
    [true, true, []]);
  // 그 사람의 메일로 **맞는 번호**를 받아 댄다
  const 번호 = (await call('POST', '/auth/send-code', { email: 막힐메일 })).body?.code;
  const 메일길 = await call('POST', '/oauth/email', { email: 막힐메일, code: 번호 }, null, 묻는쿠키);
  ok('번호는 받았다', typeof 번호, 'string');
  ok('★ 막힌 사람은 **그 길로도** 열쇠를 못 받는다',
    [메일길.status, 메일길.body?.code, 열쇠쿠키(메일길.쿠키 || [])], [403, 'blocked', []]);
  await 내린다();
  await sleep(700);

  // ── ③ 멀쩡한 사람은 **그대로 들어온다** (가림이 사람을 막지 않는다) ──
  console.log('\n── 멀쩡한 계정은 구글로 들어오는가 ──');
  띄운다(false, 멀쩡메일);
  if (!await 뜰때까지()) { console.log('FAIL 서버가 안 떴다'); 치운다(); process.exit(1); }
  const 시작2 = await call('GET', '/oauth/google');
  const state2 = new URL(시작2.위치).searchParams.get('state');
  const 상태쿠키2 = (시작2.쿠키 || []).map((c) => c.split(';')[0]).join('; ');
  const 콜백2 = await call('GET', `/oauth/google/callback?code=fake-code&state=${state2}`, undefined, null, 상태쿠키2);
  const 받은열쇠2 = 열쇠쿠키(콜백2.쿠키 || []);
  ok('멀쩡한 사람은 열쇠를 받는다', 받은열쇠2.length >= 2, true);
  ok('  성공 쪽으로 보낸다', [콜백2.status, /oauth=success/.test(콜백2.위치), /error=blocked/.test(콜백2.위치)], [302, true, false]);
  const 적힌것 = await 내린다();
  await sleep(500);

  치운다();
  if (사본) fs.rmSync(사본, { recursive: true, force: true });
  const 터진것 = String(적힌것).split('\n').filter((l) => /FATAL|unhandled|Cannot read|TypeError/i.test(l)).slice(0, 4);
  if (터진것.length) { console.log('\n── 서버가 적은 것 ──'); for (const l of 터진것) console.log('   ' + l.trim().slice(0, 120)); }

  console.log('');
  if (bad) {
    console.log(`FAIL ${bad}건`);
    if (되돌려) console.log('※ 되돌려서 빨개진 것이다 — **벼림의 고침이 그 자리를 막고 있다**');
  } else {
    console.log(되돌려
      ? '★ 되돌렸는데 **통과했다** — 내 되돌림이 그 고침을 안 건드린 것이다'
      : '막힌 계정은 소셜로도 열쇠를 못 받는다 (진짜 HTTP 로 확인)');
  }
  process.exit(되돌려 ? (bad ? 0 : 1) : (bad ? 1 : 0));
})();
