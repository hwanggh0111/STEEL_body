// **화면이 부르는 길 ↔ 서버가 가진 길 — 전수로 견준다** (2026-12-02 · 정석)
//
//   npm run apipath              (npm run check 에도 들어 있다)
//   npm run apipath -- --되돌려    일부러 어긋낸 꼴을 먹여 빨개지는지 본다
//
// ── 왜 세우나 ──
//
// 12/2 에 **같은 류로 세 번** 밟았다.
//
//   ⑴ 벼림이 `/api/auth/google` 을 두드려 404 를 받고 **「소셜이 죽었다」로 적었다** —
//      실제 길은 `/api/oauth/google` 이고 라이브는 멀쩡했다. 거짓 FAIL 둘.
//   ⑵ 내가 인바디에 `bodyFat`·`muscle` 을 보냈다 — 실제 칸은 `fat_pct`·`muscle_kg` 다.
//      **길은 맞고 칸만 틀렸더니** 서버가 그 값을 아예 안 보고 201 을 줬다.
//      「쓰레기를 받아들였다」로 읽힐 꼴이었다(14건 전부 무효였다).
//   ⑶ 이 자를 처음 지었을 때 `'/reports/' + id` 처럼 **이어 붙이는 꼴**에서 `id`
//      토막을 잃어 **내가 거짓 FAIL 을 냈다**. 그래서 끝이 `/` 면 토막 하나가 더
//      붙는 것으로 읽는다(아래 `이어붙임`).
//
// 셋 다 **사람이 밟으면 「아무 일도 안 일어난다」로 보이는 꼴**이다. 길이 없으면
// 화면은 조용히 비고, 칸이 틀리면 저장했다는 말만 듣고 값은 안 담긴다. 자가 없으면
// 다음 사람이 또 밟는다.
//
// ── 무엇을 못 보나 (정직하게) ──
//
// 길을 **변수로만** 만드는 자리(`client.get(어디)`)는 글로는 못 읽는다. 그래서
// 모집단을 끝줄에 박는다 — **0건이 「없다」가 아니라 「이만큼을 보고 하는 말」**이게.
'use strict';
const fs = require('fs');
const path = require('path');

const 되돌려 = process.argv.includes('--되돌려');
const ROOT = path.resolve(__dirname, '..', '..');
const 뒤 = path.join(ROOT, 'backend', 'src');
const 앞 = path.join(ROOT, 'frontend', 'src');

