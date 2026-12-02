#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  정석 — **배포판을 길마다 두드린다** (2026-12-01 · 주인 「오류 좀 봐봐 내일
 *  친구가 배포판 볼 거야 확실하게 전체적으로 수정해」)
 *
 *    node agents/jeongseok/probe-live.cjs                기본 — 배포판
 *    node agents/jeongseok/probe-live.cjs --곳 http://localhost:4000
 *    node agents/jeongseok/probe-live.cjs --json
 *
 *  ── 왜 ──
 *
 *  내일 사람이 이 앱을 처음 열어 본다. 그 사람이 겪을 것은 자가 아니라 **답**이다.
 *  자 217벌이 전부 통과해도, 라이브가 길 하나에서 **500** 을 주면 그 화면은 비어
 *  보이고 까닭은 아무 데도 안 보인다.
 *
 *  그래서 **길을 코드에서 뽑아** 전부 두드린다 — 표본이 아니다. `src/index.js` 의
 *  붙은 묶음에서 각 라우터를 읽어 `router.<손>('길')` 을 전부 긁는다. 길이 늘면
 *  이 자가 **자동으로 더 본다** (목록을 베끼면 다음에 늘어난 길을 안 본다).
 *
 *  ── 무엇을 **쓰지 않는가** ──
 *
 *  ★ **라이브 기록에 한 자도 안 쓴다.** 로그인을 안 하므로 모든 쓰기는 401 에서
 *  멎는다. 그래서 `:id` 가 든 길도 안전하다 — 권한 앞에서 걸린다. 쓰기 손
 *  (`POST`·`PUT`·`PATCH`·`DELETE`)은 **몸통을 안 보내고** 두드려, 통과하더라도
 *  바꿀 것이 없게 한다.
 *
 *  ── 무엇을 결함으로 보는가 ──
 *
 *  ⑴ **5xx** — 어떤 길에서든. 사람이 겪는 가장 나쁜 답이다
 *  ⑵ **로그인 없이 200** — 남의 것이 보이는 자리다. 권한이 필요한 길에서 200 이
 *     오면 그 자체가 사고다 (공개 길은 아래 `공개` 에 적어 비킨다)
 *  ⑶ **화면 주소가 HTML 을 안 준다** — 친구가 주소를 치거나 새로고침하면 그 길로
 *     온다. SPA 폴백이 빠진 주소는 **빈 화면**이다
 *  ⑷ **쓰레기 입력에 500** — 친구가 이상한 것을 넣을 수 있다. 400/401 은 옳고
 *     500 은 터진 것이다
 *
 *  ── 미검증과 결함을 가른다 ──
 *
 *  404 는 **길이 없는 것**이고 결함이 아니다(`:id` 를 글자 그대로 두드리면 그렇다) —
 *  이것만 **적어만 둔다.**
 *
 *  ★ **429 와 「답 없음」(status 0 · 타임아웃·끊김·DNS)은 결함이 아니라 「판정이
 *  없는 것」이다.** 전에 이 머리글이 그 둘도 「적어만 둔다」고 적어뒀는데, 그러면
 *  **두드려 보지도 못한 길이 「전수 통과」에 섞인다.** 이제 둘 다 **`SKIP` 으로 판에
 *  올리고 판정된 길 셈에서 뺀다** (2026-12-02 · 429 는 내가, 「답 없음」은 근호가 찾았다).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const 곳인수 = process.argv.indexOf('--곳');
const LIVE = (곳인수 > -1 && process.argv[곳인수 + 1]) || 'https://steel-body.onrender.com';
const JSON질 = process.argv.includes('--json');

const 판 = [];
const add = (갈래, 이름, 판정, 말) => 판.push({ 갈래, 이름, 판정, 말 });
const say = (s) => { if (!JSON질) console.log(s); };

// ── 길을 **코드에서 뽑는다** ─────────────────────────────────────────────────
const 주석걷기 = (글) => 글
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/^[ \t]*\/\/.*$/gm, ' ');

