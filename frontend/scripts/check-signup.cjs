// 가입 걸음이 주소를 들고 있나 (2026-10-06).
//
//   npm run signup     (npm run check 에도 들어 있다)
//
// ── 왜 ──
//
// 오늘 가입을 **두 걸음**으로 나눴다(메일 확인 · 계정 만들기). 그때 걸음을
// `useState('mail')` 로 짰는데 **그게 구멍이었다.**
//
// 폰에서 2걸음에 서서 「어, 메일을 잘못 적었나」 하고 **뒤로를 누르면 1걸음이
// 아니라 가입 화면을 통째로 나간다** — 적은 것이 다 사라진다. 「고치기」 단추를
// 뒀지만 사람은 뒤로를 누른다. 그게 폰에서 뒤로의 뜻이기 때문이다.
//
// ── 갈래와 반대로 쌓는다 ──
//
// 같은 날 몸·기록·루틴의 **갈래**는 `replace` 로 뒀다 — 갈래마다 쌓으면 화면을
// 나가려고 다섯 번 눌러야 한다. 그런데 **걸음은 되돌아가는 것이 자연스럽다**:
// 1걸음은 2걸음의 **앞**이지 옆이 아니다. 그래서 여기만 쌓는다.
//
// 그 차이가 조용히 뒤집히기 쉬운 자리라(`replace: true` 한 줄이다) 둘 다 본다.
//
// ── 새로고침은 1걸음으로 되돌린다 ──
//
// 주소에 `step=account` 가 남아도 **메일 확인은 화면의 상태**다. 새로고침하면
// 사라지므로, 주소만 믿고 2걸음을 그리면 **아무것도 확인되지 않은 2걸음**이 뜨고
// 거기서 저장을 누르면 서버가 거절한다. 되돌리고 **왜 처음인지 한 줄 적는다** —
// 아무 말 없이 되돌리면 적은 것이 그냥 사라진 것으로 보인다.
const fs = require('fs');
const path = require('path');
const { 창, 창잡기 } = require('../../scripts/lib/window.cjs');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// ESM 을 그대로 불러 **돌려본다** — 다른 검사들과 같은 손이다 (check-parts 등)
const esbuild = require('esbuild');
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  const m = require(process.cwd() + '/' + out);
  fs.unlinkSync(out);
  return m;
};
// 주석을 걷고 본다 — 머리말에 옛 모습을 적어두는 것이 이 앱의 방식이라,
// 안 걷으면 주석에 적힌 옛 코드를 살아 있는 코드로 본다
const codeOf = (src) => src
  .replace(/(^|[\s{])\/\*[\s\S]*?\*\//g, '$1 ')
  .split(String.fromCharCode(10)).filter((l) => !/^\s*\/\//.test(l)).join(String.fromCharCode(10));

let bad = 0;
const ok = (label, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${label} → ${JSON.stringify(got)}${pass ? '' : ` (기대: ${JSON.stringify(want)})`}`);
};

const reg = codeOf(read('src/pages/RegisterPage.jsx'));

console.log('── 가입 걸음이 주소를 들고 있나 ──');
ok('주소에서 걸음을 읽는다', /params\.get\('step'\)/.test(reg), true);
// `useState` 로 되돌아가면 뒤로가 다시 가입을 통째로 나간다
ok('  useState 로 들고 있지 않다', /useState\('mail'\)/.test(reg), false);
// 1걸음을 주소에 적으면 `/register` 와 `/register?step=mail` 이 두 주소가 된다
ok('  1걸음은 주소에 안 적는다', /p\.delete\('step'\)/.test(reg), true);

console.log('');
console.log('── 걸음은 쌓고, 갈래는 안 쌓나 ──');
// 걸음 바꾸는 자리에 `replace` 가 붙으면 뒤로가 걸음을 안 되돌린다
const stepSetter = reg.match(/const setStep = \(next\) => \{[\s\S]*?\n  \};/);
ok('걸음 바꾸기에 replace 가 없다', stepSetter ? /replace/.test(stepSetter[0]) : null, false);
// 갈래 쪽은 반대여야 한다 (오늘 같이 고친 자리)
const hook = codeOf(read('src/data/useTabParam.js'));
ok('  갈래 바꾸기에는 replace 가 있다', /replace: true/.test(hook), true);

console.log('');
console.log('── 새로고침하면 1걸음으로 되돌리나 ──');
// 메일 확인이 없으면 2걸음을 그리지 않는다
ok('확인이 없으면 되돌린다', /if \(emailOk && code\.length === 6\) return;/.test(reg), true);
// 쌓으면 뒤로가 **못 쓰는 2걸음으로** 데려온다
ok('  되돌릴 때는 replace 다', /setParams\(p, \{ replace: true \}\)/.test(reg), true);
// 아무 말 없이 되돌리면 적은 것이 그냥 사라진 것으로 보인다
ok('  왜 처음인지 적는다', /가입은 아직 안 됐습니다/.test(reg), true);

console.log('');
console.log('── 서버가 참말을 하나 ──');
// 가입이 끝나면 그 메일의 번호를 지우므로, 이미 가입된 메일로 다시 제출하면
// 번호 검사에 먼저 걸려 **「인증번호를 먼저 발송해주세요」**라고 답했다 — 틀린 말이다.
// 그 말을 들은 사람은 번호를 다시 받으러 가고, 받은 다음에야 「이미 쓰는 메일」을
// 듣는다. 메일을 찾는 것은 값이 안 드는 일이라 번호 앞에 둬도 손해가 없다
const auth = codeOf(read('../backend/src/routes/auth.js'));
const register = auth.match(/router\.post\('\/register'[\s\S]*?\n\}\);/);
ok('가입 길을 찾았다', !!register, true);
if (register) {
  const body = register[0];
  const dupAt = body.indexOf('findUserByEmail');
  const codeAt = body.indexOf('checkCode(email, code)');
  ok('  이미 가입된 메일을 번호보다 먼저 본다', dupAt > -1 && codeAt > -1 && dupAt < codeAt, true);
  // ── ★ **해시 부르는 자리를 꼴이 아니라 뜻으로 찾는다** ── (2026-12-03 · 정석)
  //
  // 여태 `body.indexOf('bcrypt.hash')` 로 **그 글자**를 찾았다. 비밀번호 해시를
  // **한 벌로 묶는 자리**(`utils/password.js`)로 옮기자 그 글자가 사라져 `-1` 이 되고
  // **「번호가 해시 뒤에 있다」는 거짓 FAIL** 이 났다. **순서는 안 뒤집혔다** —
  // 재서 확인했다(`findUserByEmail` 463 → `checkCode` 468 → `해시하기` 473).
  //
  // 이름이 또 바뀌어도 서게 **아는 꼴 전부**를 찾고, **하나도 못 찾으면 FAIL** 이다
  // (`-1` 을 그대로 비교에 먹이면 조용히 엉뚱한 답이 된다). 오늘 같은 꼴을 자 넷에서
  // 봤다 — `check-sociallink` · `check-lockpair` · `check-security` · 여기.
  const 해시자리 = [/비번\.해시하기\(/, /bcrypt\.hash\(/]
    .map((re) => body.search(re)).filter((i) => i > -1);
  ok('  해시 만드는 자리를 찾았다 (못 찾으면 아래는 통과가 아니다)', 해시자리.length > 0, true);
  ok('  번호는 여전히 해시 앞이다 (틀린 번호마다 해시 비용을 안 치른다)',
    codeAt > -1 && 해시자리.length > 0 && codeAt < Math.min(...해시자리), true);
}


// ── 가려던 자리를 **끝까지** 들고 가는가 ── (2026-10-20)
//
// `PrivateRoute` 는 못 들어간 자리를 `state.from` 에 담아 로그인 화면으로 보내고,
// 로그인 화면은 그걸 받아 그 자리로 데려간다 — 9월부터 돼 있던 길이다.
//
// 그런데 **가입은 그 값을 아예 안 봤다.** 그래서 이렇게 끊겼다 —
//
//   홈페이지에서 「가입하고 열기 — 「몸 지도」 화면」 → 로그인(from=/map)
//   → 「회원가입」 (**여기서 from 이 사라진다**) → 가입 끝 → **「오늘」로 간다**
//
// 10/20 에 홈페이지에 **「가입하고 열기」라고 적어둔 뒤**로는 그게 어긋난 말이
// 아니라 **거짓말**이다. 그래서 가입도 같은 값을 보게 했고, 거르는 규칙은
// `data/afterAuth.js` **한 곳**에 뒀다 — 두 곳에 적으면 한쪽만 고쳐지는 날이 온다.
{
  console.log('');
  console.log('── 가려던 자리를 끝까지 들고 가나 ──');

  const login = read('src/pages/LoginPage.jsx');
  const register = read('src/pages/RegisterPage.jsx');

  ok('거르는 규칙이 한 곳에 있다', fs.existsSync(path.join(__dirname, '..', 'src/data/afterAuth.js')), true);
  ok('  로그인이 그것을 쓴다', /afterAuthPath\(backTo\)/.test(login), true);
  ok('  로그인에 규칙을 다시 적지 않았다', /startsWith\('\/\/'\)/.test(login), false);
  // **여기서 흘리면 다음 화면은 알 길이 없다** — 링크에 들려 보내야 한다
  ok('가입 링크가 가려던 자리를 들고 간다', /state=\{backTo \? \{ from: safeBackTo\(backTo\) \} : undefined\}/.test(login), true);
  ok('가입이 끝나면 그 자리로 간다', /navigate\(afterAuthPath\(backTo\)/.test(register), true);
  ok('  가입이 「오늘」로 못 박혀 있지 않다', /navigate\('\/home'\)/.test(register), false);
  ok('  가입도 같은 값을 읽는다', /useLocation\(\)\.state\?\.from/.test(register), true);

  // ── 규칙을 **돌려본다** ──
  //
  // 글자만 맞춰보면 「규칙이 있다」까지만 안다. 이 값은 **주소로도 들어올 수 있는
  // 자리**라(누가 링크를 만들어 보낸다) 거르는 일이 실제로 되는지가 중요하다
  const A = bundle('src/data/afterAuth.js', '.a1.cjs');
  ok('앱 안의 자리는 그대로 간다', A.afterAuthPath('/map'), '/map');
  ok('  물음표가 붙어도 그대로', A.afterAuthPath('/train?q=%EB%B2%A4%EC%B9%98'), '/train?q=%EB%B2%A4%EC%B9%98');
  // 오픈 리다이렉트 — `//남의사이트.com` 은 브라우저가 **다른 집 주소**로 읽는다
  ok('남의 집으로는 안 보낸다', A.afterAuthPath('//evil.example.com'), '/home');
  ok('  역슬래시로 꾸민 것도', A.afterAuthPath('/\\evil.example.com'), '/home');
  ok('  주소 전체를 넣어도', A.afterAuthPath('https://evil.example.com'), '/home');
  // 로그인·가입으로 되돌리면 그 자리를 맴돈다
  ok('로그인·가입으로 되돌리지 않는다', [A.afterAuthPath('/login'), A.afterAuthPath('/register')], ['/home', '/home']);
  ok('  들고 온 것이 없으면 「오늘」', [A.afterAuthPath(undefined), A.afterAuthPath('')], ['/home', '/home']);

  // ── 소셜도 같은 자리로 가나 ── (2026-10-20)
  //
  // 소셜은 **서버를 거쳐 돌아온다**(`window.location.href = /api/oauth/…`). 그래서
  // 화면이 들고 있던 자리가 그대로 사라졌고, 홈페이지에서 「가입하고 열기 — 「몸 지도」
  // 화면」을 누른 사람이 **소셜로 들어오면 「오늘」로** 갔다.
  //
  // 이제 셋이 이어진다 — 화면이 `?to=` 로 알려주고 · 서버가 **서명된 state 쿠키에**
  // 담아두고(주소에 안 싣는다) · 돌아올 때 주소에 실어 보낸다.
  const oauth = codeOf(read('../backend/src/routes/oauth.js'));
  const social = read('src/components/SocialLoginButtons.jsx');
  const oauthEmail = read('src/pages/OauthEmailPage.jsx');

  ok('소셜 단추가 가려던 자리를 들고 간다', /to \? `\?to=\$\{encodeURIComponent\(to\)\}`/.test(social), true);
  ok('  로그인 화면이 들려 준다', /<SocialLoginButtons disabled=\{loading\} to=\{safeBackTo\(backTo\)\}/.test(login), true);
  ok('  가입 화면도 들려 준다', /<SocialLoginButtons[^>]*to=\{/.test(register), true);
  // 서버는 **주소에 안 싣는다** — 서명된 state 쿠키에 담는다(10분이면 식는다)
  ok('서버가 state 에 담는다', /startOauth\(req, res, \{ to: safeTo\(req\.query\.to\)/.test(oauth), true);
  ok('  제공자 넷이 다 담는다', (oauth.match(/to: safeTo\(req\.query\.to\)/g) || []).length, 4);
  ok('  서버도 한 번 거른다', /function safeTo\(/.test(oauth), true);
  ok('  돌아올 때 주소에 실어 준다', /q\.set\('to', to\)/.test(oauth), true);
  ok('  콜백 넷이 그 값을 넘긴다', (oauth.match(/\}, st\.to\);/g) || []).length, 4);
  // 돌아온 길에는 `state` 가 없다 — 주소의 `?to=` 를 같이 봐야 한다
  ok('돌아온 길에서 그 값을 읽는다', /useLocation\(\)\.state\?\.from \|\| searchParams\.get\('to'\)/.test(login), true);
  // 메일을 묻는 걸음(인스타 · X)을 거쳐도 잃지 않는다
  // **글자로 지키던 그 줄이 틀려 있었다** (2026-10-28) — 화면이 들고 있는 이름은
  // `params` 인데 `searchParams` 라고 적혀 있었다. 검사가 틀린 코드를 지켰다.
  // 이제 **그 화면이 들고 있는 이름**으로 본다 (`npm run name` 이 없는 이름을 잡는다)
  ok('  메일을 묻는 걸음도 같은 자리로', /afterAuthPath\(params\.get\('to'\)\)/.test(oauthEmail), true);
  ok('  거기도 「오늘」로 못 박혀 있지 않다', /navigate\('\/home', \{ replace: true \}\)/.test(oauthEmail), false);
}

console.log('');
console.log('── 켜진 것을 못 물어봤을 때 지어내지 않나 ──');
// ── 왜 (2026-10-28) ──
//
// `/oauth/providers` 를 못 받으면 화면이 `{ google: true }` 를 **지어냈다.**
// 서버는 구글 · 네이버 둘을 켜 두므로, 그 순간 **네이버로 가입한 사람은 들어올
// 길이 사라진다** — 소셜로만 들어온 사람에게는 **비밀번호가 없다.**
// 이제 **지난번에 서버가 말해준 것**을 적어두고 그것을 쓴다.
{
  const social = read('src/components/SocialLoginButtons.jsx');
  ok('받은 것을 적어둔다', /saveLS\(PROVIDERS_KEY/.test(social), true);
  ok('  못 받으면 지난번 것을 쓴다', /lastKnown\(\)/.test(social), true);
  // 지어내기만 남아 있으면 FAIL — 지난번 것을 안 보고 바로 구글로 떨어지는 모양
  ok('  바로 구글로 떨어지지 않는다',
    /\.catch\(\(\) => setProviders\(\{ google: true \}\)\)/.test(social), false);
  // 이름은 한 곳에서 (`npm run keys` 와 같은 선)
  ok('  열쇠 이름을 글자로 적지 않는다', /'steelbody_oauth_providers'/.test(social), false);
}

// ── **붙어 오는 공백에 가입이 막혔다** ── (2026-11-03)
//
// 사용자 자리에서 가입을 해보다 걸렸다. 이메일 칸에 ` kim@a.com ` 을 붙여넣으면
// 화면의 형식 자가 `[^\s@]` 라 **「올바른 이메일 형식이 아니에요」**, 아이디 칸에
// ` kim12 ` 면 **「영문, 숫자, 특수문자만 가능」**이다 — 눈에는 멀쩡한 값이고
// 사람은 보이지 않는 글자를 의심할 수 없다. 폰에서 붙여넣으면 흔히 섞여 온다.
//
// **서버는 이미 다듬어 찾는다**(`emailKey` · `usernameKey` · `loginKeyOf` 가
// `trim().toLowerCase()`) — 그래서 로그인은 공백이 붙어도 들어간다. 막히는 자리는
// **들어오는 문 하나**, 화면이 제 손으로 보는 형식 검사였다.
//
// 다듬는 자를 한 자리에 뒀다(`data/typedField.js`). **쓰는 데 셋을 다 본다** —
// 한쪽만 고치면 또 어긋난다(이 앱이 거듭 당한 모양이다)
const tf = bundle('src/data/typedField.js', '.tf.cjs');
ok('메일 칸 — 앞뒤 공백을 뗀다', tf.cleanEmailField('  kim@a.com  '), 'kim@a.com');
ok('  안쪽 줄바꿈·탭도 뗀다 (붙여넣기)', tf.cleanEmailField('kim@a.com' + String.fromCharCode(10) + ' '), 'kim@a.com');
ok('  소문자로 맞춘다 (서버가 찾는 그 모양)', tf.cleanEmailField(' KIM@A.com '), 'kim@a.com');
ok('아이디 칸 — 공백을 뗀다', tf.cleanIdField('  kim12  '), 'kim12');
ok('이름 칸 — **안쪽 공백은 남긴다** (「근호 아빠」)', tf.cleanNameField('  근호 아빠  '), '근호 아빠');
ok('빈 값은 빈 값이다', [tf.cleanEmailField(null), tf.cleanIdField(undefined), tf.cleanNameField('')], ['', '', '']);
// 그 자를 **쓰는 데 셋**
for (const [화면, 이름] of [['src/pages/RegisterPage.jsx', 'cleanEmailField'],
                           ['src/pages/LoginPage.jsx', 'cleanEmailField'],
                           ['src/pages/SettingsPage.jsx', 'cleanIdField']]) {
  ok(`${화면} 가 그 자를 쓴다`, read(화면).includes(이름), true);
}
// 가입 화면이 **제 손으로 소문자만** 낮추던 자리가 남아 있나
// ── ★ **메일을 서버로 보내는 자리가 다 같은 손을 거치는가** ── (2026-11-05)
//
// 위의 「쓰는 데 셋」은 **파일에 그 이름이 있는가**만 봤다. 그런데 가입은 메일을
// **두 걸음**에 걸쳐 보내고(`send-code` · `register`) **그 둘이 다른 손**을 쓰고 있었다:
//
//   send-code   `email.trim()`            → `Kevin@Test.com`
//   register    `cleanEmailField(email)`  → `kevin@test.com`
//
// 서버는 인증번호를 **생글자 메일**로 보관했으므로 가입이 「인증번호를 먼저
// 발송해주세요」로 막혔다 — **대문자가 하나라도 들어간 메일로는 가입이 안 됐다.**
// **폰 자판은 첫 글자를 대문자로 만든다.** 서버도 열쇠로 맞추게 고쳤지만
// (`db.putVerifyCode`), 두 겹으로 막는다 — **생글자로 보내는 자리**가 없는지 본다.
const 메일보내는자리 = [
  ['가입', 'src/pages/RegisterPage.jsx'],
  ['비밀번호 재설정', 'src/components/PasswordResetModal.jsx'],
  ['소셜 로그인 메일 확인', 'src/pages/OauthEmailPage.jsx'],
];
const 생글자메일 = [];
for (const [이름, 파일] of 메일보내는자리) {
  const src = read(파일);
  if (!src.includes('cleanEmailField')) 생글자메일.push(`${이름} — 다듬는 손을 안 쓴다`);
  for (const m of src.matchAll(/email:\s*([A-Za-z0-9_.]+)\.trim\(\)/g)) {
    생글자메일.push(`${이름} — email: ${m[1]}.trim() (한 손을 안 거쳤다)`);
  }
}
ok('메일을 보내는 자리가 다 같은 손을 쓴다', 생글자메일, []);

ok('가입 화면이 아이디를 제 손으로 안 다듬는다',
  read('src/pages/RegisterPage.jsx').includes("val.toLowerCase()"), false);

console.log('');
console.log('── 가름선이 소셜 단추와 함께 서나 ──');
// ── 왜 (2026-11-24 · 맵시) ──
//
// `SocialLoginButtons` 는 켜진 제공자가 0 이거나 **아직 서버에 묻는 중**이면
// `return null` 로 통째로 사라진다. 그런데 「OR」 · 「또는 메일로 만들기」 ·
// 「소셜로 가입하셨으면」 가름선은 쓰는 쪽에 **형제로** 놓여 있어서 홀로 남았다 —
// 아무것도 가르지 않는 줄이 뜬다(처음 열 때 한 번은 늘 그렇다).
//
// 가름선을 `before` · `after` 로 **부품에 들여보내** 생사를 같이 하게 했다.
// 이 자는 **적지 않고 잰다** — 부품 밖에 남은 가름선이 하나라도 있으면 운다
{
  const socialSrc = read('src/components/SocialLoginButtons.jsx');
  const sig = socialSrc.match(/export default function SocialLoginButtons\(\{[^}]*\}/);
  ok('부품이 가름선을 받는다',
    sig ? /\bbefore\b/.test(sig[0]) && /\bafter\b/.test(sig[0]) : null, true);
  // ★ 한 벌로 잡는다 — 못 찾으면 `slice(-1)` 이 **맨 끝 한 글자**가 되어 조용히 false 다
  const body = 창잡기(ok, '소셜 단추 묶음의 `return (`', socialSrc, /\n {2}return \(/, null);
  ok('  받아서 그린다', /\{before\}/.test(body) && /\{after\}/.test(body), true);
  // 묶음 **밖**에 그려야 여백이 형제로 두던 때와 같다 (세로통 안에 들어가면 `gap` 이 붙는다)
  const col = body.indexOf("flexDirection: 'column'");
  ok('  세로통 밖에 그린다',
    body.indexOf('{before}') < col && body.indexOf('{after}') > body.lastIndexOf('</div>'), true);

  // ── 부품 밖에 남은 가름선을 **센다** ── (적지 않고 잰다)
  //
  // 로그인 화면은 `social({ after: divider('OR') })` 꼴로 **한 줄에** 넘긴다.
  // 그 줄을 걷어낸 나머지에 `divider('…')` 가 남으면 **형제로 선 가름선**이다
  const loginSrc = codeOf(read('src/pages/LoginPage.jsx'));
  const 홀로선가름선 = loginSrc.split(String.fromCharCode(10))
    .filter((l) => /divider\('/.test(l) && !/social\(/.test(l))
    .map((l) => l.trim());
  ok('로그인 화면에 홀로 선 가름선이 없다', 홀로선가름선, []);
  // 넘기는 자리 둘 — 아래쪽(OR)과 위쪽(소셜로 가입하셨으면) 둘 다 쓴다
  ok('  아래쪽 가름선을 부품에 넘긴다', /social\(\{ after: divider\(/.test(loginSrc), true);
  ok('  위쪽 가름선도 부품에 넘긴다', /social\(\{ before: divider\(/.test(loginSrc), true);

  // 가입 화면은 가름선을 글자로 적어 뒀다 — 그 글자가 **부품 안**에 있어야 한다
  const regSrc = codeOf(read('src/pages/RegisterPage.jsx'));
  // ── 부품의 끝은 **중괄호 깊이 0 의 `/>`** 다 ──
  //
  // 자를 두 번 틀리게 적었다. 처음 만나는 `/>` 로 끊으면 `after={( <div … /> )}` 속의
  // 그 `/>` 에서 끊겨 **부품이 절반만** 잡히고, 「줄머리의 `/>`」로 끊으니 **고치기 전
  // 꼴**(한 줄짜리 `… />` + 형제 가름선)에서 뒤쪽 어느 줄의 `/>` 까지 통째로 삼켜
  // **되돌려도 통과**했다(거짓 PASS — 되돌려 먹여 알았다).
  // 속을 세는 것이 산다: `{` 를 세며 가다 **깊이 0 에서 만난 `/>`** 가 그 부품의 끝이다
  const elEnd = (src) => {
    const from = src.indexOf('<SocialLoginButtons');
    if (from < 0) return null;
    let depth = 0;
    for (let i = from; i < src.length; i += 1) {
      if (src[i] === '{') depth += 1;
      else if (src[i] === '}') depth -= 1;
      else if (depth === 0 && src.startsWith('/>', i)) return src.slice(from, i + 2);
    }
    return null;
  };
  const el = elEnd(regSrc);
  const 가름선글 = '또는 메일로 만들기';
  ok('가입 화면이 가름선을 부품에 넘긴다', el ? el.includes(가름선글) : null, true);
  ok('  부품 밖에 같은 줄이 또 없다',
    (el ? regSrc.replace(el, '') : regSrc).includes(가름선글), false);
}

console.log('\n' + (bad ? `${bad}건 실패` : '전부 통과'));
process.exit(bad ? 1 : 0);
