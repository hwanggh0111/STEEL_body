#!/usr/bin/env node
/**
 * 움직임을 줄여둔 사람에게 스르륵을 강제하지 않는가 (2026-12-04 · 맵시)
 *
 * ── 왜 이 자가 생겼나 ──
 *
 * `styles/globals.css` 에 전역 막이 있다 — `animation-duration: .01ms !important` ·
 * `transition-duration: .01ms !important` · **`scroll-behavior: auto !important`**.
 * 그래서 꼴 자 열넷(zoom·type·contrast·narrow·modal·aria·corner·tap·saysize·blank·
 * shrink·scroll·layer·devframe)이 전부 통과였고 「덮었다」로 보였다.
 *
 * **안 덮는다.** `window.scrollTo({ behavior: 'smooth' })` 와
 * `el.scrollIntoView({ behavior: 'smooth' })` 의 `behavior` 는 **인자로 준 값이라
 * CSS 를 덮어쓴다.** `!important` 로도 못 막는다 — 겨루는 자리가 아니다.
 * 막 안에 있는 것처럼 보이면서 막 밖이다.
 *
 * 12/4 에 세어 보니 JS 스르륵 **열한 자리** 중 물어보는 것이 **세 자리**였고
 * **여덟 자리가 강제**였다. 그 셋조차 같은 `matchMedia` 식을 **손으로 베낀 세 벌**
 * 이었다 — 한 벌만 고쳐지는 길이다(`a085034` 와 같은 류). 그래서 판단을
 * `src/data/motion.js` **한 벌**로 모으고, 이 자가 그 한 벌을 지킨다.
 *
 * 운영체제에서 「동작 줄이기」를 켜는 사람은 취향으로 켜는 것이 아니다 — 미끄러지는
 * 화면에 **멀미가 난다**(전정기관 쪽). 세트 사이에 보는 앱이라 가장 자주 닿는다.
 *
 * ── 무엇을 보나 (다섯) ──
 * ① `src` 어디에도 **날 `behavior: 'smooth'`** 가 없다 (몸통만 예외)
 * ② `src` 어디에도 **손으로 베낀 `prefers-reduced-motion`** 이 없다
 *    (몸통과 전역 막이 사는 `styles/globals.css` 만 예외)
 * ③ `위로`·`끌어오기` 를 **손잡이에 날로 꽂지 않는다** — `onClick={위로}` 는 클릭
 *    이벤트를 첫 인자로 넘긴다 (12/4 에 내가 실제로 한 번 넣었다)
 * ④ 몸통이 **아직 물어보고 있다** — 글자가 아니라 **돌려서 값으로** 잰다.
 *    주석만 남고 식이 빠지면 글자 검사는 조용히 통과한다
 * ⑤ ★ **CSS 전역 막도 같이 지킨다** — 축이 둘인데 한쪽만 과녁이면 다른 쪽이
 *    조용히 열린다. `globals.css` 의 막을 지워도 이 자가 운다 (근호 ⑶)
 *
 * ★ 판정을 순수 손(`판정`)으로 빼뒀다. 아래 **되돌려**가 가짜 글을 먹여
 *   「FAIL 이 실제로 나는가」를 잰다 — 임시 파일도 작업나무도 안 만든다.
 * ★ 과녁(`src/data/motion.js` · `src/styles/globals.css`)과 보는 손(이 파일)이
 *   **다른 파일**이다 — 낱말을 바꿀 때 식까지 같이 바뀌어 스스로 맞는 꼴을 피한다.
 *
 * ── 일부러 비킨 자리 ──
 * **없다.** 「바로 뛰면 어디로 갔는지 모른다」는 칸을 찾지 못했다 — 이 앱의 스르륵
 * 열한 자리는 전부 **사람이 누른 뒤** 그 자리로 가는 것이라(맨 위로 · 검색 결과 ·
 * 설정 건너뛰기 · 제보함 펼치기) 간 곳이 눌린 것과 이어진다. 켠 사람은 **바로
 * 뛰기를 바라서** 켠 것이다. 비킬 칸이 생기면 아래 `강제해도되는자리` 에 **까닭과
 * 함께** 적는다 — 적어두지 않으면 다음 사람이 「빠뜨렸다」로 읽는다.
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const 몸통 = 'data/motion.js';
const 전역막 = 'styles/globals.css';

/** 스르륵을 강제해도 되는 자리 — 까닭을 적는다 (지금은 비어 있다) */
const 강제해도되는자리 = {};

// 전역 막은 CSS 쪽에 **적혀야 맞다** — ② 에서 이 둘만 비킨다
const 베낀식비킴 = new Set([몸통, 전역막]);

