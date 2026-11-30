// **안내가 앱과 어긋나지 않는가** (2026-11-30 · 맵시)
//
//   npm run guide     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 「어디에 뭐가 있나」(`pages/GuidePage.jsx`)는 **앱 전체를 가리키는 글**이다.
// 이 류의 글이 죽는 까닭은 늘 하나다 — **앱이 바뀌는데 글은 안 바뀐다.** 탭 이름을
// 「오늘」에서 「홈」으로 바꾼 날, 주소를 옮긴 날, 서랍에서 뭘 뺀 날, **아무도 이 글을
// 고치러 오지 않는다.** 그러면 새로 온 사람에게 **없는 자리를 가리키는 안내**가 뜬다
// (라우트가 없으면 `App.jsx` 의 `*` 가 홈으로 튕긴다 — 누른 사람은 왜 홈에 왔는지 모른다).
//
// 그래서 알맹이를 `data/appGuide.js` 한 자리에 두고, 이 자가 **앱과 맞춰 본다**.
//
// ── 무엇을 보는가 ──
//
//   ⑴ 안내가 가리키는 **모든 주소가 라우트에 있다** (`App.jsx`)
//   ⑵ 탭 넷의 **주소 · 이름 · 차례가 `TabBar.jsx` 의 `NAV` 와 같다**
//   ⑶ 서랍 넷의 **주소 · 이름 · 차례가 `navItems.js` 의 `DRAWER_ITEMS` 와 같다**
//   ⑷ 안내 화면이 **그 목록을 그대로 쓴다** (글을 화면에 또 적지 않았다)
//   ⑸ 「봤다」 열쇠가 **사람의 것**이다 (`PER_USER_KEYS` — 같은 기기의 다음 사람은 처음이다)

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
const 읽기 = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');

const 안내 = 읽기('data', 'appGuide.js');
const 앱 = 읽기('App.jsx');
const 탭바 = 읽기('components', 'TabBar.jsx');
const 길 = 읽기('data', 'navItems.js');
const 화면 = 읽기('pages', 'GuidePage.jsx');
const 열쇠 = 읽기('data', 'localKeys.js');

console.log('── 안내가 가리키는 자리가 앱에 있는가 ──');

// 안내의 묶음 넷을 읽는다. **셈이 0 이면 통과가 아니다** — 꼴이 바뀌어 아무것도
// 안 읽히면 아래가 전부 조용히 OK 가 된다 (11/16·11/17 에 그 꼴을 셋 밟았다)
const 묶음 = (이름) => {
  const m = 안내.match(new RegExp('export const ' + 이름 + ' = ([\\s\\S]*?)\\n(?:export|$)'));
  if (!m) return [];
  return [...m[1].matchAll(/주소: '([^']+)'(?:, 이름: '([^']+)')?/g)]
    .map((x) => ({ 주소: x[1], 이름: x[2] || null }));
};
const 탭넷 = 묶음('탭넷');
const 서랍 = 묶음('서랍');
const 기어 = 묶음('기어');
const 첫걸음 = 묶음('첫걸음');
const 전부 = [...탭넷, ...서랍, ...기어, ...첫걸음];

ok('안내를 실제로 읽었다 (셈 0 은 통과가 아니다)',
  [탭넷.length, 서랍.length, 기어.length, 첫걸음.length], [4, 4, 1, 3]);

