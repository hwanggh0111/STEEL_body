// 방어막 시험 — **진짜 서버를 띄워서 실제로 막히는지 본다.**
//
//   npm run shield
//
// `check-security.cjs` 는 방어막의 **계산**을 본다(차단이 파일에 남는가, 무차별 대입
// 카운터를 무엇으로 세는가). 그것만으로는 **요청이 실제로 되돌려 보내지는지** 알 수 없다.
// 8/27 에 이 앱은 그것 때문에 한 번 크게 당했다 — `app.use(aiGuard)` 가 `express.json()`
// 보다 먼저라 **`req.body` 가 늘 `undefined`** 였고, 입력 검사가 통째로 죽어 있었다.
// 코드는 멀쩡했고 로그도 정상이었고 화면도 안 터졌다. **막지만 않았다.**
//
// 그래서 여기서는 **다른 프로세스로 서버를 띄우고 진짜 HTTP 를 쏜다.**
//   · 진짜 DB 는 안 건드린다 (`DB_FILE` 로 임시 파일) · 진짜 포트도 안 쓴다
//   · 마지막에 **서버를 내렸다 다시 띄워** 차단이 남아 있는지 본다
//
// ── 여기서 제일 먼저 걸린 것 (2026-09-02) ──
//
// **로컬에서 쏘면 방어막이 통째로 건너뛴다.** `aiGuard` 는 맨 앞에서
// `127.0.0.1 · ::1` 를 화이트리스트로 흘려보낸다(개발과 헬스체크 때문에 일부러 그렇다).
// 그래서 처음 짠 시험은 **일곱 번 넘게 틀려도 안 막혔고**, 그게 「방어막이 뚫렸다」가
// 아니라 **「시험이 방어막에 닿지도 못했다」**였다. 모르고 지나갈 뻔했다.
//
// 서버는 `trust proxy` 를 켜두었으므로(Render 뒤에 있다), **`X-Forwarded-For` 로
// 바깥 주소인 척**하면 진짜 사람이 치는 것과 같은 길로 들어간다. 시험마다 주소를
// 따로 쓴다 — 하나를 막았다고 다음 시험이 같이 막히면 안 된다.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, '.check-shield.json');
// 포트는 **비어 있는 자리를 찾아 쓴다.**
//
// 처음에는 4599 로 못박아 뒀는데, 앞 시험이 남긴 서버가 그 자리에 살아 있으면
// 새로 띄운 것은 조용히 죽고(EADDRINUSE) **시험은 남의 서버와 이야기한다.**
// 그 서버는 이미 지워진 옛 DB 를 들고 있어서, 막은 것이 파일에 안 적힌 것처럼 보인다.
// 실제로 그렇게 30분을 헤맸다 — 방어막이 아니라 시험이 고장 나 있었다.
let PORT = 4599;
let BASE = '';

// 시험마다 다른 「바깥 주소」. 203.0.113.0/24 는 문서용으로 잡아둔 대역이라
// 실제로 누구의 주소도 아니다
const IP = {
  login: '203.0.113.11',
  notFound: '203.0.113.22',
  clean: '203.0.113.44',
};

// ── ★ **`.writing` 이 빠져 있었다** ── (2026-11-27 · 정석)
//
// 이 자는 **진짜 서버를 띄웠다가 `child.kill()`** 한다. 윈도에서 `kill()` 은
// `TerminateProcess` 라 **끝내는 손이 아예 안 돈다** — 서버가 비동기로 쓰던
// `파일.writing` 이 그 자리에 남고(`storage.js` 의 원자적 쓰기), `.gitignore` 가
// `backend/scripts/*.json` 이라 `.json.writing` 은 **안 걸러져** `git status` 가
// 더러워진다. 그 찌꺼기는 **이 자를 다시 돌릴 때까지** 트리에 앉아 있는다.
//
// 자 스물넷이 쓰는 공용 손(`_tmpdb.cjs`)은 들어올 때와 나갈 때 `.json` ·
// `.photos.json` · `.writing` · `.writing.sync` 를 다 치운다 — **제 목록을 들고
// 있으면 꼴이 하나씩 빠진다.** 같은 손으로 모은다 (`check-tidy` 가 그것을 본다)
const clean = require('./_tmpdb.cjs')(TMP);
clean();

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let child = null;

