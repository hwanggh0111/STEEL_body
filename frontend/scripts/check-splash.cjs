// **스플래시가 끝에 닿는가** (2026-11-30 · 정석)
//
//   node scripts/check-splash.cjs            (npm run check 가 찾아서 돈다)
//   node scripts/check-splash.cjs --되돌려     옛 꼴을 먹여 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// 스플래시 둘은 **11/24 부터 미검증**으로 열려 있었다(깔 목록 6절). 11/24 에 고친 것은
// 이것이다 — 부르는 자리가 `onDone={() => { … }}` 로 **그릴 때마다 새 손**을 주는데,
// 효과가 그 손을 `deps` 로 들고 있으면 **다시 그릴 때마다 시계를 지우고 처음부터 다시
// 건다.** 주인이 그보다 자주 다시 그려지면 `onDone` 이 **영영 안 돈다** —
// 로그인 뒤 홈으로 **안 넘어가고**, 탭 스플래시가 **안 사라진다.** 사람이 그 자리에서
// 막히는 꼴이다. 고친 꼴은 손을 `useRef` 에 담아(`끝손`) **효과를 한 번만** 거는 것이다.
//
// ── 왜 눈으로 확인하라고 두지 않는가 ──
//
// 눈으로는 **「느리다」와 「안 넘어간다」를 가를 수 없다.** 다시 그려지는 횟수에 달린
// 버그라 폰에서 한 번 넘어가 봐도 다음에 또 막힐 수 있다. 그래서 **다시 그리기를
// 일부러 여러 번 일으켜** 본다 — 그것이 이 버그의 방아쇠다.
//
// ── 어떻게 보는가 ──
//
// `jsdom` · 테스트 렌더러가 이 저장소에 없다(의존성을 늘리는 것은 주인 결정이다).
// 그래서 **React 를 흉내 낸 작은 손**으로 그 조각을 실제로 돌린다 — 이 두 조각이
// 쓰는 것은 `useState` · `useEffect` · `useRef` 셋뿐이라 그 셋만 세운다.
// **모양을 보는 것이 아니라 `onDone` 이 실제로 불리는지**를 센다.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};

// ── 시계를 내가 쥔다 ──
let 지금 = 0;
let 시계 = [];
let 시계번호 = 1;
const 시계세우기 = () => { 지금 = 0; 시계 = []; 시계번호 = 1; };
const fakeSetTimeout = (fn, ms) => {
  const id = 시계번호++;
  시계.push({ id, at: 지금 + (Number(ms) || 0), fn });
  return id;
};
const fakeClearTimeout = (id) => { 시계 = 시계.filter((t) => t.id !== id); };
/** ms 만큼 흐르게 한다 — 건 차례대로 돈다 */
function 흐른다(ms) {
  const 끝 = 지금 + ms;
  for (;;) {
    const next = 시계.filter((t) => t.at <= 끝).sort((a, b) => a.at - b.at)[0];
    if (!next) break;
    시계 = 시계.filter((t) => t.id !== next.id);
    지금 = next.at;
    next.fn();
  }
  지금 = 끝;
}

