// ── 비밀번호 해시 이사가 **사람을 막지 않는가** ── (2026-12-03 · 정석)
//
//   npm run pwmigrate    (backend/ · `npm run apis` 에도 들어 있다)
//
// `bcryptjs`(순수 자바스크립트)가 **이벤트 루프를 민다** — 바퀴 12 에서 최대 83ms,
// 로그인이 도는 동안 `/api/health` 가 1.9ms → 190ms(100배). `crypto.scrypt` 는
// node 기본 손이라 **스레드풀에서 돌고** `node-gyp` 가 없다(그래서 「출시 뒤로」
// 미뤘던 까닭이 없어졌다). 벼림이 재서 넘긴 수다.
//
// ★ **이 자의 과녁은 「빠르다」가 아니다.** 비밀번호 자리라 틀리면 **사람이 못
// 들어온다.** 그래서 **진짜 HTTP** 로 깐다 — `check-bcrypt` 는 글자를 읽을 뿐이고,
// 「옛 해시를 들고 있는 사람이 실제로 로그인되는가」는 글자로 알 수 없다.
//
// 보는 것 —
//   ① **옛 `$2…` 해시를 들고 있는 사람이 들어온다** (못 들어오면 그게 최악이다)
//   ② 들어온 **그 자리에서** 새 꼴로 이사한다 (DB 에 `$scrypt$` 가 적힌다)
//   ③ 이사 뒤에도 **같은 비밀번호로** 들어온다
//   ④ 틀린 비밀번호는 **401** 이다 (이사가 문을 열어버리지 않았나)
//   ⑤ 틀린 비밀번호로는 **이사하지 않는다** (비용이 두 배가 되지 않는가)
//   ⑥ 새로 가입한 사람은 **처음부터 새 꼴**이다 (`startsWith('$2')` 안전장치가
//      새 꼴을 거절해 **가입이 500 으로 막히던** 자리다)
//   ⑦ 비밀번호 바꾸기 뒤에도 들어온다
//
// 되돌려-FAIL: `--되돌려` 를 주면 **이사를 끈 판**으로 읽는다 — ②가 FAIL 이어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const TMP_DB = require('./_tmpdb.cjs').임시길('pwmigrate');
process.env.DB_FILE = TMP_DB;
process.env.JWT_SECRET = 'check-secret-check-secret-check-secret';
process.env.NODE_ENV = 'development';
process.env.ADMIN_EMAIL = 'boss@gmail.com';
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
process.env.DEV_ECHO_CODE = '1';

const 되돌려 = process.argv.includes('--되돌려');

const express = require('express');
const cookieParser = require('cookie-parser');
const auth = require('../src/routes/auth');
const db = require('../src/db');
// 나가는 길에 임시 DB 를 치운다 — `db.js` 의 exit 손이 되살리는 것까지 (`_tmpdb`)
require('./_tmpdb.cjs')(TMP_DB);
const 비번 = require('../src/utils/password');

// ── ★ **되돌려는 진짜로 돌린다** ── (2026-12-03 · 정석)
//
// 첫 판은 `const 꼴2 = 되돌려 ? 'bcrypt' : 저장된꼴(메일)` 로 **FAIL 을 적어 넣었다.**
// 그건 되돌림이 아니라 **거짓말**이고, 내가 오늘 내내 잡은 바로 그 병이다
// (`ruler-copies-now`: 자가 「지금」을 베끼면 「지금」이 틀려도 통과한다).
//
// 그래서 **모듈의 손을 바꿔 이사를 끈다** — 길 코드는 그대로고, 「`다시해시할까` 가
// 영영 거짓이던 옛 판」을 그 자리에서 되살린다. ②가 **실제로** FAIL 이어야 한다.
if (되돌려) {
  const 원래 = 비번.견주기;
  비번.견주기 = async (원문, 저장된) => {
    const r = await 원래(원문, 저장된);
    return { ...r, 다시해시할까: false };     // ← 이사를 끈 판
  };
}

// ★ `src/index.js` 는 app 을 내보내지 않는다(띄우는 자리다). 서버를 띄우는 다른 자들과
// **같은 꼴**로 작은 express 에 `auth` 길만 얹는다 — CSRF·속도제한을 안 끼우니
// 이 자는 **해시 쪽만** 본다. 그 둘은 각자 제 자가 본다
const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', auth);

let bad = 0;
let 센것 = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  센것 += 1;
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const 메일 = 'old@demo.local';
const 비밀 = 'oldPass12345';

/** DB 에 지금 적힌 해시의 꼴 */
function 저장된꼴(email) {
  const u = db.findUserByEmail(email);
  if (!u) return '그 사람이 없다';
  return 비번.꼴(u.password);
}

/** 이벤트 루프 밀림 — 10ms 마다 깨워 **늦은 만큼**을 잰다 */
function 고리재기() {
  let 최대 = 0;
  let 앞 = process.hrtime.bigint();
  const t = setInterval(() => {
    const 지금 = process.hrtime.bigint();
    const 밀림 = Number(지금 - 앞) / 1e6 - 10;
    if (밀림 > 최대) 최대 = 밀림;
    앞 = 지금;
  }, 10);
  t.unref();
  return () => { clearInterval(t); return 최대; };
}

