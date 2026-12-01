// ── **열쇠를 찍는 모든 길이 막힘을 보는가** ── (2026-11-30 · 벼림)
//
//   npm run tokenblock   (backend/ · `npm run check` 에도 들어 있다)
//
// 11/30 에 정석이 **막힌 계정이 로그인으로 그냥 들어오던 것**을 고쳤다(`0c9b94a`) —
// 비밀번호 길과 갱신 길. 그런데 **소셜 두 길에는 가림이 하나도 없었다**:
// `routes/oauth.js` 의 제공자 콜백(`finishSocial`)과 메일 번호로 들어오는 길이
// `findOrCreateUser` 뒤에 바로 `setAuthCookies` 를 불렀다. 막힌 사람이 **구글로
// 들어오면 열쇠를 받았고**, 비밀번호로는 「차단된 계정이에요」를 듣는 그 사람이
// 소셜로는 들어가서 **빈 화면과 403 만** 만났다.
//
// 가림을 길마다 적으면 **길이 하나 늘 때 또 빠진다** — `utils/tokens.js` 머리글이
// 쿠키를 두고 적어둔 그 까닭 그대로다. 그래서 **열쇠를 찍는 한 자리**(`issueTokens`)가
// `utils/loginBlock` 을 본다. 이 자가 보는 것:
//
//   1. 차단(`role === 'blocked'`) 에게 **열쇠를 안 준다** — 면제 없다
//   2. 정지 표(`getSuspension`) 에게도 안 준다
//   3. **관리자 · `ADMIN_EMAIL` 주인은 정지 면제** (제 손으로 풀러 들어와야 한다)
//   4. 멀쩡한 사람에게는 **그대로 준다** (막는 자가 길을 막으면 그것이 더 나쁘다)
//   5. ★ **두 손의 말이 같다** — 비밀번호 길이 주는 말과 이 손이 짓는 말
//   6. ★ **부르는 자리가 전부 그것을 다룬다** — 자리가 늘면 운다
//
// 되돌려-FAIL: `--되돌려` 를 주면 `utils/tokens.js` 의 가림을 **뗀 판**으로 돌린다 →
// ①②⑥ 이 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const TOKENS = path.join(ROOT, 'backend', 'src', 'utils', 'tokens.js');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── 되돌려: 가림을 뗀다 ────────────────────────────────────────────────────
const 치울것 = [];
process.on('exit', () => { for (const f of 치울것) { try { f(); } catch { /* 이미 됐다 */ } } });
if (process.argv.includes('--되돌려')) {
  const 원본 = fs.readFileSync(TOKENS, 'utf8');
  const 빈판 = 원본.replace(/  const 막힘 = loginBlockOf\(user\);[\s\S]*?\n  \}\n/, '');
  if (빈판 === 원본) {
    console.log('── 되돌려: 가림을 못 찾았다 (꼴이 바뀌었나) ──');
  } else {
    fs.writeFileSync(TOKENS + '.bak', 원본, 'utf8');
    fs.writeFileSync(TOKENS, 빈판, 'utf8');
    치울것.push(() => {
      fs.writeFileSync(TOKENS, fs.readFileSync(TOKENS + '.bak', 'utf8'), 'utf8');
      fs.unlinkSync(TOKENS + '.bak');
    });
    console.log('── 되돌려: `issueTokens` 의 가림을 뗐다 — 아래에 FAIL 이 있어야 한다 ──');
  }
}

// ── 진짜 DB 를 안 건드린다 ─────────────────────────────────────────────────
const TMP = path.join(os.tmpdir(), `check-tokenblock-${process.pid}.json`);
process.env.DB_FILE = TMP;
process.env.DATABASE_URL = '';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(48);
process.env.ADMIN_EMAIL = 'owner@example.com';
fs.writeFileSync(TMP, JSON.stringify({ users: [], _nextId: {} }), 'utf8');
치울것.push(() => {
  for (const f of [TMP, TMP.replace(/\.json$/, '.photos.json')]) {
    try { fs.unlinkSync(f); } catch { /* 없다 */ }
  }
});

const db = require(path.join(ROOT, 'backend', 'src', 'db'));
require('./_tmpdb.cjs')(TMP);
const { issueTokens } = require(TOKENS);

/** 쿠키를 받아 적는 가짜 `res` */
const 가짜res = () => {
  const 쿠키 = {};
  return { 쿠키, cookie: (k, v) => { 쿠키[k] = v; } };
};

/** 열쇠를 받아 보고 **무엇이 났는지** 돌려준다 */
function 받아본다(user) {
  const res = 가짜res();
  try {
    const out = issueTokens(res, user);
    return { 열쇠: !!(out && out.accessToken), 쿠키수: Object.keys(res.쿠키).length, 막힘: null };
  } catch (err) {
    return {
      열쇠: false,
      쿠키수: Object.keys(res.쿠키).length,
      막힘: err && err.loginBlock ? err.loginBlock.body.code : '(막힘이 아닌 것으로 터졌다: ' + (err && err.message) + ')',
    };
  }
}

let 번호 = 0;
/** 사람 하나를 짓고 **그 줄**을 돌려준다 (`createUser(email, password, nickname, username, opts)`) */
const 사람만들기 = (email) => {
  번호 += 1;
  const 메일 = email || `u${번호}_${process.pid}@example.com`;
  db.createUser(메일, 'x'.repeat(60), '사람' + 번호, 'u' + 번호 + '_' + process.pid,
    { allowAdmin: true });     // 주인메일이면 `admin` 으로 지어진다 — 면제 쪽을 보려면 그래야 한다
  return db.findUserByEmail(메일);
};

