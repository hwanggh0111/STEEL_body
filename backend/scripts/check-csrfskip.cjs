// ── **CSRF 를 건너뛰는 자리가 넓어지지 않는가** ── (2026-11-30 · 벼림 · 주인 「마저 봐봐」)
//
//   npm run csrfskip   (backend/ · `npm run check` 에도 들어 있다)
//
// 2026-09-15 자체 침투 테스트에서 **`/api/auth/` 를 통째로 건너뛰던 것**을 잡았다.
// 「인증 경로는 로그인 전이니까」로 묶었는데 그 밑에는 로그인 전만 있지 않았다 —
// **닉네임 · 성별 · 비밀번호 · 계정 삭제**가 같이 있었고, 그래서 남의 페이지가
// 로그인된 사람의 **닉네임을 CSRF 토큰 없이 바꿀 수 있었다.**
//
// 그 뒤로 **로그인 전 길만 콕 집어** 건너뛴다(`index.js` 의 `CSRF_SKIP_AUTH`).
// **그런데 그 교훈을 지키는 자가 없었다** — 11/30 에 전수로 깔다가 알았다. 길 하나를
// 그 목록에 더하거나 접두사로 되돌려도 **아무도 울지 않는다.** 그래서 세운다.
//
// 보는 것 —
//   ① 건너뛰는 `/api/auth/*` 길이 **전부 로그인 전**인가 (`auth` 미들웨어를 안 타는가)
//   ② **접두사로 되돌아가지 않았는가** (`startsWith('/api/auth')` 가 다시 생기면 운다)
//   ③ `/api/oauth/` 는 통째로 건너뛴다 — 그 밑 **쓰기 길이 전부 로그인 흐름**인가
//      (9/15 의 그 꼴이 여기서 다시 날 자리다. 지금은 `POST /email` 하나뿐이다)
//   ④ **쿠키가 붙어 있으면 `Bearer` 로 건너뛰지 않는가** — 아무 값이나 담은 Bearer
//      헤더 하나로 CSRF 만 건너뛰고 **남의 자격으로** 요청이 나가던 그 선
//   ⑤ 건너뛰는 자리마다 **까닭이 적혀 있는가**
//
// ★ 이 자는 **글자로** 본다. 더 센 것은 진짜 HTTP 로 받아보는 것이고(정석의
// `npm run apis` 결) — 그쪽은 포트를 쓰므로 여기 안 넣었다. 넘길 자리로 적어둔다.
//
// 되돌려-FAIL: `--되돌려` 를 주면 `CSRF_SKIP_AUTH` 에 **로그인 뒤 길**
// (`/api/auth/nickname`) 을 한 줄 끼운 판으로 돌린다 → ① 이 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const INDEX = path.join(ROOT, 'backend', 'src', 'index.js');
const AUTHJS = path.join(ROOT, 'backend', 'src', 'routes', 'auth.js');
const OAUTHJS = path.join(ROOT, 'backend', 'src', 'routes', 'oauth.js');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

let 글 = fs.readFileSync(INDEX, 'utf8');
if (process.argv.includes('--되돌려')) {
  글 = 글.replace("  '/api/auth/login',", "  '/api/auth/login',\n  '/api/auth/nickname',");
  console.log('── 되돌려: `CSRF_SKIP_AUTH` 에 **로그인 뒤 길**(`/api/auth/nickname`)을 끼웠다 — 아래에 FAIL 이 있어야 한다 ──');
}

