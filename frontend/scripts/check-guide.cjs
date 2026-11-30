// **기능 지도가 앱과 같은 말을 하는가** (2026-11-30 · 맵시)
//
//   npm run guide     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 「이 앱의 모든 기능이 어디 있나」를 **세 곳이 같이 말한다** —
//
//   · **공지** 한 건 (`data/notices.json` 의 `n-2026-11-30-map`, 고정) — 거기서
//     **눌러서 그 화면으로 간다**(`pages/support/NoticeNav.jsx`)
//   · **지도 화면** (`pages/GuidePage.jsx`) — 공지의 「어디에 뭐가 있나」로 들어온다
//   · **첫 로그인** — 갈 곳을 안 들고 온 새 계정이 그 화면을 한 번 거친다
//
// 이 류의 글이 죽는 까닭은 늘 하나다 — **앱이 바뀌는데 글은 안 바뀐다.** 탭 이름을
// 「오늘」에서 「홈」으로 바꾼 날, 주소를 옮긴 날, 기능을 걷은 날, **아무도 이 글을
// 고치러 오지 않는다.** 그러면 새로 온 사람에게 **없는 자리를 가리키는 지도**가 뜬다
// (라우트가 없으면 `App.jsx` 의 `*` 가 홈으로 튕긴다 — 누른 사람은 왜 홈에 왔는지 모른다).
//
// ── 무엇을 보는가 ──
//
//   ⑴ 지도가 가리키는 **모든 주소가 라우트에 있다** (`App.jsx`)
//   ⑵ 탭 넷의 **주소 · 이름 · 차례가 `TabBar.jsx` 의 `NAV` 와 같다**
//   ⑶ 서랍 넷이 **`navItems.js` 의 `DRAWER_ITEMS` 와 같다**
//   ⑷ **공지 본문의 링크가 지도 목록과 같다** (두 곳이 어긋날 수 없다)
//   ⑸ 화면이 그 목록을 그대로 쓴다 · 「봤다」 열쇠가 사람의 것이다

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
const 공지 = JSON.parse(읽기('data', 'notices.json'));

console.log('── 지도가 가리키는 자리가 앱에 있는가 ──');

// 묶음 — `{ 주소: '/train', 이름: '운동 적기', 줄: '…' }` 꼴을 전부 읽는다.
// **셈이 0 이면 통과가 아니다** — 꼴이 바뀌어 아무것도 안 읽히면 아래가 전부
// 조용히 OK 가 된다 (11/16 · 11/17 에 그 꼴을 셋 밟았다)
const 줄읽기 = (글) => [...글.matchAll(/주소: '([^']+)',\s*이름: '([^']+)'/g)]
  .map((m) => ({ 주소: m[1], 이름: m[2] }));
const 덩이 = (이름) => {
  const m = 안내.match(new RegExp('export const ' + 이름 + ' = ([\\s\\S]*?)\\n(?:export|\\/\\/ ──|$)'));
  return m ? m[1] : '';
};
const 모든줄 = 줄읽기(덩이('묶음들'));
const 탭넷 = 줄읽기(덩이('탭넷'));
const 서랍 = 줄읽기(덩이('서랍'));
const 갈래 = [...덩이('묶음들').matchAll(/갈래: '([^']+)'/g)].map((m) => m[1]);
const 첫걸음 = [...덩이('첫걸음').matchAll(/주소: '([^']+)'/g)].map((m) => m[1]);

ok('지도를 실제로 읽었다 (셈 0 은 통과가 아니다)',
  [갈래.length >= 5, 모든줄.length >= 15, 탭넷.length, 서랍.length, 첫걸음.length],
  [true, true, 4, 4, 3]);

