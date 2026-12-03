// **막힌 · 정지된 계정이 로그인 자리에서 막히는가** (2026-11-30 · 정석)
//
//   node scripts/check-loginblock.cjs          (npm run check 가 찾아서 돈다)
//   node scripts/check-loginblock.cjs --되돌려   옛 꼴을 먹여 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// **자가 있었는데도 못 잡았다.** `check-admin-api` 가 「막힌 사람은 들어오지 못한다」를
// 보고 있었는데, 그것이 본 것은 **이미 손에 들고 있던 토큰**(`GET /auth/me`)이다 —
// 그 토큰은 `middleware/auth` 가 403 으로 막는다. 그런데 **`POST /auth/login` 자체는
// 아무도 안 봤다.** 11/30 에 12/1 라이브 전수를 앞두고 깔 목록을 **진짜 HTTP** 로
// 깔다가 잡았다: 막힌 사람이 맞는 비밀번호를 대면 **200 과 토큰을 받는다.**
//
// 무엇이 틀어지나 —
//   · 화면은 200 을 받아 **들어간 꼴**이 되고, 그다음 부름마다 403 이 된다. 막힌
//     까닭을 **로그인 자리에서 한 번도 못 듣는다** — `middleware/auth` 가 2026-10-24 에
//     적어둔 그 되풀이(「로그인은 정지를 안 보니 또 들어가고, 다시 403」)의 **뿌리**다
//   · **지우기 예약이 조용히 취소됐다** (`cancelUserDeletion` 이 가림보다 먼저 돌았다) —
//     막힌 계정이 로그인 한 번으로 지우기를 되돌렸고, 기록에는 「본인이 되살렸다」로 남았다
//   · 갱신 열쇠(refresh)까지 발급됐고, `/auth/refresh` 는 `is_banned` 만 봤다 —
//     막힌 계정의 열쇠가 **계속 새 토큰을 찍어냈다**
//
// ★ **같은 류의 나머지도 같이 닫았다** — `ADMIN_EMAIL` 자동 승격이 `role !== 'admin'`
// 만 보고 `'blocked'` 을 **`'admin'` 으로 덮어 막힘을 지웠다.** 소셜 길은 11/26 에
// (`routes/oauth.js`) 이 가림을 달았고 그 주석이 **「비밀번호 로그인으로만 승격한다」**
// 고 적어뒀는데, 정작 그 비밀번호 길에는 가림이 없었다. 「한쪽만 고쳐지는 꼴」이다.
//
// ── 무엇을 보는가 (진짜 서버 · 임시 DB) ──
//
//   1 막힌 계정은 **맞는 비밀번호로도** 403 `blocked` 이다 (토큰을 안 준다)
//   2 그 자리에서 **지우기 예약이 취소되지 않는다**
//   3 막힌 계정의 갱신 열쇠로 새 토큰이 나오지 않는다
//   4 정지된 계정은 403 `suspended` 이고, 며칠인지 같이 말한다
//   5 `ADMIN_EMAIL` 이라도 **막혀 있으면 승격되지 않는다** (막힘이 안 풀린다)
//   6 멀쩡한 계정은 그대로 들어온다 — **가림이 사람을 막지 않는다**
//   7 아직 승격 안 된 `ADMIN_EMAIL` 이 정지에 걸려도 **주인은 들어온다** (잠김 방지)
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = require('./_tmpdb.cjs').임시길('loginblock');
const ADMIN_EMAIL = 'boss@loginblock.local';
const 되돌려 = process.argv.includes('--되돌려');
let PORT = 0;
let BASE = '';