// ── 건너뛰는 목록을 **코드에서 읽는다** (여기 또 적지 않는다) ──────────────
const 묶음 = /const CSRF_SKIP_AUTH = new Set\(\[([\s\S]*?)\]\)/.exec(글);
const 건너뛰는길 = 묶음
  ? [...묶음[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  : [];
console.log('── 건너뛰는 자리 ──');
ok('건너뛰는 목록을 코드에서 읽었다', 건너뛰는길.length > 0, true);
console.log('       ' + 건너뛰는길.join(' '));

// ── ① 전부 로그인 전인가 ───────────────────────────────────────────────────
//
//   `routes/auth.js` 에서 그 길의 정의를 찾아 **`auth` 미들웨어를 타는지** 본다.
//   타면 **로그인 뒤 길**이고, 그것을 건너뛰면 9/15 의 그 구멍이 다시 열린다
console.log('\n── ① 건너뛰는 길이 전부 로그인 전인가 ──');
const authjs = fs.readFileSync(AUTHJS, 'utf8');
const 로그인뒤 = [];
for (const 길 of 건너뛰는길) {
  const 꼬리 = 길.replace(/^\/api\/auth/, '');
  // `router.post('/login', …)` 꼴을 찾아 그 머리줄에 `auth` 가 있나 본다
  const re = new RegExp(`router\\.(get|post|put|patch|delete)\\(\\s*'${꼬리.replace(/[/\-\\^$*+?.()|[\]{}]/g, '\\$&')}'([^\\n]*)`, 'g');
  let 탄다 = null;
  let m;
  while ((m = re.exec(authjs))) {
    // `requireAuth` · `auth` 같은 이름을 본다. `spamCheck` 등은 가림이 아니다
    탄다 = /(^|[^A-Za-z])auth([^A-Za-z]|$)|requireAuth/.test(m[2]);
  }
  if (탄다 === null) {
    console.log('       (길을 못 찾았다 — 다른 파일에 있나) ' + 길);
  } else if (탄다) {
    로그인뒤.push(길);
  }
}
ok('★ 건너뛰는 길에 **로그인 뒤 길**이 섞이지 않았다', 로그인뒤, []);
if (로그인뒤.length) {
  console.log('       → 그 길은 쿠키로 도는 상태변경이다. 9/15 에 닉네임이 그래서 뚫렸다');
}

// ── ② 접두사로 되돌아가지 않았는가 ────────────────────────────────────────
console.log('\n── ② 접두사로 되돌아가지 않았는가 ──');
ok("★ `/api/auth` 를 접두사로 통째 건너뛰지 않는다",
  !/startsWith\(\s*'\/api\/auth/.test(글), true);

// ── ③ `/api/oauth/` 밑 쓰기 길이 전부 로그인 흐름인가 ─────────────────────
//
//   이쪽은 **접두사로 통째** 건너뛴다(「전부 로그인 흐름이라」). 그러면 9/15 의 그 꼴이
//   여기서 다시 날 수 있다 — 길이 하나 늘면. 그래서 **쓰기 길을 세어 둔다**
console.log('\n── ③ `/api/oauth/` 밑 쓰기 길 ──');
const oauth쓰기 = [...fs.readFileSync(OAUTHJS, 'utf8')
  .matchAll(/router\.(post|put|patch|delete)\(\s*'([^']*)'/g)]
  .map((m) => m[1].toUpperCase() + ' ' + m[2]);
// 로그인 흐름이라 **맞게** 건너뛰는 것만 여기 적는다 — 까닭과 함께
const 로그인흐름 = {
  'POST /email': '소셜로 들어와 **메일 번호를 확인하는** 걸음이다 — 아직 로그인 쿠키가 없다(CSRF 를 걸면 들어올 길이 막힌다)',
};
for (const z of oauth쓰기) console.log('       ' + z + (로그인흐름[z] ? '\n             ↳ ' + 로그인흐름[z] : '  ★ 까닭이 안 적혀 있다'));
ok('★ 쓰기 길이 **까닭 적힌 로그인 흐름뿐**이다',
  oauth쓰기.filter((z) => !로그인흐름[z]), []);

// ── ④ 쿠키가 있으면 Bearer 로 건너뛰지 않는가 ─────────────────────────────
console.log('\n── ④ 쿠키가 붙어 있으면 Bearer 로 못 건너뛴다 ──');
ok('★ 쿠키가 **없을 때만** Bearer 로 건너뛴다',
  /if\s*\(\s*!req\.cookies\?\.sb_access\s*&&\s*req\.headers\.authorization\?\.startsWith\(\s*'Bearer\s'\s*\)\s*\)/.test(글), true);

// ── ⑤ 까닭이 적혀 있는가 ───────────────────────────────────────────────────
//
//   건너뛰는 줄마다 주석이 붙어 있다(지금). 그 글이 사라지면 다음 사람이 **왜 비켰는지**
//   모르고 넓힌다 — 9/15 가 그렇게 났다. 머리글의 그 까닭이 남아 있는지 본다
console.log('\n── ⑤ 까닭이 적혀 있는가 ──');
ok('`/api/auth/` 통째 건너뛰기가 왜 틀렸는지 적혀 있다',
  /통째로 건너뛰면 안 된다/.test(글), true);
ok('Bearer 로 건너뛰는 선의 까닭이 적혀 있다', /쿠키가 없을 때만 건너뛴다/.test(글), true);
ok('흰 화면 보고를 비킨 까닭이 적혀 있다', /로그인 전에도\*\* 온다/.test(글), true);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
