// ── `.slice(x.indexOf(…))` — 못 찾으면 창이 뒤집힌다 ── (2026-12-03 · 정석)
//
//   npm run window    (backend/ · `npm run check` 에도 들어 있다)
//
// 자들이 소스에서 한 토막을 떼어 볼 때 이렇게 적어 왔다 —
//
//     const 창 = src.slice(src.indexOf("router.post('/login'"), src.indexOf("…'/refresh'"));
//
// ★ **`indexOf` 가 못 찾으면 `-1`** 이고, `slice(-1, …)` 은 **맨 끝 한 글자**다.
// 그 1글자 창에 `.test()` 를 하면 **조용히 `false`** → **거짓 FAIL**. 「코드가
// 틀렸다」가 아니라 「자가 과녁을 잃었다」인데 화면에는 똑같이 빨갛게 보인다.
//
// 12/3 에 비밀번호 견주기를 **한 벌로 묶는 고침 하나**가 이 꼴을 자 **넷**에서
// 동시에 드러냈다 — `check-sociallink` 는 「소셜 가입이 막혔다」로 보였고
// (앱은 멀쩡했다) `check-lockpair`·`check-security`·`check-signup` 도 같은 꼴이었다.
// 근호가 전수로 세어 확정 목록을 줬고, 내가 다시 세어 **38곳**(자 37 · 앱 1)이다.
//
// ── 이 자가 하는 일 ──
//
//   ① **새로 생기는 것을 막는다** — 아래 `옛빚` 에 없는 자리가 나오면 FAIL.
//      몸통 한 벌(`scripts/lib/window.cjs` 의 `창`·`창잡기`)을 쓰라고 말한다
//   ② ★ **빚 목록이 썩지 않게 한다** — 갚은 자리가 목록에 남아 있으면 FAIL.
//      (근호가 제 ⑵ 에서 세운 선이다. 안 하면 목록이 영영 안 줄고 거짓이 된다)
//   ③ 모집단을 글자로 적는다 — 조각 수 · `.slice(` 쓰임 · 찾개 쓰임.
//      **그 둘이 0 이면 「0건」은 통과가 아니다**
//
// ── 왜 서른여덟 곳에 지킴을 넣지 않는가 ──
//
// 그러면 **새 자를 쓰는 사람이 그것을 기억해야 하는 구조**가 된다 — 10/27 에
// `_tmpdb.cjs` 머리글에 적어둔 그 말이고 실제로 그때 잊었다. 한 자리에 두면
// 서른아홉 번째가 생겨도 지킴이 **공짜로 따라온다.**
//
// 되돌려-FAIL: `--되돌려` 를 주면 **갚은 자리 하나를 목록에 남겨 둔** 판과
// **빚에 없는 새 자리**를 먹인 판으로 읽는다 — 둘 다 FAIL 이어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
let 센것 = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  센것 += 1;
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── ★ **옛 빚** ── 2026-12-03 에 이미 있던 자리들. **늘리지 말고 줄여라.**
//
// 내가 만든 것이 아니고, 좁혀 덮을 것도 아니다(그러면 원래 잡으려던 것이 같이
// 비켜 간다 — 근호가 제 ⑵ 에서 ⒝ 를 버린 그 까닭이다). 그래서 **글자로 박고**
// 새로 생기는 것만 FAIL 한다. 갚으면 **이 목록에서 지워야** 한다(위 ②).
//
// 갚는 법: `scripts/lib/window.cjs` 의 `창(글, 머리, 꼬리)` 를 쓴다 —
// 못 찾으면 `null` 이라 부르는 쪽이 **반드시 보고 가르게** 된다. 판에 바로
// FAIL 을 올리고 싶으면 `창잡기(ok, 이름, …)`.
const 옛빚 = [
  'backend/scripts/check-cache.cjs',
  'backend/scripts/check-cspnarrow.cjs',
  'backend/scripts/check-doubt1125.cjs',
  'backend/scripts/check-fields.cjs',
  'backend/scripts/check-pwkick.cjs',
  'backend/scripts/check-reminder.cjs',
  'backend/scripts/check-routines.cjs',
  'backend/scripts/check-security.cjs',
  'backend/scripts/check-shrinkold.cjs',
  'backend/scripts/check-tag.cjs',
  'backend/src/routes/security.js',
  'frontend/scripts/check-apipath.cjs',
  'frontend/scripts/check-cardio.cjs',
  'frontend/scripts/check-cardiohands.cjs',
  'frontend/scripts/check-data.cjs',
  'frontend/scripts/check-dayroutine.cjs',
  'frontend/scripts/check-doubt1125.cjs',
  'frontend/scripts/check-handoff.cjs',
  'frontend/scripts/check-layer.cjs',
  'frontend/scripts/check-maint.cjs',
  'frontend/scripts/check-privacy.cjs',
  'frontend/scripts/check-settings.cjs',
  'frontend/scripts/check-step.cjs',
  'frontend/scripts/check-sweep1125.cjs',
  'frontend/scripts/check-todo1126.cjs',
];