const clean = require('./_tmpdb.cjs')(TMP);
clean();

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 되돌리기는 **트리를 안 건드린다** ── 창 셋이 트리 하나를 쓴다.
// 사본을 만들어 옛 꼴을 먹이고, 그 사본으로 서버를 띄운다
let SRC = path.join(ROOT, 'src');
function 사본으로되돌린다() {
  const copy = path.join(ROOT, '.loginblock-old');
  fs.rmSync(copy, { recursive: true, force: true });
  fs.cpSync(SRC, copy, { recursive: true });
  const f = path.join(copy, 'routes', 'auth.js');
  let s = fs.readFileSync(f, 'utf8');
  // 옛 꼴 ① 로그인에 가림이 없었다 — 막힘 · 영구정지 · 정지 셋을 통째로 뺀다.
  // ★ **줄끝에 걸리지 않게** 찾는다 — 이 트리는 CRLF 다. `\n` 으로 찾았다가
  // 「되돌릴 자리를 못 찾았다」를 한 번 받았다(11/30). 줄끝은 자가 볼 것이 아니다
  const 시작자 = /[ \t]*if \(user\.role === 'blocked'\) \{\r?\n[ \t]*addLog\('login_blocked'/;
  const m = 시작자.exec(s);
  const 가림끝 = s.indexOf('  // ── **비밀번호로 들어온 것이 증명이다** ──');
  if (!m || 가림끝 === -1 || 가림끝 < m.index) {
    console.log('FAIL 되돌릴 자리를 못 찾았다 — 이 자를 손봐야 한다');
    process.exit(1);
  }
  s = s.slice(0, m.index) + s.slice(가림끝);
  // 옛 꼴 ② 승격이 막힘을 안 봤다.
  // ★ **옛 꼴 그대로**를 먹인다 — `주인메일` 은 위 가림과 함께 생긴 이름이라
  // 가림을 뺀 판에는 **없다.** 그 이름을 남겨두면 서버가 500 으로 터지고,
  // 그러면 「빨개졌다」가 **고침을 되돌려서인지 자를 깨뜨려서인지** 구별되지 않는다
  // (11/30 에 그렇게 한 판 돌았다 — 되돌림은 **옛 코드**여야 한다)
  s = s.replace("if (주인메일 && user.role !== 'admin' && user.role !== 'blocked') {",
    'if (process.env.ADMIN_EMAIL && db.emailKey(user.email) === db.emailKey(process.env.ADMIN_EMAIL)'
    + " && user.role !== 'admin') {");
  // 옛 꼴 ③ 갱신은 `is_banned` 만 봤다
  s = s.replace('if (!user || user.is_banned || 갱신막힘) {', 'if (!user || user.is_banned) {');
  fs.writeFileSync(f, s);
  SRC = copy;
  return copy;
}
let 사본 = null;
if (되돌려) { 사본 = 사본으로되돌린다(); console.log('※ 옛 꼴을 사본에 먹였다 — **빨개져야 한다**\n'); }

let child = null;
function startServer() {
  child = spawn(process.execPath, [path.join(SRC, 'index.js')], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), DB_FILE: TMP, NODE_ENV: 'test',
      VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', DEV_ECHO_CODE: '1',
      // 열쇠를 못 박는다 — 안 박으면 다시 뜰 때마다 앞 토큰이 전부 401 이 된다
      JWT_SECRET: 'check-loginblock-fixed-secret-0123456789abc',
      // ★ **주소를 믿어야 한다** — 안 믿으면 `X-Forwarded-For` 가 무시되고 모든 요청이
      // 127.0.0.1 한 열쇠로 세어져 **전체 제한기가 먼저 운다**(11/30 에 한 바퀴 돌았다)
      TRUST_PROXY: 'private',
      ADMIN_EMAIL,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
}
async function waitUp(ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if ((await fetch(`${BASE}/health`)).ok) return true; } catch { /* 아직 */ }
    await sleep(200);
  }
  return false;
}
// ★ **빈 포트는 묶어 봐서 고른다** — 한 자리에서 온다 (2026-11-30 · 벼림)
//   여태 `/api/health` 가 안 답하면 빈 것으로 봤다. 그러면 **우리 앱이 아닌 것이
//   쓰는 포트**를 빈 줄 알고 집어 `EADDRINUSE` 를 받는다 — 정석이 11/30 에 5040 에서
//   그 거짓 FAIL 을 봤다(네 `check-csrfhttp` 는 네가 고쳤고, 이 자는 남아 있었다).
//   손이 일곱 곳에 복붙돼 있어서 `scripts/_pickport.cjs` 로 모았다
const { 묶어고르기 } = require('./_pickport.cjs');
const pickPort = () => 묶어고르기(4862, 4890);
let ipSeq = 0;
const nextIp = () => `198.51.100.${(ipSeq += 1) % 180 + 20}`;

async function call(method, url, body, token, ip = nextIp(), cookie = null) {
  const headers = { 'Content-Type': 'application/json', 'X-Forwarded-For': ip };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + url, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* 몸통 없는 답도 있다 */ }
  return { status: res.status, body: json, setCookie: res.headers.getSetCookie?.() || [] };
}
const PW = 'loginblock12345';
async function join(email) {
  const ip = nextIp();
  const sent = await call('POST', '/auth/send-code', { email }, null, ip);
  const code = sent.body?.code;
  if (!code) return { token: null, why: JSON.stringify(sent.body) };
  const reg = await call('POST', '/auth/register', {
    email, password: PW, nickname: '시험', username: 'lb' + email.split('@')[0].replace(/[^a-z0-9]/g, '') + 'er', code,
  }, null, ip);
  return { token: reg.body?.token, body: reg.body, cookies: reg.setCookie };
}
const 끝내기 = async (code) => {
  child?.kill();
  await sleep(300);
  clean();
  if (사본) fs.rmSync(사본, { recursive: true, force: true });
  process.exit(code);
};

