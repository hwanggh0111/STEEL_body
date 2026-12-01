// ── **오류 관리자가 제 일을 하는가** ── (2026-11-26 · 주인 지시 「오류 관리자를 파일로」)
//
//   npm run triage   (backend/ · npm run check 에도 들어 있다)
//
// `agents/buchongjae/triage.cjs` 는 기록 한 줄을 보고 **사람이 고치러 가는 데 필요한
// 네 가지**를 먼저 해 둔다 — 갈래·까닭·다음 걸음(`rules.js`) · 그 줄의 코드 · 그 파일을
// 마지막에 바꾼 커밋 · **그 자리를 보는 자가 있는가**. 그리고 **순서를 정한다**.
//
// 그 넷이 진짜 되는지 **가짜 오류를 먹여** 본다. 여기서 보는 것:
//
//   1. 아는 꼴을 갈래로 가른다 (「줄의 모양이 다르다」 · 「DB 에 못 닿았다」 …)
//   2. **모르는 꼴도 버리지 않는다** — 「아직 모르는 꼴」로 세고 다음 걸음을 적는다
//   3. 순서가 **급함 먼저**다 (한 번 난 1급이 백 번 난 4급보다 위)
//   4. **그 줄의 코드를 진짜로 읽어 온다** (적힌 이름이 짧아도 파일을 찾아낸다)
//   5. 같은 오류를 **몇 사람이 겪었나**를 센다 (한 사람 ≠ 모두)
//   6. 자가 없는 자리를 **「자 없음」으로 세운다**
//   7. 기록이 없어도 안 터진다
//
// 되돌려-FAIL: `--되돌려` 를 주면 **아는 것(`rules.js`)을 비운 판**으로 돌린다 →
// 갈래가 전부 「모르는 꼴」이 되고 순서도 무너져 FAIL 이 보여야 한다
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TRIAGE = path.join(ROOT, 'agents', 'buchongjae', 'triage.cjs');
const RULES = path.join(ROOT, 'agents', 'buchongjae', 'rules.js');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── 되돌려: 아는 것을 비운다 ────────────────────────────────────────────────
let 치울것 = [];
if (process.argv.includes('--되돌려')) {
  const 원본 = fs.readFileSync(RULES, 'utf-8');
  const 빈판 = 원본.replace(/const RULES = \[[\s\S]*?\n\];/, 'const RULES = [];');
  fs.writeFileSync(RULES + '.bak', 원본, 'utf-8');
  fs.writeFileSync(RULES, 빈판, 'utf-8');
  치울것.push(() => {
    fs.writeFileSync(RULES, fs.readFileSync(RULES + '.bak', 'utf-8'), 'utf-8');
    fs.unlinkSync(RULES + '.bak');
  });
  console.log('── 되돌려: 아는 것(rules)을 비웠다 — 아래에 FAIL 이 있어야 한다 ──');
}
process.on('exit', () => { for (const f of 치울것) { try { f(); } catch { /* 이미 됐다 */ } } });

/** 가짜 보고서가 앉을 자리 — **진짜(`agents/buchongjae/last-report.json`) 가 아니다** */
const 보고서자리 = path.join(os.tmpdir(), `check-triage-report-${process.pid}.json`);
const 진짜보고서 = path.join(ROOT, 'agents', 'buchongjae', 'last-report.json');
/** 자를 돌리기 **전** 의 진짜 보고서 — 끝에서 한 글자도 안 바뀌었는지 본다 */
const 처음글 = (() => { try { return fs.readFileSync(진짜보고서, 'utf-8'); } catch { return null; } })();
치울것.push(() => { try { fs.unlinkSync(보고서자리); } catch { /* 안 생겼다 */ } });

