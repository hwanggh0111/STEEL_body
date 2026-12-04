// **쓰는데 정의가 없는 CSS 값 — 인라인 꼴까지 전수** (2026-12-02 · 정석)
//
//   npm run cssvar              (npm run check 에도 들어 있다)
//   npm run cssvar -- --되돌려    일부러 어긋낸 꼴을 먹여 빨개지는지 본다
//
// ── 왜 세우나 ──
//
// `var(--없는값)` 은 **오류를 안 내고 그 성질을 통째로 버린다.** 테두리가 사라지고,
// 글자색이 상속되어 **배경과 같은 색**이 될 수 있다. 콘솔에도 안 찍힌다 —
// **눈으로만 보이는 꼴**이다.
//
// 12/2 에 라이브 조각 106개를 전수로 훑어 하나 찾았다 —
//
//     PrivacyPage.jsx:72   background: 'var(--bg)'
//
// `--bg` 는 **어디에도 없다**(있는 것은 `--bg-primary`·`--bg-secondary`·
// `--bg-tertiary`·`--bg-glow`). 그 줄은 **한 번도 일한 적이 없고**, 자 138개 중
// **아무도 안 울었다.**
//
// ★ 까닭이 분명하다 — 꼴을 `style={{}}` 로 적으면 그 글자는 CSS 가 아니라
// **조각(JS)** 에 들어간다. CSS 를 읽는 자들의 **눈 밖**이다. 그래서 이 자는
// **`.css` 와 `.jsx`/`.js` 를 같이** 읽는다.
//
// ── 무엇을 비키나 (정직하게) ──
//
// ⑴ **되돌림값이 있는 자리**(`var(--x, 16px)`)는 정의가 없어도 안 깨진다 —
//    FAIL 로 세지 않고 **적어만 둔다**. 그래야 「되돌림을 일부러 둔 것」을 거짓
//    FAIL 로 울리지 않는다.
// ⑵ 조각이 `setProperty('--x', …)` 로 **달아 주는 값**도 정의로 센다.
// ⑶ 이름을 글자로 이어 만드는 자리(`var(--${어디})`)는 글로는 못 읽는다 —
//    **세어서 끝줄에 적는다.**
'use strict';
const fs = require('fs');
const path = require('path');

const 되돌려 = process.argv.includes('--되돌려');
const ROOT = path.resolve(__dirname, '..', '..');
const 앞 = path.join(ROOT, 'frontend', 'src');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── ★ **주석 걷기는 공용 몸통 한 벌을 쓴다** ── (12/4 · 벼림 · 12/2 장부 ⑶)
//
// 고친 자리에 「`var(--bg)` 를 걷었다」고 **주석을 적었더니 이 자가 그 주석을
// 쓰임으로 세서 FAIL 을 유지했다.** 주석에 적힌 이름은 쓰임이 아니다 —
// JSX 의 `{/* … */}` 도 `/* … */` 라 같이 걷힌다. 그리고 **글자 안의 `/*` 는
// 주석이 아니다**(`accept="image/*"` 넷이 합 89줄을 먹던 꼴 · 12/2 근호).
//
// ★★ **그 손을 여기 베껴 두었던 것이 이 자의 빚이었다.** 52·61행 주석이
// 「`check-census` 가 같은 손을 쓴다」고 적어 뒀는데 **글만 그랬다** — 실제로는
// 이 파일에 제 복사본이 따로 살아 있었고, 공용 몸통(`scripts/lib/census.cjs`)이
// 12/2 에 **여러 줄 백틱**을 더 배운 것을 이 자는 못 받았다. 그 몸통 머리글이
// 인용한 원칙이 바로 이 꼴이다 — 「같은 값이 두 곳에 적히면 반드시 어긋난다」.
//
// ★ **어긋난 수를 재서 적는다**(12/4 · 두 손을 274개 파일에 나란히 돌렸다):
//   지역 복사본 1,643,300자 ↔ 공용 몸통 1,645,340자 — **차 2,040자**,
//   다른 글을 내는 파일 **1개**(`pages/OauthEmailPage.jsx` 9,714 → 11,754).
//   오늘 그 2,040자에 `var(--` 는 **0개**라 정의 38 · 쓰임 37 이 양쪽 같다 —
//   **놓친 건 없고 운이었다.** 거기 적는 날 조용히 통과한다.
//
// ★ `알맹이` 는 **`if (b < 0)` 안전장치**(닫는 짝이 없으면 남은 것을 버리지 않고
// 그대로 든다)를 품은 채로 온다 — 그 줄이 빠지면 **안 본 자리를 「없다」로 적는**
// 그 사고가 되므로, 옮길 때 같이 오는지를 **되돌려로 본다**(아래 백틱·열린주석 둘).
const { 알맹이 } = require(path.join(ROOT, 'scripts', 'lib', 'census.cjs'));

