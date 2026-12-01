// ── **메일·알림이 안 나간 것이 오류 보고서에 오는가** ── (2026-12-01 · 벼림)
//
//   npm run mailerr   (backend/ · `npm run check` 가 찾아서 돈다)
//
// 12/1 에 라이브가 왜 안 붙나 재현하다가 **더 나쁜 구멍**을 봤다. 메일과 알림이
// 실패하면 그 자리에서 `console.error` 한 줄만 찍고 **삼켰다** —
//
//   · 그 줄은 Render 의 로그 창에서 몇 시간이면 흘러간다
//   · 부총재의 `npm run 오류`(DB 의 `server_error`)에는 **한 건도 안 왔다**
//
// 그런데 메일이 막히면 **가입 인증번호와 비밀번호 찾기가 둘 다 멎는다** — 사람이
// 앱에 못 들어온다. 가장 급한 꼴이 **가장 안 보이는 자리**였다. 삼키는 것은 그대로
// 두고(알림 때문에 접수가 실패하면 본말전도다) **적기만** 더했다.
//
// 여기서 보는 것:
//
//   ⑴ 메일이 터지면 **보고서에 한 줄 남는다** — 그리고 부른 쪽은 `false` 를 받는다
//      (삼키는 것은 그대로다 · 사람에게 가는 답을 잃지 않는다)
//   ⑵ 그 줄에 **`MAIL /인증번호`** 가 박힌다 — `groupErrors` 가 앞머리 갈래를 떼어도
//      남아서, 부총재가 **SMTP 실패를 「DB 에 못 닿았다」로 잘못 갈리지 않는다**
//      (둘 다 `connect ECONNREFUSED …` 로 적힌다)
//   ⑶ 알림이 터지면 같은 꼴로 남는다 (`PUSH /알림`)
//   ⑷ ★ **죽은 구독(404 · 410)은 안 적는다** — 그것은 고칠 일이 아니라 치울 일이고,
//      적으면 보고서가 그것으로 덮여 **진짜 실패가 안 보인다**
//   ⑸ 적다가 터져도 **보내는 길이 무너지지 않는다** (기록은 곁일이다)
//
// 되돌려-FAIL: `--되돌려` 를 주면 **적기 전 판**(`recordError(…)` 줄을 뺀 사본)으로
// 돌린다 → ⑴⑵⑶ 이 FAIL 로 보여야 한다
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const BACK = path.resolve(__dirname, '..');
const MAILER = path.join(BACK, 'src', 'utils', 'mailer.js');
const PUSH = path.join(BACK, 'src', 'utils', 'push.js');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── 되돌려: **적기 전 판**으로 돌린다 ──────────────────────────────────────
//
// 원본을 건드린다 — 창 셋이 한 트리를 쓰므로 **끝에서 반드시 되돌린다**(`exit` 에
// 걸어 둔다. `check-triage.cjs` 가 `rules.js` 를 비울 때 쓰는 그 방식이다)
const 치울것 = [];
process.on('exit', () => { for (const f of 치울것) { try { f(); } catch { /* 이미 됐다 */ } } });

if (process.argv.includes('--되돌려')) {
  for (const p of [MAILER, PUSH]) {
    const 원본 = fs.readFileSync(p, 'utf-8');
    // `recordError(…);` 한 줄을 지운다 — 12/1 전의 그 모습이다
    const 옛판 = 원본.replace(/^\s*recordError\([^\n]*\);\s*$/gm, '');
    fs.writeFileSync(p + '.bak', 원본, 'utf-8');
    fs.writeFileSync(p, 옛판, 'utf-8');
    치울것.push(() => {
      fs.writeFileSync(p, fs.readFileSync(p + '.bak', 'utf-8'), 'utf-8');
      fs.unlinkSync(p + '.bak');
    });
  }
  console.log('── 되돌려: 적기 전 판으로 돌렸다 — 아래에 FAIL 이 있어야 한다 ──');
}