// ── React 를 흉내 낸 작은 손 ──
//
// 하나의 **붙은 조각**(mount)을 들고, `그린다()` 로 다시 그린다. 걸린 효과는
// `deps` 가 **바뀐 것이 없으면 다시 걸지 않는다**(React 와 같은 규칙이다).
// 바뀌었으면 **치우고 다시 건다** — 그 「치우고 다시」가 이 버그의 몸통이다.
function 붙인다(손주기) {
  let 조각 = null;
  const 칸 = [];
  let i = 0;
  let 다시그리기 = null;
  const React = {
    useState(초기) {
      const n = i++;
      if (!(n in 칸)) 칸[n] = { v: typeof 초기 === 'function' ? 초기() : 초기 };
      const 자리 = 칸[n];
      return [자리.v, (x) => {
        const 새것 = typeof x === 'function' ? x(자리.v) : x;
        if (새것 === 자리.v) return;
        자리.v = 새것;
        다시그리기();                    // 값이 바뀌면 React 가 다시 그린다
      }];
    },
    useRef(초기) {
      const n = i++;
      if (!(n in 칸)) 칸[n] = { current: 초기 };
      return 칸[n];
    },
    useEffect(fn, deps) {
      const n = i++;
      if (!(n in 칸)) 칸[n] = { deps: undefined, cleanup: null, first: true };
      const 자리 = 칸[n];
      const 같다 = Array.isArray(deps) && Array.isArray(자리.deps)
        && deps.length === 자리.deps.length && deps.every((d, k) => d === 자리.deps[k]);
      자리.pending = () => {
        if (!자리.first && 같다) return;          // 바뀐 것이 없으면 그대로 둔다
        if (자리.cleanup) 자리.cleanup();          // 치운다 (= 시계를 지운다)
        자리.cleanup = fn() || null;               // 다시 건다 (= 시계를 다시 건다)
        자리.deps = deps;
        자리.first = false;
      };
      return undefined;
    },
    // 조각이 쓰는 그림 손들은 **값을 안 본다** — 모양은 `check-screens` 가 본다
    createElement: () => null,
    Fragment: 'fragment',
  };
  function 한번() {
    i = 0;
    조각(손주기());                               // ← **그릴 때마다 새 손**을 준다
    for (const 자리 of 칸) if (자리 && 자리.pending) { const p = 자리.pending; 자리.pending = null; p(); }
  }
  다시그리기 = 한번;
  // ★ **조각은 나중에 단다.** 조각을 꺼낼 때 끼우는 React 와 효과를 흘리는 칸이
  // **같은 틀**이어야 한다 — 틀 둘로 나누면 조각은 앞 틀의 칸에 적고 뒤 틀은 빈
  // 칸을 흘려 **효과가 영영 안 돈다**(11/30 에 그렇게 한 바퀴 돌았다)
  return { React, 달기: (c) => { 조각 = c; }, 그린다: 한번 };
}

/**
 * 조각 하나를 React 바깥으로 꺼낸다 (`react` 는 내가 끼워 넣는다).
 *
 * **글을 바로 먹인다**(`stdin`) — 되돌린 판을 파일로 떨어뜨리면 `../data/layers`
 * 같은 상대 경로가 깨지고(11/30), 원래 자리에 떨어뜨리면 **공용 트리에 찌꺼기**가
 * 남는다. `resolveDir` 를 원래 자리로 주면 둘 다 안 된다
 */
function 조각꺼내기(파일, React, 글 = null) {
  const out = esbuild.buildSync({
    stdin: {
      contents: 글 ?? fs.readFileSync(파일, 'utf8'),
      resolveDir: path.dirname(파일),
      sourcefile: path.basename(파일),
      loader: 'jsx',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node',
    external: ['react', 'react-dom', 'react-router-dom'],
    jsx: 'transform', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment',
    loader: { '.js': 'jsx' },
    // `jsxFactory` 는 `React` 라는 이름을 **그 자리에 있다고 보고** 적는다 —
    // 조각이 `import React` 를 안 하므로(새 JSX 꼴) 머리에 한 줄을 넣어 준다.
    // 이 `require` 는 아래에서 내가 끼운 손이라 **흉내 React** 가 들어온다
    banner: { js: 'const React = require("react");' },
  });
  const mod = { exports: {} };
  const req = (n) => (n === 'react' ? React : require(n));
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, req);
  return mod.exports.default || mod.exports;
}