// ── ⑴ 차단에게는 안 준다 ───────────────────────────────────────────────────
console.log('\n── 차단(`role === \'blocked\'`) ──');
const 차단 = 사람만들기();
db.updateUserRole(차단.id, 'blocked');
const r1 = 받아본다(db.findUserById(차단.id));
ok('★ 차단된 사람에게 열쇠를 안 준다', r1.열쇠, false);
ok('  까닭을 `blocked` 로 말한다', r1.막힘, 'blocked');
ok('★ 쿠키도 한 장 안 심는다', r1.쿠키수, 0);

// ── ⑵ 정지 표에게도 안 준다 ────────────────────────────────────────────────
console.log('\n── 정지 표(`getSuspension`) ──');
const 정지id = 사람만들기().id;
db.createSuspension(정지id, 2, '욕설', '사전에 걸림', 'permanent');
const r2 = 받아본다(db.findUserById(정지id));
ok('★ 정지된 사람에게 열쇠를 안 준다', r2.열쇠, false);
ok('  까닭을 `suspended` 로 말한다', r2.막힘, 'suspended');

// ── ⑶ 관리자 · 주인메일은 정지 면제 ───────────────────────────────────────
console.log('\n── 면제 (제 손으로 풀러 들어와야 한다) ──');
const 관리자id = 사람만들기().id;
db.updateUserRole(관리자id, 'admin');
db.createSuspension(관리자id, 2, '욕설', '사전에 걸림', 'permanent');
ok('관리자는 정지에도 들어온다', 받아본다(db.findUserById(관리자id)).열쇠, true);

const 주인id = 사람만들기('owner@example.com').id;
db.createSuspension(주인id, 2, '욕설', '사전에 걸림', 'permanent');
ok('`ADMIN_EMAIL` 주인도 들어온다', 받아본다(db.findUserById(주인id)).열쇠, true);

// **차단은 면제가 아니다** — 주인메일이라도 차단이면 막힌다(사람이 내린 손이다)
db.updateUserRole(주인id, 'blocked');
ok('★ 주인메일이라도 **차단**이면 막힌다', 받아본다(db.findUserById(주인id)).막힘, 'blocked');

// ── ⑷ 멀쩡한 사람은 그대로 ─────────────────────────────────────────────────
console.log('\n── 멀쩡한 사람 (막는 자가 길을 막으면 더 나쁘다) ──');
const r4 = 받아본다(db.findUserById(사람만들기().id));
ok('★ 멀쩡한 사람에게는 열쇠를 준다', r4.열쇠, true);
ok('  쿠키 셋을 심는다 (access · refresh · csrf)', r4.쿠키수, 3);

// ── ⑸ 두 손의 말이 같은가 ──────────────────────────────────────────────────
//
//   비밀번호 길(`routes/auth.js`)이 적어둔 말과 이 손이 짓는 말이 갈리면 **같은
//   사람이 길에 따라 다른 까닭을 듣는다.** 글자로 견준다
console.log('\n── 두 손의 말이 같은가 ──');
const { loginBlockOf } = require(path.join(ROOT, 'backend', 'src', 'utils', 'loginBlock'));
const authjs = fs.readFileSync(path.join(ROOT, 'backend', 'src', 'routes', 'auth.js'), 'utf8');
const 차단말 = loginBlockOf({ role: 'blocked' }).body.error;
ok('★ 차단 말이 비밀번호 길과 같다', authjs.includes(차단말), true);
const 정지말 = loginBlockOf(db.findUserById(정지id)).body.error;
ok('★ 정지 말이 비밀번호 길과 같다', authjs.includes(정지말), true);
console.log('       「' + 차단말 + '」 · 「' + 정지말 + '」');

// ── ⑹ 부르는 자리가 전부 그것을 다루는가 ──────────────────────────────────
//
//   정적으로 센다. `issueTokens`(별명 `setAuthCookies` 포함)를 부르는 자리를 긁어,
//   그 파일이 **막힘을 다루는 글자**를 들고 있는지 본다. 느슨하지만, **길이 하나
//   늘 때 사람이 보게 된다** — 이번 결함이 바로 그 틈에서 살아남았다
console.log('\n── 부르는 자리 ──');
const 부르는자리 = [];
const 훑 = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') 훑(p); continue; }
    if (!/\.js$/.test(e.name)) continue;
    const 글 = fs.readFileSync(p, 'utf8');
    const 짧 = path.relative(ROOT, p).replace(/\\/g, '/');
    if (짧.endsWith('src/utils/tokens.js')) continue;      // 찍는 자리 자신
    if (/\b(issueTokens|setAuthCookies)\s*\(\s*res/.test(글)) {
      부르는자리.push({ 파일: 짧, 다룬다: /loginBlock/.test(글) || /'blocked'/.test(글) });
    }
  }
};
훑(path.join(ROOT, 'backend', 'src'));
부르는자리.sort((a, b) => a.파일.localeCompare(b.파일));
for (const z of 부르는자리) console.log('       ' + (z.다룬다 ? '다룬다  ' : '안 다룬다') + '  ' + z.파일);
ok('모집단 — 열쇠를 찍는 자리를 찾았다', 부르는자리.length > 0, true);
ok('★ 부르는 자리가 **전부** 막힘을 다룬다',
  부르는자리.filter((z) => !z.다룬다).map((z) => z.파일), []);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