let bad = 0;
// 집 꼴 — **단언**으로 적는다. 찍기만 하면 `check-census` 가 「모집단을 말하지
// 않는 자」로 센다(오늘 내 자가 거기 걸렸다). 자가 맞다 — 찍는 글은 눈이 보고
// 넘기면 끝이고, 단언은 **어긋나면 빨개진다**
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ───────────────────────── ① 서버가 가진 길 ─────────────────────────
function 서버길걷기() {
  const idx = fs.readFileSync(path.join(뒤, 'index.js'), 'utf8');
  const mount = {};
  const mountRe = /app\.use\(\s*['"]([^'"]+)['"]\s*,\s*(?:[A-Za-z0-9_]+\s*,\s*)*require\(['"]\.\/routes\/([A-Za-z0-9_]+)['"]\)/g;
  for (const m of idx.matchAll(mountRe)) mount[m[2] + '.js'] = m[1];

  const 길들 = [];
  const 안달린것 = [];
  const 방 = path.join(뒤, 'routes');
  for (const f of fs.readdirSync(방)) {
    if (!/\.js$/.test(f)) continue;
    const base = mount[f];
    if (!base) { 안달린것.push(f); continue; }
    const s = fs.readFileSync(path.join(방, f), 'utf8');
    for (const m of s.matchAll(/router\.(get|post|put|patch|delete)\(\s*['"]([^'"]*)['"]/g)) {
      길들.push({ 손: m[1].toUpperCase(), 길: (base + m[2]).replace(/\/+$/, '') || base, f });
    }
  }
  // index.js 에 직접 달린 길도 센다
  for (const m of idx.matchAll(/app\.(get|post|put|patch|delete)\(\s*['"](\/api[^'"]*)['"]/g)) {
    길들.push({ 손: m[1].toUpperCase(), 길: m[2].replace(/\/+$/, '') || m[2], f: 'index.js' });
  }
  return { 길들, 안달린것, mount };
}

// ───────────────────────── ② 화면이 부르는 길 ─────────────────────────
function 걷기(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|dist)$/.test(e.name)) 걷기(p, out); }
    else if (/\.(js|jsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

// `client.get('/길')` · `client.post(`/길/${id}`, 몸통)` · `client.patch('/길/' + id, ...)`
const 부름꼴 = /\bclient\s*\.\s*(get|post|put|patch|delete)\s*\(\s*([`'"])([^`'"]*)\2/g;
// 길을 변수로만 넘기는 꼴 — 글로는 못 읽는다. **세어서 적는다**
//
// ── ★ **`[A-Za-z_$]` 로 적었더니 한글 변수를 못 읽었다** ── (12/2 · 근호가 짚었다)
//
// `client.get(어디)` 는 **읽히지도 않고 「못 읽은 자리」로도 안 세졌다** — 양쪽에서
// 빠졌다. 그러면 끝줄의 `못 읽은 자리 0개` 가 **거짓말**이 된다. 「못 본 것을
// 세어서 적는다」는 내가 오늘 세운 축인데 **내 자가 그 축을 어기고 있었다.**
// **이 집은 한글 이름을 상시 쓴다.**
//
// 지금 실측은 **변수로 넘기는 자리 0**(글자 145 · 변수 0)이라 오늘 놓친 것은 없다.
// 그래도 식을 **「따옴표가 아니면 못 읽은 것」**으로 고친다 — 글자 갈래를 하나씩
// 적어 나가는 쪽은 **또 빠진다**(한글이 그랬다).
const 못읽는꼴 = /\bclient\s*\.\s*(?:get|post|put|patch|delete)\s*\(\s*(?![`'"])/g;
// ★ `axios` 를 직접 부르는 자리는 **글자로 적혀 있어도 견줄 수 없다** — `client` 는
// `baseURL: '/api'` 를 쥐고 있고 날 `axios` 는 안 쥔다(`src/api/client.js:19`).
// 같은 자리로 묶으면 `/api/api/…` 가 된다. 그래서 **글자든 변수든 전부 「못 읽은
// 것」으로 센다** — 근호가 `client.js:102` 의 `axios.post((VITE_API_URL||'/api')
// + '/auth/refresh')` 를 찾아 짚었다. 오늘 그 길은 서버에 있다(`auth.js:649`)
const axios꼴 = /\baxios\s*\.\s*(?:get|post|put|patch|delete)\s*\(/g;

function 화면부름걷기() {
  const files = 걷기(앞);
  const 부름 = [];
  let 못읽음 = 0;
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(부름꼴)) {
      부름.push({ f: path.relative(ROOT, f).split(path.sep).join('/'), 손: m[1].toUpperCase(), 날것: m[3] });
    }
    for (const _ of s.matchAll(못읽는꼴)) 못읽음 += 1;
    for (const _ of s.matchAll(axios꼴)) 못읽음 += 1;
  }
  return { 부름, 못읽음, 파일수: files.length };
}

// ───────────────────────── ③ 견주기 ─────────────────────────
const 토막 = (p) => p.replace(/\$\{[^}]*\}/g, ':v').replace(/\/+$/, '') || '/';
const 서버토막 = (p) => p.replace(/:[A-Za-z0-9_]+\??/g, ':v').replace(/\/+$/, '') || '/';

function 짝맞추기(부름하나, 서버꼴집, 서버목록) {
  let 원 = 부름하나.날것.startsWith('/') ? 부름하나.날것 : '/' + 부름하나.날것;
  // ★ **끝이 `/` 면 토막 하나가 더 붙는다** — `'/reports/' + id` 꼴이다.
  // 이 줄이 없으면 그 자리마다 거짓 FAIL 이 난다 (내가 처음에 그랬다)
  if (원.endsWith('/')) 원 += ':v';
  const 열쇠 = 부름하나.손 + ' ' + 토막('/api' + 원);
  if (서버꼴집.has(열쇠)) return { 맞음: true, 열쇠 };
  const [손, 길] = [열쇠.slice(0, 열쇠.indexOf(' ')), 열쇠.slice(열쇠.indexOf(' ') + 1)];
  const a = 길.split('/');
  const 맞음 = 서버목록.some((sp) => {
    const i = sp.indexOf(' ');
    if (sp.slice(0, i) !== 손) return false;
    const b = sp.slice(i + 1).split('/');
    if (a.length !== b.length) return false;
    return a.every((seg, k) => b[k] === seg || b[k] === ':v' || seg === ':v');
  });
  return { 맞음, 열쇠 };
}

const { 길들, 안달린것 } = 서버길걷기();
const { 부름, 못읽음, 파일수 } = 화면부름걷기();
const 서버꼴집 = new Set(길들.map((r) => r.손 + ' ' + 서버토막(r.길)));
const 서버목록 = [...서버꼴집];

console.log('── 화면이 부르는 길 ↔ 서버가 가진 길 ──');

// ★ **모집단이 살아 있다 — 단언으로 적는다.** 이 줄이 없으면 아래 「빠짐 0」은
// 「없다」가 아니라 「안 봤다」일 수 있다
ok('★ 모집단이 살아 있다 — 서버 길 · 화면이 부르는 자리',
  [길들.length > 0, 부름.length > 0], [true, true]);
console.log(`       서버 길 ${길들.length}개(꼴 ${서버꼴집.size}) · `
  + `화면이 부르는 자리 ${부름.length}개 · 읽은 파일 ${파일수}개`
  + (못읽음 ? ` · 길을 변수로 넘겨 **못 읽은 자리 ${못읽음}개**` : ''));
if (안달린것.length) {
  console.log(`       (적어만 둔다: app.use 에 안 달린 route 파일 ${안달린것.length}개 — ${안달린것.join(' ')})`);
}

const 본것 = new Set();
const 빠짐 = [];
for (const c of 부름) {
  const { 맞음, 열쇠 } = 짝맞추기(c, 서버꼴집, 서버목록);
  const 표 = 열쇠 + '|' + c.f;
  if (본것.has(표)) continue;
  본것.add(표);
  if (!맞음) 빠짐.push({ ...c, 열쇠 });
}

ok(`★ 화면이 부르는 길이 전부 서버에 있다 (다른 꼴 ${본것.size}개를 보고 하는 말이다)`,
  빠짐.map((b) => b.열쇠 + ' ← ' + b.f), []);
if (빠짐.length) {
  console.log('       그 길을 부르는 화면은 **조용히 빈다** — 사람에게만 보이는 꼴이다');
}

// ───────────────────────── ④ 되돌려 FAIL ─────────────────────────
//
// **0건이 통과가 아니다.** 일부러 어긋낸 꼴을 먹여 이 자가 우는지 본다 —
// 울지 않으면 위의 「빠짐 0」은 자가 눈을 감은 것이다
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
  const 재기 = (손, 날것) => 짝맞추기({ 손, 날것 }, 서버꼴집, 서버목록).맞음;

  // ⑴ 벼림이 오늘 밟은 그 꼴 — 길 묶음이 틀렸다
  울어야한다('`/auth/google` (실제는 `/oauth/google`)', !재기('GET', '/auth/google'));
  울어야한다('아예 없는 길 `/없는길/열둘`', !재기('GET', '/없는길/열둘'));
  // ⑵ 손이 틀린 꼴 — 길은 있는데 메서드가 없다
  울어야한다('`PATCH /auth/login` (POST 만 있다)', !재기('PATCH', '/auth/login'));
  // ⑶ 멀쩡한 것에는 조용해야 한다
  조용해야한다('`/oauth/google` (실제로 있는 길)', 재기('GET', '/oauth/google'));
  조용해야한다('`POST /auth/login`', 재기('POST', '/auth/login'));
  조용해야한다('★ 이어 붙이는 꼴 `/reports/` + id (토막을 잃으면 거짓 FAIL)',
    재기('PATCH', '/reports/'));
  조용해야한다('★ 말머리 꼴 `/workouts/${id}`', 재기('PUT', '/workouts/${id}'));
}

console.log('');
if (bad === 0) {
  // ★ **끝줄에도 모집단을 박는다** — 끝줄만 읽고 넘기는 사람이 「무엇을 보고 한
  // 말인지」를 그 자리에서 알아야 한다 (대표가 조건으로 달았다 · 12/2)
  console.log(`화면이 부르는 길 ${본것.size}꼴이 전부 서버에 있다 — `
    + `**화면 ${부름.length}자리 ↔ 서버 ${길들.length}길을 읽고 하는 말이다**`
    + (못읽음 ? ` (길을 변수로 넘긴 ${못읽음}자리는 **못 봤다**)` : ''));
} else {
  console.log(bad + '건 FAIL');
}
process.exitCode = bad === 0 ? 0 : 1;
