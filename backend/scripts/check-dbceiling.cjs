// **상한이 배포판이 들 수 없는 상태를 허락하는가** (2026-11-30 · 정석)
//
//   node scripts/check-dbceiling.cjs          (npm run check 가 찾아서 돈다)
//   node scripts/check-dbceiling.cjs --되돌려   눈금을 떼어 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// 상한(`utils/rowCaps.js`)은 **한 사람 몫**이다. 그 머리글은 서버가
// `--max-old-space-size=256` 으로 돈다는 것까지 알고 적혀 있지만 **합을 본 적이 없다.**
// 11/30 에 배포판 깃발 그대로 재 보니 —
//
//     전체 줄     판 크기     배포판            RSS(최고)
//     150,000     29MB       떴다               189MB
//     300,000     58MB       떴다               370MB   ← 512MB 그릇의 72%
//     500,000     98MB       힙 256 에선 **못 뜬다** · 힙 320 에선 떴다(RSS 434MB)
//     600,000    111MB       **못 뜬다** (힙 320) ← 지금의 벽
//
// 운동 상한이 한 사람 6만 줄이라 **9명**이 상한까지 쓰면 54만 줄이고, 그 크기에서는
// **서버가 뜨지 못한다.** 느려지는 것이 아니다 — 앱이 아무에게도 안 열리고, 열리지
// 않으니 **앱 안에서 지울 길도 없다.** 제품 안에서 되돌릴 수 없는 상태는 이것 하나다.
//
// ── 이 자가 지키는 것 ──
//
// 막는 것은 이 자의 몫이 아니다(막는 선을 둘지는 주인 결정이다). 이 자가 지키는 것은
// **그 수가 조용히 어긋나지 않는 것**이다 —
//
//   1 눈금이 **달려 있다** — 뜰 때 한 번 말하고, 관리자 화면이 그것을 받는다
//   2 선이 **재서 나온 수**와 같다 (누가 선만 올려 조용히 넓히지 못하게)
//   3 등급이 줄 수대로 갈린다 (안전 · 주의 · 위험 · 벽)
//   4 ★ **상한과 벽이 어긋나 있다는 것을 자가 알고 있다** — 한 사람 상한을 올리는 날
//     이 줄이 울린다. 「몇 명이면 서버가 안 뜨는가」를 **수로** 말한다
//   5 세는 손이 **공짜다** — 판 전체를 글자로 만들지 않는다
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, '.check-dbceiling.json');
const 되돌려 = process.argv.includes('--되돌려');

process.env.DB_FILE = TMP;
const clean = require('./_tmpdb.cjs')(TMP);
clean();

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};

// ── 되돌리기는 **트리를 안 건드린다** — 글만 고쳐 그 자리에서 돌린다 ──
function 들이기(되돌릴까) {
  const f = path.join(ROOT, 'src', 'utils', 'dbCeiling.js');
  let s = fs.readFileSync(f, 'utf8');
  if (되돌릴까) {
    // 옛 꼴: **눈금이 없었다.** 선을 아무렇게나 크게 두면 등급이 영영 '안전' 이다
    s = s.replace(/const 주의선 = \d+;/, 'const 주의선 = 99999999;');
    s = s.replace(/const 위험선 = \d+;/, 'const 위험선 = 99999999;');
    s = s.replace(/const 벽 = \d+;/, 'const 벽 = 99999999;');
  }
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', s)(mod, mod.exports,
    (n) => require(n.startsWith('.') ? path.join(ROOT, 'src', 'utils', n) : n));
  return mod.exports;
}
const 바닥 = 들이기(되돌려);
if (되돌려) console.log('※ 눈금을 떼었다 — **빨개져야 한다**\n');

// ── 가짜 판 하나 ── 줄 수만 묻는 자라 줄 수만 있으면 된다
const 판주기 = (n) => ({ rowCount: (k) => (k === 'workouts' ? n : 0) });

console.log('── 1 · 2 선이 재서 나온 수와 같은가 ──');
ok('주의선 150,000', 바닥.주의선, 150000);
ok('위험선 250,000', 바닥.위험선, 250000);
// ── ★ **벽은 힙 뚜껑에 달렸다** ── (2026-11-30 · 벼림이 재서 밀었다)
//
//   이 자는 벽을 **500,000 으로 박아** 두고 있었다. 그 수는 힙 뚜껑 256MB 에서
//   잰 것이고, 그 256 은 **까닭이 적혀 있지 않은 수**였다(옛 커밋에서 들어왔다).
//   무료 판 그릇은 512MB 이니 **절반밖에 안 쓰고 있었다** — 깃발을 **320** 으로
//   올리니(`render.yaml` · `package.json`) 벽이 **55만 줄까지** 밀렸다:
//   500,000 떴다(RSS 434MB) · 550,000 떴다(471MB) · **600,000 FATAL**.
//   **평소 비용은 0 이다**(작은 판 RSS 는 힙 뚜껑과 무관하다 — 3만 줄에서 둘 다 73MB).
ok('★ 벽 600,000 (힙 320 에서 재서 **뜨지 못한** 그 수)', 바닥.벽, 600000);
ok('  그 벽이 전제하는 힙 뚜껑을 적어 둔다', 바닥.전제힙MB, 320);

