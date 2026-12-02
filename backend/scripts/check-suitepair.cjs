// **건너뛴 자가 전부 어딘가에서 돌고 있나 — 묶음 짝 맞추기** (2026-12-02 · 정석)
//
//   npm run suitepair           (npm run check 에도 들어 있다 — 매 바퀴 돈다)
//   npm run suitepair -- --되돌려  일부러 어긋낸 꼴을 먹여 빨개지는지 본다
//
// ── 왜 세우나 ──
//
// `run-checks.cjs` 의 `SKIP` 에 적은 자는 **매 바퀴에서 빠진다.** 까닭이 「포트를
// 쓴다」라서 맞는 선인데, 그러면 **누군가 손으로 돌려야** 한다. 그 길이
// `npm run apis` 다(`backend/package.json`).
//
// **그 짝이 세 번 어긋났다.**
//
//   10/28  `check-admin-api` 가 SKIP 에만 있고 어느 묶음에도 없어 **날마다 안 돌았다.**
//          11/30 에 「막힌 계정이 로그인으로 들어온다」를 잡고 보니 **그 자리를 보던
//          자가 그것**이었다 — 자가 있는데도 결함이 살아남았다
//   12/01  `check-ratestatic` 을 SKIP 에 넣자마자 같은 꼴이 났다
//   12/02  `check-assets` — SKIP 10개 ↔ `apis` 9개. **어느 묶음에도 없었다.**
//          `npm run assets` 를 손으로 쳐야만 돌았다
//
// ★ **12/02 에 내가 `package.json` 글자를 손으로 메웠는데, 그것은 「그 한 번」만
// 막은 것이다.** 11번째가 SKIP 에 들어오면 똑같이 또 빠진다 — **류를 하나 닫으면
// 그 류를 전부 훑는 것까지가 한 건**인데 자리만 메웠다(근호가 2차에서 잡았다).
//
// ── 왜 이것이 비싼 구멍인가 ──
//
// 안 도는 자가 지키는 것이 **사람 폰에서만 터지는 사고**다. `check-assets` 는
// 없는 `.js` 조각에 `200 text/html` 을 주는 것을 막는다 — 그 HTML 이 `.js` 주소로
// 담기면 서비스워커가 「해시 박힌 이름은 안 낡는다」고 보아 **새로고침으로도 회복이
// 안 된다**(11/11 사고). **조각 이름이 바뀌는 배포 날** 열려 있던 탭이 그 길로 간다.
// 자가 안 돌면 **아무도 안 울고 사람만 막힌다.**
//
// ── 어떻게 보나 ──
//
// **양방향으로 본다.** `SKIP` 에만 있는 것(→ 아무도 안 돌린다)과 `apis` 에만 있는
// 것(→ SKIP 에서 빠졌는데 묶음에 남았다. 그러면 **두 번** 돈다 — 12/1 에
// `check-ratestatic` 이 그랬다) 둘 다 잡는다.
'use strict';
const fs = require('fs');
const path = require('path');

const 되돌려 = process.argv.includes('--되돌려');
const ROOT = path.resolve(__dirname, '..', '..');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

/**
 * `run-checks.cjs` 의 `SKIP` 열쇠들.
 *
 * ★ **`const SKIP = {` 부터 짝 맞는 `}` 까지만 읽는다.** 글 전체에 정규식을 걸면
 * **주석에 적힌 이름**(`check-web.cjs` · `check-admin-api`)까지 열쇠로 센다 —
 * 그 파일 머리글이 세 자리에서 이름을 말한다. 안 본 자리를 「있다」로 적는 것도
 * 「없다」로 적는 것만큼 거짓이다.
 */