// ── ★ 셈 0 은 통과가 아니다 — 모집단을 센다 ──
const 모집단FAIL = [];
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  모집단FAIL.push(name);
};

/**
 * ★ **주석을 걷는다** — 자가 글자를 베끼지 않게. (12/4 · 맵시)
 *
 * 처음에 이걸 빼먹었다. 그러자 내가 `components/Layout.jsx` 와 `data/motion.js` 의
 * **주석에 까닭으로 적어둔** `onClick={위로}` 라는 글자를 자가 **진짜 코드로 읽고
 * FAIL 을 두 번 냈다.** 고친 자리를 고치라고 하는 자가 된다 — 다음 사람은 자를
 * 끄거나 까닭 적기를 그만둔다. 둘 다 나쁘다.
 *
 * 낱말 하나하나를 가리지는 않는다(그러려면 파서가 필요하다). 줄 주석과 묶음 주석만
 * 걷는다 — 이 자가 보는 다섯은 전부 **코드 꼴**이라 그만큼으로 충분하다.
 */
function 주석걷기(글) {
  return 글
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^[ \t]*\/\/.*$/gm, ' ')
    .replace(/([^:])\/\/.*$/gm, '$1');
}

/**
 * 글 한 벌을 판정한다. **파일을 안 읽는다** — 되돌려가 가짜 글을 먹일 수 있게.
 * @returns {string[]} 걸린 까닭들. 빈 배열이면 깨끗하다
 */
