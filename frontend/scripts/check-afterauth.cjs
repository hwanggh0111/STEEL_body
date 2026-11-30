// ── **들어온 뒤 갈 자리를 한 손으로 정하는가** ── (2026-11-30 · 벼림)
//
//   npm run afterauth   (frontend/ · `npm run check` 에도 들어 있다)
//
// 오늘 「길이 여럿인데 한 길에만 가림이 없다」 꼴을 **둘** 잡았다 — 막힌 계정이
// 로그인으로(정석 `0c9b94a`) · **소셜로**(`5914ade`) 들어오던 것. 그리고 11/30 에
// 맵시가 **가입 뒤 안내 한 장**(`/support/guide`)을 붙였다(`2abb6fe`). 그 자리는
// 들어오는 길이 **넷**이다 —
//
//   ① 비밀번호 로그인  ② 비밀번호 가입
//   ③ 소셜 — 이미 있던 계정  ④ 소셜 — 방금 만들어진 계정(이름 정하기를 거친다)
//
// **깔아 보니 넷 다 `afterAuthPath` 를 지난다** — 맵시 설계가 다 덮었다. 그런데
// **그것을 보는 자가 없었다.** 길 하나에 `navigate('/home')` 를 적는 날, 그 길로 들어온
// 사람만 조용히 안내를 못 본다(10/20 에 고친 「가입하고 열기」의 거짓말도 그 꼴이었다 —
// `data/afterAuth.js` 머리글).
//
// 보는 것 —
//   ⑴ 들어오는 길의 화면이 **그 손을 들고 있는가** (`afterAuthPath` 를 쓴다)
//   ⑵ 그 화면 안에 **홈을 손으로 적은 자리가 없는가** (`navigate('/home')`)
//   ⑶ 그 손이 **들고 온 자리를 먼저 본다** — 안내가 `from` 을 이기면 10/20 의 그 거짓말
//   ⑷ 그 손이 **오픈 리다이렉트를 거른다** (`//남의사이트` · `/\`)
//
// 되돌려-FAIL: `--되돌려` 를 주면 **홈을 손으로 적은 판**으로 읽는다(글자를 바꿔
// 먹인다 — 파일은 안 건드린다) → ⑵ 가 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');            // frontend/
const SRC = path.join(ROOT, 'src');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
if (되돌려) console.log('── 되돌려: 들어오는 길에 **홈을 손으로 적은** 판으로 읽는다 — 아래에 FAIL 이 있어야 한다 ──');

// ── 들어오는 길의 화면 ─────────────────────────────────────────────────────
//
//   소셜은 서버가 `/login?oauth=success…` 로 돌려보내므로 **`LoginPage` 가 ③④ 를 함께
//   받는다**(`routes/oauth.js` 의 `successUrl`). 그래서 화면은 둘이다
const 들어오는화면 = ['pages/LoginPage.jsx', 'pages/RegisterPage.jsx'];

// 홈을 손으로 적어도 **맞는** 자리는 까닭과 함께 비킨다.
//
//   처음 돌릴 때 **셋이 거짓으로 울었다**(`AdminPage` · `GoalPage` · `GuidePage`).
//   셋 다 **사람이 눌러서 홈으로 가는 단추**다 — 들어오는 길이 아니다. 과녁은
//   「로그인·가입이 **끝나며** 보내는 자리」이고, 사람이 누르는 「홈으로」는 그 손을
//   지날 까닭이 없다. 까닭을 적어 비킨다 — **새 자리가 늘면 그때 운다**(까닭이 있으면
//   다음 사람이 왜 비켰는지 묻지 않는다).
const 홈비킴 = {
  'components/Layout.jsx': '머리의 로고를 눌러 **홈으로 돌아가는** 길이다 — 들어오는 길이 아니다(미니 스플래시)',
  'components/TabBar.jsx': '탭으로 홈을 누르는 길이다 — 같은 까닭',
  'pages/AdminPage.jsx': '관리자가 아닌 사람에게 「접근 권한이 없습니다」를 보이고 **홈으로 보내는 단추**다',
  'pages/GoalPage.jsx': '목표 화면 아래의 **「홈으로」 단추** — 사람이 누른다',
  'pages/GuidePage.jsx': '안내를 다 보고 **「시작하기」를 누르는 자리**다 — 들어오는 길의 **끝**이라 여기가 홈을 적는 것이 맞다(`안내봤다적기()` 와 한 줄에 있다)',
};

