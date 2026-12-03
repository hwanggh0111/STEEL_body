// ── **비밀번호를 섞는 값이 선 안에 있고, 그 값을 헛되이 치르지 않는가** ──
//    (2026-11-30 · 벼림 · 주인 「계속 봐봐」)
//
//   npm run bcrypt   (backend/ · `npm run check` 에도 들어 있다)
//
// ── 왜 생겼나 ──
//
// `BCRYPT_ROUNDS = 12` 에 **까닭이 한 줄도 없었다.** 11/30 에 「까닭 없는 수가
// 중요한 판단을 받치는」 꼴을 둘 잡고(`bench` 의 조건 · 힙 뚜껑 256) 전수로 깔다가
// 나온 자리다. 재 보니 **12 는 선 안**이지만(권고 10 이상), 그 값이 싸지 않다 —
//
//     바퀴 10 →  79ms      바퀴 12 → 407ms      바퀴 13 → 610ms
//
// ★ `bcryptjs` 는 **순수 자바스크립트**라 `await` 로 불러도 **이벤트 루프를 민다**
// (바퀴 12 에서 386ms — CPU 값이다).
//
// ★★ **사람에게 보이는 꼴은 그 수가 아니다.** 정석이 띄운 서버로 받았다 —
// 한 요청이 0.4초 멈추지는 않고(가장 밀린 것 **+100~134ms**) 대신 **처리량이 2/3
// 무너진다**(19,420~23,235건 → 6,498~5,987건 / 12초). 즉 「한 사람이 0.4초 기다린다」가
// 아니라 **「사람들이 로그인하는 동안 앱 전체가 느려진다」**다.
//
// 바퀴를 내려 그 값을 깎는 것은 **비밀번호를 약하게 만드는 쪽**이라 하지 않는다.
// 고칠 자리는 손이다(네이티브 `bcrypt` → 스레드풀). 그것은 `node-gyp` 가 필요해
// **Render 빌드가 깨질 수 있어** 판 올림과 같은 짬으로 넘겼다.
//
// 그래서 이 자는 **지금 지켜져 있는 것을 지킨다** —
//   ① 바퀴 수가 **10~12** 안인가 (아래로도 · 위로도 선이 있다)
//   ② 그 수에 **까닭이 적혀 있는가** (까닭 없는 수가 다시 서지 않게)
//   ③ ★ **틀린 번호마다 해시 비용을 치르지 않는가** — 번호(인증코드)를 **bcrypt
//      앞에서** 본다. 뒤에 두면 틀린 번호 하나가 0.4초를 태운다
//   ④ ★ 소셜 가입의 무작위 비번 해시가 **계정을 만들 때만**인가 — 로그인마다
//      치르면 소셜로 들어오는 사람 전부가 그 0.4초를 낸다
//   ⑤ 바퀴 수가 **한 자리에서만** 온다 (`config/security.js`)
//
// 되돌려-FAIL: `--되돌려` 를 주면 **바퀴를 13 으로, 번호 보기를 bcrypt 뒤로** 옮긴
// 판으로 읽는다(파일은 안 건드린다) → ①③ 이 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SEC = path.join(ROOT, 'backend', 'src', 'config', 'security.js');
const AUTH = path.join(ROOT, 'backend', 'src', 'routes', 'auth.js');
const OAUTH = path.join(ROOT, 'backend', 'src', 'routes', 'oauth.js');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
if (되돌려) console.log('── 되돌려: 바퀴를 **13** 으로 · 번호 보기를 **bcrypt 뒤로** 옮긴 판으로 읽는다 — 아래에 FAIL 이 있어야 한다 ──');

let sec = fs.readFileSync(SEC, 'utf8');
if (되돌려) sec = sec.replace(/const BCRYPT_ROUNDS = \d+;/, 'const BCRYPT_ROUNDS = 13;');

// ── ① 바퀴 수가 선 안인가 ─────────────────────────────────────────────────
console.log('── ① 바퀴 수 ──');
const 바퀴 = Number(/const BCRYPT_ROUNDS = (\d+);/.exec(sec)?.[1]);
ok('바퀴 수를 읽었다', Number.isInteger(바퀴), true);
console.log('       바퀴 ' + 바퀴);
// 아래로도 선이 있다 — 10 보다 낮으면 비밀번호가 약해진다(권고 하한)
ok('★ 바퀴가 10 보다 작지 않다', 바퀴 >= 10, true);
// 위로도 선이 있다 — 13 은 610ms 다. 로그인 한 번이 사람을 그만큼 세운다
ok('★ 바퀴가 12 를 넘지 않는다 (13 은 610ms — 재서 나온 수)', 바퀴 <= 12, true);