console.log('\n── 3 등급이 줄 수대로 갈리는가 ──');
ok('10만 줄은 안전', 바닥.재기(판주기(100000)).등급, '안전');
ok('15만 줄부터 주의', 바닥.재기(판주기(150000)).등급, '주의');
ok('25만 줄부터 위험', 바닥.재기(판주기(250000)).등급, '위험');
// 50만은 **떴다**(힙 320) — 벽은 그 위다. 55만도 떴고 60만에서 못 떴다
ok('★ 60만 줄은 벽', 바닥.재기(판주기(600000)).등급, '벽');
ok('  50만 줄은 아직 벽이 아니다 (떴다 — RSS 434MB)', 바닥.재기(판주기(500000)).등급, '위험');
ok('  어림 크기도 말한다 (30만 줄 ≈ 55~60MB)',
  바닥.재기(판주기(300000)).어림MB > 50 && 바닥.재기(판주기(300000)).어림MB < 62, true);
ok('  위험 · 벽은 **뜨지 못한다**는 말을 담는다',
  [/뜨지 못/.test(바닥.재기(판주기(250000)).말), /뜨지 못/.test(바닥.재기(판주기(600000)).말)],
  [true, true]);

console.log('\n── 4 ★ 상한과 벽이 어긋난 것을 아는가 ──');
const { CAPS } = require('../src/utils/rowCaps');
const 어긋남 = 바닥.상한과벽(3);
ok('한 사람 운동 상한을 그 표에서 읽는다', 어긋남.한사람운동상한, CAPS.workouts);
ok('★ **몇 명이면 서버가 안 뜨는지**를 수로 말한다',
  어긋남.벽까지사람, Math.floor(바닥.벽 / CAPS.workouts));
// 벽이 60만으로 밀려 그 수가 **정확히 열 명**이 됐다(6만 × 10). 뜻은 그대로다 —
// **열 명으로 벽에 닿는다.** 상한이 여전히 벽을 허락한다(주인 결정 자리)
ok('  열 명이면 벽에 닿는다 — **상한이 벽을 허락한다**', 어긋남.벽까지사람 <= 10, true);
ok('  지금 사람 수도 같이 말한다', /지금 3명/.test(어긋남.말), true);

console.log('\n── 5 세는 손이 공짜인가 (판 전체를 글자로 만들지 않는다) ──');
// `db.rowCount` 는 배열 길이다. **글자로 만드는 손을 부르면** 여기서 걸린다
const 부른것 = [];
const 감시판 = {
  rowCount: (k) => { 부른것.push(k); return 10; },
  // 이 둘을 부르면 그것이 바로 우리가 걱정하는 비용이다
  flushNow: () => 부른것.push('flushNow'),
  _json: () => 부른것.push('stringify'),
};
바닥.재기(감시판);
ok('줄 수만 묻는다', [부른것.includes('flushNow'), 부른것.includes('stringify')], [false, false]);
ok('  세는 갈래를 다 묻는다', 부른것.length, 바닥.세는갈래.length);
// 진짜 `db.rowCount` 도 **없는 갈래에 `null`** 을 준다 (0 을 주면 「비었다」로 읽힌다)
const db = require('../src/db');
ok('  모르는 갈래에는 `null` 을 준다', db.rowCount('없는갈래'), null);
ok('  있는 갈래에는 수를 준다', typeof db.rowCount('workouts'), 'number');

console.log('');
if (bad) {
  console.log(`FAIL ${bad}건`);
  if (되돌려) console.log('※ 되돌려서 빨개진 것이다 — **자가 제 몫을 한다**');
} else {
  console.log(되돌려
    ? '★ 되돌렸는데 **통과했다** — 이 자는 그 눈금을 안 보고 있다'
    : '눈금이 달려 있고, 선이 재서 나온 수와 같다');
}
clean();
process.exit(되돌려 ? (bad ? 0 : 1) : (bad ? 1 : 0));