console.log('── ⑴ 들어오는 길이 그 손을 들고 있는가 ──');
for (const f of 들어오는화면) {
  const 글 = fs.readFileSync(path.join(SRC, f), 'utf8');
  ok('★ ' + f + ' 가 `afterAuthPath` 를 쓴다', /afterAuthPath\s*\(/.test(글), true);
}

console.log('\n── ⑵ 들어오는 길에 홈을 손으로 적지 않았는가 ──');
const 손으로적음 = [];
for (const f of 들어오는화면) {
  let 글 = fs.readFileSync(path.join(SRC, f), 'utf8');
  if (되돌려) 글 += "\n  navigate('/home', { replace: true });\n";   // 미끼 (파일은 안 건드린다)
  if (/navigate\(\s*'\/home'/.test(글)) 손으로적음.push(f);
}
ok('★ 들어오는 길에 `navigate(\'/home\')` 가 없다', 손으로적음, []);

// 홈을 손으로 적은 **다른** 자리는 전부 까닭이 적혀 있어야 한다 — 새 자리가 늘면 운다
const 홈적은자리 = [];
const 훑 = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { 훑(p); continue; }
    if (!/\.(jsx?|tsx?)$/.test(e.name)) continue;
    const 짧 = path.relative(SRC, p).replace(/\\/g, '/');
    if (들어오는화면.includes(짧)) continue;             // 위에서 봤다
    if (/navigate\(\s*'\/home'/.test(fs.readFileSync(p, 'utf8'))) 홈적은자리.push(짧);
  }
};
훑(SRC);
ok('★ 홈을 손으로 적은 다른 자리는 **까닭을 적어둔 것뿐**이다',
  홈적은자리.filter((f) => !홈비킴[f]), []);
for (const f of 홈적은자리) console.log('       비킴  ' + f + '\n             ↳ ' + (홈비킴[f] || '★ 까닭이 안 적혀 있다'));

// ── ⑶⑷ 그 손이 지키는 선 ──────────────────────────────────────────────────
console.log('\n── ⑶⑷ 그 손이 지키는 선 ──');
const 손 = path.join(SRC, 'data', 'afterAuth.js');
const 손글 = fs.readFileSync(손, 'utf8');
// 진짜로 불러 본다 — 글자만 보면 「거른다고 적어두고 안 거르는」 판을 못 잡는다
const 소스 = 손글
  .replace(/^import[^\n]*\n/gm, '')                     // `appGuide` 는 아래에서 심는다
  .replace(/export function/g, 'function');
let safeBackTo; let afterAuthPath;
let 안봤다 = true;
// eslint-disable-next-line no-new-func
const 만들기 = new Function('안내봤나', 소스 + '\nreturn { safeBackTo, afterAuthPath };');
({ safeBackTo, afterAuthPath } = 만들기(() => !안봤다));

// ── ★ **이 자는 「어디로 보내나」를 박지 않는다** ── (2026-11-30 · 벼림, 고침)
//
//   처음에는 `afterAuthPath('')` 가 **`/support/guide` 를 준다**고 박아 뒀다.
//   그것은 **구현을 베낀 것**이고, 같은 날 맵시가 안내를 **홈에서 뜨는 덮개**로
//   바꾸자(보내는 것과 눈앞에 서는 것은 다르다 — 보내면 홈을 못 보고 뒤로 가기도
//   모호해진다) 그 두 줄이 **코드는 멀쩡한데 자만 우는** 꼴이 됐다. 오늘 내가
//   `bench` 와 `dbCeiling` 에서 두 번 본 그 류다 — **자가 지금을 베끼면 거짓이 된다.**
//
//   그래서 **설계가 바뀌어도 서는 선**만 본다 —
//     · 들고 온 자리가 **이긴다** (10/20 에 고친 「가입하고 열기」의 그 거짓말)
//     · 들고 온 것이 없으면 **앱 안의 어딘가**로 보낸다
//     · 그 자리가 **로그인·가입이 아니다** (그 자리를 맴돌지 않는다)
//   어디로 보내는지는 **찍어만 준다** — 사람이 보고 판단할 일이다.
ok('★ 들고 온 자리가 **이긴다**', afterAuthPath('/map'), '/map');
const 기본자리 = afterAuthPath('');
ok('  들고 온 것이 없으면 앱 안의 자리로 보낸다',
  typeof 기본자리 === 'string' && 기본자리.startsWith('/') && !기본자리.startsWith('//'), true);
ok('★ 그 자리가 로그인·가입이 아니다 (맴돌지 않는다)',
  !/^\/(login|register)/.test(기본자리), true);
console.log('       들고 온 것이 없을 때 → ' + 기본자리);
// 안내가 **길을 바꾸는 꼴**이면(`안내봤나` 를 보는 판) 봤을 때와 안 봤을 때가 갈린다.
// 갈리든 안 갈리든 **울지 않는다** — 둘 다 맞는 설계다. 갈리면 그것도 찍어준다
안봤다 = false;
const 본뒤 = afterAuthPath('');
안봤다 = true;
if (본뒤 !== 기본자리) {
  ok('  (안내가 길을 바꾸는 꼴) 본 뒤에는 다른 자리로',
    typeof 본뒤 === 'string' && 본뒤.startsWith('/'), true);
  console.log('       안내를 본 뒤 → ' + 본뒤);
} else {
  console.log('       안내는 **길을 바꾸지 않는다** (홈에서 뜨는 덮개 꼴)');
}

ok('★ 남의 사이트로 못 보낸다', [
  safeBackTo('//evil.example'),
  safeBackTo('/\\evil.example'),
  safeBackTo('https://evil.example'),
], ['', '', '']);
ok('  로그인·가입으로 되돌리지 않는다', [safeBackTo('/login'), safeBackTo('/register')], ['', '']);
ok('  멀쩡한 자리는 그대로', safeBackTo('/body/photos'), '/body/photos');

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