// ── 훑기 ── ★ 식에 **역슬래시를 안 쓴다** — 이 껍데기가 한 겹을 먹는다
// (오늘 창 넷이 여섯 번 밟았다 · `shell-eats-backslash`). 글자 포함으로만 본다.
const 비킴 = new Set(['node_modules', '.git', 'dist', 'build', 'android', 'ios', '.vite', 'coverage']);
const 찾개 = ['indexOf(', 'lastIndexOf(', 'findIndex(', 'search('];
// ★ **한글 이름을 받아야 한다** (2026-12-03 · 되돌려가 잡았다).
// 첫 판은 `/^[A-Za-z0-9_$.[\]]+$/` 였고 **한글 변수를 못 봤다** — 이 저장소는
// 이름이 거의 다 한글이라 그물에 큰 구멍이었다(`check-apipath:131` 의 `어쩌.indexOf`
// 를 놓쳐 「이미 갚았다」로 셌다). ASCII 가 아닌 글자도 이름으로 받는다
const 이름글자 = /^[\p{L}\p{N}_$.[\]]+$/u;

const 파일들 = [];
(function 훑(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (비킴.has(e.name) || e.name.startsWith('.claude')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { 훑(p); continue; }
    if (/\.(cjs|js|mjs)$/.test(e.name)) 파일들.push(p);
  }
}(ROOT));