let BASE = '';
let TOKEN = '';
async function call(method, p, body) {
  const r = await fetch(BASE + p, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = null;
  try { j = await r.json(); } catch { /* 본문이 없을 수 있다 */ }
  return { 코드: r.status, 몸: j || {} };
}

async function run() {
  BASE = 'http://127.0.0.1:' + server.address().port + '/api';
  if (되돌려) {
    console.log('── 되돌려: **이사를 끈 판**으로 읽는다 — 아래 ②에 FAIL 이 있어야 한다 ──');
  }
  // ── 판 깔기: **옛 꼴(`$2…`)로 저장된 사람**을 하나 만든다 ──
  console.log('── 판 — 옛 `$2…` 해시를 들고 있는 사람 하나 ──');
  const 옛해시 = await bcrypt.hash(비밀, 10);   // 바퀴 10 — 자가 오래 안 걸리게
  const made = db.createUser(메일, 옛해시, '옛사람', 'olduser');
  db.markHasPassword(made.lastInsertRowid);
  ok('판을 깔았다 — 저장된 꼴이 `bcrypt` 다', 저장된꼴(메일), 'bcrypt');

  // ── ① 옛 해시를 들고 있는 사람이 들어온다 ──
  console.log('\n── ① 옛 해시로 로그인 ──');
  const 멈춰1 = 고리재기();
  const t0 = Date.now();
  const l1 = await call('POST', '/auth/login', { email: 메일, password: 비밀 });
  const 걸린1 = Date.now() - t0;
  const 밀림1 = 멈춰1();
  ok('★ **옛 해시로 들어온다** (못 들어오면 그게 최악이다)', l1.코드, 200);
  console.log(`       ${걸린1}ms · 고리 최대 밀림 ${밀림1.toFixed(1)}ms`);

  // ── ② 들어온 그 자리에서 이사한다 ──
  console.log('\n── ② 그 자리에서 새 꼴로 이사하는가 ──');
  ok('★ 저장된 꼴이 `scrypt` 로 바뀌었다', 저장된꼴(메일), 'scrypt');

  // ── ③ 이사 뒤에도 같은 비밀번호로 들어온다 ──
  console.log('\n── ③ 이사 뒤 같은 비밀번호로 또 로그인 ──');
  const 멈춰2 = 고리재기();
  const t1 = Date.now();
  const l2 = await call('POST', '/auth/login', { email: 메일, password: 비밀 });
  const 걸린2 = Date.now() - t1;
  const 밀림2 = 멈춰2();
  ok('★ **이사 뒤에도 들어온다**', l2.코드, 200);
  console.log(`       ${걸린2}ms · 고리 최대 밀림 ${밀림2.toFixed(1)}ms`);

  // ── ④⑤ 틀린 비밀번호 ──
  console.log('\n── ④⑤ 틀린 비밀번호 ──');
  const 꼴앞 = 저장된꼴(메일);
  const l3 = await call('POST', '/auth/login', { email: 메일, password: '아주틀린비번임' });
  ok('★ 틀린 비밀번호는 막힌다 (이사가 문을 열지 않았다)', l3.코드, 401);
  ok('★ 틀린 비밀번호로는 **이사하지 않는다** (비용이 두 배가 되지 않는다)',
    저장된꼴(메일), 꼴앞);

  // ── ⑥ 새로 가입한 사람은 처음부터 새 꼴 ──
  console.log('\n── ⑥ 새로 가입한 사람 ──');
  const 새메일 = 'fresh@demo.local';
  const 코드답 = await call('POST', '/auth/send-code', { email: 새메일 });
  const 번호 = 코드답.몸.code;
  ok('인증번호를 받았다 (`DEV_ECHO_CODE`)', typeof 번호 === 'string' && 번호.length > 0, true);
  const 가입 = await call('POST', '/auth/register', {
    email: 새메일, password: 'FreshPass12345', nickname: '새사람', username: 'freshuser', code: 번호,
  });
  ok('★ **가입이 500 으로 막히지 않는다** (옛 안전장치가 새 꼴을 거절하던 자리)',
    가입.코드 < 400, true);
  if (가입.코드 >= 400) console.log('       ' + JSON.stringify(가입.몸).slice(0, 180));
  ok('★ 새 사람은 처음부터 `scrypt` 다', 저장된꼴(새메일), 'scrypt');

  // ── ⑦ 비밀번호 바꾸기 뒤에도 들어온다 ──
  console.log('\n── ⑦ 비밀번호를 바꾼 뒤 ──');
  const 로그인 = await call('POST', '/auth/login', { email: 새메일, password: 'FreshPass12345' });
  ok('바꾸기 전 로그인', 로그인.코드, 200);
  TOKEN = 로그인.몸.token || '';
  ok('토큰을 받았다 (비밀번호 바꾸기는 로그인 안쪽 길이다)', !!TOKEN, true);
  const 바꾸기 = await call('PUT', '/auth/password', {
    currentPassword: 'FreshPass12345', newPassword: 'FreshPass54321',
  });
  ok('비밀번호를 바꿨다', 바꾸기.코드 < 400, true);
  if (바꾸기.코드 >= 400) console.log('       ' + JSON.stringify(바꾸기.몸).slice(0, 180));
  TOKEN = '';
  const 옛것으로 = await call('POST', '/auth/login', { email: 새메일, password: 'FreshPass12345' });
  ok('★ 옛 비밀번호로는 못 들어온다', 옛것으로.코드, 401);
  const 새것으로 = await call('POST', '/auth/login', { email: 새메일, password: 'FreshPass54321' });
  ok('★ **새 비밀번호로 들어온다**', 새것으로.코드, 200);

  // ── ★ **이웃 자의 한계 글을 **이 파일**이 지킨다** ── (2026-12-04 · 근호가 짚었다)
  //
  // `check-bcrypt` 의 칸 ⑦ 은 `UV_THREADPOOL_SIZE` 를 **파일 셋에서만** 본다 —
  // **Render 대시보드에 손으로 걸린 값은 못 본다**(그게 가장 걸릴 자리고 주인 손이다).
  // 그래서 그 자는 「0건」 옆에 **그 뜻**을 적는다: 「파일에 안 걸렸다」지
  // 「안 걸렸다」가 아니다.
  //
  // ★ 그런데 **그 문장을 아무도 안 지켰다.** 근호가 되돌려로 그 낱말을 걷었더니
  // **아무것도 안 울었다** — 지금은 맞는 상태지만, 그 문장이 **그 자의 0건을 읽는 법
  // 전부**라서 사라지면 다음 사람이 「0건 = 안 걸렸다」로 되돌아간다. 구멍이
  // **글만 사라진 채** 다시 열린다.
  //
  // ★★ **그 자가 제 글을 보게 하면 순환이다** — 식이 제 글 안에 있어서 낱말을
  // 바꾸면 **식까지 같이 바뀌어 스스로 맞는다**(12/3 에 내가 그렇게 짓고 되돌려가
  // 잡았다). 그래서 **다른 파일**인 이 자가 본다. 과녁과 보는 손이 다른 파일이면
  // **함께 움직이지 않는다.** (근호 권고 · 「모듈 쪽 까닭 검사는 다른 파일을 보니
  // 순환이 아니다」와 같은 꼴)
  console.log('\n── 이웃 자(`check-bcrypt`)의 한계 글이 살아 있는가 ──');
  {
    const 이웃 = path.join(__dirname, 'check-bcrypt.cjs');
    ok('이웃 자가 있다', fs.existsSync(이웃), true);
    const 글 = fs.existsSync(이웃) ? fs.readFileSync(이웃, 'utf8') : '';
    // ★ 모집단 — 읽은 글자 수를 적는다. 0 이면 아래 「있다」는 뜻이 없다
    ok('모집단 — 이웃 자의 글을 읽었다 (글자 수)', 글.length > 2000, true);
    ok('★ 「대시보드는 못 본다」가 적혀 있다 (이 자의 0건을 읽는 법이다)',
      /대시보드/.test(글) && /못 본다/.test(글), true);
    ok('★ 「0건」의 뜻이 적혀 있다 (파일에 안 걸렸다 ≠ 안 걸렸다)',
      /파일에 안 걸렸다/.test(글), true);
    ok('  그 한계가 **판 줄**에도 들어 있다 (보고서로 넘어가는 쪽)',
      /ok\([^\n]*대시보드는 못 본다/.test(글), true);
    ok('  스레드풀 셈이 적혀 있다 (`4 × 16MB`)', /4 × 16MB/.test(글), true);
  }

  // ── 빠르기는 **적어만 둔다** (기계마다 다르다 — FAIL 로 세지 않는다) ──
  console.log('\n── 빠르기 (적어만 둔다 — 기계마다 달라서 FAIL 로 안 센다) ──');
  console.log(`       옛 꼴(bcrypt 바퀴10) ${걸린1}ms · 고리 밀림 ${밀림1.toFixed(1)}ms`);
  console.log(`       새 꼴(scrypt)        ${걸린2}ms · 고리 밀림 ${밀림2.toFixed(1)}ms`);

  // ★ 모집단 — **센 수**를 적는다. 0 이면 「통과」가 아니라 「안 돌았다」다
  console.log(`\n★ 모집단 — 판정한 칸 ${센것}개 · 통과 ${센것 - bad} · FAIL ${bad}`
    + (센것 === 0 ? '  ← **한 칸도 안 돌았다. 통과가 아니다**' : ''));
  if (센것 === 0) bad += 1;
  console.log(bad ? `\n${bad}건 FAIL` : '\n모두 통과 — 옛 해시를 들고 있는 사람이 막히지 않는다');
  server.close(() => {
    try { fs.unlinkSync(TMP_DB); } catch { /* _tmpdb 가 나가는 길에 또 치운다 */ }
    process.exit(bad ? 1 : 0);
  });
}

const server = app.listen(0, run);
void path;