function 걷기(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|dist)$/.test(e.name)) 걷기(p, out); }
    else if (/\.(css|js|jsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = 걷기(앞);
const 정의 = new Set();
const 씀 = new Map();       // 이름 → { 수, 되돌림있음, 어디:Set }
let 이름을지어쓰는자리 = 0;
let css파일 = 0; let 조각파일 = 0;

for (const f of files) {
  const s = 알맹이(fs.readFileSync(f, 'utf8'));
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (/\.css$/.test(f)) css파일 += 1; else 조각파일 += 1;

  // 정의 — `--x:` (CSS 든 조각 속 글자든) · `setProperty('--x', …)`
  for (const m of s.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) 정의.add(m[1]);
  for (const m of s.matchAll(/setProperty\(\s*["'`](--[A-Za-z0-9_-]+)/g)) 정의.add(m[1]);

  // 쓰임 — `var(--x` · 되돌림값이 있나
  for (const m of s.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)\s*(,)?/g)) {
    const 전 = 씀.get(m[1]) || { 수: 0, 되돌림있음: 0, 어디: new Set() };
    전.수 += 1; if (m[2]) 전.되돌림있음 += 1; 전.어디.add(rel);
    씀.set(m[1], 전);
  }
  // 이름을 지어 쓰는 자리 — `var(--${…})` · `var(--" + x`
  for (const _ of s.matchAll(/var\(\s*--[A-Za-z0-9_-]*\$\{/g)) 이름을지어쓰는자리 += 1;
}

console.log('── 쓰는데 정의가 없는 CSS 값 (인라인 꼴까지) ──');

// ★ **모집단이 살아 있다 — 단언으로 적는다**
ok('★ 모집단이 살아 있다 — 정의된 값 · 쓰이는 값 · 읽은 파일',
  [정의.size > 0, 씀.size > 0, files.length > 0], [true, true, true]);
console.log(`       정의 ${정의.size}개 · 쓰임 ${씀.size}개 · `
  + `읽은 파일 ${files.length}개(CSS ${css파일} · 조각 ${조각파일})`
  + (이름을지어쓰는자리 ? ` · 이름을 지어 쓰는 자리 **${이름을지어쓰는자리}개는 못 읽었다**` : ''));

const 없는것 = [...씀.entries()].filter(([k]) => !정의.has(k));
const 위험 = 없는것.filter(([, v]) => v.되돌림있음 < v.수);
const 괜찮 = 없는것.filter(([, v]) => v.되돌림있음 === v.수);

ok(`★ 쓰는데 정의도 되돌림도 없는 값이 없다 (쓰이는 ${씀.size}개를 보고 하는 말이다)`,
  위험.map(([k, v]) => k + ' ← ' + [...v.어디].slice(0, 3).join(' ')), []);
if (위험.length) {
  console.log('       그 성질은 **통째로 버려진다** — 오류도 안 찍히고 눈에만 보인다');
}
if (괜찮.length) {
  console.log(`       (적어만 둔다: 정의는 없고 **되돌림값으로만** 쓰는 값 ${괜찮.length}개 — `
    + 괜찮.map(([k]) => k).slice(0, 10).join(' ') + ')');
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
  // 한 글에서 정의와 쓰임을 뽑아 재는 작은 손 — 자가 쓰는 바로 그 꼴을 쓴다
  const 재기 = (날것) => {
    // **자가 쓰는 바로 그 손을 쓴다** — 주석 걷기까지 같이 태워야 되돌림이 참이 된다
    const 글 = 알맹이(날것);
    const def = new Set();
    for (const m of 글.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) def.add(m[1]);
    for (const m of 글.matchAll(/setProperty\(\s*["'`](--[A-Za-z0-9_-]+)/g)) def.add(m[1]);
    const 샘 = [];
    for (const m of 글.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)\s*(,)?/g)) {
      if (!def.has(m[1]) && !m[2]) 샘.push(m[1]);
    }
    return 샘;
  };
  // ★ 12/2 에 실제로 찾은 그 꼴 — 인라인이고 정의가 없다
  울어야한다("인라인 `style={{ background: 'var(--bg)' }}` (정의 없음)",
    재기("<div style={{ background: 'var(--bg)' }}>").length === 1);
  울어야한다('CSS 에서 쓰는데 정의 없음', 재기('.a { color: var(--nope); }').length === 1);
  // ★ 주석에 적힌 이름은 **쓰임이 아니다** — 내가 고친 자리에 까닭을 적었더니
  // 이 자가 그것을 쓰임으로 세서 FAIL 을 유지했다 (12/2 · 내가 바로 밟았다)
  조용해야한다('★ 주석에만 적힌 이름 (내가 밟은 그 꼴)',
    재기("{/* `background: var(--bg)` 를 걷었다 */}").length === 0);
  조용해야한다('★ 줄 주석에만 적힌 이름',
    재기('// var(--bg) 는 없는 값이다').length === 0);
  // ★ **글자 안의 `/*` 뒤가 먹히지 않는지** — 89줄이 눈 밖이던 그 꼴 (12/2 · 근호)
  울어야한다('★ `accept="image/*"` 뒤의 줄을 먹지 않는다 (89줄이 눈 밖이던 꼴)',
    재기('<input accept="image/*" />\n<div style={{ color: var(--nope) }} />').length === 1);
  울어야한다('★ 글자 안 `/*` 가 여러 줄 뒤에 와도 그 사이를 안 먹는다',
    재기('const a = "x/*y";\n.b { color: var(--nope); }\n/* 참 주석 */').length === 1);
  조용해야한다('★ 참 주석은 그대로 걷는다 (글자 안 가리기가 주석을 살리지 않는다)',
    재기('/* color: var(--bg) */\n.a { color: red; }').length === 0);
  // ★ **공용 몸통이 왔는지**를 본다 — 지역 복사본은 이 칸에서 조용했다(12/4 · ⑶)
  울어야한다('★ 여러 줄 백틱 글 안의 가짜 주석을 주석으로 걷지 않는다 (공용 몸통만 안다)',
    재기('const t = `\n/* 백틱 글 안이다\n.a { color: var(--nope); }\n*/`;').length === 1);
  // ★ **`if (b < 0)` 안전장치가 같이 왔는지** — 닫는 짝이 없는 `/*` 뒤를 버리면
  // 이 칸이 조용해진다(= 안 본 자리를 「없다」로 적는 그 사고)
  울어야한다('★ 닫는 짝 없는 `/*` 뒤를 버리지 않는다 (`if (b < 0)` 안전장치)',
    재기('/* 닫는 짝을 안 적었다\n.a { color: var(--nope); }').length === 1);
  조용해야한다('정의가 같은 글에 있다', 재기(':root{--c:#fff} .a{color:var(--c)}').length === 0);
  조용해야한다('★ 되돌림값이 있으면 안 깨진다 — 울리지 않는다',
    재기('.a { gap: var(--없는칸, 16px); }').length === 0);
  조용해야한다("★ `setProperty` 로 달아 주는 값",
    재기("el.style.setProperty('--tabbar-h', h); .a{height:var(--tabbar-h)}").length === 0);
}

console.log('');
if (bad === 0) {
  console.log(`쓰는 CSS 값 ${씀.size}개가 전부 정의돼 있다 — `
    + `**정의 ${정의.size}개 ↔ 파일 ${files.length}개(CSS ${css파일} · 조각 ${조각파일})를 읽고 하는 말이다**`
    + (이름을지어쓰는자리 ? ` (이름을 지어 쓰는 ${이름을지어쓰는자리}자리는 **못 봤다**)` : ''));
} else {
  console.log(bad + '건 FAIL');
}
process.exitCode = bad === 0 ? 0 : 1;