let 슬라이스수 = 0;
let 찾개수 = 0;
const 걸린것 = [];
for (const p of 파일들) {
  let t;
  try { t = fs.readFileSync(p, 'utf8'); } catch { continue; }
  슬라이스수 += (t.match(/\.slice\(/g) || []).length;
  for (const c of 찾개) 찾개수 += t.split(c).length - 1;
  const 이름 = path.relative(ROOT, p).replace(/\\/g, '/');
  t.split(/\r?\n/).forEach((l, i) => {
    const s = l.trim();
    if (s.startsWith('//') || s.startsWith('*')) return;        // 주석은 안 센다
    let at = 0;
    for (;;) {
      at = l.indexOf('.slice(', at);
      if (at < 0) break;
      const 머리 = l.slice(at + '.slice('.length).replace(/^\s+/, '');
      // 첫 인자가 **찾개 부름**으로 시작하는가 — `X.indexOf(` 꼴
      const 맞나 = 찾개.some((c) => {
        const j = 머리.indexOf(c);
        return j > 0 && 이름글자.test(머리.slice(0, j));
      });
      if (맞나) 걸린것.push({ 자리: 이름 + ':' + (i + 1), 파일: 이름, 줄: s.slice(0, 110) });
      at += 1;
    }
  });
}

// ── ★ 모집단 ── 아래 수는 읽은 것이 있을 때만 뜻이 있다
console.log('── 모집단 ──');
console.log(`   조각 ${파일들.length}개 · \`.slice(\` 쓰임 ${슬라이스수}곳 · 찾개 쓰임 ${찾개수}곳`);
// ★ 말머리에 **「모집단」**을 적는다 — `scripts/lib/census.cjs` 가 그 글자로 알아본다.
// 「그물이 살아 있다」로 적었더니 그 자가 **「모집단을 안 말하는 자」**로 셌다 (12/3)
ok('★ 모집단이 살아 있다 — `.slice(` 와 찾개를 실제로 읽었다',
  슬라이스수 > 100 && 찾개수 > 100, true);
console.log(`   걸린 자리 ${걸린것.length}곳 · 옛 빚 목록 ${옛빚.length}파일`);

// ── ① 빚에 없는 **새 자리** ──
console.log('\n── ① 새로 생긴 자리가 없는가 ──');
const 빚 = new Set(옛빚);
if (되돌려) 빚.delete('backend/scripts/check-tag.cjs');     // 되돌려: 빚에서 하나 뺀다
const 새것 = [...new Set(걸린것.filter((x) => !빚.has(x.파일)).map((x) => x.자리))];
ok('★ 빚 목록에 없는 자리가 없다 (몸통 한 벌 `창()` 을 써라)', 새것, []);
for (const x of 새것.slice(0, 12)) console.log('       ' + x);
if (새것.length) {
  console.log('       → `scripts/lib/window.cjs` 의 `창(글, 머리, 꼬리)` 를 써라.');
  console.log('         못 찾으면 `null` 이라 부르는 쪽이 반드시 보고 가른다');
}

// ── ② ★ 빚 목록이 썩지 않는가 ──
console.log('\n── ② 갚은 것이 목록에 남아 있지 않은가 ──');
const 남은파일 = new Set(걸린것.map((x) => x.파일));
let 갚음 = 옛빚.filter((f) => !남은파일.has(f));
// 되돌려: 갚은 것 하나를 목록에 남겨 둔 꼴을 먹인다
if (되돌려) 갚음 = 갚음.concat('backend/scripts/check-nonexistent-paid.cjs');
ok('★ 갚은 자리가 목록에 남아 있지 않다 (남으면 목록이 거짓이 된다)', 갚음, []);
if (갚음.length) console.log('       → 위 파일들을 `옛빚` 에서 지워라 — 이미 갚았다');

// ── ③ 몸통 한 벌이 있고 **못 찾으면 null** 인가 ──
console.log('\n── ③ 몸통 한 벌 ──');
const 한벌 = path.join(ROOT, 'scripts', 'lib', 'window.cjs');
ok('`scripts/lib/window.cjs` 가 있다', fs.existsSync(한벌), true);
if (fs.existsSync(한벌)) {
  const { 창, 창잡기 } = require(한벌);
  const 글 = 'AAA START 가운데 END BBB';
  ok('  창을 잡으면 머리 글자를 포함해 준다', 창(글, 'START', 'END').글, 'START 가운데 ');
  ok('★ 머리를 못 찾으면 **`null`** 이다 (빈 글자를 주면 또 조용해진다)',
    창(글, '없는것', 'END'), null);
  ok('★ 꼬리를 못 찾으면 **`null`** 이다', 창(글, 'START', '없는것'), null);
  ok('  창이 뒤집히면 `null` 이다', 창('END ... START', 'START', 'END'), null);
  const 판 = [];
  창잡기((n, g, w) => 판.push(JSON.stringify(g) === JSON.stringify(w)), '시험', 글, '없는것', 'END');
  ok('★ `창잡기` 는 못 잡으면 **판에 FAIL 을 올린다**', 판, [false]);
}

console.log(`\n★ 판정한 칸 ${센것}개 · 통과 ${센것 - bad} · FAIL ${bad}`
  + (센것 === 0 ? '  ← **한 칸도 안 돌았다. 통과가 아니다**' : ''));
if (센것 === 0) bad += 1;
console.log(bad ? `\n${bad}건 FAIL` : '\n모두 통과');
process.exit(bad ? 1 : 0);