function 길뽑기() {
  const idx = fs.readFileSync(path.join(ROOT, 'backend', 'src', 'index.js'), 'utf8');
  const 묶음 = [...idx.matchAll(/app\.use\(\s*'(\/api\/[^']*)'\s*,\s*require\('\.\/routes\/(\w+)'\)\s*\)/g)];
  const 답 = [];
  for (const m of 묶음) {
    const p = path.join(ROOT, 'backend', 'src', 'routes', m[2] + '.js');
    if (!fs.existsSync(p)) continue;
    const 글 = 주석걷기(fs.readFileSync(p, 'utf8'));
    for (const r of 글.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'/g)) {
      답.push({ 손: r[1].toUpperCase(), 길: (m[1] + r[2]).replace(/\/{2,}/g, '/').replace(/\/$/, '') || m[1] });
    }
  }
  // 같은 길을 두 번 안 두드린다
  const 본것 = new Set();
  return 답.filter((r) => {
    const k = r.손 + ' ' + r.길;
    if (본것.has(k)) return false;
    본것.add(k); return true;
  });
}

// 화면 주소도 코드에서 뽑는다 (`<Route path="…">`)
function 화면뽑기() {
  const 답 = new Set();
  const 훑 = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') 훑(p); continue; }
      if (!/\.(jsx?|tsx?)$/.test(e.name)) continue;
      for (const m of fs.readFileSync(p, 'utf8').matchAll(/<Route\s+path="([^"]+)"/g)) 답.add(m[1]);
    }
  };
  훑(path.join(ROOT, 'frontend', 'src'));
  // `*` 는 못 맞추는 주소를 받는 자리다 — 주소가 아니다
  return [...답].filter((x) => x !== '*');
}

// ── **공개여도 되는 길** ──
//
// 로그인 없이 200 이 와도 사고가 아닌 자리다. **적어 비킨다** — 늘면 여기 한 줄
// 더하고, 그때 「왜 공개여도 되는가」를 적는다.
//
// ★ **처음 적은 목록이 틀렸다** (2026-12-01 · 정석). `/api/security/report` 를
// 「공개여도 된다」로 적어뒀는데, 브라우저 UA 로 받아 보니 **401** 이다 — 즉 그 줄은
// 지켜지는 자리를 **자가 안 보게** 만들고 있었다. 비켜 적는 줄은 **받아 보고** 적는다.
const 공개 = [
  // 떴는지 보는 자리 — 로그인 전에 묻는다
  ['GET', '/api/health'],
  // 운동 사전 — 누구에게나 같고, 로그인 화면 뒤 첫 화면이 바로 쓴다
  ['GET', '/api/routines'],
  // 점검 중인지 — **앱이 뜨는 그 순간** 묻는다. 막으면 아무도 못 들어온다
  ['GET', '/api/maintenance'],
  // 어떤 소셜이 켜져 있나 — **로그인 화면**이 단추를 그리려고 묻는다
  ['GET', '/api/oauth/providers'],
  // 메일을 보낼 수 있는 자리인가 — **가입·비밀번호 찾기 화면**이 열릴 때 묻는다
  // (그리고 그때 메일 꾸러미를 미리 데운다 · `routes/auth.js:248`)
  ['GET', '/api/auth/mail-status'],
  // 소개 화면(`/site`)의 사진 — 로그인 전에 보는 화면이다
  ['GET', '/api/site-photos'],
  // 로그아웃은 **로그인 안 해도 200 이 맞다** — 쿠키를 지우는 일이라 줄 것이 없다
  ['POST', '/api/auth/logout'],
];
const 공개인가 = (r) => 공개.some(([손, 길]) => 손 === r.손 && r.길.startsWith(길));

// ── 두드리기 ──
const 쉼 = (ms) => new Promise((d) => setTimeout(d, ms));

