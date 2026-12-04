// **만들고 아무도 안 부르는 것이 없는가** (2026-10-28).
//
//   npm run dead              (npm run check 에도 들어 있다)
//   npm run dead -- --되돌려    지어낸 파일을 먹여 이 자가 **집는지** 본다
//
// ── 왜 ──
//
// `Layout.jsx` 끝에 `menuStyle` · `hIn` · `hOut` 셋이 남아 있었다. 계정 시트에서
// **길찾기 열한 줄을 걷어낼 때** 그것들을 쓰던 자리가 같이 사라졌는데 본체만 남은
// 것이다. `LoginPage` 의 `BACKEND_BASE` · `API_URL` 도 같았다 — 소셜 단추를
// 부품으로 뺄 때(`SocialLoginButtons`) 쓰는 쪽이 그리로 갔다.
//
// 이것이 그냥 지저분한 것으로 끝나지 않는다. 10/22 에 세운 자가 그 까닭이다 —
// **「부르는 자리가 0 이면 장식이다.」** 장식은 **읽는 사람을 속인다**: 다음에 이
// 파일을 고치는 사람은 그 함수가 쓰이는 줄 알고 맞춰 고치고, 심지어 그것을 고쳐놓고
// 화면이 안 바뀐다고 딴 데를 뒤진다. 10/24 에 **부르는 자리 0 인 함수 일곱**을
// 걷어낸 것이 그 자리였다.
//
// ── 여기가 지키는 것 ──
//
// **내보내지 않는 것만 본다.** `export` 한 것은 다른 파일이 쓸 수 있고, 그쪽은
// `npm run keys` 의 「부르는 자리가 0 인 이름」이 열쇠에 대해 같은 일을 한다.
// 파일 안에서 만들고 그 파일에서 **한 번도 안 쓰이면** FAIL 한다.
//
// ── ★ **찾는 손을 몸통으로 내렸다 — 되돌려가 같은 손을 쓰게** ── (2026-12-04 · 벼림)
//
// 이 자는 **진짜 `src` 를 걷는다.** 그러면 되돌려를 붙일 자리가 없다 — 가짜 파일을
// 저장소에 둘 수는 없고(창 넷이 한 트리를 쓴다), 식을 되돌려 쪽에 또 적으면 **두 벌**이
// 된다. 그래서 찾는 손 둘(`죽은이름찾기` · `외톨이찾기`)이 **`{파일: 글}` 묶음을
// 받는다.** 평소 바퀴는 디스크에서 읽어 먹이고, 되돌려는 **지어낸 묶음**을 먹인다.
//
// 과녁(`src/**`)과 보는 손(이 파일)이 **다른 자리**라 순환이 아니다.
'use strict';
const fs = require('fs');
const path = require('path');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const SRC = path.join(__dirname, '..', 'src');
const walk = (d, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/[.](jsx|js)$/.test(e.name)) out.push(p);
  }
  return out;
};
// 주석이 「쓰는 자리」로 셈되면 안 된다 — 걷어낸 이름을 까닭과 함께 적어두는 일이 많다
const codeOf = (s) => s
  .replace(/(^|[\s\{])\/\*[\s\S]*?\*\//g, '$1')
  .replace(/^\s*\/\/.*$/gm, '');

/**
 * **만들고 그 파일에서 한 번도 안 쓰는 이름.**
 * @param {Record<string,string>} 파일들  `{ 'pages/A.jsx': '글…' }`
 * @returns {{ 죽은것: string[], 본이름수: number }}
 */
function 죽은이름찾기(파일들) {
  const 죽은것 = [];
  let 본이름수 = 0;
  for (const [rel, 날글] of Object.entries(파일들)) {
    const src = codeOf(날글);
    const names = [];
    for (const m of src.matchAll(/^(?:const|let|function) ([A-Za-z_$][\w$]*)\s*[=(]/gm)) names.push(m[1]);
    for (const name of [...new Set(names)]) {
      // 내보낸 것은 다른 파일이 쓴다
      if (new RegExp('export (const|function|let|default) ' + name + '\\b').test(src)) continue;
      if (new RegExp('export \\{[^}]*\\b' + name + '\\b').test(src)) continue;
      본이름수 += 1;
      const uses = [...src.matchAll(new RegExp('\\b' + name + '\\b', 'g'))].length;
      if (uses <= 1) 죽은것.push(rel + '  ' + name);
    }
  }
  return { 죽은것, 본이름수 };
}

/**
 * **아무도 가져가지 않는 파일.**
 *
 * ── 왜 (2026-10-28) ──
 *
 * `store/langStore.js` 가 그 자리였다. 앱은 한국어 전용인데 그 파일 머리글이
 * **「각 컴포넌트의 T.en 사전은 그대로 남겨뒀으므로, 영어를 다시 열려면 lang 을
 * 읽도록 되돌리고 🌐 버튼만 살리면 된다」**고 적어두고 있었다. 그런데 사전이 남은
 * 화면은 **앱 전체에서 하나**였고 그 하나도 서른둘 중 **열둘만** 쓰고 있었다 —
 * 되돌려도 열두 줄만 영어가 된다. **없는 길을 있다고 적어둔 자리**다.
 *
 * 위의 「부르는 자리가 0」은 **파일 안**만 본다. 내보낸 것은 다른 파일이 쓸 수
 * 있어서 건너뛰므로, **파일 통째로 아무도 안 가져가는 것**은 그 그물에 안 걸린다.
 *
 * **정규식으로 찾지 않는다** — 가져오는 줄의 꼴이 여럿이다(`'./x'` · `'../data/x'` ·
 * `'./x.js'` · `import('./x')`). 글자 묶음으로 본다. `exerciseGear.js` 가 **확장자를
 * 적어** 가져오는 자리라, 처음에 그것을 외톨이로 잘못 셌다.
 *
 * ★ **주석을 세지 말 것** (10/26 에 세운 자). 걷어낸 파일 이름을 까닭과 함께
 * 적어두면 그 글자가 「가져가는 자리」로 셈된다 — 되돌려 재보기에서 그 거짓
 * 통과를 봤다 (SecurityPanel 주석의 `store/langStore.js` 가 그것을 살렸다).
 */
function 외톨이찾기(파일들) {
  const Q = [String.fromCharCode(39), String.fromCharCode(34), '`'];
  const blob = Object.values(파일들).map((글) => codeOf(글)).join('|');
  const orphans = [];
  for (const rel of Object.keys(파일들)) {
    const base = rel.replace(/[.](jsx|js)$/, '').split('/').pop();
    // 앱이 시작하는 자리는 아무도 안 가져간다 (index.html 이 부른다)
    if (base === 'main' || base === 'App') continue;
    const file = rel.split('/').pop();
    const hit = Q.some((q) => blob.includes('/' + base + q) || blob.includes(q + base + q)
      || blob.includes('/' + file + q) || blob.includes(q + file + q));
    if (!hit) orphans.push(rel);
  }
  return orphans;
}

// ── 평소 바퀴 — 디스크에서 읽어 **그 몸통에** 먹인다 ──
const 파일들 = {};
for (const f of walk(SRC)) {
  파일들[path.relative(SRC, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8');
}

console.log('── 만들고 아무도 안 부르는 것 ──');
const { 죽은것, 본이름수 } = 죽은이름찾기(파일들);
console.log('     ★ 모집단 — 파일 ' + Object.keys(파일들).length + '개 · 파일 안에만 두는 이름 ' + 본이름수 + '개');
ok('부르는 자리가 0 인 것', 죽은것, []);
if (죽은것.length) {
  console.log('     ↑ 걷거나, 부르는 자리를 만든다. **장식은 읽는 사람을 속인다** —');
  console.log('       다음에 고치는 사람이 그것을 고쳐놓고 화면이 안 바뀐다고 딴 데를 뒤진다');
}

console.log('');
console.log('── 아무도 가져가지 않는 파일 ──');
const orphans = 외톨이찾기(파일들);
ok('가져가는 자리가 0 인 파일', orphans, []);
if (orphans.length) {
  console.log('     ↑ 걷거나, 쓰는 자리를 만든다. **그 파일 머리글에 적힌 말은');
  console.log('       아무도 지키지 않는다** — langStore 가 그랬다');
}

// ── ★ 되돌려 FAIL — **지어낸 묶음**을 그 몸통에 먹인다 ──
if (process.argv.includes('--되돌려')) {
  console.log('');
  console.log('── 되돌려 FAIL — 지어낸 파일을 먹여 이 자가 집는지 본다 ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '울어야 한다 — ' + 무엇);
  };
  const 조용해야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '조용해야 한다 — ' + 무엇);
  };

  // ⑴ 장식 — 만들고 안 쓴다
  울어야한다('만들고 한 번도 안 쓰는 이름을 집는다 (10/24 의 그 일곱 꼴)',
    죽은이름찾기({ 'a.js': 'const menuStyle = { a: 1 };\n' }).죽은것.length === 1);
  // ⑵ 쓰면 안 집는다 (대조군)
  조용해야한다('쓰는 자리가 있으면 안 집는다',
    죽은이름찾기({ 'a.js': 'const hIn = 1;\nconsole.log(hIn);\n' }).죽은것.length === 0);
  // ⑶ 내보낸 것은 다른 파일이 쓴다
  조용해야한다('내보낸 이름은 안 집는다 (`npm run keys` 쪽이 본다)',
    죽은이름찾기({ 'a.js': 'export const api = 1;\n' }).죽은것.length === 0
    && 죽은이름찾기({ 'a.js': 'const api = 1;\nexport { api };\n' }).죽은것.length === 0);
  // ⑷ ★ 주석 안의 쓰임은 **쓰임이 아니다**
  울어야한다('★ **주석에만** 쓰인 이름은 그래도 집는다 (주석은 쓰는 자리가 아니다)',
    죽은이름찾기({ 'a.js': 'const hOut = 1;\n// hOut 은 걷었다\n/* hOut 도 여기 적어둔다 */\n' }).죽은것.length === 1);
  // ⑸ 외톨이 — 아무도 안 가져간다
  울어야한다('아무도 가져가지 않는 파일을 집는다 (`langStore` 꼴)',
    외톨이찾기({ 'store/langStore.js': 'export const lang = 1;\n', 'App.jsx': 'export default 1;\n' })
      .join() === 'store/langStore.js');
  // ⑹ ★ 주석에만 적힌 가져오기는 **가져가는 자리가 아니다** (10/26 그 거짓 통과)
  울어야한다('★ **주석에만** 적힌 파일 이름은 살려주지 않는다 (10/26 거짓 통과)',
    외톨이찾기({
      'store/langStore.js': 'export const lang = 1;\n',
      'App.jsx': "// 전에는 './store/langStore' 를 가져왔다 — 걷었다\nexport default 1;\n",
    }).join() === 'store/langStore.js');
  // ⑺ 확장자를 적어 가져오는 자리 (`exerciseGear.js` 꼴)
  조용해야한다('확장자를 적어 가져오는 파일은 외톨이가 아니다 (`exerciseGear.js` 꼴)',
    외톨이찾기({
      'data/exerciseGear.js': 'export const GEAR = 1;\n',
      'App.jsx': "import { GEAR } from './data/exerciseGear.js';\nexport default 1;\n",
    }).length === 0);
  // ⑻ 시작하는 자리는 비킨다
  조용해야한다('`main`·`App` 은 비킨다 (index.html 이 부른다)',
    외톨이찾기({ 'main.jsx': 'export default 1;\n', 'App.jsx': 'export default 1;\n' }).length === 0);
  // ⑼ ★ 모집단 — 빈 묶음을 먹이면 **0건이 통과가 아니다**를 수로 본다
  조용해야한다('★ 빈 묶음에는 집을 것이 없다 (그 0 은 「없다」가 아니라 「안 읽었다」다)',
    죽은이름찾기({}).본이름수 === 0 && 외톨이찾기({}).length === 0);
  console.log('       ★ 모집단 — 지어낸 묶음 아홉 꼴을 **같은 몸통**에 먹였다');
}

console.log('');
console.log(bad === 0 ? '모두 통과' : bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