/** 가짜 기록을 담은 DB 파일을 세우고 관리자를 돌려 **보고서(JSON)** 를 받는다 */
function 돌려본다(줄들) {
  const DB = path.join(os.tmpdir(), `check-triage-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const now = Date.now();
  fs.writeFileSync(DB, JSON.stringify({
    users: [], _nextId: {},
    securityLogs: 줄들.map((d, i) => ({
      type: 'server_error', detail: d, timestamp: new Date(now - (줄들.length - i) * 1000).toISOString(),
    })),
  }), 'utf-8');
  try {
    const out = execFileSync(process.execPath, [TRIAGE, '--json'], {
      cwd: ROOT, encoding: 'utf-8',
      // **진짜 보고서 자리를 비켜 간다** (2026-11-30 · 벼림) — `--json` 이 제 자리를
      // 안 덮게 고쳤지만, 자 쪽에도 자리를 따로 준다. 이 자는 가짜를 먹이는 자라
      // 어느 쪽 한 겹이 풀려도 **사람이 받아 둔 보고서가 가짜로 덮이면 안 된다**
      env: Object.assign({}, process.env, { DB_FILE: DB, DATABASE_URL: '', TRIAGE_REPORT: 보고서자리 }),
    });
    return JSON.parse(out);
  } finally {
    try { fs.unlinkSync(DB); } catch { /* 이미 없다 */ }
  }
}

// ── ⑴⑵ 갈래를 가르는가 ─────────────────────────────────────────────────────
console.log('── 갈래를 가르는가 ──');
const 넷 = 돌려본다([
  'request · GET /api/workouts · u7 · TypeError: rows is not iterable · src/db.js:812',
  'rejection · Error: connect ECONNREFUSED 10.0.0.1:5432 · src/storage.js:120',
  'request · POST /api/photos · u9 · Error: request entity too large · src/index.js:700',
  'request · GET /api/odd · u1 · RangeError: 듣도 보도 못한 것 · src/db.js:812',
]);
const 갈래들 = 넷.건들.map((b) => b.갈래);
ok('아는 꼴 셋을 제 갈래로', [
  갈래들.includes('줄의 모양이 다르다'),
  갈래들.includes('DB 에 못 닿았다'),
  갈래들.includes('보낸 것이 너무 크다'),
], [true, true, true]);
// ── ⑴-2 **메일·푸시·소셜·표 없음·꾸러미 없음** ── (2026-12-01 · 벼림)
//
// 12/1 에 `mailer.js`·`push.js` 가 실패를 **보고서로 보내기 시작했다** — 그 전에는
// `console.error` 한 줄로만 남아 부총재에게 **한 건도 안 왔다**(Render 로그 창은 몇
// 시간이면 흘러간다). 그 둘과, 라이브에서 났을 때 가장 늦게 들키는 셋을 여기서 지킨다.
//
// ★ 가장 중요한 줄은 **메일이 DB 로 잘못 갈리지 않는가**다 — SMTP 로 못 닿은 것도
// `connect ECONNREFUSED` 로 적힌다. 그 줄이 「DB 에 못 닿았다」로 서면 **멀쩡한 Neon**
// 을 들여다보게 만든다.
console.log('── 늦게 들키는 다섯을 제 갈래로 가르는가 ──');
const 다섯 = 돌려본다([
  'mail · MAIL /인증번호 · Error: connect ECONNREFUSED 1.2.3.4:587 · src/utils/mailer.js:88',
  'push · PUSH /알림 · WebPushError: Received unexpected response code · src/utils/push.js:98',
  'request · GET /api/oauth/google/callback · Error: invalid_grant · src/routes/oauth.js:588',
  'request · GET /api/workouts · u3 · error: relation "workouts" does not exist · src/storage.js:120',
  'request · POST /api/photos · u3 · Error: Cannot find module "sharp" · src/routes/photos.js:9',
]);
const 다섯갈래 = 다섯.건들.map((b) => b.갈래);
ok('다섯 다 제 갈래로', [
  다섯갈래.includes('메일이 안 나갔다'),
  다섯갈래.includes('알림이 안 갔다'),
  다섯갈래.includes('소셜 로그인이 거절됐다'),
  다섯갈래.includes('DB 에 그 표·칸이 없다'),
  다섯갈래.includes('배포에 그 꾸러미가 없다'),
], [true, true, true, true, true]);
ok('  모르는 꼴로 흘린 것이 없다', 다섯.모르는꼴, 0);
ok('★ 메일이 「DB 에 못 닿았다」로 잘못 갈리지 않는다',
  다섯갈래.includes('DB 에 못 닿았다'), false);
ok('  메일은 가장 급한 칸이다 (사람이 앱에 못 들어온다)',
  (다섯.건들.find((b) => b.갈래 === '메일이 안 나갔다') || {}).급함, 1);
ok('  DB 줄은 그대로 제 일을 한다',
  돌려본다(['rejection · Error: connect ECONNREFUSED 10.0.0.1:5432 · src/storage.js:120'])
    .건들[0].갈래, 'DB 에 못 닿았다');

ok('★ 모르는 꼴도 버리지 않는다', 넷.모르는꼴, 1);
const 모름 = 넷.건들.find((b) => /모르는 꼴/.test(b.갈래));
ok('  모르는 꼴에도 다음 걸음이 있다', !!모름 && /rules\.js/.test(모름.다음), true);

// ── ⑶ 순서가 급함 먼저인가 ─────────────────────────────────────────────────
console.log('\n── 순서 ──');
const 섞음 = 돌려본다([].concat(
  // 4급(사람이 먼저 끊었다) 을 **여섯 번**
  new Array(6).fill('request · GET /api/export/workouts · u3 · Error: aborted · src/index.js:700'),
  // 1급(판이 깨졌다) 을 **한 번**
  ['rejection · SyntaxError: Unexpected end of JSON input · src/storage.js:88'],
));
ok('★ 한 번 난 1급이 여섯 번 난 4급보다 위다',
  [섞음.건들[0].급함, 섞음.건들[0].횟수, 섞음.건들[1].급함, 섞음.건들[1].횟수], [1, 1, 4, 6]);

// ── ⑷ 코드를 진짜 읽어 오는가 ──────────────────────────────────────────────
console.log('\n── 그 줄의 코드 ──');
const 한건 = 돌려본다(['request · GET /api/workouts · u7 · TypeError: rows is not iterable · src/db.js:812']);
const 자리 = 한건.건들[0].자리[0];
ok('짧게 적힌 이름으로 파일을 찾아낸다', 자리.파일, 'backend/src/db.js');
ok('  줄 수도 그대로', 자리.줄, 812);
// 보고서 JSON 에는 자리와 자만 담고, 코드는 사람이 보는 화면에 찍는다 — 그쪽을 본다
// 사람 길(`--json` 없이)로 부르는 자리다 — **보고서 자리를 비켜 주지 않으면 진짜
// 보고서가 「0건」으로 덮인다.** 그것도 거짓이다 (2026-11-30 · 벼림)
const 화면 = execFileSync(process.execPath, [TRIAGE], {
  cwd: ROOT, encoding: 'utf-8',
  env: Object.assign({}, process.env, { DATABASE_URL: '', TRIAGE_REPORT: 보고서자리 }),
});
ok('기록이 없으면 그렇게 말한다 (안 터진다)', /터진 기록이 없다/.test(화면), true);

// 코드를 찍는지는 **진짜 파일의 그 줄**을 견줘 본다
const db줄 = fs.readFileSync(path.join(ROOT, 'backend/src/db.js'), 'utf-8').split(/\r?\n/)[811];
const 화면2 = (() => {
  const DB = path.join(os.tmpdir(), `check-triage-show-${process.pid}.json`);
  fs.writeFileSync(DB, JSON.stringify({
    users: [], _nextId: {},
    securityLogs: [{ type: 'server_error', timestamp: new Date().toISOString(),
      detail: 'request · GET /api/workouts · u7 · TypeError: rows is not iterable · src/db.js:812' }],
  }), 'utf-8');
  try {
    return execFileSync(process.execPath, [TRIAGE], {
      cwd: ROOT, encoding: 'utf-8',
      env: Object.assign({}, process.env, { DB_FILE: DB, DATABASE_URL: '', TRIAGE_REPORT: 보고서자리 }),
    });
  } finally { try { fs.unlinkSync(DB); } catch { /* 이미 없다 */ } }
})();
ok('★ 그 줄의 코드를 진짜로 찍는다', 화면2.includes((db줄 || '').trim().slice(0, 40)), true);
ok('  그 자리에 ▶ 를 세운다', /▶\s+812 │/.test(화면2), true);
ok('  마지막 손(커밋)도 적는다', /마지막 손 [0-9a-f]{7,}/.test(화면2), true);

// ── ⑸ 사람 수를 세는가 ────────────────────────────────────────────────────
console.log('\n── 몇 사람이 겪었나 ──');
const 세사람 = 돌려본다([
  'request · GET /api/goal · u1 · TypeError: Cannot read properties of undefined (reading \'startedAt\') · src/pages/GoalPage.jsx:304',
  'request · GET /api/goal · u2 · TypeError: Cannot read properties of undefined (reading \'startedAt\') · src/pages/GoalPage.jsx:304',
  'request · GET /api/goal · u3 · TypeError: Cannot read properties of undefined (reading \'startedAt\') · src/pages/GoalPage.jsx:304',
]);
ok('★ 한 가지로 묶고 사람 셋을 센다', [세사람.가지수, 세사람.건들[0].사람], [1, 3]);

// ── ⑹ 자가 없는 자리 ──────────────────────────────────────────────────────
console.log('\n── 자가 있나 ──');
const 자본다 = 돌려본다([
  'request · GET /api/x · u1 · TypeError: rows is not iterable · src/utils/errorLog.js:100',
]);
ok('그 파일을 보는 자를 찾아낸다',
  자본다.건들[0].자리[0].자.some((z) => /check-errorlog/.test(z)), true);
// ── ★ **모집단이 살아 있는가** ── (2026-12-01 · 벼림 · 정석 넘김)
//
// 위 줄은 **찾아낸 것**을 본다. 그런데 「자 없음」은 **못 찾은 것**으로 말하는 수다 —
// 훑기가 조용히 0개를 돌면(자리 이름이 바뀌거나 못 읽을 때 `continue` 한다) 이
// 관리자는 **모든 자리를 「자 없음」**이라 적고, 사람은 지키는 자가 있는 자리에
// 자를 또 만든다. **틀린 쪽으로 조용히** 가는 꼴이다.
//
// ★ **되돌려-FAIL 로는 이 구멍이 안 잡힌다** — 되돌려는 글을 직접 먹이는 쪽이라
// 훑기가 0개여도 멀쩡히 통과한다(12/1 · 정석이 맵시 자에서 같은 류를 잡아 넘겼다).
// 그래서 **센 수를 단언한다.** 지금 자는 backend·frontend 합쳐 200개를 넘는다 —
// 선은 낮게(50) 둔다. 자가 줄어서 우는 것이 아니라 **훑기가 죽어서** 울게 한다.
ok('★ 모집단이 살아 있다 (몇 개를 읽고 「자 없음」을 말하는가)',
  자본다.읽은자수 > 50, true);
console.log('       자 ' + 자본다.읽은자수 + '개를 읽었다');

// ── ⑺ 비어도 안 터진다 (위 `화면` 에서 이미 봤다) ─────────────────────────
console.log('\n── 보고서 파일 ──');
ok('보고서를 남긴다', fs.existsSync(보고서자리), true);

// ── ⑻ **자가 진짜 보고서를 덮지 않는가** ──────────────────────────────────
//
//   이 자는 가짜 오류를 먹여 돌린다. 그런데 관리자가 `--json` 에서도 보고서를
//   **제 자리에** 쓰고 있었다 — `npm run check` 를 한 번 돌리면 위 ⑹ 절의 가짜
//   (「GET /api/x」) 가 진짜 보고서 자리에 앉았다. 라이브 오류를 받아 둔 보고서가
//   그렇게 덮이면 그것을 읽는 쪽은 **오류가 그 한 건뿐이라고 잘못 읽는다.**
//   11/27~11/30 사흘간 트리에 떠 있던 미커밋 변경이 전부 이것이었다.
//   (2026-11-30 · 벼림 — 되돌리면 이 줄이 FAIL 로 울어야 한다)
console.log('\n── 진짜 보고서를 덮지 않는가 ──');
const 나중글 = (() => { try { return fs.readFileSync(진짜보고서, 'utf-8'); } catch { return null; } })();
ok('★ 자를 돌려도 진짜 보고서가 한 글자도 안 바뀐다', 나중글 === 처음글, true);
ok('  가짜는 진짜 보고서에 안 적힌다', !/api\/x/.test(나중글 || ''), true);

// 사람이 읽는 길(`--json` 없이)은 **그대로 남겨야 한다** — 안 쓰게 만든 것이 아니다
const 사람길자리 = path.join(os.tmpdir(), `check-triage-human-${process.pid}.json`);
치울것.push(() => { try { fs.unlinkSync(사람길자리); } catch { /* 안 생겼다 */ } });
try {
  execFileSync(process.execPath, [TRIAGE], {
    cwd: ROOT, encoding: 'utf-8',
    env: Object.assign({}, process.env, { DATABASE_URL: '', TRIAGE_REPORT: 사람길자리 }),
  });
} catch { /* 찍다 터져도 아래에서 파일로 판단한다 */ }
ok('  사람이 읽는 길에서는 보고서를 남긴다', fs.existsSync(사람길자리), true);

// 위 두 줄은 **자가 자리를 비켜 줘서** 지켜지는 것이다 — 그러면 관리자 쪽 가드는
// 누가 보나. 겹을 하나 벗겨 **자리를 안 주고 `--json` 으로** 직접 불러 본다.
// 관리자가 제 자리를 덮지 않아야 한다 (2026-11-30 · 벼림)
const 앞글 = (() => { try { return fs.readFileSync(진짜보고서, 'utf-8'); } catch { return null; } })();
const 맨DB = path.join(os.tmpdir(), `check-triage-bare-${process.pid}.json`);
fs.writeFileSync(맨DB, JSON.stringify({
  users: [], _nextId: {},
  securityLogs: [{ type: 'server_error', timestamp: new Date().toISOString(),
    detail: 'request · GET /api/맨손 · u1 · TypeError: rows is not iterable · src/db.js:812' }],
}), 'utf-8');
try {
  execFileSync(process.execPath, [TRIAGE, '--json'], {
    cwd: ROOT, encoding: 'utf-8',
    env: Object.assign({}, process.env, { DB_FILE: 맨DB, DATABASE_URL: '', TRIAGE_REPORT: '' }),
  });
} catch { /* 터져도 아래에서 파일로 판단한다 */ } finally {
  try { fs.unlinkSync(맨DB); } catch { /* 이미 없다 */ }
}
const 뒷글 = (() => { try { return fs.readFileSync(진짜보고서, 'utf-8'); } catch { return null; } })();
ok('★ 자리를 안 줘도 `--json` 이 제 보고서를 안 덮는다', 뒷글 === 앞글, true);
ok('  맨손으로 부른 가짜도 안 적힌다', !/api\/맨손/.test(뒷글 || ''), true);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
