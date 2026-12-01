// **배포 뒤 옛 조각을 못 받았을 때 저절로 낫는가** (2026-12-01 · 맵시)
//
//   node scripts/check-stalechunk.cjs      (npm run check 가 찾아서 돈다)
//   node scripts/check-stalechunk.cjs --되돌려     옛 꼴을 먹여 **빨개지는지** 본다
//
// ── 왜 이 자가 생겼나 ──
//
// 12/1 에 라이브가 11/17 판에서 오늘 판으로 뛰었다. 그때 **옛 조각 주소가 404 가
// 된다** — 받아서 확인했다(`/assets/index-BcyKdicx.js` → 404 text/plain).
// 그래서 이미 앱을 깐 사람이 **안 열어본 탭**을 누르면 그 조각을 못 받는다.
// `ErrorBoundary` 가 그 꼴을 알아보고(`isStaleChunk`) **한 번 저절로 새로고침**해서
// 낫게 한다 — 사람이 잘못한 것이 아니라 **오래된 것**이기 때문이다.
//
// ── 그 손에 구멍이 있었다 ──
//
// 고리를 막는 표(`sb_reloaded_for_error`)가 **세션 내내 지워지지 않는다.** 성공해서
// 나은 뒤에도 남는다. 그래서 **한 세션에 배포가 두 번 나가면 두 번째는 안 낫는다** —
// 사람은 오류 화면을 본다. 이 앱은 **운동하면서 켜 둔다**(탭이 한 시간씩 산다), 그리고
// 12/1 오전에만 배포가 **세 번** 나갔다(`autoDeploy: true` 라 push 마다 지어진다).
// 즉 드문 꼴이 아니다.
//
// 고친 꼴은 표에 **1 대신 시각**을 적고 **창(60초)** 으로 보는 것이다 —
//   · 연달아 터지는 꼴(새로고침하자마자 또)은 **창 안**이라 안 고친다 → 고리가 안 생긴다
//   · 한참 뒤의 두 번째 배포는 **창 밖**이라 또 한 번 저절로 낫는다
// 「한 세션에 한 번」이 아니라 **「한 사고에 한 번」**이 이 손의 뜻이다.
//
// ── 어떻게 보는가 ──
//
// `jsdom` 이 이 저장소에 없다(의존성은 주인 결정이다). `check-splash` 가 쓰는 틀을
// 그대로 쓴다 — **조각을 esbuild 로 꺼내 실제로 돌리고**, 시계·저장소·새로고침을
// 내가 쥐고 **새로고침이 몇 번 불리는지**를 센다. 모양은 안 본다.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const 파일 = path.join(ROOT, 'src/components/ErrorBoundary.jsx');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : '  (기대: ' + JSON.stringify(want) + ')'));
};

/** 조각을 React 바깥으로 꺼낸다. 글을 바로 먹인다 — 트리에 찌꺼기를 안 남긴다 */
function 꺼내기(글) {
  const out = esbuild.buildSync({
    stdin: {
      contents: 글,
      resolveDir: path.dirname(파일),
      sourcefile: path.basename(파일),
      loader: 'jsx',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node',
    external: ['react', 'react-dom', 'react-router-dom'],
    jsx: 'transform', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment',
    // 터진 화면은 **만들 때는 서버로 안 보낸다**(조각의 `import.meta.env.DEV` 갈래).
    // 참으로 박아 그 갈래로 보낸다 — 이 자는 **새로고침만** 센다
    define: { 'import.meta.env.DEV': 'true' },
    banner: { js: 'const React = require("react");' },
  });
  const 흉내React = {
    Component: class { constructor(p) { this.props = p; this.state = {}; } },
    createElement: () => null,
    Fragment: 'fragment',
  };
  const mod = { exports: {} };
  const req = (n) => (n === 'react' ? 흉내React : require(n));
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, req);
  return mod.exports.default;
}

/**
 * 한 **세션** 을 돌린다. `사고들` 은 `[흐른초, 오류]` 묶음이다.
 * 돌려주는 것은 **새로고침이 불린 횟수**다.
 */