function SKIP열쇠(글) {
  const a = 글.indexOf('const SKIP = {');
  if (a < 0) return null;
  let 깊 = 0; let 끝 = -1;
  for (let i = a + 'const SKIP = '.length; i < 글.length; i += 1) {
    if (글[i] === '{') 깊 += 1;
    else if (글[i] === '}') { 깊 -= 1; if (깊 === 0) { 끝 = i; break; } }
  }
  if (끝 < 0) return null;
  const 안 = 글.slice(a, 끝);
  // 열쇠는 **따옴표 뒤에 `:` 가 오는 것**만이다. 주석의 백틱 이름은 `:` 가 없다
  return [...new Set([...안.matchAll(/['"](check-[A-Za-z0-9_-]+\.cjs)['"]\s*:/g)].map((m) => m[1]))].sort();
}

/** `backend/package.json` 의 `apis` 줄이 부르는 자들 */
function apis자(줄) {
  return [...new Set((줄 || '').match(/check-[A-Za-z0-9_-]+\.cjs/g) || [])].sort();
}

const 돌리는자글 = fs.readFileSync(path.join(ROOT, 'scripts', 'run-checks.cjs'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend', 'package.json'), 'utf8'));
const skip = SKIP열쇠(돌리는자글);
const apis = apis자(pkg.scripts && pkg.scripts.apis);

console.log('── 건너뛴 자가 전부 어딘가에서 돌고 있나 ──');

// ★ **모집단이 살아 있다 — 단언으로 적는다.** 둘 중 하나가 비면 아래 「빠짐 0」은
// 「없다」가 아니라 「안 읽었다」다 (표 모양이 바뀌면 여기서 운다)
ok('★ 모집단이 살아 있다 — SKIP 표를 읽었다 · apis 줄을 읽었다',
  [Array.isArray(skip) && skip.length > 0, apis.length > 0], [true, true]);
if (!skip) {
  console.log('       ✗ `const SKIP = {` 를 못 찾았다 — `run-checks.cjs` 의 표 모양이 바뀌었다');
}
console.log(`       SKIP ${skip ? skip.length : 0}개 ↔ apis ${apis.length}개`);

if (skip && skip.length && apis.length) {
  // ⑴ SKIP 에만 있다 → **아무도 안 돌린다** (10/28 · 12/1 · 12/2 가 다 이 꼴)
  ok('★ SKIP 에 든 자가 전부 `apis` 에 있다 (아무도 안 돌리는 자가 없다)',
    skip.filter((f) => !apis.includes(f)), []);
  // ⑵ apis 에만 있다 → SKIP 에서 빠졌는데 묶음에 남았다. **두 번 돈다**
  ok('★ `apis` 에만 있는 자가 없다 (묶음에서 두 번 돌지 않는다)',
    apis.filter((f) => !skip.includes(f)), []);
  // ⑶ 그 자들이 실제로 파일로 있나 — 이름만 맞춰 두고 파일이 사라졌으면 묶음이 터진다
  ok('★ 그 자들이 `backend/scripts` 에 실제로 있다',
    apis.filter((f) => !fs.existsSync(path.join(ROOT, 'backend', 'scripts', f))), []);
}

// ── 되돌려 FAIL ──
if (되돌려) {
  console.log('\n── 되돌려 FAIL — 일부러 어긋낸 꼴을 먹인다 ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '울어야 한다 — ' + 무엇);
  };
  const 조용해야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '조용해야 한다 — ' + 무엇);
  };
  const 짝 = (s, a) => {
    const S = SKIP열쇠(s) || [];
    const A = apis자(a);
    return { 안돌림: S.filter((f) => !A.includes(f)), 두번: A.filter((f) => !S.includes(f)) };
  };
  const 표 = (...이름들) => 'const SKIP = {\n'
    + 이름들.map((n) => `  '${n}': '따로 돈다',\n`).join('') + '};\n';
  const 줄 = (...이름들) => 이름들.map((n) => `node scripts/${n}`).join(' && ');

  // ⑴ 12/2 에 실제로 난 꼴 — SKIP 10 ↔ apis 9
  울어야한다('SKIP 에만 있는 자 (12/2 `check-assets` 그 꼴)',
    짝(표('check-a.cjs', 'check-b.cjs'), 줄('check-a.cjs')).안돌림.length === 1);
  // ⑵ 12/1 에 난 반대쪽 꼴 — 묶음에서 두 번 돈다
  울어야한다('`apis` 에만 있는 자 (두 번 돈다)',
    짝(표('check-a.cjs'), 줄('check-a.cjs', 'check-b.cjs')).두번.length === 1);
  // ⑶ 짝이 맞으면 조용
  조용해야한다('짝이 맞는다',
    짝(표('check-a.cjs', 'check-b.cjs'), 줄('check-b.cjs', 'check-a.cjs')).안돌림.length === 0);
  // ⑷ ★ **주석에 적힌 이름을 열쇠로 세지 않는다** — `run-checks.cjs` 머리글이
  // 세 자리에서 이름을 말한다. 세면 **거짓 FAIL** 이 상시로 난다
  조용해야한다('★ 주석·백틱에 적힌 이름은 열쇠가 아니다',
    짝("// `check-web.cjs` 는 건너뛰지 않는다\n" + 표('check-a.cjs'), 줄('check-a.cjs')).안돌림.length === 0);
  // ⑸ ★ 표를 아예 못 읽으면 **0건 통과로 넘기지 않는다**
  울어야한다('★ `const SKIP = {` 가 없으면 못 읽었다고 말한다',
    SKIP열쇠('그런 표가 없는 글') === null);
}

console.log('');
if (bad === 0) {
  console.log('건너뛴 자가 전부 `npm run apis` 에서 돈다 — '
    + `**SKIP ${skip ? skip.length : 0}개 ↔ apis ${apis.length}개를 읽고 하는 말이다**`);
} else {
  console.log(bad + '건 FAIL');
}
process.exitCode = bad === 0 ? 0 : 1;