// 라우트 — `<Route path="home"` 꼴. `/` 로 시작하는 꼴도 받는다
const 라우트 = new Set(
  [...앱.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => '/' + m[1].replace(/^\//, '')),
);
ok('  라우트에 없는 자리를 가리키지 않는다',
  [...new Set(전부.map((x) => x.주소))].filter((u) => !라우트.has(u)), []);

console.log('\n── 탭 넷이 탭바와 같은가 (이름 · 차례) ──');
const NAV = [...탭바.matchAll(/\{\s*path:\s*'([^']+)',\s*label:\s*'([^']+)'/g)]
  .map((m) => ({ 주소: m[1], 이름: m[2] }));
ok('탭바를 실제로 읽었다', NAV.length, 4);
ok('  주소와 차례가 같다', 탭넷.map((t) => t.주소), NAV.map((t) => t.주소));
ok('  이름이 같다 (「오늘」을 「홈」으로 바꾼 날 운다)', 탭넷.map((t) => t.이름), NAV.map((t) => t.이름));

console.log('\n── 서랍 줄과 같은가 (머리의 내 계정) ──');
// **서랍의 진짜 목록은 `DRAWER_ITEMS` 다** — 머리의 내 계정 시트와 PC 사이드바가
// 같이 쓰는 그 목록이다. 처음엔 `tab: null` 로 봤는데 그것은 **길 줄(머리 한 줄)의
// 짝**이고 서랍 목록이 아니다 — 기능성운동 · 부위는 서랍에도 있고 **탭의 자식이기도**
// 하다(11/12 에 그렇게 옮겼다). 내 자가 그 둘을 FAIL 로 울렸고 **틀린 것은 자**였다.
// 관리자(`adminOnly`)는 뺀다 — 새로 온 사람에게는 없는 줄이다.
const 서랍덩이 = (길.match(/DRAWER_ITEMS = \[([\s\S]*?)\n\];/) || ['', ''])[1];
const 서랍줄 = [...서랍덩이.matchAll(/path: '([^']+)',\s*label: '([^']+)'([^}]*)/g)]
  .map((m) => ({ 주소: m[1], 이름: m[2], 관리자: /adminOnly:\s*true/.test(m[3]) }))
  .filter((x) => !x.관리자);
ok('서랍 줄을 실제로 읽었다 (`DRAWER_ITEMS`)', 서랍줄.length, 4);
ok('  주소와 차례가 같다', 서랍.map((x) => x.주소), 서랍줄.map((x) => x.주소));
ok('  이름이 같다', 서랍.map((x) => x.이름), 서랍줄.map((x) => x.이름));
// 기어는 길 표의 `tab: null` 자리다 (머리에서 열린다 · 9/22)
const 머리자리 = new Set(
  [...길.matchAll(/'(\/[a-z/]+)':\s*\{\s*label: '[^']+',\s*tab: null/g)].map((m) => m[1]),
);
ok('  기어는 머리에서 열리는 자리다', 기어.map((x) => x.주소).filter((u) => !머리자리.has(u)), []);

console.log('\n── 화면이 그 목록을 그대로 쓰는가 ──');
ok('안내 화면이 `appGuide` 를 들여온다', /from '\.\.\/data\/appGuide'/.test(화면), true);
// 화면에 주소를 **또** 적으면 두 군데가 생긴다 — 그날 한쪽만 고쳐진다
ok('  화면이 주소를 또 적지 않았다',
  [...화면.matchAll(/navigate\('(\/[a-z/]+)'/g)].map((m) => m[1]).filter((u) => u !== '/home'), []);

console.log('\n── 「봤다」는 사람의 것인가 ──');
ok('이름이 `localKeys.js` 에 있다', /GUIDE_SEEN_KEY = '/.test(열쇠), true);
// 로그아웃하면 지워야 한다 — 안 지우면 같은 기기의 다음 사람이 안내를 영영 못 본다
const perUser = (열쇠.match(/PER_USER_KEYS = \[([\s\S]*?)\];/) || [])[1] || '';
ok('  로그아웃하면 지우는 목록에 있다', /GUIDE_SEEN_KEY/.test(perUser), true);
ok('  집의 손으로 읽고 적는다 (localStorage 를 바로 안 만진다)',
  /from '\.\/safeStorage'/.test(안내) && !/localStorage\./.test(안내), true);

console.log('');
if (bad === 0) console.log('안내가 앱과 같은 말을 합니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