function 판정(상대, 날글) {
  const 걸림 = [];
  if (강제해도되는자리[상대]) return 걸림;
  const 글 = 주석걷기(날글);

  // ① 날 smooth — 몸통만 쓸 수 있다
  if (상대 !== 몸통) {
    const 날것 = [...글.matchAll(/behavior:\s*['"]smooth['"]/g)].length;
    if (날것) 걸림.push('날 behavior smooth ' + 날것 + '곳 — `위로()`·`끌어오기()` 를 쓴다');
  }

  // ② 손으로 베낀 물음
  if (!베낀식비킴.has(상대)) {
    const 베낀것 = [...글.matchAll(/prefers-reduced-motion/g)].length;
    if (베낀것) 걸림.push('손으로 베낀 prefers-reduced-motion ' + 베낀것 + '곳 — `wantsStill()` 을 쓴다');
  }

  // ③ 손잡이에 날로 꽂은 것. `={위로}` 는 이벤트가 첫 인자로 들어간다
  for (const m of 글.matchAll(/\b(on[A-Z][A-Za-z]*)=\{(위로|끌어오기)\}/g)) {
    걸림.push('`' + m[1] + '={' + m[2] + '}` — 이벤트가 첫 인자로 들어간다. `() => ' + m[2] + '(…)` 로 감싼다');
  }

  return 걸림;
}

/**
 * 글에서 **몸통 호출 한 번**을 날 스르륵으로 되돌린다. 칸별 되돌려가 쓴다.
 *
 * ★ 정규식으로 인자를 잡으려다 한 번 틀렸다 — `([^()]*)` 는 괄호가 겹친 자리를
 *   못 자른다. `끌어오기(document.getElementById(item.scroll))` 가 그 꼴이라
 *   `HomeSearch.jsx` 에서 **「되돌릴 자리를 못 찾았다」**가 났다. 그게 통과로 흘렀다면
 *   「그 파일은 과녁 안이다」를 재지 못한 채 초록이 됐을 것이다.
 *   그래서 **괄호를 짝맞춰 센다.**
 *
 * ★ **몇 번째 호출인지**를 받는다. 파일마다 한 번만 되돌리면 한 파일이 둘을 쥔 데
 *   (`HistoryPage.jsx` 가 그렇다)의 **둘째 호출은 영영 안 재어진다** — 「한꺼번에
 *   되돌려 한 번 빨개지는 것은 한 건이 아니라 하나」(근호 ⑴)와 같은 못이다.
 *   그래서 **호출 하나하나**를 차례로 되돌린다.
 *
 * @param {string} 글
 * @param {number} 몇번째 0 부터
 * @returns {string|null} 그 번째 호출이 없으면 `null`
 */
function 되돌리기(글, 몇번째) {
  // 몸통 호출 자리를 **차례대로** 모은다
  const 자리들 = [];
  const 훑개 = /(?<![A-Za-z0-9_가-힣])(위로|끌어오기)\s*\(/g;
  for (let m = 훑개.exec(글); m; m = 훑개.exec(글)) {
    // 여는 괄호부터 **짝이 맞는 닫는 괄호**까지 센다.
    // ★ 정규식으로 인자를 잡으려다 한 번 틀렸다 — `([^()]*)` 는 괄호가 겹친 자리를
    //   못 자른다. `끌어오기(document.getElementById(item.scroll))` 가 그 꼴이라
    //   `HomeSearch.jsx` 에서 **「되돌릴 자리를 못 찾았다」**가 났다
    const 여는곳 = m.index + m[0].length - 1;
    let 깊이 = 0;
    let i = 여는곳;
    for (; i < 글.length; i += 1) {
      if (글[i] === '(') 깊이 += 1;
      else if (글[i] === ')') { 깊이 -= 1; if (깊이 === 0) break; }
    }
    if (깊이 !== 0) continue; // 짝이 안 맞는다 — 이 자리는 건너뛴다
    자리들.push({ 이름: m[1], 머리: m.index, 인자: 글.slice(여는곳 + 1, i), 꼬리: i + 1 });
  }
  const 것 = 자리들[몇번째];
  if (!것) return null;
  const 날것 = 것.이름 === '위로'
    ? "window.scrollTo({ top: 0, behavior: 'smooth' })"
    : '(' + 것.인자 + ")?.scrollIntoView({ behavior: 'smooth', block: 'start' })";
  return 글.slice(0, 것.머리) + 날것 + 글.slice(것.꼬리);
}

// ── 훑기 ──
const 파일들 = [];
(function 훑기(dir) {
  for (const 이름 of fs.readdirSync(dir)) {
    const 자리 = path.join(dir, 이름);
    if (fs.statSync(자리).isDirectory()) { 훑기(자리); continue; }
    if (/\.(jsx|js|css)$/.test(이름)) 파일들.push(자리);
  }
})(SRC);

// ★ 모집단 두 줄 — 「몇 개를 읽고 하는 말인가」 와 「움직이는 자리가 몇 곳인가」.
//   8곳이 **전수에서 나온 8** 인지 눈에 띈 8 인지가 이 줄에서 갈린다 (근호 ⑵)
let 움직이는자리 = 0;
let 스르륵부름 = 0;
const 걸린것 = [];
for (const 자리 of 파일들) {
  const 상대 = path.relative(SRC, 자리).split(path.sep).join('/');
  const 날글 = fs.readFileSync(자리, 'utf8');
  // ★ 세는 것도 **주석을 걷고** 센다 — 안 걷으면 까닭에 적은 글자가 수를 불린다
  const 글 = 주석걷기(날글);
  // 날 호출(`scrollTo` 류)과 **몸통 호출을 같이** 센다. 고치면 날 호출이 몸통으로
  // 옮겨가니, 날것만 세면 **고칠수록 모집단이 줄어** 「볼 것이 없었다」로 끝난다
  움직이는자리 += [...글.matchAll(/scrollTo\s*\(|scrollIntoView\s*\(|\.animate\s*\(|scrollBy\s*\(/g)].length;
  // ★ JS 의 `\b` 는 ASCII 기준이라 **한글 이름 앞에서 안 먹는다**(처음에 0곳이 나왔다).
  //   앞자리가 이름글자가 아닌 것으로 가른다
  // ★ **몸통은 뺀다** — `export function 위로(` 같은 **정의**가 호출로 세어진다.
  //   처음에 안 뺐더니 「잰 것 11 ≠ 센 호출 12」로 칸별 되돌려가 제 셈에 걸렸다 (12/4)
  if (상대 !== 몸통) {
    스르륵부름 += [...글.matchAll(/(?<![A-Za-z0-9_가-힣])(위로|끌어오기)\s*\(/g)].length;
  }
  const 걸림 = 판정(상대, 날글);
  if (걸림.length) 걸린것.push({ 상대, 걸림 });
}

const 움직임전수 = 움직이는자리 + 스르륵부름;
const 모집단줄 = '★ 모집단이 살아 있다 — 훑은 글 ' + 파일들.length
  + '개 · 화면을 움직이는 자리 ' + 움직임전수 + '곳(날 호출 ' + 움직이는자리
  + ' + 몸통 호출 ' + 스르륵부름 + ')을 읽고 하는 말이다';
ok(모집단줄, 파일들.length > 150 && 움직임전수 >= 10, true);

const 부름줄 = '★ 몸통을 부르는 자리가 살아 있다 — ' + 스르륵부름 + '곳';
ok(부름줄, 스르륵부름 >= 10, true);

// ── ④ 몸통이 아직 물어보는가 — **돌려서 값으로** 잰다 ──
//
// ★ **터지지 않는다. FAIL 을 내며 산다.** (근호가 붙인 조건 · 12/4)
//   이 자가 던지면 묶음이 그 자리에서 멈춰 **같은 폴더의 다른 자들까지 못 본다** —
//   「FAIL 1」보다 「터진 것 1」이 훨씬 나쁘다. 그래서 과녁이 **아예 없어도**
//   잡아서 FAIL 로 적는다. 아래 되돌려가 **없는 경로를 먹여** 그것을 잰다.
/** 몸통 글을 읽어 온다. 없으면 `null` — 부르는 쪽이 FAIL 로 적는다 */
function 몸통읽기(과녁 = 몸통) {
  try { return fs.readFileSync(path.join(SRC, 과녁), 'utf8'); } catch { return null; }
}

/**
 * ★ **글을 받는다. 파일을 안 읽는다** — 되돌려가 **뒤집은 몸통**을 먹일 수 있게.
 *
 * 처음엔 경로를 받아 제가 읽었다. 그래서 「질의를 뒤집으면?」을 **잴 길이 없었고**,
 * 근호가 그 구멍으로 들어왔다 — `STILL_QUERY` 를 `reduce` → `no-preference` 로
 * 한 낱말 바꾸면 **움직임을 줄인 사람에게 스르륵을 주고 안 줄인 사람에게 즉시**가
 * 되는데(내가 고친 버그가 **거꾸로** 되살아난다) 자가 **전부 통과**였다.
 *
 * 까닭은 두 반쪽이 가운데를 비워서였다 —
 * ⒜ 글자 쪽은 `/prefers-reduced-motion/` **낱말만** 봤다. `no-preference` 에도
 *    그 낱말이 있어 통과했다
 * ⒝ 값 쪽은 가짜 창이 `matchMedia: () => ({ matches: true })` 였다 —
 *    **무엇을 물었든 같은 답**을 줬다. 질의를 받지도 않았다
 *
 * 그래서 ⒜ 질의를 **글자로 못 박고** ⒝ 가짜 창이 **질의를 보게** 했다.
 */
function 몸통재기(몸통글) {
  const 몸통FAIL = [];
  if (몸통글 === null || 몸통글 === undefined) {
    몸통FAIL.push('몸통을 읽을 수 없다 (파일이 없다)');
    return 몸통FAIL;
  }
  // ★ **질의를 글자로 못 박는다** — 낱말만 보면 `no-preference` 가 통과한다
  const 바른질의 = '(prefers-reduced-motion: reduce)';
  if (!몸통글.includes("'" + 바른질의 + "'") && !몸통글.includes('"' + 바른질의 + '"')) {
    몸통FAIL.push('질의가 ' + 바른질의 + ' 가 아니다 — 뒤집히면 켠 사람에게 스르륵을 준다');
  }
  try {
    const 쪼갠것 = 몸통글.replace(/export\s+(function|const)/g, '$1');
    // eslint-disable-next-line no-new-func
    const m = new Function(쪼갠것 + '\nreturn { STILL_QUERY, wantsStill, scrollBehavior, 위로, 끌어오기 };')();
    // ★ 내보낸 값으로도 한 번 더 — 글자가 맞아도 쓰는 곳이 딴 것을 쓸 수 있다
    if (m.STILL_QUERY !== 바른질의) 몸통FAIL.push('STILL_QUERY 가 ' + 바른질의 + ' 가 아니다 (' + m.STILL_QUERY + ')');

    // ★★ **가짜 창이 질의를 본다.** 「동작 줄이기를 켠 사람」은 **그 질의에만**
    //    `true` 로 답한다 — 몸통이 딴 것을 물으면 여기서 `false` 가 되어 운다
    const 창짓기 = (켰나) => {
      const 창 = {
        본질의: [],
        matchMedia: (q) => { 창.본질의.push(q); return { matches: 켰나 && q === 바른질의 }; },
        scrollTo: (o) => { 창.준것 = o; },
      };
      return 창;
    };
    const 멈춘창 = 창짓기(true);
    const 보통창 = 창짓기(false);

    if (m.scrollBehavior(true) !== 'auto') 몸통FAIL.push('scrollBehavior(true) 가 auto 가 아니다');
    if (m.scrollBehavior(false) !== 'smooth') 몸통FAIL.push('scrollBehavior(false) 가 smooth 가 아니다');
    if (m.wantsStill(멈춘창) !== true) 몸통FAIL.push('wantsStill 이 켜둔 사람을 못 읽는다 (물은 것: ' + 멈춘창.본질의.join(' · ') + ')');
    if (m.wantsStill(보통창) !== false) 몸통FAIL.push('wantsStill 이 안 켠 사람을 켠 것으로 읽는다');
    if (m.wantsStill({}) !== false) 몸통FAIL.push('matchMedia 가 없는 낡은 그릇에서 켠 것으로 읽는다');
    // **물어보기는 했는가** — 아무것도 안 묻고 `false` 를 주면 위 셋이 다 통과한다
    if (!멈춘창.본질의.length) 몸통FAIL.push('wantsStill 이 창에 **아무것도 안 묻는다**');

    m.위로({ win: 멈춘창 });
    if (!멈춘창.준것) 몸통FAIL.push('위로 가 켜둔 사람에게 아무 일도 안 한다');
    else if (멈춘창.준것.behavior !== 'auto') 몸통FAIL.push('위로 가 켜둔 사람에게 스르륵을 준다');
    m.위로({ win: 보통창 });
    if (!보통창.준것 || 보통창.준것.behavior !== 'smooth') 몸통FAIL.push('위로 가 안 켠 사람에게서 스르륵을 뺐다');

    // ★ 손잡이에 날로 꽂혀 이벤트가 들어와도 **일은 되는가** (12/4 에 실제로 났던 꼴)
    보통창.준것 = null;
    const 있던창 = globalThis.window;
    try { globalThis.window = 보통창; m.위로({ type: 'click', target: {} }); }
    finally { if (있던창 === undefined) delete globalThis.window; else globalThis.window = 있던창; }
    if (!보통창.준것) 몸통FAIL.push('위로(이벤트) 가 아무 일도 안 한다 — 단추가 죽는다');

    // 끌어오기도 질의를 타는가 — 켠 사람에게 즉시여야 한다
    let 끌린것 = null;
    const 가짜자리 = { scrollIntoView: (o) => { 끌린것 = o; } };
    const 있던창2 = globalThis.window;
    try { globalThis.window = 멈춘창; m.끌어오기(가짜자리); }
    finally { if (있던창2 === undefined) delete globalThis.window; else globalThis.window = 있던창2; }
    if (!끌린것) 몸통FAIL.push('끌어오기 가 아무 일도 안 한다');
    else if (끌린것.behavior !== 'auto') 몸통FAIL.push('끌어오기 가 켜둔 사람에게 스르륵을 준다');

    // 없는 자리를 줘도 안 터지는가
    m.끌어오기(null); m.끌어오기(undefined); m.끌어오기({});
  } catch (e) {
    몸통FAIL.push('몸통을 돌려볼 수 없다 — ' + e.message);
  }
  return 몸통FAIL;
}
const 몸통FAIL = 몸통재기(몸통읽기());

// ── ⑤ CSS 전역 막도 지킨다 (근호 ⑶) ──
const 막FAIL = [];
try {
  const css = fs.readFileSync(path.join(SRC, 전역막), 'utf8');
  const 막 = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/);
  if (!막) 막FAIL.push('전역 막(@media prefers-reduced-motion: reduce)이 없다');
  else {
    for (const 재료 of ['animation-duration', 'transition-duration', 'scroll-behavior']) {
      if (!막[0].includes(재료)) 막FAIL.push('전역 막에 ' + 재료 + ' 가 없다');
    }
    if (!/\*\s*,|\*\s*\{/.test(막[0])) 막FAIL.push('전역 막이 `*` 로 전부를 덮지 않는다');
  }
} catch (e) {
  막FAIL.push('전역 막을 읽을 수 없다 — ' + e.message);
}

// ── ★ 되돌려 — 가짜 글을 먹여 **FAIL 이 실제로 나는가** 를 잰다 ──
//    이 셈도 아래 탈 셈에 **들어간다**. 안 넣으면 자기점검이 아무 데도 안 세어진다
const 되돌려FAIL = [];
let 되돌려수 = 0;
const 꼭걸려라 = (이름, 상대, 글) => {
  되돌려수 += 1;
  if (판정(상대, 글).length === 0) 되돌려FAIL.push('되돌려가 안 걸렸다 — ' + 이름);
};
const 꼭통과해라 = (이름, 상대, 글) => {
  되돌려수 += 1;
  const r = 판정(상대, 글);
  if (r.length) 되돌려FAIL.push('멀쩡한 글이 걸렸다 — ' + 이름 + ' (' + r[0] + ')');
};
꼭걸려라('날 smooth (scrollTo)', 'pages/X.jsx', "window.scrollTo({ top: 0, behavior: 'smooth' });");
꼭걸려라('날 smooth (겹따옴표)', 'pages/X.jsx', 'el.scrollIntoView({ behavior: "smooth" });');
꼭걸려라('날 smooth (빈칸 여럿)', 'pages/X.jsx', "el.scrollIntoView({ behavior:   'smooth' });");
꼭걸려라('손으로 베낀 물음', 'pages/X.jsx', "const s = window.matchMedia('(prefers-reduced-motion: reduce)').matches;");
꼭걸려라('손잡이에 날로 꽂음 (위로)', 'pages/X.jsx', '<button onClick={위로} />');
꼭걸려라('손잡이에 날로 꽂음 (끌어오기)', 'pages/X.jsx', '<div onFocus={끌어오기} />');
꼭걸려라('몸통도 베낀 물음은 못 쓴다가 아니다 — 날 smooth 는 몸통 밖에서만 걸린다', 'data/other.js', "behavior: 'smooth'");
꼭통과해라('감싸서 부름', 'pages/X.jsx', '<button onClick={() => 위로()} />');
꼭통과해라('몸통은 smooth 를 쓸 수 있다', 몸통, "return still ? 'auto' : 'smooth';");
꼭통과해라('전역 막은 CSS 에 적혀야 맞다', 전역막, '@media (prefers-reduced-motion: reduce) { * { animation: none; } }');
꼭통과해라('멀쩡한 화면', 'pages/Y.jsx', 'const f = () => 위로();\n끌어오기(ref.current);');
// ★ 주석을 걷는 손이 **살아 있는가** — 12/4 에 이 자가 제 주석을 베껴 FAIL 을 두 번
//   냈다. 고친 자리를 고치라고 하는 자가 되면 다음 사람이 까닭 적기를 그만둔다
꼭통과해라('줄 주석에 적은 나쁜 꼴', 'pages/Y.jsx', '// `onClick={위로}` 로 두면 이벤트가 들어간다\n<button onClick={() => 위로()} />');
꼭통과해라('묶음 주석에 적은 나쁜 꼴', 'pages/Y.jsx', "/** behavior: 'smooth' 를 날로 쓰지 않는다 */\n위로();");
꼭통과해라('주석에 적은 물음', 'pages/Y.jsx', '// prefers-reduced-motion 을 손으로 묻지 않는다\n위로();');
// 반대쪽 — 주석을 걷느라 **코드를 못 보게 되지 않았는가** (걷기가 너무 넓으면 이게 샌다)
꼭걸려라('주석 아래 진짜 코드', 'pages/Y.jsx', "// 아래가 진짜다\nwindow.scrollTo({ behavior: 'smooth' });");
꼭걸려라('코드 뒤 꼬리 주석', 'pages/Y.jsx', "window.scrollTo({ behavior: 'smooth' }); // 꼬리말");
// 주소 안의 `//` 를 주석으로 잘라 뒤를 흘리지 않는가
꼭걸려라('주소 뒤의 진짜 코드', 'pages/Y.jsx', "const u = 'https://a.b'; el.scrollIntoView({ behavior: 'smooth' });");

// ★★ **과녁이 없을 때 터지지 않고 FAIL 을 내는가** (근호가 붙인 조건 · 12/4)
//    터져서 묶음을 깨면 그 폴더의 다른 자 139개까지 못 본다 — FAIL 보다 나쁘다
되돌려수 += 1;
try {
  const 없을때 = 몸통재기(몸통읽기('data/있을리없는몸통.js'));
  if (!없을때.length) 되돌려FAIL.push('과녁이 없는데 **FAIL 을 안 낸다** — 눈먼 초록이 된다');
} catch (e) {
  되돌려FAIL.push('과녁이 없으면 **터진다** — 묶음이 거기서 멈춘다 (' + e.message + ')');
}

// ★★ **몸통을 뒤집어도 우는가** — 근호가 이 구멍으로 들어왔다 (12/4)
//    「질의 한 낱말」이 이 자의 가장 약한 자리였다. 글자 쪽은 낱말만 보고, 값 쪽은
//    가짜 창이 질의를 안 봐서 **가운데가 비어 있었다**. 칸으로 박는다
const 몸통원본 = 몸통읽기();
const 몸통뒤집기 = (이름, 바꾸기) => {
  되돌려수 += 1;
  if (몸통원본 === null) { 되돌려FAIL.push('몸통을 못 읽어 뒤집기를 못 쟀다 — ' + 이름); return; }
  const 뒤집은것 = 바꾸기(몸통원본);
  if (뒤집은것 === 몸통원본) { 되돌려FAIL.push('뒤집을 자리를 못 찾았다 — ' + 이름); return; }
  let 결과;
  try { 결과 = 몸통재기(뒤집은것); }
  catch (e) { 되돌려FAIL.push('뒤집으니 **터진다** — ' + 이름 + ' (' + e.message + ')'); return; }
  if (!결과.length) 되돌려FAIL.push('몸통을 뒤집었는데 **안 운다** — ' + 이름);
};
// ★ 근호가 잡은 그 한 낱말. 뒤집히면 **줄인 사람에게 스르륵 · 안 줄인 사람에게 즉시**가 된다
몸통뒤집기('질의를 no-preference 로 뒤집기',
  (g) => g.split('prefers-reduced-motion: reduce').join('prefers-reduced-motion: no-preference'));
몸통뒤집기('질의를 딴 것으로 갈아치우기',
  (g) => g.split('prefers-reduced-motion: reduce').join('prefers-color-scheme: dark'));
몸통뒤집기('auto 와 smooth 를 맞바꾸기',
  (g) => g.replace("still ? 'auto' : 'smooth'", "still ? 'smooth' : 'auto'"));
몸통뒤집기('wantsStill 을 늘 false 로',
  (g) => g.replace('return Boolean(win?.matchMedia?.(STILL_QUERY)?.matches);', 'return false;'));
몸통뒤집기('창에 아무것도 안 묻기',
  (g) => g.replace('win?.matchMedia?.(STILL_QUERY)?.matches', 'undefined'));
// 반대쪽 — **멀쩡한 몸통은 안 울어야** 한다 (뒤집기 자가 거꾸로 서지 않았는가)
되돌려수 += 1;
if (몸통원본 !== null && 몸통재기(몸통원본).length) 되돌려FAIL.push('멀쩡한 몸통이 울었다');

// ── ★★ 칸별 되돌려 — **한 곳을 되돌리면 그 곳만 우는가** ── (근호 ⑴ · 벼림 2)
//
// 위의 되돌려 열일곱은 **가짜 글**을 먹인다. 그것만으로는 「진짜 열한 자리가 정말
// 이 자의 과녁 안에 있나」를 못 말한다 — 훑기가 그 폴더를 못 보고 있어도 가짜 글은
// 통과한다. 그래서 **진짜 파일 글을 읽어 한 곳씩 되돌린다.**
//
// 여덟 곳을 한꺼번에 되돌려 한 번 빨개지는 것은 **한 건이 아니라 하나**다
// (근호 ⑴). 그래서 **곳마다 따로** 잰다.
//
// 트리를 안 만진다 — 파일은 **읽기만** 하고, 되돌린 글은 메모리에서 판정에 먹인다.
// 공유 트리라 작업나무도 임시 파일도 안 쓴다([[destructive-call-rules]] 의 선).
const 칸별 = [];
let 칸별잰것 = 0;
{
  const 부르는곳 = [];
  for (const 자리 of 파일들) {
    const 상대 = path.relative(SRC, 자리).split(path.sep).join('/');
    if (상대 === 몸통) continue;
    // ★ **주석을 걷은 글**을 담는다. 안 걷으면 되돌리는 손이 주석 속 글자를 호출로
    //   세고, 그것을 되돌려도 판정은 주석을 걷으니 **영영 안 운다** — 12/4 에
    //   `Layout.jsx` 의 까닭 주석(`위로(event)`)이 바로 그렇게 1번째 호출로 잡혔다
    const 날글 = 주석걷기(fs.readFileSync(자리, 'utf8'));
    if (/(?<![A-Za-z0-9_가-힣])(위로|끌어오기)\s*\(/.test(날글)) 부르는곳.push({ 상대, 날글 });
  }
  // 부르는 **파일**이 아홉 아래면 이 되돌려 자체가 눈먼 0 이다.
  // ★ 아홉이다 — 스르륵 자리는 열한 곳이고 한 파일이 둘을 쥔 데가 있으며(`HistoryPage`),
  //   `SessionFinish` 는 스르륵이 아니라 **수 세기**라 `wantsStill()` 만 쓴다.
  //   처음에 열로 박아 이 자가 제 문턱에 걸렸다 — 수를 세어 바로잡았다 (12/4)
  ok('★ 칸별 되돌려의 모집단 — 몸통을 부르는 파일 ' + 부르는곳.length + '개', 부르는곳.length >= 9, true);

  for (const { 상대, 날글 } of 부르는곳) {
    // ⑴ 지금은 깨끗한가
    if (판정(상대, 날글).length) { 칸별.push(상대 + ' — 되돌리기 전부터 걸려 있다'); continue; }

    // ⑵ 이 파일의 몸통 호출을 **하나하나** 되돌린다
    for (let k = 0; ; k += 1) {
      const 되돌린글 = 되돌리기(날글, k);
      if (되돌린글 === null) {
        if (k === 0) 칸별.push(상대 + ' — 되돌릴 자리를 못 찾았다 (자가 이 곳을 못 보고 있다)');
        break;
      }
      칸별잰것 += 1;
      // ⑶ **그 호출이** 우는가
      if (판정(상대, 되돌린글).length === 0) {
        칸별.push(상대 + ' 의 ' + (k + 1) + '번째 호출 — 되돌렸는데 **안 운다**');
      }
      // ⑷ **남들은 조용한가** — 한 곳을 되돌려도 멀쩡한 남이 같이 울면 그 곳만 운 것이 아니다
      for (const 남 of 부르는곳) {
        if (남.상대 === 상대) continue;
        if (판정(남.상대, 남.날글).length) {
          칸별.push(상대 + ' 의 ' + (k + 1) + '번째를 되돌렸더니 ' + 남.상대 + ' 가 같이 운다');
          break;
        }
      }
    }
  }
  // ★ **잰 수가 호출 수와 맞는가.** 안 맞으면 어느 호출이 조용히 안 재어진 것이다 —
  //   파일마다 한 번만 되돌리던 꼴이 바로 그것이었다(파일 9 · 호출 12 → 셋이 샜다)
  ok('★ 칸별 되돌려가 호출 전수를 쟀다 — 잰 것 ' + 칸별잰것 + ' · 센 호출 ' + 스르륵부름,
    칸별잰것 === 스르륵부름, true);
}

// ── 적기 ──
console.log('── 움직임을 줄여둔 사람에게 스르륵을 강제하지 않는가 ──\n');
if (모집단FAIL.length) {
  for (const m of 모집단FAIL) console.log('FAIL ' + m + ' ← 길이 끊겼다 (아래 결과는 눈먼 0 이다)');
} else {
  console.log('OK   ' + 모집단줄);
  console.log('OK   ' + 부름줄 + '\n');
}
if (!몸통FAIL.length) console.log('OK   ' + 몸통 + ' — 돌려 보니 켠 사람에게 auto, 안 켠 사람에게 smooth 를 준다');
for (const m of 몸통FAIL) console.log('FAIL ' + 몸통 + ' — ' + m);
if (!막FAIL.length) console.log('OK   ' + 전역막 + ' — CSS 전역 막이 셋(animation·transition·scroll)을 다 덮는다');
for (const m of 막FAIL) console.log('FAIL ' + 전역막 + ' — ' + m);
if (!되돌려FAIL.length) console.log('OK   ★ 되돌려 ' + 되돌려수 + '건 — 일부러 어긋낸 글이 전부 걸리고, 멀쩡한 글은 안 걸린다');
for (const m of 되돌려FAIL) console.log('FAIL ' + m);
if (!칸별.length) console.log('OK   ★ 칸별 되돌려 ' + 칸별잰것 + '건 — 진짜 호출을 **하나씩** 되돌렸을 때 그 호출만 운다 (파일 9 · 호출 ' + 스르륵부름 + ')');
for (const m of 칸별) console.log('FAIL 칸별 되돌려 — ' + m);
console.log('');
for (const { 상대, 걸림 } of 걸린것) for (const c of 걸림) console.log('FAIL ' + 상대 + ' — ' + c);

const 탈 = 모집단FAIL.length + 몸통FAIL.length + 막FAIL.length + 되돌려FAIL.length
  + 칸별.length + 걸린것.length;
if (탈) {
  console.log('');
  console.log('`styles/globals.css` 의 전역 막은 **CSS 만** 덮습니다 — JS 로 넘긴');
  console.log('`behavior` 는 그 막을 **덮어씁니다.** 판단은 `src/data/motion.js` 한 벌에');
  console.log('있습니다: `위로()` · `끌어오기(el)` · `wantsStill()` · `scrollBehavior()`.');
  console.log('손잡이에는 **감싸서** 꽂습니다 — `onClick={() => 위로()}`.');
  console.log('강제해도 되는 칸이면 `check-motion.cjs` 의 `강제해도되는자리` 에 까닭과 함께 적습니다.');
  process.exit(1);
}
console.log('스르륵 ' + 스르륵부름 + '곳이 전부 그 사람에게 물어봅니다 '
  + '(몸통 한 벌 · 전역 막 · 되돌려 ' + 되돌려수 + '건 + 칸별 ' + 칸별잰것 + '건 · 비킨 자리 '
  + Object.keys(강제해도되는자리).length + ')');