async function 치기(손, 길, 몸통) {
  try {
    const res = await fetch(LIVE + 길, {
      method: 손,
      headers: 몸통 ? { 'Content-Type': 'application/json' } : {},
      body: 몸통 ? JSON.stringify(몸통) : undefined,
      signal: AbortSignal.timeout(25000),
      redirect: 'manual',
    });
    const 글 = await res.text();
    return { status: res.status, 글, type: res.headers.get('content-type') || '' };
  } catch (e) {
    return { status: 0, 글: '', type: '', err: String((e && e.message) || e) };
  }
}

(async () => {
  const 길들 = 길뽑기();
  const 화면들 = 화면뽑기();
  say(`정석 배포판 두드리기 — ${new Date().toLocaleString('ko-KR')} · ${LIVE}`);
  say(`길 ${길들.length}개 · 화면 ${화면들.length}개를 **코드에서 뽑아** 전부 본다\n`);

  // 먼저 판 번호를 받아 적는다 — 바퀴 중간에 바뀌면 그 바퀴는 못 믿는다
  const 머리 = await 치기('GET', '/');
  const 지은때 = 머리.status === 200 ? '200' : String(머리.status);
  add('판', '라이브가 답한다', 머리.status === 200 ? 'PASS' : 'FAIL', `GET / → ${지은때}`);
  say(`  ${머리.status === 200 ? 'OK  ' : 'FAIL'} GET / → ${지은때}`);
  if (머리.status !== 200) {
    say('\n라이브가 안 답한다 — 더 두드리지 않는다 (미검증)');
    if (JSON질) console.log(JSON.stringify({ 판 }, null, 1));
    process.exit(1);
  }

  // ── ① 길마다 ──
  say('\n── ① API 길 전수 — 5xx 와 「로그인 없이 200」을 찾는다 ──');
  const 터진것 = []; const 열린것 = []; const 없는것 = []; const 막힌것 = [];
  // ── ★ **`status 0` 은 「답을 못 받은 것」이다** ── (2026-12-02 · 근호가 찾았다)
  //
  // `치기` 가 타임아웃 · ECONNRESET · DNS 를 `status: 0` 으로 돌리는데, 아래 갈래
  // 사슬이 `>=500` · `404` · `429` · `2xx` **넷만** 봤다. **0 은 어느 통에도 안
  // 들어가고** 판정된 길 셈에서도 **안 빠졌다** — 즉 **답을 못 받은 길이 조용히
  // 「전수 통과」에 섞였다.**
  //
  // 근호 실측: `POST /api/auth/login` **하나에만** 타임아웃을 심어 돌리니
  // `117길 전수 · PASS 6 · FAIL 0 · 배포판 전수 통과` — **한 글자도 안 나왔다.**
  //
  // ★ **429 와 똑같은 병이고, 내가 오늘 고친 줄 바로 옆이었다.** 한 통을 막으면서
  // 옆 통을 안 본 것이다 — **류를 하나 닫으면 그 류를 전부 훑는 것까지가 한 건**이다.
  // 시연 중에 Render 가 느려지면 25초 타임아웃이 그대로 「전수 통과」로 적힌다.
  const 못받은것 = [];
  for (const r of 길들) {
    // `:id` 는 글자 그대로 둔다 — 권한 앞에서 걸리므로 남의 것을 건드리지 않는다
    const res = await 치기(r.손, r.길);
    const s = res.status;
    if (s === 0) 못받은것.push(`${r.손} ${r.길} → 답 없음 (${res.err || '까닭 모름'})`);
    else if (s >= 500) 터진것.push(`${r.손} ${r.길} → ${s}  ${res.글.slice(0, 90).replace(/\s+/g, ' ')}`);
    else if (s === 404) 없는것.push(`${r.손} ${r.길}`);
    else if (s === 429) 막힌것.push(`${r.손} ${r.길}`);
    else if (s >= 200 && s < 300 && !공개인가(r)) 열린것.push(`${r.손} ${r.길} → ${s}`);
    await 쉼(45);   // 내가 상한에 걸리지 않게
  }
  // ── ★ **429 는 「5xx 아님」이 아니다 — 판정이 아예 없는 것이다** ── (2026-12-02)
  //
  // 여태 429 를 「적어만 둔다」로 흘리면서 판정 줄에는 **`${길들.length}길 전수`**
  // 라고 적었다. 상한에 걸려 **두드려 보지도 못한 길**까지 전수에 넣어 PASS 로
  // 적는 꼴이다 — 오늘 내가 개발 백엔드에 1,079번을 쏘다 **100번째 뒤 전부가
  // 429** 였는데도 「5xx 0건」이 나오는 것을 보고 잡았다(global: 60초에 100회).
  // 그 판은 셈만 살아 있고 판정은 죽어 있었다.
  //
  // 그래서 **판정한 모집단은 「두드려 답을 받은 길」**이고, 429 가 하나라도 있으면
  // 그만큼은 **미검증**으로 따로 세운다. 「0건」이 「본 적 없음」을 덮지 않게 한다.
  // **답을 못 받은 길도 빼야 판정된 길이다** (12/2 · 근호)
  const 판정된길 = 길들.length - 막힌것.length - 못받은것.length;
  const 미검증말 = [
    막힌것.length ? `${막힌것.length}길은 429 로 미검증` : '',
    못받은것.length ? `${못받은것.length}길은 답을 못 받아 미검증` : '',
  ].filter(Boolean).join(' · ');
  const 모집단말 = 미검증말
    ? `${판정된길}/${길들.length}길 — **${미검증말}**`
    : `${길들.length}길 전수`;

  add('길', '★ 5xx 가 없다', 터진것.length ? 'FAIL' : 'PASS',
    터진것.length ? `${터진것.length}건 — ${터진것.slice(0, 6).join(' | ')}` : 모집단말);
  say(`  ${터진것.length ? 'FAIL' : 'OK  '} ★ 5xx 가 없다 — ${모집단말}` + (터진것.length ? ` · **${터진것.length}건**` : ''));
  for (const x of 터진것) say('        ' + x);

  add('길', '★ 로그인 없이 열리는 길이 없다', 열린것.length ? 'FAIL' : 'PASS',
    열린것.length ? `${열린것.length}건 — ${열린것.slice(0, 8).join(' | ')}` : `공개로 적어 비킨 ${공개.length}자리 말고는 없다 (${모집단말})`);
  say(`  ${열린것.length ? 'FAIL' : 'OK  '} ★ 로그인 없이 열리는 길이 없다` + (열린것.length ? ` · **${열린것.length}건**` : ''));
  for (const x of 열린것) say('        ' + x);

  // 모집단이 통째로 비면 위의 두 PASS 는 **아무것도 안 본 PASS** 다
  add('길', '★ 두드려 판정된 길이 있다 (모집단이 살아 있다)', 판정된길 > 0 ? 'PASS' : 'FAIL',
    `${판정된길}길`);
  say(`  ${판정된길 > 0 ? 'OK  ' : 'FAIL'} ★ 두드려 판정된 길이 있다 — ${판정된길}길`);

  // 429 가 있으면 그만큼은 **판정 못 한 것**으로 올린다 — 「적어만 둔다」로 흘리지 않는다
  if (막힌것.length) {
    add('길', '★ 429 로 못 본 길이 없다', 'SKIP',
      `${막힌것.length}길 미검증 — ${막힌것.slice(0, 8).join(' | ')}`);
    say(`  SKIP ★ 429 로 못 본 길이 ${막힌것.length}길 — **그 길은 판정이 없다.** 쉼을 늘려 다시 돈다`);
    for (const x of 막힌것.slice(0, 8)) say('        ' + x);
  }

  // ★ **답을 못 받은 길도 같은 대접이다** — 타임아웃 · 끊김 · DNS.
  // 시연 중에 Render 가 느려지면 여기로 온다. 이것이 조용하면 그때의
  // 「전수 통과」는 **라이브가 안 답했는데도 통과**다 (12/2 · 근호가 찾았다)
  if (못받은것.length) {
    add('길', '★ 답을 못 받은 길이 없다', 'SKIP',
      `${못받은것.length}길 미검증 — ${못받은것.slice(0, 8).join(' | ')}`);
    say(`  SKIP ★ 답을 못 받은 길이 ${못받은것.length}길 — **라이브가 안 답했다.** 그 길은 판정이 없다`);
    for (const x of 못받은것.slice(0, 8)) say('        ' + x);
  }

  say(`       (적어만 둔다: 길 없음 ${없는것.length})`);

  // ── ② 화면 주소가 HTML 을 주는가 ──
  //
  // 친구가 주소를 치거나 **새로고침**하면 그 길로 온다. SPA 폴백이 빠진 주소는
  // 빈 화면이다 — 자에서는 안 보이고 사람에게만 보인다
  say('\n── ② 화면 주소 전수 — 새로고침해도 화면이 오는가 ──');
  const 안온것 = [];
  for (const 주소 of 화면들) {
    const 길 = 주소.startsWith('/') ? 주소 : '/' + 주소;
    const res = await 치기('GET', 길);
    const htmlCG = res.status === 200 && /text\/html/.test(res.type) && /<div id="root"|<!DOCTYPE html/i.test(res.글);
    if (!htmlCG) 안온것.push(`${길} → ${res.status} ${res.type.split(';')[0]}`);
    await 쉼(45);
  }
  add('화면', '★ 화면 주소가 전부 HTML 을 준다', 안온것.length ? 'FAIL' : 'PASS',
    안온것.length ? `${안온것.length}건 — ${안온것.join(' | ')}` : `${화면들.length}주소 전수`);
  say(`  ${안온것.length ? 'FAIL' : 'OK  '} ★ 화면 주소가 전부 HTML 을 준다 — ${화면들.length}주소` + (안온것.length ? ` · **${안온것.length}건**` : ''));
  for (const x of 안온것) say('        ' + x);

  // ── ③ 쓰레기 입력에 터지지 않는가 ──
  //
  // 친구가 이상한 것을 넣을 수 있다. **400·401 은 옳고 500 은 터진 것**이다.
  // 로그인 길에만 보낸다 — 거기가 로그인 안 한 사람이 몸통을 보낼 수 있는 자리다
  say('\n── ③ 쓰레기 입력에 터지지 않는가 (400·401 은 옳다 · 500 은 터진 것) ──');
  const 쓰레기 = [
    { 이름: '빈 몸통', 몸: {} },
    { 이름: '글자 대신 묶음', 몸: { email: { a: 1 }, password: [1, 2] } },
    { 이름: '아주 긴 글자', 몸: { email: 'a'.repeat(5000) + '@t.io', password: 'b'.repeat(5000) } },
    { 이름: 'null', 몸: { email: null, password: null } },
    { 이름: '숫자', 몸: { email: 12345, password: 678 } },
  ];
  const 터진입력 = [];
  // ★ **여기도 같은 통이 필요하다** — 내가 ① 에만 막고 돌려 보니 ③ 의 다섯 꼴이
  // **전부 `0`(답 없음)인데 「5xx 가 없다」가 통과**했다(`0 >= 500` 이 거짓이다).
  // **류를 하나 닫으면 그 류를 앱 전체에서 훑는 것까지가 한 건**이다 (12/2)
  const 못받은입력 = [];
  for (const t of 쓰레기) {
    const res = await 치기('POST', '/api/auth/login', t.몸);
    if (res.status === 0) 못받은입력.push(`${t.이름} → 답 없음 (${res.err || '까닭 모름'})`);
    else if (res.status >= 500) 터진입력.push(`${t.이름} → ${res.status}`);
    say(`       ${t.이름.padEnd(14)} → ${res.status === 0 ? '답 없음' : res.status}`
      + (res.status >= 500 ? '  ← **터졌다**' : '')
      + (res.status === 0 ? '  ← **미검증**' : ''));
    await 쉼(120);
  }
  const 재본꼴 = 쓰레기.length - 못받은입력.length;
  add('입력', '★ 쓰레기 입력에 5xx 가 없다', 터진입력.length ? 'FAIL' : 'PASS',
    터진입력.length ? 터진입력.join(' | ')
      : (못받은입력.length ? `${재본꼴}/${쓰레기.length}꼴 — **${못받은입력.length}꼴은 답을 못 받아 미검증**` : `${쓰레기.length}꼴`));
  say(`  ${터진입력.length ? 'FAIL' : 'OK  '} ★ 쓰레기 입력에 5xx 가 없다`
    + (못받은입력.length ? ` — ${재본꼴}/${쓰레기.length}꼴만 봤다` : ''));
  // 다섯 꼴이 통째로 답이 없으면 그 PASS 는 **아무것도 안 본 PASS** 다
  add('입력', '★ 재본 쓰레기 꼴이 있다 (모집단이 살아 있다)', 재본꼴 > 0 ? 'PASS' : 'FAIL', `${재본꼴}꼴`);
  say(`  ${재본꼴 > 0 ? 'OK  ' : 'FAIL'} ★ 재본 쓰레기 꼴이 있다 — ${재본꼴}꼴`);
  if (못받은입력.length) {
    add('입력', '★ 답을 못 받은 쓰레기 꼴이 없다', 'SKIP', 못받은입력.slice(0, 5).join(' | '));
    say(`  SKIP ★ 답을 못 받은 쓰레기 꼴이 ${못받은입력.length}꼴 — **그 꼴은 판정이 없다**`);
    for (const x of 못받은입력) say('        ' + x);
  }

  // ── 셈 ──
  const F = 판.filter((x) => x.판정 === 'FAIL');
  // **건너뜀을 PASS 로 세지 않는다** — `판.length - F.length` 로 세면 미검증이
  // 통과로 적힌다. 그러면 「전수 통과」가 「본 것은 다 통과」가 아니라
  // 「본 것이 없어도 통과」가 된다 (2026-12-02)
  const S = 판.filter((x) => x.판정 === 'SKIP');
  const P = 판.filter((x) => x.판정 === 'PASS');
  if (JSON질) { console.log(JSON.stringify({ 곳: LIVE, 판 }, null, 1)); process.exit(F.length ? 1 : 0); }
  say('\n' + '─'.repeat(62));
  say(`판정한 항목 ${P.length + F.length} · PASS ${P.length} · **FAIL ${F.length}**`
    + (S.length ? ` · 건너뜀(미검증) ${S.length}` : ''));
  for (const f of F) say(`  FAIL  [${f.갈래}] ${f.이름} — ${f.말}`);
  for (const s of S) say(`  SKIP  [${s.갈래}] ${s.이름} — ${s.말}`);
  say('─'.repeat(62));
  say(F.length ? `${F.length}건이 통과하지 못했다`
    : (S.length ? `본 것은 전부 통과 — 다만 **${S.length}건은 못 봤다**` : '배포판 전수 통과'));
  // ── ★ **나가는 수도 「못 본 것」을 알린다** ── (12/2 · 근호)
  //
  // `F.length ? 1 : 0` 은 **미검증을 통과로 내보낸다.** 지금은 이것을 받는 코드가
  // 없지만(근호가 트리 전수로 확인했다), **받는 쪽이 생기는 날 그게 바로
  // 「FAIL 아닌 것을 전부 통과」** 다 — 오늘 글 쪽에서 고친 그 병을 수 쪽에
  // 남겨 두는 꼴이다. **2 는 「FAIL 은 없고 못 본 것이 있다」**를 뜻한다
  // (1 = FAIL. 가르니 받는 쪽이 둘을 다르게 다룰 수 있다).
  process.exit(F.length ? 1 : (S.length ? 2 : 0));
})();