function 세션(사고들, { 저장소막힘 = false } = {}) {
  let 지금 = 1_700_000_000_000;
  const 칸 = new Map();
  const 참 = [global.sessionStorage, global.window, Date.now];
  global.sessionStorage = 저장소막힘
    ? {
      getItem() { throw new Error('막혀 있다'); },
      setItem() { throw new Error('막혀 있다'); },
      removeItem() { throw new Error('막혀 있다'); },
    }
    : {
      getItem: (k) => (칸.has(k) ? 칸.get(k) : null),
      setItem: (k, v) => { 칸.set(k, String(v)); },
      removeItem: (k) => { 칸.delete(k); },
    };
  let 새로고침 = 0;
  global.window = { location: { reload: () => { 새로고침 += 1; }, href: '' } };
  Date.now = () => 지금;
  try {
    const EB = 꺼내기(글);
    for (const [흐른초, 오류] of 사고들) {
      지금 += 흐른초 * 1000;
      // React 가 하는 것과 같은 순서다 — 먼저 상태를 가름하고, 그다음 알린다
      const 조각 = new EB({ children: null });
      Object.assign(조각.state, EB.getDerivedStateFromError(오류));
      조각.componentDidCatch(오류, { componentStack: '' });
    }
  } finally {
    [global.sessionStorage, global.window] = 참;
    Date.now = 참[2];
  }
  return 새로고침;
}

// ── 되돌리기는 **트리를 안 건드린다** ── 창 셋이 트리 하나를 쓴다.
// 파일도 안 만든다 — 글만 고쳐 바로 먹인다.
//
// ★ **낱말 하나만 바꾼다.** 처음에 `reloadedAlready` 의 몸통을 글로 잘라 끼웠더니
// **문법이 깨져** esbuild 가 터졌다 — 그건 「되돌림을 못 본다」가 아니라 **자가 터진
// 것**이고, 둘은 다르다. 한 낱말짜리 되돌림은 늘 돌아가는 판을 만든다
const 옛꼴들 = [
  {
    이름: '창을 없애 표가 세션 내내 살던 꼴 (12/1 에 고친 그 자리)',
    고침: (s) => s.replace('const RELOAD_WINDOW_MS = 60_000;', 'const RELOAD_WINDOW_MS = Infinity;'),
  },
  {
    이름: "시각 대신 `'1'` 을 적던 꼴",
    고침: (s) => s.replace('String(Date.now())', "'1'"),
  },
];

const 글원본 = fs.readFileSync(파일, 'utf8');
let 글 = 글원본;

const 조각못받음 = () => new Error('Failed to fetch dynamically imported module: /assets/HistoryPage-x.js');
const 딴오류 = () => new TypeError('x is not a function');

function 한바퀴() {
  ok('조각을 못 받으면 한 번 저절로 새로고침한다', 세션([[0, 조각못받음()]]), 1);
  ok('  연달아 또 터지면 더 안 한다 (고리를 막는다)',
    세션([[0, 조각못받음()], [1, 조각못받음()]]), 1);
  ok('★ 같은 세션에 **배포가 또 나가면** 또 한 번 낫는다 (10분 뒤)',
    세션([[0, 조각못받음()], [600, 조각못받음()]]), 2);
  ok('  그 두 번째도 연달아는 막는다',
    세션([[0, 조각못받음()], [600, 조각못받음()], [2, 조각못받음()]]), 2);
  ok('조각 탓이 아닌 오류는 새로고침하지 않는다', 세션([[0, 딴오류()]]), 0);
  ok('  조각 오류 뒤에 딴 오류가 와도 그것으로는 안 한다',
    세션([[0, 조각못받음()], [600, 딴오류()]]), 1);
  ok('저장소를 막아둔 브라우저에서는 안내로 넘긴다 (고리에 갇히지 않는다)',
    세션([[0, 조각못받음()]], { 저장소막힘: true }), 0);
}

console.log('── 옛 조각을 못 받았을 때 저절로 낫는가 ──');
한바퀴();
const 지금판FAIL = bad;

if (되돌려) {
  // 되돌림마다 **빨개지는 것이 통과**다 — 되돌렸는데 조용하면 그때가 잘못이다
  for (const 꼴 of 옛꼴들) {
    글 = 꼴.고침(글원본);
    if (글 === 글원본) {
      bad = 지금판FAIL + 1;
      console.log('');
      console.log('FAIL 되돌릴 자리를 못 찾겠다 — ' + 꼴.이름 + ' (조각이 바뀌었으면 이 자도 고친다)');
      continue;
    }
    const 전 = bad;
    console.log('');
    console.log('── 되돌려-FAIL: ' + 꼴.이름 + ' ──');
    한바퀴();
    const 난것 = bad - 전;
    bad = 전;                                  // 되돌림의 FAIL 은 **기대한 것**이라 셈에 안 넣는다
    if (난것 > 0) {
      console.log('OK   되돌리면 ' + 난것 + '건이 빨개진다 (이 자가 그 자리를 본다)');
    } else {
      bad += 1;
      console.log('FAIL **되돌렸는데 조용하다 — 이 자가 그 되돌림을 못 본다**');
    }
  }
  글 = 글원본;
}

console.log('');
if (bad === 0) console.log('배포가 여러 번 나가도 사람 화면이 저절로 낫습니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