/**
 * 자리를 깨끗이 두고 한 번 돌린다.
 *
 * `mailer.js`·`push.js` 는 **들어올 때 환경값을 읽는다**(`SMTP_CONFIGURED` ·
 * `VAPID_*`). 그래서 환경값을 세운 뒤 **새 프로세스**로 돌린다 — 이 자가 다른 자
 * 뒤에 돌아도 같은 결과가 나오게 한다. 가짜 꾸러미는 `Module._load` 로 끼운다
 * (`nodemailer`·`web-push`·`../db` 는 **진짜를 부르지 않는다**)
 */
function 돌려본다(이름, 환경, 본문) {
  const 자리 = path.join(os.tmpdir(), `check-mailerr-${process.pid}-${이름}.cjs`);
  fs.writeFileSync(자리, 본문, 'utf-8');
  치울것.push(() => { try { fs.unlinkSync(자리); } catch { /* 안 생겼다 */ } });
  const { execFileSync } = require('child_process');
  const 글 = execFileSync(process.execPath, [자리], {
    encoding: 'utf-8',
    env: Object.assign({}, process.env, 환경),
    cwd: BACK,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const 줄 = 글.split('\n').filter((l) => l.startsWith('{결과}'));
  return JSON.parse(줄[줄.length - 1].slice(4));
}

const 머리 = `
const Module = require('module');
const real = Module._load;
const 지운것 = [];
const fakeDb = {
  getPushSubs: () => [
    { endpoint: 'https://fcm.googleapis.com/fcm/send/죽은것', keys: {} },
    { endpoint: 'https://fcm.googleapis.com/fcm/send/살아있는것', keys: {} },
  ],
  deletePushSubByEndpoint: (e) => 지운것.push(String(e).split('/').pop()),
  addSecurityLog: () => {},
  getSecurityLogs: () => [],
};
`;

// ── ⑴⑵ 메일 ────────────────────────────────────────────────────────────────
console.log('── 메일이 안 나간 것이 보고서에 오는가 ──');
const 메일 = 돌려본다('mail', { SMTP_HOST: 'smtp.테스트', SMTP_USER: 'u', SMTP_PASS: 'p' }, 머리 + `
Module._load = function (req, ...rest) {
  if (req === 'nodemailer') return { createTransport: () => ({
    // SMTP 열쇠가 막힌 그 꼴 (앱 비밀번호 만료 · 계정 잠김)
    sendMail: async () => { throw new Error('Invalid login: 535 5.7.8 Username and Password not accepted'); },
    verify: async () => true,
  }) };
  if (req === '../db') return fakeDb;
  return real.call(this, req, ...rest);
};
const mailer = require(${JSON.stringify(MAILER)});
const el = require(${JSON.stringify(path.join(BACK, 'src', 'utils', 'errorLog.js'))});
(async () => {
  const r = await mailer.sendVerificationCode('a@b.c', '123456');
  console.log('{결과}' + JSON.stringify({ 돌려준값: r, 줄들: el.recentErrors(9).map((e) => e.detail) }));
})();
`);
ok('메일이 터지면 보고서에 한 줄 남는다', 메일.줄들.length, 1);
ok('  부른 쪽은 그대로 false 를 받는다 (삼키는 것은 안 바뀌었다)', 메일.돌려준값, false);
ok('★ 「어디」에 `MAIL /인증번호` 가 박힌다', /MAIL \/인증번호/.test(메일.줄들[0] || ''), true);
ok('  까닭(SMTP 거절)이 그 줄에 남는다', /Invalid login/.test(메일.줄들[0] || ''), true);

// 그 줄이 부총재의 표에서 **메일로** 갈리는가 — 묶을 때 앞머리 갈래가 떨어진 뒤로 본다
const { matchRule } = require(path.join(BACK, '..', 'agents', 'buchongjae', 'rules.js'));
const 묶인뒤 = String(메일.줄들[0] || '').replace(/^[a-z]+ · /, '');
ok('★ 묶은 뒤에도 「메일이 안 나갔다」로 갈린다 (DB 가 아니다)',
  (matchRule(묶인뒤) || {}).갈래, '메일이 안 나갔다');

// ── ⑶⑷ 알림 ────────────────────────────────────────────────────────────────
console.log('── 알림이 안 간 것이 보고서에 오는가 (죽은 구독은 빼고) ──');
const 알림 = 돌려본다('push', { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' }, 머리 + `
Module._load = function (req, ...rest) {
  if (req === 'web-push') return {
    setVapidDetails: () => {},
    sendNotification: async (sub) => {
      // 죽은 구독 하나(410) + 고칠 거리가 있는 실패 하나(500)
      if (/죽은것$/.test(sub.endpoint)) { const e = new Error('Gone'); e.statusCode = 410; throw e; }
      const e = new Error('Received unexpected response code'); e.statusCode = 500; throw e;
    },
  };
  if (req === '../db') return fakeDb;
  return real.call(this, req, ...rest);
};
const push = require(${JSON.stringify(PUSH)});
const el = require(${JSON.stringify(path.join(BACK, 'src', 'utils', 'errorLog.js'))});
(async () => {
  const n = await push.sendToUser(1, { title: 'x' });
  console.log('{결과}' + JSON.stringify({ 보낸수: n, 지운것, 줄들: el.recentErrors(9).map((e) => e.detail) }));
})();
`);
ok('알림이 터지면 보고서에 남는다', 알림.줄들.length, 1);
ok('  「어디」에 `PUSH /알림` 이 박힌다', /PUSH \/알림/.test(알림.줄들[0] || ''), true);
ok('★ 죽은 구독(410)은 **안 적고** 그 자리에서 치운다', 알림.지운것, ['죽은것']);
ok('  보내는 길은 던지지 않는다 (0 을 돌려준다)', 알림.보낸수, 0);
ok('★ 묶은 뒤에도 「알림이 안 갔다」로 갈린다',
  (matchRule(String(알림.줄들[0] || '').replace(/^[a-z]+ · /, '')) || {}).갈래, '알림이 안 갔다');

// ── ⑸ 적다가 터져도 보내는 길이 안 무너진다 ────────────────────────────────
//
// `recordError` 는 스스로 안 던진다(`errorLog.js` 머리글) — 그래도 **이 자리에서**
// 한 번 본다. 기록이 보내는 길을 무너뜨리면 고침이 고장이 된다
console.log('── 적다가 터져도 보내는 길은 그대로인가 ──');
const 터뜨림 = 돌려본다('throws', { SMTP_HOST: 'smtp.테스트', SMTP_USER: 'u', SMTP_PASS: 'p' }, 머리 + `
fakeDb.addSecurityLog = () => { throw new Error('기록하다 터졌다'); };
Module._load = function (req, ...rest) {
  if (req === 'nodemailer') return { createTransport: () => ({
    sendMail: async () => { throw new Error('Invalid login: 535'); }, verify: async () => true,
  }) };
  if (req === '../db') return fakeDb;
  return real.call(this, req, ...rest);
};
const mailer = require(${JSON.stringify(MAILER)});
(async () => {
  let 터짐 = false;
  let r = null;
  try { r = await mailer.sendVerificationCode('a@b.c', '1'); } catch { 터짐 = true; }
  console.log('{결과}' + JSON.stringify({ 터짐, 돌려준값: r }));
})();
`);
ok('기록이 터져도 부른 쪽에 안 던진다', 터뜨림.터짐, false);
ok('  그래도 false 로 알려준다', 터뜨림.돌려준값, false);

console.log('');
console.log(bad === 0 ? '메일·알림 실패가 전부 보고서로 온다' : `${bad}건 실패`);
process.exitCode = bad === 0 ? 0 : 1;