function startServer() {
  child = spawn(process.execPath, [path.join(ROOT, 'src', 'index.js')], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), DB_FILE: TMP, NODE_ENV: 'test',
      VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '',
      // ── 번호를 **응답에 실어 달라고** 한다 ── (2026-10-07)
      //
      // 서버는 `dotenv` 로 `.env` 를 읽는다. 그래서 이 `env:` 에 뭘 적든
      // **SMTP 열쇠가 있는 컴퓨터에서는 메일이 진짜로 나가고**, 그러면 번호가
      // 응답에 안 실린다(`auth.js` 의 `send-code`) — 가입을 못 하고 검사가 통째로
      // 멈춘다. 지금 이 컴퓨터에서 통과한 것은 `@shield.local` 이 없는 주소라
      // **보내기가 실패한 덕**이었다. 그건 운이지 규칙이 아니다.
      //
      // `DEV_ECHO_CODE` 는 바로 이 자리를 위해 있는 값이다(README 10/2).
      // **`render.yaml` 에는 두지 않는다** — 둬도 production 이라 안 먹는다.
      DEV_ECHO_CODE: '1',
      // ── 이걸 안 주면 시험이 방어막에 닿지 못한다 (2026-09-29 에 찾았다) ──
      //
      // 9/19 에 `TRUST_PROXY` 기본값을 **「안 믿음」**으로 굳혔다(그전에는 헤더를
      // 그대로 믿어서 누구나 `X-Forwarded-For` 로 IP 방어를 우회할 수 있었다).
      // 그 뒤로 이 시험은 `X-Forwarded-For` 를 보내도 서버가 **소켓 주소(127.0.0.1)**
      // 로 읽었고, 그 주소는 맨 앞에서 화이트리스트로 흘러간다 — **검사 다섯이
      // 열흘 동안 「방어막이 안 막는다」고 말하고 있었는데 실은 닿지도 못했다.**
      // (이 파일 머리글이 9/2 에 적어둔 바로 그 함정이 다시 났다.)
      //
      // Render 는 1 홉이라 `render.yaml` 에 TRUST_PROXY=1 이 들어 있다 —
      // 여기서도 같은 값을 준다. **시험은 진짜와 같은 자리에서 돌아야 한다.**
      TRUST_PROXY: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => { if (process.env.SHIELD_DEBUG) process.stdout.write('[서버] ' + d); });
  child.stderr.on('data', (d) => { if (process.env.SHIELD_DEBUG) process.stderr.write('[서버] ' + d); });
}

async function waitUp(timeoutMs = 15000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try { if ((await fetch(`${BASE}/health`)).ok) return true; } catch { /* 아직 */ }
    await sleep(200);
  }
  return false;
}

function stopServer() {
  if (!child) return Promise.resolve();
  const done = new Promise((r) => child.once('exit', r));
  child.kill();
  child = null;
  return done;
}