// ── 되돌리기는 **트리를 안 건드린다** ── 창 셋이 트리 하나를 쓴다.
// 파일도 안 만든다 — **글만** 고쳐서 바로 먹인다(위 `조각꺼내기` 머리글)
function 옛꼴글(파일) {
  let s = fs.readFileSync(파일, 'utf8');
  // 옛 꼴: 손을 `useRef` 에 담지 않고 **`onDone` 을 그대로** 부르고, 효과가 그 손을
  // `deps` 로 들고 있었다 — 그래서 다시 그릴 때마다 시계가 처음부터 다시 걸렸다
  s = s.replace(/끝손\.current\(\)/g, 'onDone()');
  s = s.replace(/\}, \[\]\);/g, '}, [onDone]);');
  return s;
}

const 조각들 = [
  { 이름: '로그인 뒤 스플래시', 파일: path.join(ROOT, 'src/components/SplashScreen.jsx'), 끝ms: 3200 },
  { 이름: '탭 스플래시(MiniSplash)', 파일: path.join(ROOT, 'src/components/MiniSplash.jsx'), 끝ms: 450 },
];

{                                 // 시계를 바꿔 끼운 동안만 묶는다
  // 시계를 바꿔 끼운다 — 조각 안의 `setTimeout` 이 내 것을 쓴다
  const 참시계 = [global.setTimeout, global.clearTimeout];
  global.setTimeout = fakeSetTimeout;
  global.clearTimeout = fakeClearTimeout;

  for (const 것 of 조각들) {
    console.log('\n── ' + 것.이름 + ' ──');
    const 파일 = 것.파일;
    const 글 = 되돌려 ? 옛꼴글(파일) : null;

    // 붙은 조각 하나를 세운다. **칸이 안 섞이게 판마다 새로 꺼낸다** —
    // React 흉내가 조각(`useState` 칸)을 들고 있기 때문이다
    const 판세우기 = () => {
      시계세우기();
      const 셈 = { n: 0 };
      // 꺼낼 때 쓰는 손과 붙일 때 쓰는 손이 **같아야** 한다 — 그래서 두 걸음이다
      // ★ **그릴 때마다 새 손**을 준다 — 부르는 세 자리가 `onDone={() => {…}}` 로
      // 그렇게 주고, 그것이 이 버그의 방아쇠다
      const 손주기 = () => ({ onDone: () => { 셈.n += 1; } });
      const 판 = 붙인다(손주기);
      판.달기(조각꺼내기(파일, 판.React, 글));
      return { 셈, 판 };
    };

    // ① 가만히 두면 끝에 닿는다
    {
      const { 셈, 판 } = 판세우기();
      판.그린다();
      흐른다(것.끝ms - 1);
      const 닿기전 = 셈.n;
      흐른다(2);
      ok('가만히 두면 끝에 닿는다', [닿기전, 셈.n], [0, 1]);
    }

    // ② ★ **다시 그려도** 끝에 닿는다 — 부르는 자리가 그릴 때마다 새 손을 준다
    {
      const { 셈, 판 } = 판세우기();
      판.그린다();
      // 끝나기 전에 **여러 번** 다시 그린다 — 이것이 그 버그의 방아쇠다
      for (let k = 0; k < 6; k += 1) { 흐른다(Math.floor(것.끝ms / 10)); 판.그린다(); }
      흐른다(것.끝ms * 2);
      ok('★ 다시 그려도 끝에 닿는다 (손이 새로 와도)', 셈.n, 1);
    }
  }

  global.setTimeout = 참시계[0];
  global.clearTimeout = 참시계[1];
}

console.log('');
if (bad) {
  console.log(`FAIL ${bad}건`);
  if (되돌려) console.log('※ 되돌려서 빨개진 것이다 — **자가 제 몫을 한다**');
} else {
  console.log(되돌려
    ? '★ 되돌렸는데 **통과했다** — 이 자는 그 고침을 안 보고 있다'
    : '스플래시 둘이 끝에 닿는다 (다시 그려도)');
}
process.exit(되돌려 ? (bad ? 0 : 1) : (bad ? 1 : 0));