const 라우트 = new Set(
  [...앱.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => '/' + m[1].replace(/^\//, '')),
);
ok('  라우트에 없는 자리를 가리키지 않는다',
  [...new Set([...모든줄.map((x) => x.주소), ...탭넷.map((x) => x.주소),
    ...서랍.map((x) => x.주소), ...첫걸음])].filter((u) => !라우트.has(u)), []);

// 탭 넷 · 서랍 넷은 **지도 줄 안에 다 있어야** 한다 — 늘 쓰는 자리를 빠뜨린 지도는
// 지도가 아니다
ok('  탭 넷이 지도 안에 다 있다',
  탭넷.map((t) => t.주소).filter((u) => !모든줄.some((x) => x.주소 === u)), []);
ok('  서랍 넷이 지도 안에 다 있다',
  서랍.map((t) => t.주소).filter((u) => !모든줄.some((x) => x.주소 === u)), []);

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

console.log('\n── 공지 본문이 지도와 같은 말을 하는가 ──');
// 지도는 **공지로 띄우는 것**이 본래 자리다(주인 지시). 공지 본문과 화면 목록이
// 어긋나면 **고객센터에서 본 것과 지도 화면에서 본 것이 다르다** — 그 둘을 맞춰 본다
const 지도공지 = (공지.items || []).find((n) => n.id === 'n-2026-11-30-map');
ok('기능 지도 공지가 있다', !!지도공지, true);
ok('  고정이다 (공지함·고객센터 맨 위에 선다)', !!(지도공지 && 지도공지.pinned), true);
const 본문 = (지도공지 && 지도공지.detail) || '';
const 공지링크 = [...본문.matchAll(/\[([^\]\n]+)\]\(([^)\n]+)\)/g)].map((m) => ({ 이름: m[1], 주소: m[2] }));
ok('  본문에 누를 줄이 있다 (셈 0 은 통과가 아니다)', 공지링크.length >= 15, true);
ok('  바깥으로 보내는 링크가 없다',
  공지링크.map((l) => l.주소).filter((u) => !u.startsWith('/') || u.startsWith('//') || u.startsWith('/\\')), []);
ok('  라우트에 없는 자리를 가리키지 않는다',
  [...new Set(공지링크.map((l) => l.주소))].filter((u) => !라우트.has(u)), []);
// 지도 줄 하나가 공지에서 빠지면 **그 기능은 공지로 안 알려진 것**이다
ok('  지도 줄이 공지에 다 있다',
  모든줄.map((x) => x.주소).filter((u) => !공지링크.some((l) => l.주소 === u)), []);
// 공지가 **지도에 없는 자리**를 가리키면 지도 쪽이 낡은 것이다 (첫걸음은 지도 줄과
// 같은 자리를 다시 가리키므로 함께 봐준다)
ok('  공지가 지도 밖을 가리키지 않는다',
  [...new Set(공지링크.map((l) => l.주소))]
    .filter((u) => !모든줄.some((x) => x.주소 === u) && !첫걸음.includes(u)), []);
// 그 링크를 **그려주는 손**이 붙어 있나 — 없으면 사람은 `[이름](/주소)` 를 글자로 본다
const 본문화면 = 읽기('pages', 'support', 'FeedDetailBody.jsx');
ok('  본문을 그리는 자리가 링크를 그린다 (`NoticeNav`)', /NoticeNav/.test(본문화면), true);

console.log('\n── 화면이 그 목록을 그대로 쓰는가 ──');
ok('지도 화면이 `appGuide` 를 들여온다', /from '\.\.\/data\/appGuide'/.test(화면), true);
// 화면에 주소를 **또** 적으면 두 군데가 생긴다 — 그날 한쪽만 고쳐진다
ok('  화면이 주소를 또 적지 않았다',
  [...화면.matchAll(/navigate\('(\/[a-z/]+)'/g)].map((m) => m[1]).filter((u) => u !== '/home'), []);

console.log('\n── 「봤다」는 사람의 것인가 ──');
ok('이름이 `localKeys.js` 에 있다', /GUIDE_SEEN_KEY = '/.test(열쇠), true);
// 로그아웃하면 지워야 한다 — 안 지우면 같은 기기의 다음 사람이 지도를 영영 못 본다
const perUser = (열쇠.match(/PER_USER_KEYS = \[([\s\S]*?)\];/) || [])[1] || '';
ok('  로그아웃하면 지우는 목록에 있다', /GUIDE_SEEN_KEY/.test(perUser), true);
ok('  집의 손으로 읽고 적는다 (localStorage 를 바로 안 만진다)',
  /from '\.\/safeStorage'/.test(안내) && !/localStorage\./.test(안내), true);

console.log('');
if (bad === 0) console.log('지도 · 공지 · 앱이 같은 말을 합니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