/** 요청 하나. `ip` 를 주면 그 주소에서 온 것처럼 보낸다 */
async function call(method, url, { body, token, ip } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (ip) headers['X-Forwarded-For'] = ip;
  let res;
  try {
    res = await fetch(BASE + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    return { status: 0, data: { error: e.message } };
  }
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

/**
 * **번호를 받아** 가입한다 (2026-10-07).
 *
 * 가입은 2026-10-02 부터 **메일로 받은 번호**를 같이 보내야 통과한다. 그런데 이
 * 검사는 그걸 모른 채로 `/auth/register` 를 그냥 불렀다 — **그날부터 오늘까지
 * 시험 계정이 한 번도 안 만들어졌다.**
 *
 * 그 뒤가 더 나쁘다. 계정이 없으니 토큰도 없고, **토큰으로 하는 검사들이 전부
 * 「토큰 없는 요청」을 보고 있었다.** 그중 하나는 그래도 `OK` 를 찍었다 —
 * 막혀야 할 것이 막힌 게 아니라 **애초에 못 들어가서** 같은 번호가 나온 것이다.
 * 검사가 **거짓으로 통과**하는 것이 아무것도 안 보는 것보다 나쁘다.
 *
 * 그때 smoke · seed · probe 는 고쳤는데(README 10/2) **여기만 빠졌다.**
 * 가입하는 자리가 늘면 여기도 같이 봐야 한다 — 그래서 **한 곳으로 모은다.**
 *
 * 내 컴퓨터에서는 SMTP 열쇠가 없거나 `DEV_ECHO_CODE=1` 일 때 번호가 응답에 실려 온다.
 */
async function register({ email, password, nickname, username, ip }) {
  const sent = await call('POST', '/auth/send-code', { body: { email }, ip });
  const code = sent.data?.code;
  if (!code) {
    return { status: 0, data: { error: '번호를 못 받았다 — DEV_ECHO_CODE=1 로 서버를 띄우라' } };
  }
  return call('POST', '/auth/register', {
    body: { email, password, nickname, username, code }, ip,
  });
}

/** 아무도 안 쓰는 포트를 찾는다 — **묶어 봐서** 고른다(아래 머리글의 그 까닭) */
// ★ **빈 포트는 묶어 봐서 고른다** — 한 자리에서 온다 (2026-11-30 · 벼림)
//   여태 `/api/health` 가 안 답하면 빈 것으로 봤다. 그러면 **우리 앱이 아닌 것이
//   쓰는 포트**를 빈 줄 알고 집어 `EADDRINUSE` 를 받는다 — 정석이 11/30 에 5040 에서
//   그 거짓 FAIL 을 봤다. 손이 여러 곳에 복붙돼 있어서 `scripts/_pickport.cjs` 로 모았다
const { 묶어고르기 } = require('./_pickport.cjs');
const pickPort = () => 묶어고르기(4599, 4620);

(async () => {
  PORT = await pickPort();
  if (!PORT) { console.log('FAIL 빈 포트를 못 찾았습니다 (앞 시험의 서버가 남아 있습니다)'); process.exit(1); }
  BASE = `http://127.0.0.1:${PORT}/api`;
  startServer();
  if (!await waitUp()) { console.log('FAIL 서버가 안 떴습니다'); await stopServer(); process.exit(1); }

  console.log('── 시험이 방어막에 닿는가 ──');
  // **이걸 먼저 본다.** 안 닿으면 아래 시험은 전부 「안 막혔다」가 아니라
  // 「닿지도 못했다」가 된다 — 실제로 처음에 그렇게 헛돌았다.
  const reach = await call('GET', '/health', { ip: IP.clean });
  ok('바깥 주소인 척할 수 있다 (trust proxy)', reach.status, 200);

  // ── 200 하나로는 닿았는지 알 수 없다 (2026-09-29) ──
  //
  // 위 줄은 **막히지 않았다는 것만** 말한다. 그래서 9/19 에 `TRUST_PROXY` 기본값이
  // 「안 믿음」으로 바뀐 뒤에도 이 줄은 계속 OK 였고, 방어막에 닿지 못한 채로
  // 아래 다섯이 열흘 동안 「안 막는다」고 말했다.
  //
  // 그래서 **보내는 척이 실제로 통했는지를 방어막의 답으로 본다.** 뻔한 공격을
  // 한 번 보내면, 바깥 주소로 읽혔을 때만 403 이 온다 — 소켓 주소(127.0.0.1)로
  // 읽혔으면 맨 앞 화이트리스트로 흘러 403 이 안 온다.
  // **버리는 주소로 쏜다** — 이 요청은 그 주소를 막아버리기 때문이다
  const canaryIp = '203.0.113.99';
  const canary = await call('GET', '/workouts?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E', { ip: canaryIp });
  ok('  방어막이 그 주소를 실제로 본다 (아니면 TRUST_PROXY)', canary.status, 403);

  console.log('');
  console.log('── 로그인 없이 열리면 안 되는 자리 ──');
  for (const [name, url] of [
    ['보안 대시보드', '/security/dashboard'],
    ['사람 목록', '/security/users'],
    ['보안 기록', '/security/logs'],
    ['제보 전체', '/reports/all'],
  ]) {
    const r = await call('GET', url, { ip: IP.clean });
    ok(`${name} 은 그냥 못 연다`, r.status === 401 || r.status === 403, true);
  }

  console.log('');
  console.log('── 입력 검사가 살아 있는가 ──');
  // 8/27 에 죽어 있던 자리다. `req.body` 가 늘 undefined 라, 주소창으로 보낸 `<script>` 는
  // 잡히는데 제보 · 운동명 · 닉네임으로 보낸 것은 아무것도 안 잡혔다
  const email = `shield${Date.now()}@shield.local`;
  const reg = await register({
    email, password: 'shield12345', nickname: '방어막시험',
    username: `s${Date.now()}`, ip: IP.clean,
  });
  ok('시험 계정을 만든다', reg.status === 200 || reg.status === 201, true);
  const token = reg.data?.token;
  ok('토큰을 받는다', !!token, true);
  // **토큰이 없으면 아래를 보는 뜻이 없다.** 토큰 없는 요청은 그냥 401 인데,
  // 그걸 「막혔다」로 읽으면 검사가 거짓으로 통과한다 (2026-10-07 에 그러고 있었다)
  if (!token) {
    console.log('FAIL 토큰이 없어 입력 검사를 볼 수 없다 — 위의 두 줄부터 고치라');
    bad += 1;
  }

  await call('POST', '/workouts', {
    body: { exercise: '<script>alert(1)</script>', weight: '60', sets: '3', reps: '10', date: '2026-09-02' },
    token, ip: IP.clean,
  });
  // **첫 번은 경고만 하고 받아준다** (9/1 에 그렇게 정했다 — 오탐으로 사람을 막지 않으려고).
  // 그래서 「거절했는가」가 아니라 **「그대로 저장됐는가」**를 본다. 태그가 남으면
  // 그 이름이 목록 · 그래프 · 관리자 화면에 그대로 실려 나간다
  const saved = await call('GET', '/workouts', { token, ip: IP.clean });
  const names = Array.isArray(saved.data) ? saved.data.map((w) => String(w.exercise || '')) : [];
  ok('스크립트 태그가 그대로 저장되지 않는다', names.some((n) => /<script/i.test(n)), false);

  console.log('');
  console.log('── 무차별 대입: 일곱 번 넘게 틀리면 ──');
  // 문턱은 7 · 10 · 20 회다 (`aiGuard` 의 LOGIN_FAIL_STEPS)
  const codes = [];
  for (let i = 1; i <= 8; i += 1) {
    const r = await call('POST', '/auth/login', { body: { email, password: 'wrong-password' }, ip: IP.login });
    codes.push(r.status);
  }
  // **잠겨도 401 을 준다.** 있는 계정만 429 가 되면 그 차이가 「이 아이디는 있다」는
  // 답이 된다 — 계정이 있는지 없는지를 알려주지 않으려고 일부러 같은 답을 준다
  ok('틀린 비밀번호에 계정 있음을 알려주지 않는다', codes.every((c) => c === 401 || c === 403), true);
  // **막혔는지는 맞는 비밀번호로 본다.** 안 막혔으면 여기서 200 이 나온다
  const after = await call('POST', '/auth/login', { body: { email, password: 'shield12345' }, ip: IP.login });
  ok('일곱 번 넘게 틀린 주소는 맞는 비밀번호도 안 통한다', after.status !== 200, true);
  // 그 주소만 막혀야 한다 — 아니면 한 사람이 온 서비스를 잠글 수 있다
  const elsewhere = await call('POST', '/auth/login', { body: { email, password: 'shield12345' }, ip: IP.clean });
  ok('막힌 것은 그 주소뿐이다 (딴 사람은 그대로 들어간다)', elsewhere.status, 200);

  console.log('');
  console.log('── 없는 주소를 두들기면 ──');
  // 취약점 스캐너는 없는 주소를 훑는다. 문턱은 30회다 (NOT_FOUND_STEP)
  let blockedAt = 0;
  for (let i = 1; i <= 34; i += 1) {
    const r = await call('GET', `/no-such-place-${i}`, { ip: IP.notFound });
    if (!blockedAt && r.status === 403) blockedAt = i;
  }
  ok('서른 번 넘게 두들기면 막는다', blockedAt > 0, true);
  // **`/api/health` 로는 확인할 수 없다.** 방어막이 헬스체크를 맨 앞에서 흘려보낸다 —
  // 막힌 주소도 그 자리는 열린다 (Render 가 살아 있는지 볼 때 쓰는 자리다)
  const stillBlocked = await call('GET', '/routines/머신', { ip: IP.notFound });
  ok('막힌 주소는 멀쩡한 자리도 못 연다', stillBlocked.status, 403);

  // ── **문을 글자로 여닫으면 대문자 한 글자로 방어막이 사라진다** ── (2026-11-24 · 정석)
  //
  // 11/23 에 가입 차단 목록이 「주소 대소문자 · 끝 `/`」로 비껴가던 것을 고쳤는데,
  // **고친 자리가 방어막 안쪽이었다.** 그 위의 문이 아직 글자였다 —
  // `!req.path.startsWith('/api/')` 가 `/API/...` 를 「API 가 아니다」로 읽고
  // **아무것도 안 보고 흘렸다.** 익스프레스 길찾기는 대소문자를 안 가리므로 그
  // 요청은 진짜 손에 그대로 닿았고, CSRF 도 `Authorization: Bearer x` 한 줄이면
  // 건너뛴다(쿠키가 없을 때). 11/24 에 쏴 보니 **막힌 메일이 가입으로 들어갔다.**
  //
  // 그래서 **이미 막아둔 주소**로 같은 문 셋을 두드려 본다 — 막힌 주소가 어느
  // 문으로든 열리면 그것이 구멍이다. `call()` 은 `/api` 를 붙이므로 여기서는 날로 쏜다
  const 날로 = async (길, 더) => {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}${길}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': IP.notFound, ...(더 || {}) },
        body: JSON.stringify({ email: 'door@x.test', password: 'abcd1234!', nickname: '문', username: 'door1234' }),
      });
      return r.status;
    } catch (e) { return 0; }
  };
  ok('막힌 주소는 대문자 주소로도 못 연다', await 날로('/API/auth/register', { Authorization: 'Bearer x' }), 403);
  ok('  끝 슬래시로도 못 연다', await 날로('/api/auth/register/', { Authorization: 'Bearer x' }), 403);
  ok('  섞인 대소문자로도 못 연다', await 날로('/Api/Auth/Register', { Authorization: 'Bearer x' }), 403);
  // 404 가 아니라 **index.html 을 200 으로** 받던 자리도 같이 본다 (같은 뿌리다)
  const 엉뚱 = await fetch(`http://127.0.0.1:${PORT}/API/zzz-none`, {
    headers: { 'X-Forwarded-For': IP.clean } });
  ok('  없는 API 주소는 대문자여도 HTML 을 안 준다', (엉뚱.headers.get('content-type') || '').includes('text/html'), false);

  console.log('');
  console.log('── 차단이 서버 재시작을 넘어 남는가 ──');
  // Render 무료 플랜은 15분만 놀아도 프로세스를 내린다.
  // 차단이 램에만 있으면 **기다리면 풀린다**는 뜻이다
  await sleep(1200);   // DB 는 500ms 마다 몰아 쓴다
  const onDisk = fs.existsSync(TMP) ? JSON.parse(fs.readFileSync(TMP, 'utf-8')) : {};
  const blocked = (onDisk.blocks || []).map((b) => b.ip);
  ok('막은 주소가 파일에 적혔다', blocked.includes(IP.notFound), true);

  await stopServer();
  startServer();
  ok('서버가 다시 떴다', await waitUp(), true);
  const afterRestart = await call('GET', '/routines/머신', { ip: IP.notFound });
  ok('다시 떠도 막힌 채로 남는다', afterRestart.status, 403);
  // 안 막힌 주소까지 같이 막혀 있으면 그건 차단이 아니라 고장이다
  const innocent = await call('GET', '/routines/머신', { ip: IP.clean });
  ok('안 막힌 주소는 그대로 열린다', innocent.status, 200);

  console.log('');
  console.log('── 깊이로 감싼 XSS · 위조 토큰 (2026-09-29, 자체 침투에서 잡은 둘) ──');
  // **독립된 주소·계정으로만 두들긴다** — 위의 시험 순서를 흔들지 않으려고 맨 끝에 둔다.
  //
  // 깊이 우회: 입력 스캔은 DoS 를 막으려 5단에서 멈추는데, 멈추면서 '안전'을 돌려줘서
  // 여섯 단으로 감싼 `<script>` 가 그대로 지나쳤다(얕은 건 막고 깊은 건 놓쳤다).
  const xssIp = '203.0.113.71';
  const xreg = await register({
    email: `deep${Date.now()}@shield.local`, password: 'shield12345',
    nickname: '깊이시험', username: `d${Date.now()}`.slice(0, 20), ip: xssIp,
  });
  const xtok = xreg.data?.token;
  // **이 줄이 없어서 아래가 거짓으로 통과했다** (2026-10-07). 토큰이 없으면
  // `/notes` 는 어차피 막히는데, 그 403 을 「깊은 XSS 를 막았다」로 읽고 있었다
  ok('깊이 시험 계정에 토큰이 있다', !!xtok, true);
  const deepBody = { date: '2026-09-02', a: { b: { c: { d: { e: { f: { g: '<script>alert(1)</script>' } } } } } } };
  const deep = await call('POST', '/notes', { body: deepBody, token: xtok, ip: xssIp });
  ok('깊이 6단으로 감싼 XSS 도 막는다', deep.status, 403);

  // 위조 토큰: 서명이 틀린 토큰을 문턱(30회) 넘게 던지면 그 주소가 막혀야 한다.
  // 여태 세는 데가 없어 아무리 던져도 안 막혔다(규칙이 죽어 있었다).
  const forgeIp = '203.0.113.72';
  let forgeBlocked = false;
  for (let i = 0; i < 34; i += 1) {
    const r = await call('GET', '/workouts', { token: `forged.${i}.nope`, ip: forgeIp });
    if (r.status === 403 && /차단/.test(r.data?.error || '')) { forgeBlocked = true; break; }
  }
  ok('위조 토큰을 쌓으면 그 주소를 막는다', forgeBlocked, true);
  // 막힌 주소는 **실제 API 자리**도 못 연다 (/health 는 화이트리스트라 확인에 못 쓴다)
  const forgeAfter = await call('GET', '/routines/머신', { ip: forgeIp });
  ok('  막힌 주소는 다른 자리도 못 연다', forgeAfter.status, 403);

  await stopServer();
  clean();

  console.log('');
  console.log(bad ? `${bad}건 실패` : '방어막 전부 통과');
  process.exit(bad ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  await stopServer();
  clean();
  process.exit(1);
});