// ── ② 까닭이 적혀 있는가 ──────────────────────────────────────────────────
console.log('\n── ② 까닭이 적혀 있는가 ──');
ok('재서 나온 수가 그 줄 위에 적혀 있다', /바퀴 10 →/.test(sec), true);
ok('★ 루프를 민다는 것이 적혀 있다', /이벤트 루프를 민[다당]/.test(sec), true);
ok('  고칠 자리가 손(네이티브)이라고 적혀 있다', /node-gyp/.test(sec), true);

// ── ③ 틀린 번호마다 해시 비용을 치르지 않는가 ─────────────────────────────
//
//   `routes/auth.js` 의 가입 길에서 **인증번호 보기**가 `bcrypt.hash` 보다 **앞**에
//   있어야 한다. 줄 번호로 견준다 — 뒤로 가면 틀린 번호 하나가 0.4초를 태운다
console.log('\n── ③ 틀린 번호가 해시 비용을 안 태우는가 ──');
// ★ **가입 길 안에서만 본다.** 처음에는 파일 전체에서 찾았더니 `checkCode` **손의
//   속**(113줄 — 다른 함수다)을 집어 「번호가 먼저」로 **거짓 통과**했다. 과녁은
//   `router.post('/register')` 안에서 **그 손을 부르는 자리**다
const auth = fs.readFileSync(AUTH, 'utf8').split(/\r?\n/);
const 가입시작 = auth.findIndex((l) => /router\.post\(\s*'\/register'/.test(l));
let 가입끝 = auth.length;
for (let i = 가입시작 + 1; i < auth.length; i += 1) {
  if (/^router\.(get|post|put|patch|delete)\(/.test(auth[i])) { 가입끝 = i; break; }
}
ok('가입 길의 범위를 잡았다', 가입시작 >= 0 && 가입끝 > 가입시작, true);
console.log('       `/register` ' + (가입시작 + 1) + '~' + 가입끝 + '줄');
let 번호줄 = -1; let 해시줄 = -1;
for (let i = 가입시작; i < 가입끝; i += 1) {
  const l = auth[i];
  if (/^\s*(\/\/|\*)/.test(l)) continue;                      // 주석은 안 센다
  if (번호줄 < 0 && /\bcheckCode\s*\(/.test(l)) 번호줄 = i;    // **그 손을 부르는** 자리
  if (해시줄 < 0 && /비번\.해시하기\(password/.test(l)) 해시줄 = i;
}
if (되돌려 && 번호줄 >= 0 && 해시줄 >= 0) { const t = 번호줄; 번호줄 = 해시줄 + 1; 해시줄 = t; }
ok('가입 길에서 번호 보는 자리를 찾았다', 번호줄 >= 0, true);
ok('가입 길에서 해시 만드는 자리를 찾았다', 해시줄 >= 0, true);
ok('★ 번호를 **해시보다 먼저** 본다', 번호줄 >= 0 && 해시줄 >= 0 && 번호줄 < 해시줄, true);
if (번호줄 >= 0 && 해시줄 >= 0) console.log('       번호 ' + (번호줄 + 1) + '줄 · 해시 ' + (해시줄 + 1) + '줄');

// ── ④ 소셜 무작위 비번 해시가 계정 만들 때만인가 ──────────────────────────
console.log('\n── ④ 소셜 무작위 비번 해시 ──');
const oauth = fs.readFileSync(OAUTH, 'utf8').split(/\r?\n/);
const 소셜해시 = oauth.findIndex((l) => /비번\.해시하기\(require\('crypto'\)/.test(l));
ok('소셜 무작위 비번 해시 자리를 찾았다', 소셜해시 >= 0, true);
// ── ★ **못 찾았는데 통과하던 자리** ── (2026-12-03 · 정석이 제 고침으로 밟았다)
//
// `소셜해시` 가 `-1` 이면 `slice(Math.max(0,-4), -1)` 이 **파일 거의 전체**를 잘라서
// `if (!user)` 가 어딘가에서 걸렸고 **「계정을 만들 때만 지난다」가 거짓 통과**했다.
// 내가 그 줄의 꼴을 바꾸자 바로 드러났다 — **자리를 못 찾으면 그 뒤 판정은 통과가
// 아니라 FAIL 이다.** 「0건은 통과가 아니다」와 같은 꼴이다.
const 위세줄 = 소셜해시 >= 0 ? oauth.slice(Math.max(0, 소셜해시 - 4), 소셜해시).join('\n') : '';
ok('★ **계정을 만들 때만** 지난다 (`if (!user)` 안이다)',
  소셜해시 >= 0 && /if\s*\(!user\)/.test(위세줄), true);

// ── ⑤ 한 자리에서만 오는가 ────────────────────────────────────────────────
console.log('\n── ⑤ 바퀴 수가 한 자리에서만 오는가 ──');
const 박힌곳 = [];
const 훑 = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') 훑(p); continue; }
    if (!/\.js$/.test(e.name)) continue;
    if (p === SEC) continue;                                  // 적는 자리 자신
    읽은파일 += 1;
    const 글 = fs.readFileSync(p, 'utf8');
    // `bcrypt.hash(무엇, 숫자)` 처럼 **수를 손으로 적은** 자리를 찾는다
    if (/bcrypt\.hash\([^)]*,\s*\d+\s*\)/.test(글)) 박힌곳.push(path.relative(ROOT, p).replace(/\\/g, '/'));
  }
};
let 읽은파일 = 0;
훑(path.join(ROOT, 'backend', 'src'));
// ★ **모집단** — 아래 「없다」는 읽은 것이 있을 때만 뜻이 있다 (2026-12-01 · 벼림).
// 훑기가 조용히 0개를 돌면 **바퀴 수를 손으로 적은 자리**를 하나도 안 보고 통과한다 —
// 그 자리가 생기면 비밀번호가 약해지는데 아무도 모른다
ok('모집단 — 서버 파일을 몇 개 읽었나', 읽은파일 > 20, true);
ok('★ 바퀴 수를 손으로 적은 자리가 없다', 박힌곳, []);

// ── ⑥ **scrypt 로 옮긴 뒤 지켜야 하는 것** ── (2026-12-03 · 정석 · 벼림이 재서 넘겼다)
//
// `bcryptjs` 는 순수 자바스크립트라 `await` 로 불러도 **이벤트 루프를 민다**(바퀴 12 에서
// 최대 83ms · 로그인이 도는 동안 `/api/health` 가 1.9ms → 190ms · 100배). `crypto.scrypt`
// 는 node 기본 손이라 **스레드풀에서 돌고** `node-gyp` 가 없다 — 위 ② 가 적어둔
// 「고칠 자리는 손이다 · 그런데 `node-gyp` 가 Render 빌드를 깬다」의 **셋째 길**이다.
//
// ★ **이 칸의 과녁은 「빠르다」가 아니라 「사람이 못 들어오는 꼴이 안 생겼나」다.**
console.log('\n── ⑥ scrypt 로 옮긴 뒤 지켜야 하는 것 ──');
const PW = path.join(ROOT, 'backend', 'src', 'utils', 'password.js');
ok('한 벌로 묶은 자리가 있다 (`utils/password.js`)', fs.existsSync(PW), true);
const pw = fs.existsSync(PW) ? fs.readFileSync(PW, 'utf8') : '';
ok("★ **옛 해시(`$2…`)를 견주는 길이 남아 있다**", /bcrypt\.compare/.test(pw) && /startsWith\('\$2'\)/.test(pw), true);
ok('  새 해시는 scrypt 로 짓는다', /crypto\.scrypt\(/.test(pw), true);
ok('  견주기를 **상수시간**으로 한다', /timingSafeEqual/.test(pw), true);
ok('  깃발(`N·r·p`)을 해시 글자 안에 적는다 — 나중에 올려도 옛 해시가 산다',
  /N=\$\{/.test(pw) && /뜯기/.test(pw), true);
const N = Number(/N:\s*(\d+)/.exec(pw) ? /N:\s*(\d+)/.exec(pw)[1] : NaN);
ok('  scrypt `N` 을 읽었다', Number.isInteger(N), true);
ok('★ `N` 이 16384 보다 작지 않다 (약해지는 쪽으로 못 내린다)', N >= 16384, true);

// ★ **꾸러미를 지우면 이미 가입한 사람이 영영 못 들어온다** — 옛 해시 견주기가 그 안에 있다
const 짐 = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend', 'package.json'), 'utf8'));
ok('★ **`bcryptjs` 꾸러미가 그대로 있다** (지우면 옛 사용자가 못 들어온다)',
  !!(짐.dependencies || {}).bcryptjs, true);

// ★ **맞은 자리에서만** 이사한다 — 틀린 쪽에서 다시 해시하면 비용이 두 배다
ok('★ 맞았을 때만 다시 해시한다 (`다시해시할까: 맞나`)', /다시해시할까:\s*맞나/.test(pw), true);
const 로그인글 = auth.join('\n');
ok('★ 로그인 길에 **점진 이사**가 있다',
  /다시해시할까/.test(로그인글) && /updateUserPassword/.test(로그인글), true);
ok('★ 이사가 실패해도 로그인을 막지 않는다 (`try`/`catch` 로 감쌌다)',
  /try \{[\s\S]{0,400}?해시하기\(password\)[\s\S]{0,400}?catch/.test(로그인글), true);

// ★ 여태 **세 곳**에 박혀 있던 `startsWith('$2')` 가 **새 꼴을 거절**했다 — 가입이 500 으로 막힌다
// ★ **주석은 안 센다** (2026-12-03 · 이 자가 바로 거짓 FAIL 을 냈다).
// 고친 자리에 「`startsWith('$2')` 가 여기 박혀 있었다」고 **까닭을 적었더니 이 자가
// 그 주석을 코드로 세서 FAIL 을 유지**했다. 글자를 바꿔 자를 피하는 것은 알리바이다 —
// 자가 **코드만** 보게 한다. `check-census`·`check-cssvar` 와 같은 손이다
const 길들 = ['auth.js', 'oauth.js'].map((f) => path.join(ROOT, 'backend', 'src', 'routes', f));
const 코드만 = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/)
  .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
const 박힌안전장치 = 길들.filter((f) => /startsWith\('\$2'\)/.test(코드만(f)))
  .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
ok("★ 길에 `startsWith('$2')` 가 남아 있지 않다 (새 꼴을 거절해 가입이 막힌다)", 박힌안전장치, []);

// ★ 해시를 만지는 자리가 **한 벌로** 모였나 — 길에서 `bcrypt.` 를 직접 부르면 안 된다
const 직접부름 = [];
let 읽은파일2 = 0;
const 훑2 = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') 훑2(q); continue; }
    if (!/\.js$/.test(e.name) || q === PW) continue;
    읽은파일2 += 1;
    const 글 = fs.readFileSync(q, 'utf8');
    for (const l of 글.split(/\r?\n/)) {
      if (/^\s*(\/\/|\*)/.test(l)) continue;                  // 주석은 안 센다
      if (/bcrypt\.(hash|compare)\(/.test(l)) {
        직접부름.push(path.relative(ROOT, q).replace(/\\/g, '/')); break;
      }
    }
  }
};
훑2(path.join(ROOT, 'backend', 'src'));
// ★ 모집단 — 아래 「0건」은 읽은 것이 있을 때만 뜻이 있다
ok('모집단 — 서버 파일을 몇 개 읽었나 (한 벌 훑기)', 읽은파일2 > 20, true);
ok('★ 해시를 만지는 자리가 **한 벌로** 모였다 (길에서 `bcrypt.` 직접 부름 0)', 직접부름, []);


// ── ⑦ **scrypt 가 메모리로 서버를 죽이지 않는가** ── (2026-12-03 · 근호가 재서 짚었다)
//
// `N*r*128` = 16MB 가 **한 번에** 쓰는 메모리고, `maxmem` 은 **한 번의 상한**일 뿐
// **동시 수를 안 막는다.** 그 수는 **libuv 스레드풀**이 정하고 기본이 **4** 라
// 최고가 4 × 16MB = **64MB** 로 고정된다(근호 실측 +65MB · 동시 50명에서도 평평).
//
// ★ 그래서 위험한 것은 `N` 이 아니라 **스레드풀을 키우는 것**이다 —
// `UV_THREADPOOL_SIZE=32` 면 16MB × 32 = **512MB** 로 Render 그릇을 그 자리에서
// 넘긴다. 지금은 **파일 어디에도 안 걸려 있다.** 걸리면 이 자가 운다.
//
// ── ★★ **이 자의 한계 — 파일에 걸린 것만 본다** ── (근호가 짚었다 · 12/3)
//
// `볼곳` 은 **파일 셋**(`render.yaml` · `backend/package.json` · `backend/.env`)이다.
// **Render 대시보드에 손으로 걸린 환경값은 이 자가 못 본다** — 그리고 그게
// **실제로 가장 걸릴 만한 자리**다(주인 손이고, 배포 환경값 열아홉 개가 이미
// 거기에 있다). 그래서 이 자의 「0건」은 **「파일에 안 걸렸다」**지
// **「안 걸렸다」가 아니다.**
//
// 모집단 줄에 그 한계를 **글자로** 적는다 — 안 적으면 다음 사람이 0건을
// 「안 걸렸다」로 읽는다. 「바깥 5xx 0건은 안의 기록 0건이 아니다」와 같은 꼴이고,
// **그물의 결함이 아니라 적어야 할 한계**다.
console.log('\n── ⑦ scrypt 가 메모리로 서버를 죽이지 않는가 ──');
const 볼곳 = [
  path.join(ROOT, 'render.yaml'),
  path.join(ROOT, 'backend', 'package.json'),
  path.join(ROOT, 'backend', '.env'),
].filter((f) => fs.existsSync(f));
// ★ **모집단** — 아래 「안 걸렸다」는 읽은 것이 있을 때만 뜻이 있다
ok('모집단 — 걸릴 수 있는 자리를 읽었다', 볼곳.length >= 2, true);
// ★ **꼴이 셋이라 셋 다 읽는다** (2026-12-03 · 되돌려가 잡았다).
// 첫 판은 `/UV_THREADPOOL_SIZE\s*[:=]\s*"?(\d+)"?/` 한 줄이었고 **`render.yaml` 을
// 못 읽었다** — 거기서는 이름과 값이 **두 줄로 갈려** 있다(`- key: X` 다음 줄에
// `value: "32"`). 되돌려로 32 를 걸어 봤더니 **안 울었다**: 그 칸은 장식이었다.
// 그래서 꼴 셋을 다 본다 — yaml 두 줄 · `.env` 의 `X=32` · 명령줄 앞의 `X=32 node`.
const 걸린자리 = [];
for (const f of 볼곳) {
  const 글 = fs.readFileSync(f, 'utf8');
  const 이름 = path.relative(ROOT, f).replace(/\\/g, '/');
  // ⑴ yaml — `key: UV_THREADPOOL_SIZE` 뒤 세 줄 안의 `value:`
  const 줄들 = 글.split(/\r?\n/);
  줄들.forEach((l, i) => {
    if (!/UV_THREADPOOL_SIZE/.test(l)) return;
    // 같은 줄에 값이 붙은 꼴(`X: 32` · `X=32` · `"X": "32"`)
    const 같은줄 = /UV_THREADPOOL_SIZE"?\s*[:=]\s*"?(\d+)"?/.exec(l);
    if (같은줄) { 걸린자리.push(이름 + '=' + 같은줄[1]); return; }
    // 다음 세 줄 안의 `value:` (yaml 꼴)
    for (let j = i + 1; j <= i + 3 && j < 줄들.length; j += 1) {
      const v = /value:\s*"?(\d+)"?/.exec(줄들[j]);
      if (v) { 걸린자리.push(이름 + '=' + v[1]); return; }
      if (/-\s*key:/.test(줄들[j])) break;      // 다음 칸으로 넘어갔다
    }
    // 이름은 있는데 수를 못 읽었다 — **통과시키지 않는다**
    걸린자리.push(이름 + '=?');
  });
}
// ★ 수를 **못 읽은 것**(`=?`)도 통과시키지 않는다 — 「모르겠다」는 통과가 아니다
ok('★ `UV_THREADPOOL_SIZE` 가 **파일에** 안 걸렸거나 8 이하다 (대시보드는 못 본다 · 16MB × 그 수가 그릇을 넘는다)',
  걸린자리.filter((x) => {
    const v = x.split('=')[1];
    return v === '?' || Number(v) > 8;
  }), []);
// ★ **모집단 — 무엇을 봤고 무엇을 못 봤나**를 같은 줄에 적는다
console.log(`       ★ 모집단 — 파일 ${볼곳.length}개를 읽었다 [`
  + 볼곳.map((f) => path.relative(ROOT, f).replace(/\\/g, '/')).join(' ') + ']');
console.log('       ★ **Render 대시보드에 손으로 걸린 값은 못 본다** — 이 0건은'
  + ' 「파일에 안 걸렸다」지 「안 걸렸다」가 아니다 (주인 손)');
console.log(걸린자리.length
  ? '       걸린 자리: ' + 걸린자리.join(' · ')
  : '       파일 어디에도 안 걸려 있다 — libuv 기본 4 → 최고 4 × 16MB = 64MB');
// ★ **낱말이 아니라 그 셈을 찾는다** (2026-12-03 · 되돌려가 잡았다).
// 첫 판은 `/스레드풀/` 한 낱말을 봤는데 그 말이 **여러 곳에** 있어서, 까닭 문장을
// 걷어도 **안 울었다** — 그 칸은 장식이었다. 과녁은 「동시 수를 막는 것이 무엇인가」를
// 적은 **그 셈**이다(`4 × 16MB = 64MB`). 글이 걷히면 운다
ok('  까닭이 모듈에 적혀 있다 — **그 셈까지** (`maxmem` 이 동시 수를 안 막는다)',
  /UV_THREADPOOL_SIZE/.test(pw) && /4 × 16MB/.test(pw), true);
// ── ★ **「한계가 적혀 있나」를 자가 제 글에서 보려 했고, 그건 순환이었다** ──
//    (2026-12-04 · 되돌려가 잡았다)
//
// 처음에는 이렇게 적었다 —
//
//     const 내글 = fs.readFileSync(__filename, 'utf8');
//     ok('한계가 적혀 있다', /대시보드/.test(내글) && …, true);
//
// 되돌려로 그 낱말을 걷었더니 **안 울었다.** 까닭이 분명하다 — **식(`/대시보드/`)이
// 제 글 안에 있어서**, 낱말을 바꾸면 **식까지 같이 바뀌어 스스로 맞는다.**
// 자가 제 글을 과녁으로 삼으면 과녁이 글과 함께 움직인다.
//
// 그래서 **걷었다.** 한계는 **매번 찍히는 줄**로 세운다(아래 `console.log` 둘) —
// 그것이 실제 보증이고, 「제 주석이 있는지 제가 본다」는 **알리바이**다
// ([[ruler-copies-now]] 의 「빼주는 목록은 알리바이가 된다」 와 같은 꼴).
// 모듈 쪽 까닭은 **다른 파일**을 보니 순환이 아니다 — 그쪽은 남겼다.

// ── ⑧ **`$` 로 칸을 나누는 가정이 실제로 서는가** ── (근호가 짚었다)
//
// 소금·열쇠를 base64 로 적는다 — 그 알파벳(`A-Z a-z 0-9 + / =`)에 `$` 가 없어서
// 칸이 안 섞인다. 여태 그 가정은 `뜯기` 의 `칸.length !== 5` 가 **함축으로만**
// 받쳤다. **지어 보고 센다** — 글자로 적힌 가정은 자가 받쳐야 가정이 아니다.
console.log('\n── ⑧ `$` 로 칸을 나누는 가정 ──');
const 비번모듈 = require(PW);
(async () => {
  ok('까닭이 모듈에 적혀 있다 (base64 알파벳에 `$` 가 없다)',
    /base64/.test(pw) && /알파벳/.test(pw), true);
  const 깨진것 = [];
  let 센해시 = 0;
  for (let i = 0; i < 20; i += 1) {
    const h = await 비번모듈.해시하기('비밀' + i);
    센해시 += 1;
    const 칸 = h.split('$');
    if (칸.length !== 5) { 깨진것.push('칸이 ' + 칸.length + '개다'); continue; }
    if (/\$/.test(칸[3]) || /\$/.test(칸[4])) 깨진것.push('소금·열쇠에 $ 가 있다');
    if (!/^[A-Za-z0-9+/=]+$/.test(칸[3]) || !/^[A-Za-z0-9+/=]+$/.test(칸[4])) {
      깨진것.push('base64 가 아닌 글자가 있다');
    }
  }
  // ★ 모집단 — 0개를 지어놓고 「0건」이라 적지 않는다
  ok('모집단 — 해시를 몇 개 지어 봤나', 센해시, 20);
  ok('★ 지은 해시 스물의 소금·열쇠 칸에 `$` 가 없다 (칸이 섞이지 않는다)', 깨진것, []);
  const h0 = await 비번모듈.해시하기('비밀0');
  ok('  지은 것이 제 비밀번호로 열린다 (그물이 살아 있다)',
    (await 비번모듈.견주기('비밀0', h0)).맞나, true);
  ok('  틀린 비밀번호로는 안 열린다', (await 비번모듈.견주기('딴것', h0)).맞나, false);

  console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
  process.exit(bad === 0 ? 0 : 1);
})();