(async () => {
  PORT = await pickPort();
  if (!PORT) { console.log('FAIL 빈 포트가 없다'); process.exit(1); }
  BASE = `http://127.0.0.1:${PORT}/api`;
  startServer();
  if (!await waitUp()) { console.log('FAIL 서버가 안 떴습니다'); await 끝내기(1); }

  const boss = await join(ADMIN_EMAIL);
  if (!boss.token) { console.log('FAIL 관리자 가입 실패 — ' + boss.why); await 끝내기(1); }
  const 사람 = await join('one@loginblock.local');
  if (!사람.token) { console.log('FAIL 가입 실패 — ' + 사람.why); await 끝내기(1); }

  const users = await call('GET', '/security/users', undefined, boss.token);
  const idOf = (email) => (users.body?.users || users.body || []).find((u) => u.email === email)?.id;
  const id사람 = idOf('one@loginblock.local');
  ok('관리자가 사람 목록을 본다', [users.status, typeof id사람], [200, 'number']);

  // ── 1 · 2 · 3 막힌 계정 ──
  console.log('\n── 막힌 계정이 로그인 자리에서 막히는가 ──');
  // 먼저 **지우기를 예약해 둔다** — 가림보다 먼저 돌던 그 손을 본다
  const 예약 = await call('POST', '/auth/delete', { password: PW }, 사람.token);
  const 막기 = await call('POST', `/security/block-user/${id사람}`, {}, boss.token);
  ok('지우기를 예약하고 막았다', [예약.status < 400, 막기.status], [true, 200]);

  const 막힌로그인 = await call('POST', '/auth/login',
    { email: 'one@loginblock.local', password: PW }, null, '198.51.100.5');
  ok('★ 막힌 계정은 **맞는 비밀번호로도** 못 들어온다',
    [막힌로그인.status, 막힌로그인.body?.code], [403, 'blocked']);
  ok('  토큰을 안 준다', !막힌로그인.body?.token, true);

  const 막힌줄 = (await call('GET', '/security/users', undefined, boss.token)).body
    .find((u) => u.id === id사람);
  ok('  막힘도 그대로다', 막힌줄?.role, 'blocked');

  // ── **지우기 예약이 살아 있는지는 「되살아나는가」로 묻는다** ──
  //
  // `deleting_at` 은 `/security/users` 가 안 내보내고, **임시 DB 파일을 직접 읽으면
  // 안 된다** — 이 DB 는 쓰기를 모아서 적으므로(11/26 `0488c5f`) 파일이 **한 걸음
  // 뒤처진다.** 11/30 에 그 때문에 이 줄이 **되돌려도 통과**했다(지워졌는데 파일에는
  // 아직 있었다). 그래서 **API 로만** 묻는다: 막힘을 풀고 로그인했을 때
  // `restored` 가 참이면 **그 사이에 예약이 취소되지 않은 것**이다
  const 풀기 = await call('POST', `/security/unblock-user/${id사람}`, {}, boss.token);
  const 풀린뒤 = await call('POST', '/auth/login',
    { email: 'one@loginblock.local', password: PW }, null, '198.51.100.6');
  ok('★ 막힌 채로 한 그 로그인이 **지우기 예약을 취소하지 않았다**',
    [풀기.status, 풀린뒤.status, 풀린뒤.body?.restored], [200, 200, true]);

  // ── 갱신 열쇠 ──
  //
  // **지우기를 예약한 계정으로 재면 안 된다** — 예약이 `refreshTokens` 를 통째로
  // 걷어내므로(`db.requestUserDeletion`) 401 이 **가림 때문인지 예약 때문인지**
  // 구별되지 않는다(11/30 에 그렇게 거짓 통과를 한 번 했다). 예약 없이 **막기만** 한
  // 계정으로 잰다
  const 갱신사람 = await join('five@loginblock.local');
  const id갱신 = (await call('GET', '/security/users', undefined, boss.token)).body
    .find((u) => u.email === 'five@loginblock.local')?.id;
  const 쿠키 = (갱신사람.cookies || []).map((c) => c.split(';')[0]).join('; ');
  const 막기전갱신 = await call('POST', '/auth/refresh', {}, null, nextIp(), 쿠키);
  ok('  막기 전에는 그 열쇠로 새 토큰이 나온다', [막기전갱신.status, !!막기전갱신.body?.token], [200, true]);
  // ★ **갱신은 쓰면 돌아간다** — 같은 쿠키를 두 번 쓰면 401 이 **막힘 때문이 아니라
  // 「이미 쓴 열쇠」** 때문이다(`/auth/refresh` 가 쓴 것을 적어 두고 새어나간 것을
  // 가려낸다). 11/30 에 그 때문에 이 줄이 **되돌려도 통과**했다 — 방금 받은 쿠키로 잰다
  const 새쿠키 = (막기전갱신.setCookie || []).map((c) => c.split(';')[0]).join('; ') || 쿠키;
  await call('POST', `/security/block-user/${id갱신}`, {}, boss.token);
  const 갱신 = await call('POST', '/auth/refresh', {}, null, nextIp(), 새쿠키);
  ok('★ 막은 뒤에는 그 열쇠로 새 토큰이 안 나온다', [갱신.status, !갱신.body?.token], [401, true]);

  // ── 5 ADMIN_EMAIL 이라도 막혀 있으면 승격되지 않는다 ──
  console.log('\n── 승격이 막힘을 풀어주지 않는가 (소셜 길은 11/26 에 닫았다) ──');
  // `ADMIN_EMAIL` 과 같은 주소는 한 판에 하나뿐이고, 관리자는 막을 수 없다
  // (`security.js`: 「관리자는 차단할 수 없어요」). 그래서 **막힌 관리자메일 계정**은
  // 돌려서 지을 수 없다 — 이 한 자리만 **코드로** 본다. 가림이 빠지면 바로 울린다
  const src = fs.readFileSync(path.join(SRC, 'routes', 'auth.js'), 'utf8');
  const 승격줄 = /if \(주인메일 && user\.role !== 'admin' && user\.role !== 'blocked'\) \{/.test(src);
  ok('★ 비밀번호 로그인의 승격이 `blocked` 을 가린다 (코드)', 승격줄, true);
  ok('  소셜 길도 같은 가림을 쓴다 (코드)',
    /user\.role !== 'admin' && user\.role !== 'blocked'/.test(
      fs.readFileSync(path.join(SRC, 'routes', 'oauth.js'), 'utf8')), true);

  // ── 4 정지된 계정 ──
  console.log('\n── 정지된 계정 ──');
  const 비하 = await join('two@loginblock.local');
  // 비하가 섞인 제보는 그 자리에서 정지시킨다 (`check-admin-api` 와 같은 길)
  const 제보 = await call('POST', '/reports',
    { kind: 'bug', title: '안 되네', body: '느금마 이거 왜 안 되냐' }, 비하.token);
  const 정지로그인 = await call('POST', '/auth/login',
    { email: 'two@loginblock.local', password: PW }, null, '198.51.100.4');
  // **며칠인지까지 본다** — 400 만 보면 「필수 칸이 없다」와 구별되지 않는다
  ok('비하 제보가 그 자리에서 막힌다 (정지가 걸렸다)',
    [제보.status, 제보.body?.abuse?.days >= 1], [400, true]);
  ok('★ 정지된 계정은 로그인 자리에서 막힌다',
    [정지로그인.status, 정지로그인.body?.code], [403, 'suspended']);
  ok('  며칠인지 같이 말해준다', typeof 정지로그인.body?.message === 'string', true);

  // ── 6 멀쩡한 사람은 막지 않는다 ──
  console.log('\n── 가림이 사람을 막지 않는가 ──');
  const 멀쩡 = await join('three@loginblock.local');
  const 멀쩡로그인 = await call('POST', '/auth/login',
    { email: 'three@loginblock.local', password: PW }, null, '198.51.100.3');
  ok('멀쩡한 계정은 그대로 들어온다', [멀쩡로그인.status, !!멀쩡로그인.body?.token], [200, true]);
  const 주인로그인 = await call('POST', '/auth/login',
    { email: ADMIN_EMAIL, password: PW }, null, '198.51.100.2');
  ok('관리자도 그대로 들어온다', [주인로그인.status, 주인로그인.body?.role], [200, 'admin']);
  // 지우기를 예약한 사람은 **되살아난다** — 이 길은 되살리는 길이다(가림이 여기까지 막으면 안 된다)
  const 되살릴사람 = await join('four@loginblock.local');
  await call('POST', '/auth/delete', { password: PW }, 되살릴사람.token);
  const 되살림 = await call('POST', '/auth/login',
    { email: 'four@loginblock.local', password: PW }, null, '198.51.100.1');
  ok('★ 지우기를 예약한 사람은 로그인으로 **되살아난다**',
    [되살림.status, 되살림.body?.restored], [200, true]);

  console.log('');
  if (bad) {
    console.log(`FAIL ${bad}건`);
    if (되돌려) console.log('※ 되돌려서 빨개진 것이다 — **자가 제 몫을 한다**');
  } else {
    console.log(되돌려
      ? '★ 되돌렸는데 **통과했다** — 이 자는 그 고침을 안 보고 있다'
      : '막힌 · 정지된 계정은 로그인 자리에서 막힌다');
  }
  await 끝내기(되돌려 ? (bad ? 0 : 1) : (bad ? 1 : 0));
})();
