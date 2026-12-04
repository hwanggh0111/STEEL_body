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
//
// ── 못 보는 것을 적어 둔다 (2026-12-02 · 근호가 재서 짚었다) ──
//
// ⒜ **자 이름에 한글이 들면 양쪽이 똑같이 눈뜬 채 지나간다** —
//    `SKIP열쇠` 와 `apis자` 가 다 `check-[A-Za-z0-9_-]+\.cjs` 를 본다. 양쪽이
//    **같이** 못 보므로 짝은 그대로 맞고, 거짓 FAIL 도 안 난다. 다만 그 자는
//    **이 자의 축 밖**이다. 오늘 실측 — 자 이름 **231개 전수에 ASCII 아닌 것 0개**.
//    이 집은 자 **내용**엔 한글을 쓰고 **파일 이름**엔 안 쓴다. 그 관습이 깨지는 날
//    이 줄을 다시 읽어라.
//
// ⒝ ★ **`SKIP` 표는 방 둘이 같이 쓰는데 `apis` 는 backend 것뿐이다.**
//    `run-checks.cjs` 는 `cwd/scripts` 를 보므로 frontend 에서도 같은 표를 쓴다.
//    누가 **frontend 자**를 `SKIP` 에 넣으면 이 자가 「`apis` 에 없다」고 우는데,
//    **그 말대로 고치면 frontend 자를 backend 묶음에 넣는 꼴**이 된다.
//    오늘 실측 — SKIP 에 frontend 자 **0개**(열 개 다 backend 것이다).
//    그런 날이 오면 고칠 것은 이 자가 아니라 **frontend 쪽에 짝이 되는 묶음 줄**이다.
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
  const 줄들 = 글.split('\n');
  const 시작 = 줄들.findIndex((l) => l.includes('const SKIP = {'));
  if (시작 < 0) return null;
  // ── ★ **중괄호를 세지 않는다 — 줄 모양으로 끊는다** ── (12/2 · 근호가 찾았다)
  //
  // 처음에 `{` `}` 짝을 글자로 셌다. 그런데 **까닭 글자 안의 `}` 한 글자**면
  // (`'{포트}를 쓴다'` 같은) 표가 거기서 잘린다. 근호가 심어 재현했다 —
  // 표를 **1개로 잘라 읽고** `SKIP 1 ↔ apis 2` 로 **엉뚱한 자를 지목해 FAIL** 했다.
  //
  // ★ **놓치는 것보다 나쁘다.** 거짓 FAIL 은 다음 사람이 자를 꺼버리게 만든다.
  // 그리고 표가 잘려도 열쇠가 하나만 남으면 모집단 줄(`length > 0`)은 **통과**한다 —
  // `README_HEAD = 60` 과 같은 류인데 방향이 거짓 FAIL 쪽이다.
  //
  // 이 자의 본뜻이 「표에 줄이 늘어도 이 자는 안 고친다」이고, **늘리는 사람이 적는
  // 것은 까닭 글자**다. 거기에 중괄호 한 글자면 그날부터 수가 거짓이 된다.
  //
  // ★ **`알맹이()` 로 주석을 걷어 쓰는 길은 안 쓴다.** 근호가 오늘 그 손이
  // `accept="image/*"` 에서 **진짜 코드를 1,497자 먹는 것**을 잡았다
  // (`check-cssvar` 에서 고쳤다). 여기서 쓰면 **그 버그를 물려받는다.**
  //
  // 그래서 **닫는 줄이 `};` 인 줄**까지만 읽는다 — 그 표는 한 줄에 한 열쇠인
  // 글자표이고, 그 모양이 깨지면 아래 열쇠 셈에서 수가 줄어 모집단 줄이 말해준다.
  let 끝 = -1;
  for (let i = 시작 + 1; i < 줄들.length; i += 1) {
    if (줄들[i].trim() === '};') { 끝 = i; break; }
  }
  if (끝 < 0) return null;
  const 안 = 줄들.slice(시작, 끝);
  // 열쇠는 **줄 머리에서 따옴표로 시작해 `:` 가 오는 것**만이다.
  // 주석의 백틱 이름(`` `check-web.cjs` ``)은 `:` 가 없어 안 걸린다
  const 열쇠 = [];
  for (const l of 안) {
    const m = l.match(/^\s*['"](check-[A-Za-z0-9_-]+\.cjs)['"]\s*:/);
    if (m) 열쇠.push(m[1]);
  }
  return [...new Set(열쇠)].sort();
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

// ── ★ **판정 셋을 한 몸통으로 — 되돌려가 「같은 손」을 먹일 수 있어야 자다** ──
// (12/4 · 벼림 · 12/2 장부 ⑷ · 근호가 짚었다)
//
// 전에는 ⑺ 이 `fs.existsSync` 를 **제가 다시 불러** 재고 있었다. 그래서
// **⑶ 의 단언을 지워도 `--되돌려` 가 그대로 초록**이었다 — 되돌려가 과녁이 아니라
// **제 복사본**을 재고 있었던 것이다(`check-cssvar` 의 ⑶ 과 같은 류다).
//
// ★ 그 자리를 **글로 지키지 않는다** — 제 파일 글을 읽어 「⑶ 줄이 있나」를 보면
// **순환**이다(과녁과 보는 손이 한 파일이면 함께 움직여 스스로 맞는다).
// 대신 판정을 **몸통 하나**로 내리고, 되돌려는 그 몸통에 **지어낸 모집단**을
// 먹여 ⑶ 이 실제로 빨개지는지 본다. 몸통에서 ⑶ 을 걷으면 되돌려가 **판정이
// 셋 다 돌지 않는다**로 바로 운다.
function 짝판정({ skip, apis, 적기 }) {
  // ⑴ SKIP 에만 있다 → **아무도 안 돌린다** (10/28 · 12/1 · 12/2 가 다 이 꼴)
  적기('★ SKIP 에 든 자가 전부 `apis` 에 있다 (아무도 안 돌리는 자가 없다)',
    skip.filter((f) => !apis.includes(f)), []);
  // ⑵ apis 에만 있다 → SKIP 에서 빠졌는데 묶음에 남았다. **두 번 돈다**
  적기('★ `apis` 에만 있는 자가 없다 (묶음에서 두 번 돌지 않는다)',
    apis.filter((f) => !skip.includes(f)), []);
  // ⑶ 그 자들이 실제로 파일로 있나 — 이름만 맞춰 두고 파일이 사라졌으면 묶음이 터진다
  적기('★ 그 자들이 `backend/scripts` 에 실제로 있다',
    apis.filter((f) => !fs.existsSync(path.join(ROOT, 'backend', 'scripts', f))), []);
}

if (skip && skip.length && apis.length) {
  짝판정({ skip, apis, 적기: ok });
}

// ── ★ **이음새 — `apis` 가 `&&` 로 이어져 있으면 앞이 터지면 뒤가 조용히 안 돈다** ──
// (12/4 · 벼림 · 근호가 짚었다)
//
// 짝이 맞는 것만으로는 **안 돈다**. 12/4 까지 `apis` 는 자 **열한 개**를 `&&`
// **열 개**로 이어 붙인 한 줄이었다 — 앞이 하나 터지면 **뒤 열 개가 조용히 안
// 돈다.** 이 자는 그동안 「이름이 줄에 있나」만 보고 **끝까지 도는지는 안 봤다.**
//
// ★ 이 집은 그 사고를 이미 치렀다 — `run-checks.cjs:145` 가 그 자리에 적어 뒀다
// (「옛 `&&` 줄에서는 이 자리에서 뒤가 조용히 사라졌다」). 묶음은 `spawnSync` 로
// 하나씩 돌리게 고쳤는데 **따로 도는 길은 안 고쳐져 있었다.**
function 이음새판정({ 줄, 돌리는자있나, 적기 }) {
  적기('★ `apis` 가 `&&` 로 자를 잇지 않는다 (앞이 터지면 뒤가 조용히 안 돈다)',
    /&&/.test(줄 || ''), false);
  적기('★ `apis` 가 하나씩 돌리는 자를 부른다 (`run-apis.cjs`)',
    /run-apis\.cjs/.test(줄 || ''), true);
  적기('  그 자가 파일로 있다', 돌리는자있나, true);
}

이음새판정({
  줄: (pkg.scripts && pkg.scripts.apis) || null,
  돌리는자있나: fs.existsSync(path.join(ROOT, 'backend', 'scripts', 'run-apis.cjs')),
  적기: ok,
});

// ── ★ **파일이 있는 것으로는 모자랐다 — 빈 몸통이 전부를 삼킨다** ──
// (12/4 · 벼림 · 근호 검수 FAIL ⓒ)
//
// 내가 `&&` 를 닫은 바로 옆에 **같은 꼴이 다시 서 있었다.** 이 자가 보던 것이
// 「이름이 불리나 + 파일이 있나」라서, `run-apis.cjs` 를 **`// 비웠다` 한 줄로
// 바꿔도 통과**했다. 근호가 그 상태에서 실제로 돌려 재 줬다 —
//
//     node scripts/run-apis.cjs <이름 11개>  → 아무 출력 없음 · 나간 값 0
//
// 즉 **`npm run apis` 가 0개를 돌리고 「통과」로 끝난다.** 전에는 `&&` 가 뒤를
// 삼켰고, 이제는 **빈 몸통이 전부를 삼킨다.** 꼴만 바뀐 10/28 사고다.
//
// ★ 근호 권고 ⑴(「돌리는 자가 제 일을 수로 말하게」)만으로는 **이 꼴이 안 닫힌다** —
// 빈 파일에는 그 수를 말할 코드 자체가 없다. 그래서 ⑵ 쪽으로 닫는다: **이 자가
// 그 자를 진짜로 돌려 본다.** (⑴ 도 같이 넣었다 — `run-apis` 가 돌린 수와 받은
// 수가 다르면 스스로 나간 값 1 을 낸다. 거기는 `break`·거르개 버그를 잡는 자리다)
//
// 돌리는 자리는 **임시 자리의 사본**이다 — 가짜 자를 공유 트리에 두지 않는다
// (`os.tmpdir()` + 프로세스 번호 · 12/3 에 자 31개를 그렇게 옮겼다).
function 돌림판정({ 잰것, 적기 }) {
  적기('★ 돌리는 자가 받은 이름을 **실제로 돌린다** (가짜 셋을 먹여 봤다)', 잰것.돌린수, 3);
  적기('  하나가 FAIL 하면 나간 값이 1 이다', 잰것.나간값, 1);
  적기('  ★ 앞이 FAIL 해도 **뒤 자가 돈다** (`&&` 가 아니다)', 잰것.마지막돌았나, true);
}

/** `run-apis.cjs` 사본을 임시 자리에 두고 **가짜 자 셋**을 먹여 본다 */
function 돌려보기() {
  const os = require('os');
  const { spawnSync } = require('child_process');
  const 방 = fs.mkdtempSync(path.join(os.tmpdir(), 'suitepair-' + process.pid + '-'));
  try {
    const 원본 = path.join(ROOT, 'backend', 'scripts', 'run-apis.cjs');
    if (!fs.existsSync(원본)) return { 돌린수: null, 나간값: null, 마지막돌았나: null, 까닭: '그 자가 없다' };
    fs.copyFileSync(원본, path.join(방, 'run-apis.cjs'));
    const 끝표 = 'ZZZ마지막이돌았다ZZZ';
    fs.writeFileSync(path.join(방, 'check-zzz-a.cjs'), 'process.exit(0);\n');
    fs.writeFileSync(path.join(방, 'check-zzz-b.cjs'), 'process.exit(1);\n');
    fs.writeFileSync(path.join(방, 'check-zzz-c.cjs'), 'console.log("' + 끝표 + '");process.exit(0);\n');
    const r = spawnSync(process.execPath,
      [path.join(방, 'run-apis.cjs'), 'check-zzz-a.cjs', 'check-zzz-b.cjs', 'check-zzz-c.cjs'],
      { encoding: 'utf-8' });
    const 글 = (r.stdout || '') + (r.stderr || '');
    const m = 글.match(/돌린 자 (\d+)/);
    return {
      돌린수: m ? Number(m[1]) : 0,
      나간값: r.status,
      마지막돌았나: 글.includes(끝표),
    };
  } finally {
    // ★ 가짜 자를 **반드시** 걷는다 — 남기면 다음 사람이 그것을 자로 센다
    try { fs.rmSync(방, { recursive: true, force: true }); } catch { /* 지우기는 곁두리다 */ }
  }
}

돌림판정({ 잰것: 돌려보기(), 적기: ok });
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
  울어야한다('★ 닫는 `};` 가 없으면 못 읽었다고 말한다',
    SKIP열쇠("const SKIP = {\n  'check-a.cjs': '따로 돈다',\n") === null);

  // ⑹ ★ **까닭 글자 안의 중괄호에 표가 잘리지 않는다** (12/2 · 근호가 심어 재현)
  //
  // 중괄호를 글자로 세던 판에서는 아래가 **표를 1개로 잘라 읽고** 엉뚱한 자를
  // 지목해 FAIL 했다. 「놓치는 것」이 아니라 **거짓 FAIL** 쪽 구멍이다
  {
    const 중괄호든표 = "const SKIP = {\n"
      + "  'check-a.cjs': '포트를 쓴다 (}를 적었다)',\n"
      + "  'check-b.cjs': '따로 돈다',\n"
      + '};\n';
    const 읽은것 = SKIP열쇠(중괄호든표) || [];
    조용해야한다('★ 까닭 글자에 `}` 가 있어도 표를 끝까지 읽는다 (열쇠 둘)',
      읽은것.length === 2 && 읽은것.join(',') === 'check-a.cjs,check-b.cjs');
    조용해야한다('★ `{` 가 든 까닭도 같다',
      (SKIP열쇠("const SKIP = {\n  'check-a.cjs': '{포트}를 쓴다',\n  'check-b.cjs': 'x',\n};") || []).length === 2);
  }

  // ⑺ ★ **⑶(파일로 실제로 있나)을 「그 단언」으로 울린다** (12/4 · 벼림 · 12/2 장부 ⑷)
  //
  // 12/2 판은 `fs.existsSync` 를 제가 다시 불러 재서, **⑶ 을 지워도 초록**이었다.
  // 이제 `짝판정` 몸통에 지어낸 모집단을 먹이고 **그 단언이 빨개지는지**를 본다.
  // ★ 이름은 **ASCII** 로 둔다 — 그물이 `check-[A-Za-z0-9_-]+\.cjs` 라
  // 한글 이름은 애초에 열쇠로도 안 잡힌다(근호가 거기서 한 번 헛읽었다)
  {
    const 없는자 = 'check-zzz-nonexistent.cjs';
    const 있는자 = 'check-assets.cjs';
    const 재기 = (skip2, apis2) => {
      const 칸 = [];
      짝판정({
        skip: skip2,
        apis: apis2,
        적기: (이름, 얻은, 바란) => 칸.push([이름, JSON.stringify(얻은) === JSON.stringify(바란)]),
      });
      return 칸;
    };
    const 더럽힌것 = 재기([있는자, 없는자], [있는자, 없는자]);
    // ★ 몸통이 **판정 셋을 다 들고 있나** — ⑶ 을 걷으면 이 칸이 먼저 운다
    울어야한다('★ 판정이 셋 다 돈다 (몸통에서 하나를 걷으면 이 칸이 운다)',
      더럽힌것.length === 3);
    const 파일칸 = 더럽힌것.find(([이름]) => /실제로 있다/.test(이름));
    울어야한다('★ `apis` 가 부르는 자가 파일로 없으면 **⑶ 그 단언이** 빨개진다',
      !!파일칸 && 파일칸[1] === false);
    const 깨끗한것 = 재기([있는자], [있는자]);
    조용해야한다('★ 실제로 있는 자만 먹이면 셋 다 조용하다',
      깨끗한것.length === 3 && 깨끗한것.every(([, 통과]) => 통과));
  }
  // ⑻ ★ **이음새 — 옛 `&&` 줄을 먹이면 빨개지는가** (12/4 · 벼림)
  {
    const 재기 = (줄, 있나) => {
      const 칸 = [];
      이음새판정({
        줄,
        돌리는자있나: 있나,
        적기: (이름, 얻은, 바란) => 칸.push([이름, JSON.stringify(얻은) === JSON.stringify(바란)]),
      });
      return 칸;
    };
    const 옛줄 = 'node scripts/check-odd-api.cjs && node scripts/check-shield.cjs';
    const 옛것 = 재기(옛줄, true);
    울어야한다('★ 판정이 셋 다 돈다 (몸통에서 하나를 걷으면 이 칸이 운다)', 옛것.length === 3);
    울어야한다('★ 옛 `&&` 줄을 먹이면 **그 칸이** 빨개진다 (10/28 사고의 꼴)',
      (옛것.find(([이름]) => /`&&` 로 자를 잇지 않는다/.test(이름)) || [])[1] === false);
    울어야한다('★ 옛 줄은 하나씩 돌리는 자를 안 부른다 — 그 칸도 빨개진다',
      (옛것.find(([이름]) => /run-apis/.test(이름)) || [])[1] === false);
    const 지금것 = 재기('node scripts/run-apis.cjs check-odd-api.cjs check-shield.cjs', true);
    조용해야한다('★ 지금 꼴을 먹이면 셋 다 조용하다', 지금것.length === 3 && 지금것.every(([, 통과]) => 통과));
    const 자없음 = 재기('node scripts/run-apis.cjs check-odd-api.cjs', false);
    울어야한다('★ 돌리는 자가 파일로 없으면 **그 칸만** 빨개진다',
      (자없음.find(([이름]) => /파일로 있다/.test(이름)) || [])[1] === false
      && 자없음.filter(([, 통과]) => !통과).length === 1);
  }
  // ⑼ ★ **빈 몸통·멈추는 몸통을 먹이면 우는가** (12/4 · 벼림 · 근호 FAIL ⓒ)
  {
    const 재기 = (잰것) => {
      const 칸 = [];
      돌림판정({ 잰것, 적기: (이름, 얻은, 바란) => 칸.push([이름, JSON.stringify(얻은) === JSON.stringify(바란)]) });
      return 칸;
    };
    const 빈몸통 = 재기({ 돌린수: 0, 나간값: 0, 마지막돌았나: false });
    울어야한다('★ 판정이 셋 다 돈다 (몸통에서 하나를 걷으면 이 칸이 운다)', 빈몸통.length === 3);
    울어야한다('★ **빈 몸통**(0개를 돌리고 통과)을 먹이면 셋 다 빨개진다 — 근호 FAIL ⓒ',
      빈몸통.every(([, 통과]) => !통과));
    const 멈추는몸통 = 재기({ 돌린수: 2, 나간값: 1, 마지막돌았나: false });
    울어야한다('★ **앞이 FAIL 하면 멈추는 몸통**(`&&` 꼴)을 먹이면 그 두 칸이 빨개진다',
      멈추는몸통.filter(([, 통과]) => !통과).length === 2
      && (멈추는몸통.find(([이름]) => /뒤 자가 돈다/.test(이름)) || [])[1] === false);
    const 없는자 = 재기({ 돌린수: null, 나간값: null, 마지막돌았나: null });
    울어야한다('★ 그 자가 **아예 없으면** 셋 다 빨개진다 (못 쟀는데 통과로 안 샌다)',
      없는자.every(([, 통과]) => !통과));
    const 지금 = 재기({ 돌린수: 3, 나간값: 1, 마지막돌았나: true });
    조용해야한다('★ 지금 꼴(셋을 돌리고 뒤까지 간다)을 먹이면 셋 다 조용하다',
      지금.length === 3 && 지금.every(([, 통과]) => 통과));
  }
}

console.log('');
if (bad === 0) {
  console.log('건너뛴 자가 전부 `npm run apis` 에서 돈다 — '
    + `**SKIP ${skip ? skip.length : 0}개 ↔ apis ${apis.length}개를 읽고 하는 말이다**`);
} else {
  console.log(bad + '건 FAIL');
}
process.exitCode = bad === 0 ? 0 : 1;
