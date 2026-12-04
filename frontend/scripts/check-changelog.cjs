// **공지가 낡지 않았는가** — 고친 것이 공지함에 안 올라간 채 배포되는 것을 막는다 (2026-11-09).
//
//   npm run clog     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 11/09 에 고친 둘(`af63232` 루틴·측정 · `8488432` 목표·계정)이 **공지함에 없었다.**
// 배포는 올라갔고 화면은 멀쩡한데, 바뀐 것을 알리는 자리에만 빠져 있었다.
//
// 까닭은 **공지를 뽑는 때**다 —
//
//   `changelog.json` 은 `gen-changelog.mjs` 가 **git 이력에서** 뽑는다. 그런데 그것은
//   `predev` · `prebuild` 에만 걸려 있다. `npm run check` 는 공지를 안 뽑는다.
//   그래서 **커밋한 뒤 빌드를 안 돌리면** 그 커밋은 공지에 안 든다.
//
// ★ 그리고 **배포는 스스로 못 뽑는다.** Render 빌드는 git 이력을 못 보니
//   `gen-changelog` 가 「읽을 것이 없으면 있던 json 을 그대로 둔다」로 조용히 빠진다
//   (그 파일 머리글에 적혀 있다). 즉 **로컬에서 뽑아 커밋한 것만 공지가 된다.**
//   이 저장소가 늘 `fix` 뒤에 `docs(공지·일지)` 를 따로 올려온 까닭이 그것이다.
//
// `checkfeed` 는 이것을 못 잡는다 — 그 자는 **지금 changelog 를 기준으로** 목록과
// 본문을 다시 뽑아 짝을 맞추므로, changelog 자체가 낡은 것은 보이지 않는다.
//
// ── 무엇을 보는가 ──
//
// git 이력에서 **공지로 드는 종류**(`gen-changelog.mjs` 의 `SHOWN` — feat · fix · perf)를
// 골라, 그 해시가 `changelog.json` 에 있는지 본다.
//
// **HEAD 는 뺀다.** 커밋은 제 해시를 제 안에 담을 수 없다 — 공지를 뽑고 커밋하므로
// 가장 새 커밋의 해시는 언제나 그 안에 없다(그것이 정상이다). 잡아야 하는 것은
// **그 앞의 것들**이다: 고치고 커밋한 뒤 또 커밋했는데 공지를 안 뽑은 경우.
//
// git 이 없거나 얕은 클론이면 **건너뛴다** — 생성기와 같은 선이다(배포에서 돈다).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

console.log('── 고친 것이 공지함에 들어 있는가 ──');

// 공지로 드는 종류를 **생성기에서 읽는다** — 여기 또 적으면 한쪽만 고치는 날이 온다
let 드는종류 = [];
try {
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
  const blk = /const SHOWN = \{([\s\S]*?)\n\};/.exec(gen);
  드는종류 = blk ? [...blk[1].matchAll(/^\s*(\w+)\s*:/gm)].map((m) => m[1]) : [];
} catch { /* 아래에서 잡는다 */ }
ok('공지로 드는 종류를 생성기에서 읽었다', 드는종류.length > 0, true);
if (드는종류.length) console.log('       ' + 드는종류.join(' '));

// ── **빼는 갈래도 생성기에서 읽는다** ── (2026-11-13)
//
// 종류(`SHOWN`)만 읽고 **갈래(`SKIP_SCOPE`)는 안 읽고 있었다.** 생성기는
// `fix(개발)` · `fix(검사)` 처럼 **사용자가 열 수도 돌릴 수도 없는 자리**는 일부러
// 공지에 안 담는데, 자는 그것을 모르고 「빠졌다」고 울었다 — 11/13 에 맵시의
// `58eed53`(fix(개발), 개발 서버에서만 도는 고침)에서 그 꼴로 FAIL 이 떴다.
//
// 「더 무거운 줄에 덮였다」 예외를 걷은 것과 **다른 자리다.** 그건 생성기 쪽 규칙이
// **틀려서** 걷은 것이고, 이건 **맞는 규칙**이라 자가 따라가야 한다. 다만 **여기
// 또 적지 않는다** — 한쪽만 고치는 날이 오기 때문이다. 생성기에서 읽는다.
let 빼는갈래 = [];
try {
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
  const blk = /const SKIP_SCOPE = \[([^\]]*)\]/.exec(gen);
  빼는갈래 = blk ? [...blk[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
} catch { /* 위에서 이미 울었다 */ }
ok('공지에서 빼는 갈래도 생성기에서 읽었다', 빼는갈래.length > 0, true);
if (빼는갈래.length) console.log('       ' + 빼는갈래.join(' '));

// ── ★ **맞추는 법도 생성기에서 읽는다** ── (2026-12-03 · 벼림)
//
// 목록은 읽어 쓰면서 **맞추는 법은 여기 또 적고 있었다** — `빼는갈래.includes(r.scope)`,
// 글자 하나로 맞추는 꼴이다. 그래서 `fix(검사·값)` 이 양쪽에서 **같은 까닭으로** 샜다:
// 생성기도 안 걸러 공지함에 올렸고, 이 자도 안 걸러 「빠졌다」고 울었다.
//
// 생성기는 이제 꼬리표를 `·` `,` `/` 로 쪼개 **한 쪽이라도 들면 거른다.** 그 쪼개는
// 글자를 **생성기에서 읽어** 여기서도 같은 법으로 맞춘다 — 적어두면 한쪽만 고치는
// 날이 온다(이 파일이 `드는종류`·`빼는갈래`·`자꼴` 에서 이미 그렇게 하고 있다).
let 쪼갬 = null;
try {
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
  const m = /split\(\/\[([^\]]+)\]\/\)/.exec(gen);
  쪼갬 = m ? new RegExp('[' + m[1] + ']') : null;
} catch { /* 아래 ok 가 잡는다 */ }
ok('★ 꼬리표를 쪼개는 글자도 생성기에서 읽었다 (글자 하나로 맞추지 않는다)', !!쪼갬, true);
if (쪼갬) console.log('       ' + 쪼갬.source);
/** 꼬리표가 비킴에 드는가 — **생성기와 같은 법으로** 본다 */
const 빼는갈래인가 = (scope) => {
  const 쪽들 = 쪼갬 ? String(scope || '').split(쪼갬).map((x) => x.trim()).filter(Boolean)
    : [String(scope || '')];
  return 쪽들.some((x) => 빼는갈래.includes(x));
};

// ── **거르는 자리도 생성기에서 읽는다** ── (2026-11-17 · 벼림)
//
// 11/16 에 생성기가 **꼬리표에서 파일로** 옮겨갔다(`ed671bf`) — 사람이 열 수 없는
// 자리만 건드린 커밋은 꼬리표가 무엇이든 공지에 안 담는다. 그런데 **자는 꼬리표만
// 보고 있었다**: `d850610`(`fix(꼴)`, 바뀐 것이 `frontend/dev/sian/` 뿐)이
// 규칙대로 안 담긴 것을 자가 「빠졌다」고 울었다 — **거짓 FAIL** 이다. 11/13 에
// `SKIP_SCOPE` 를 읽게 한 것과 **같은 자리, 같은 까닭**이다.
//
// 여기 또 적지 않는다 — 생성기의 `사용자화면밖` 에서 **자리 목록을 읽는다.**
// `startsWith` 와 `===` 를 갈라 읽으므로 `README.md` 가 `README.md.bak` 을
// 끌고 들어오지 않는다. 읽지 못하면 **거르지 않는다** — 모를 때는 우는 쪽으로
// 틀린다(빠진 공지는 아무도 못 보고, 거짓 FAIL 은 보인다).
let 밖자리 = [];
try {
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
  const blk = /const\s+사용자화면밖\s*=\s*\(f\)\s*=>([\s\S]*?);\n/.exec(gen);
  밖자리 = blk ? [...blk[1].matchAll(/(startsWith|===)\s*\(?\s*'([^']+)'/g)]
    .map((m) => [m[1], m[2]]) : [];
} catch { /* 아래 ok 가 잡는다 */ }
ok('공지에서 거르는 **자리**도 생성기에서 읽었다', 밖자리.length > 0, true);
if (밖자리.length) console.log('       ' + 밖자리.map((r) => r[1]).join(' '));

// ── **자(`check-*`)를 거르는 꼴도 생성기에서 읽는다** ── (2026-11-30 · 벼림)
//
// 11/30 에 생성기가 `자인가` 를 하나 더 들였다 — `scripts/check-*` 만 거르고
// **`gen-*` 는 남기는** 선이다(자만 고친 커밋이 공지함에 오르던 것). 그것이
// `startsWith('…')` 가 아니라 **정규식**이라 위의 읽기가 못 봤고, 그러면 아래
// 「고친 커밋이 전부 공지에 있다」가 **그 커밋을 빠졌다고 울었다.** 여기 또
// 적지 않는다 — 생성기의 그 정규식을 **그대로 읽어** 쓴다.
let 자꼴 = null;
try {
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
  const m = /const\s+자인가\s*=\s*\(f\)\s*=>\s*(\/.*?\/)\.test\(f\)/.exec(gen);
  if (m) 자꼴 = new RegExp(m[1].slice(1, -1));
} catch { /* 아래 ok 가 잡는다 */ }
ok('자(`check-*`)를 거르는 꼴도 생성기에서 읽었다', !!자꼴, true);
if (자꼴) console.log('       ' + String(자꼴));

const 밖인가 = (f) => 밖자리.some(([op, v]) => (op === 'startsWith' ? f.startsWith(v) : f === v))
  || (자꼴 ? 자꼴.test(f) : false);

// ★ **자만 고친 커밋은 공지에 안 오르고, 생성기를 고친 커밋은 오른다.**
//   위 11/17 주석이 겪은 사고(생성기 고침 셋이 조용히 사라졌다)를 다시 내지 않으려면
//   이 둘이 **함께** 서 있어야 한다 — 하나만 세우면 다음 사람이 넓게 되돌린다
ok('★ 자만 고친 커밋은 공지에서 거른다', [
  밖인가('backend/scripts/check-triage.cjs'),
  밖인가('frontend/scripts/check-aria.cjs'),
], [true, true]);
// ── **재는 자·손도구도 거른다** ── (2026-12-01 · 벼림)
//
// 12/1 에 `자인가` 가 `check-*` 만 보던 탓에 정석의 `7771ec2`(`bench.cjs` ·
// `bench-http.cjs` · `boot.cjs` 를 고친 `fix(자)`)가 **공지함에 오를 자리였다.**
// 11/30 의 `a969031` 과 같은 류다 — 좁게 막으면 **옆으로 샌다.**
ok('★ 재는 자·손도구(`backend/scripts/`)도 거른다', [
  밖인가('backend/scripts/bench.cjs'),
  밖인가('backend/scripts/bench-http.cjs'),
  밖인가('backend/scripts/boot.cjs'),
  밖인가('backend/scripts/seed.cjs'),
  밖인가('backend/scripts/shrink-photos.cjs'),
], [true, true, true, true, true]);
// ★ 그러나 **`frontend/scripts/` 를 통째로 걸러서는 안 된다** — 그쪽에는 생성기가 있고
//   그 결과가 바로 공지함이다(11/17 사고). 아래 줄이 그 선을 지킨다
ok('  화면 쪽 손도구는 **자만** 거른다 (생성기를 삼키지 않는다)', [
  밖인가('frontend/scripts/gen-parts.mjs'),
  밖인가('frontend/scripts/route-chunks.mjs'),
], [false, false]);
ok('★ 생성기(`gen-*`)를 고친 커밋은 **거르지 않는다**', [
  밖인가('frontend/scripts/gen-changelog.mjs'),
  밖인가('frontend/scripts/gen-feed.mjs'),
], [false, false]);
// 파일 목록이 비면(병합 커밋) **거르지 않는다** — 생성기와 같은 선이다
const 화면밖커밋 = (hash) => {
  if (!밖자리.length) return false;
  let files = [];
  try {
    files = git(['show', '--name-only', '--pretty=format:', hash])
      .split('\n').map((f) => f.trim()).filter(Boolean);
  } catch { return false; }
  return files.length > 0 && files.every(밖인가);
};

let 이력 = null;
try {
  const 얕음 = git(['rev-parse', '--is-shallow-repository']).trim() === 'true';
  // `-n20` 에서 `-n40` 으로 (2026-11-13) — 위의 창을 스물로 넓혔으니 **훑는 것이
  // 스물보다 적으면** 그 창이 채워지지 않는다. 20 을 훑으면 `docs` · `chore` 가
  // 섞여 실제로 보는 것은 열 남짓이었다(11/12 의 `26b07cd` 가 그래서 안 보였다).
  if (얕음) { 이력 = 'shallow'; } else { 이력 = git(['log', '-n40', '--date=short', '--pretty=format:%h%x09%ad%x09%s']); }
} catch { 이력 = null; }

// ── ★ 아래 넷은 **git 이력과 상관없이** 돈다 ── (2026-11-16, 정석)
//
// 전에는 보안 본문 누출 자가 `else` 안, 즉 **git 이력을 볼 수 있을 때만** 돌았다.
// Render 는 **얕은 클론**이라 거기서는 「건너뜀」 한 줄만 찍고 **아예 안 섰다** —
// 정작 공지가 지어지는 자리에서 자가 없었다. 산출물만 있으면 볼 수 있는 것은
// 밖으로 꺼낸다. git 이 필요한 것(빠진 커밋 찾기)만 아래 `else` 에 남긴다.
const clog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'changelog.json'), 'utf8'));
// ── ★ **짧은 해시는 길이가 늘어난다 — 글자로 견주면 그날 터진다** ──
// (2026-12-04 · 벼림 · 그날이 와서 터졌다)
//
// git 의 `%h` 는 **저장소가 커지면 자릿수를 늘린다**(겹칠 수 있으니까). 이 집은
// 오늘 **7자 → 8자**로 넘어갔다 — `git rev-parse --short HEAD` 가 `69517d41` 이다.
// 공지 산출물에는 그 전에 담긴 줄이 **7자**로 들어 있고, 이 자는 `Set.has()` 로
// **글자를 견뒀다.** 그래서 **이미 공지에 있는 커밋 여섯**을 「빠졌다」로 울었다 —
// `bff48fb4`·`90e3bc0b`·`c95c97e3`·`298cb196`·`742d314d`·`507e9a5b`.
//
// ★ **아무도 아무것도 안 고쳤는데 자가 빨개졌다.** 창 넷의 전수가 다 같이 빨개지는
// 꼴이고, 그 FAIL 을 본 사람이 **진짜 빠진 공지를 찾으러** 헛돈다. 시한폭탄이었다.
//
// 고치는 법은 길이를 못 박지 않는 것이다 — **짧은 쪽이 긴 쪽의 머리인가**로 본다.
// (산출물과 git 중 어느 쪽이 길지 **모른다** — 섞여 있다. 그래서 양쪽으로 본다)
/** 둘이 같은 커밋인가 — 짧은 쪽이 긴 쪽의 **머리**면 같다 (7자 ↔ 8자) */
const 같은커밋 = (a, b) => {
  if (!a || !b) return false;
  const 짧 = a.length <= b.length ? a : b;
  const 긴 = a.length <= b.length ? b : a;
  // ★ 너무 짧은 머리로는 못 가린다 — git 의 최소가 4자다. 그 아래는 **모른다**로 둔다
  return 짧.length >= 7 && 긴.startsWith(짧);
};

const 담긴해시 = (clog.items || []).map((r) => r.hash).filter(Boolean);
const 담긴것 = new Set(담긴해시);
/** 글자로 한 번, 길이를 흘려서 한 번 */
const 담긴것에있나 = (h) => 담긴것.has(h) || 담긴해시.some((x) => 같은커밋(x, h));

ok('공지에 담긴 줄이 있다', (clog.items || []).length > 0, true);

// ── ★ **보안 갈래는 본문을 안 싣는다** ── (2026-11-13, 정석)
//
// 11/13 에 `KEEP` 40 → 80 · `SCAN` 120 → 300 으로 올리면서 **지난 커밋 마흔이
// 새로 공개됐고**, 그 안에 `ea80aef`(`fix(관리자·보안)`)의 본문이 있었다 —
// **권한 상승 경로를 그대로 적은 글**이다(어느 길을 어떻게 밀면 정지가 풀리는지).
// 10/2 에 「먼저 가입하면 관리자가 된다」가 나갔던 그 자리다.
//
// 그때 세운 선은 `---`(커밋 적는 사람이 손으로 긋는 선)였는데, **그어두지 않은
// 옛 커밋에는 소용이 없다.** 그래서 생성기가 갈래로 한 번 더 막는다. 여기서는
// **막혔는지**를 본다 — 손으로 긋는 선 하나에 기대지 않는다.
//
// 갈래 규칙은 **여기에 베껴 적지 않는다** — `gen-changelog.mjs` 의 `SECRET_SCOPE`
// 를 그 파일에서 읽어 쓴다. 베껴 적으면 갈래가 하나 늘 때 **자만 옛 규칙을 본다**
// (11/13 `a42b1b6` 「갈래를 하나 더하면 상한이 조용히 사라진다」와 같은 류다).
const genSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-changelog.mjs'), 'utf8');
const m비밀 = /const\s+SECRET_SCOPE\s*=\s*\/(.+?)\/([a-z]*)\s*;/.exec(genSrc);
ok('`gen-changelog.mjs` 에서 SECRET_SCOPE 를 읽는다', !!m비밀, true);
const 비밀갈래 = m비밀 ? new RegExp(m비밀[1], m비밀[2]) : /보안|security/i;
const 본문샌것 = (clog.items || [])
  .filter((it) => 비밀갈래.test(it.scope || '') && String(it.detail || '').trim())
  .map((it) => it.hash);
ok('보안 갈래 공지는 본문을 안 싣는다 (제목만)', 본문샌것, []);

// 본문 묶음(`feed-detail.json`)에도 보안 갈래가 들어가면 안 된다 —
// 위는 **목록**을 보고, 여기는 **사람이 실제로 받는 본문**을 본다 (11/16, 정석)
const detP = path.join(ROOT, 'public', 'feed-detail.json');
const det = fs.existsSync(detP) ? JSON.parse(fs.readFileSync(detP, 'utf8')) : {};
const 본문에있는보안 = (clog.items || [])
  .filter((it) => 비밀갈래.test(it.scope || '') && (it.hash in det))
  .map((it) => it.hash);
ok('보안 갈래는 본문 묶음에도 없다', 본문에있는보안, []);

if (이력 === null || 이력 === 'shallow') {
  console.log('건너뜀 git 이력을 못 본다 (' + (이력 === 'shallow' ? '얕은 클론' : 'git 없음')
    + ') — 생성기와 같은 선이다');
} else {
  const 줄 = 이력.split('\n').filter(Boolean).map((l) => {
    const [h, d, ...rest] = l.split('\t');
    const s = rest.join('\t');
    const t = (/^(\w+)\s*[(:]/.exec(s) || [])[1] || '';
    // 갈래도 뽑는다 — 생성기가 빼는 갈래는 자도 빼야 한다
    const sc = (/^\w+\(([^)]+)\):/.exec(s) || [])[1] || '';
    // 날짜를 받는다 — 「덮은 줄이 **같은 날**에 있나」를 보려면 날짜가 있어야 한다
    return { hash: h, date: d, subject: s, type: t, scope: sc };
  });
  // **HEAD 는 뺀다** — 커밋은 제 해시를 제 안에 담을 수 없다
  // **여덟에서 스물로 넓힌다** (2026-11-13) — 11/12 에 빠진 둘 중 `26b07cd` 는 여덟
  // 창 밖이라 이 자가 **볼 수조차 없었다**(`da893b3` 만 보였다). 하루에 커밋 스무
  // 개를 올리는 날이 있으니 여덟은 「어제」도 못 덮는다. `KEEP` 이 80 이라 스물은
  // 넉넉히 그 안이다 — 막이에 밀려난 것을 빠짐으로 읽을 일은 없다.
  const 봐야할것 = 줄.slice(1)
    .filter((r) => 드는종류.includes(r.type) && !빼는갈래인가(r.scope))
    // 바뀐 파일이 전부 사람 밖인 커밋은 생성기가 안 담는다 → 자도 안 본다 (위)
    .filter((r) => !화면밖커밋(r.hash))
    .slice(0, 20);



  // ── **예외를 걷었다 — 빠짐은 빠짐이다** ── (2026-11-13, 주인 결정)
  //
  // 여기에 「같은 날 같은 scope 에 더 무거운 줄이 실려 있으면 그 빠짐은 규칙대로다」가
  // 있었다. 생성기의 묶는 규칙과 짝을 맞추려고 11/11 에 넣은 예외다.
  //
  // **그 짝이 구멍이었다.** 자와 생성기가 **같은 규칙**을 알고 있으면, 그 규칙이 틀린
  // 날에는 자가 영영 안 운다. 11/12 의 `26b07cd`(자판이 오르면 찾기 결과가 하나도 안
  // 보였다) · `da893b3` 이 그렇게 소식에서 사라졌고, 이 자는 **통과로 적었다** —
  // 11/13 에 라이브와 산출물을 **해시로 전수 대조**해서야 보였다.
  //
  // 생성기가 더 이상 묶지 않으므로(`gen-changelog.mjs`) 예외도 필요 없다. 다시
  // **「전부 있어야 한다」** 다. 이 자가 울면 답은 하나다 — `npm run changelog` ·
  // `npm run feed` 를 돌리고 **산출물 다섯을 같이 커밋**하는 것(48차 교훈 ·
  // 다섯째 `build.json` 은 2026-11-27 부터다 — 판 번호는 `check-version` 이 본다).
  // ── **빈 커밋은 본문이 가리키는 해시로 담긴다** ── (2026-11-17 · 정석)
  //
  // `f11e22d` 처럼 **제목 한 줄을 세우려고 올린 빈 커밋**은 생성기가 **본문이
  // 가리키는 코드 커밋의 해시로** 적는다(`gen-changelog.mjs`). 그러면 공지에는
  // `31d84dc` 가 올라가므로, 꼬리표를 단 `f11e22d` 를 그대로 찾는 이 자는
  // **「빠졌다」고 운다 — 거짓 FAIL 이다.**
  //
  // 규칙을 여기 베껴 적지 않는다. **생성기가 한 것과 같은 되묻기**를 한다 —
  // 바꾼 파일이 없는 커밋이면 본문의 해시들을 보고, **그중 하나가 공지에 있으면**
  // 담긴 것으로 센다. 비교하는 것은 어디까지나 **생성기의 산출물**이다.
  //
  // 빈 커밋이 아니면 아무것도 안 바뀐다. 본문이 가리키는 것이 공지에 없으면
  // **그대로 운다**(모를 때는 우는 쪽).
  const 담겼나 = (r) => {
    if (담긴것에있나(r.hash)) return true;
    let 바뀐것 = '';
    try { 바뀐것 = git(['diff-tree', '--no-commit-id', '--name-only', '-r', r.hash]).trim(); }
    catch { return false; }
    if (바뀐것) return false;            // 빈 커밋이 아니다 — 빠진 것은 빠진 것이다
    let 본문 = '';
    try { 본문 = git(['log', '-1', '--pretty=format:%b', r.hash]); } catch { return false; }
    return (본문.match(/\b[0-9a-f]{7,40}\b/g) || []).some((h) => 담긴것에있나(h));
  };
  const 빠진것 = 봐야할것.filter((r) => !담겼나(r));
  ok('고친 커밋이 **전부** 공지에 있다 (HEAD 제외)', 빠진것.map((r) => r.hash), []);

  // ── ★ **「HEAD 제외」가 하루의 마지막 고침을 영영 놓친다** ── (2026-11-19 · 정석)
  //
  // 위에서 HEAD 를 빼는 것은 맞다 — 커밋은 제 해시를 제 안에 담을 수 없고, 생성기도
  // 제 커밋을 못 본다(`git log` 를 돌리는 때에 아직 그 커밋이 없다). 그래서 **거짓
  // FAIL 막이**로는 옳다.
  //
  // **그런데 그 자리가 구멍이다.** 평소엔 다음 손이 `npm run changelog` 를 돌릴 때
  // 따라잡히지만 **그날의 마지막 고침은 따라잡아 줄 다음 손이 없다.** 11/18 이
  // 그랬다 — `92036de` 가 규칙대로 산출물 넷을 같은 커밋에 담았는데도 **자기 줄만**
  // 공지함에 없었고, 자는 울지 않았다(벼림이 `e8c08f4` 로 메웠다).
  //
  // 그래서 **FAIL 로 세지 않고 「따라잡을 것」으로 따로 적는다.** FAIL 로 두면 고침을
  // 올리는 모든 손이 거짓 FAIL 을 하나씩 받고, 그것이 쌓이면 다음 판정이 오염된다
  // (「자가 지금을 베끼면 거짓이 된다」류).
  const 공지대상인가 = (r) => 드는종류.includes(r.type)
    && !빼는갈래인가(r.scope) && !화면밖커밋(r.hash);
  // **그 판본의 산출물**로 본다 — 지금 산출물로 보면 이미 따라잡힌 뒤라 늘 0건이다
  const 그판본에담겼나 = (hash) => {
    let 글 = '';
    try { 글 = git(['show', hash + ':frontend/src/data/changelog.json']); }
    catch {
      try { 글 = git(['show', hash + ':src/data/changelog.json']); } catch { return null; }
    }
    try {
      return new Set((JSON.parse(글).items || []).map((r) => r.hash)).has(hash);
    } catch { return null; }
  };
  const 따라잡을것있나 = (hash) => {
    const r = 줄.find((x) => x.hash === hash);
    if (!r || !공지대상인가(r)) return false;
    const 담김 = 그판본에담겼나(hash);
    return 담김 === null ? false : !담김;      // 못 읽으면 울지 않는다
  };

  const 머리 = 줄[0];
  if (머리 && 공지대상인가(머리) && !담겼나(머리)) {
    console.log('따라잡을 것 1건 — **HEAD(' + 머리.hash + ') 가 공지함에 자기 줄이 없다**');
    console.log('         ' + 머리.subject.slice(0, 70));
    console.log('       FAIL 이 아니다 — 생성기는 제 커밋을 볼 수 없다(위 머리글).');
    console.log('       다음 손이 `npm run changelog` · `npm run feed` 를 돌리면 따라잡힌다.');
    console.log('       **하루를 닫는 손이라면 지금 돌려서 넷을 커밋하세요** — 그러지 않으면');
    console.log('       그 줄은 라이브 소식에 영영 안 오른다 (11/18 의 `92036de`).');
  } else if (머리 && 공지대상인가(머리)) {
    console.log('       HEAD(' + 머리.hash + ')는 이미 공지함에 있다 — 따라잡을 것 0건');
  } else {
    console.log('       HEAD 는 공지로 안 드는 종류다 — 따라잡을 것 0건');
  }

  // ── 되돌려 FAIL — 그 구멍이 났던 두 날을 자에게 먹인다 ──
  if (process.argv.includes('--되돌려')) {
    console.log('\n── 되돌려 FAIL — 11/18 의 그 꼴을 자에게 먹인다 ──');
    const 꼴 = [
      ['`92036de` 를 HEAD 로 두면 울어야 한다 (그 판본에 자기 줄이 없었다)',
        () => 따라잡을것있나('92036de'), true],
      ['`e8c08f4`(메운 커밋)를 HEAD 로 두면 울지 않는다',
        () => 따라잡을것있나('e8c08f4'), false],
    ];
    let 샌것 = 0;
    for (const [이름, 부르기, 기대] of 꼴) {
      let 받은것;
      try { 받은것 = 부르기(); } catch (e) { 받은것 = 'THROW:' + e.message; }
      const 집었다 = JSON.stringify(받은것) === JSON.stringify(기대);
      if (!집었다) 샌것 += 1;
      console.log((집었다 ? 'OK   잡는다: ' : 'FAIL 샌다  : ') + 이름
        + ' → ' + JSON.stringify(받은것) + (집었다 ? '' : ' (기대: ' + JSON.stringify(기대) + ')'));
    }
    bad += 샌것;
    console.log(샌것 ? '  ↑ **그 꼴을 자가 못 집었다.** 이 자는 구멍을 못 메운다'
      : '  두 꼴을 다 집었다');
  }
  if (빠진것.length) {
    console.log('       빠진 것:');
    빠진것.forEach((r) => console.log('         ' + r.hash + '  ' + r.subject.slice(0, 64)));
    console.log('       → `npm run changelog` 를 돌리고 그 파일을 같이 커밋하세요.');
    console.log('         Render 는 git 이력을 못 보므로 **로컬에서 뽑아 커밋한 것만 공지가 됩니다.**');
  } else {
    console.log('       본 커밋 ' + 봐야할것.length + '개: '
      + 봐야할것.map((r) => r.hash).join(' ') + (봐야할것.length ? '' : '(없음)'));
  }

  // ── ★ **공지에 오른 커밋은 파일을 바꿨다** ── (2026-11-17 · 정석)
  //
  // 11/16 의 `f11e22d`(`fix(UI)`: 적는 칸 94곳이 44px 자에서 빠져 있었다)는
  // **빈 커밋**이다 — 바꾼 파일이 **하나도 없다.** 그 고침의 코드는 바로 앞
  // `31d84dc` 에 들어 있는데, 그 커밋은 **꼬리표가 없다**(제목 자리에 본문 설명이
  // 들어갔다). 즉 `-m` 둘이 어긋나 **코드와 꼬리표가 다른 커밋으로 갈라졌다.**
  //
  // 위의 자들은 이것을 **볼 수 없다**: 「꼬리표 있는 커밋이 공지에 담겼나」만 보고
  // **「공지에 담긴 커밋이 실제로 무엇을 바꿨나」는 아무도 안 봤다.** 그래서 공지의
  // 그 줄은 **코드가 없는 해시**를 가리킨다 — 사람이 소식에서 커밋을 짚어도 아무것도
  // 안 나오고, 다음에 되돌릴 때 **그 해시를 되돌리면 아무 일도 안 일어난다.**
  // (이번은 코드가 앞 커밋으로 올라가 라이브에는 붙었다. 다음에는 안 붙는다.)
  //
  // 이력 창(마흔) 안의 해시만 본다 — 그 밖은 `git show` 가 뒤로 밀려난 것까지
  // 긁어 느려지고, 옛 해시는 사라져 있을 수도 있다. **못 보면 안 운다**(모를 때는
  // 조용한 쪽) — 이 자가 잡아야 하는 것은 **방금 올린 빈 커밋**이다.
  const 창안 = new Set(줄.map((r) => r.hash));
  const 빈것 = [...담긴것].filter((h) => {
    if (!창안.has(h)) return false;
    try {
      return git(['show', '--name-only', '--pretty=format:', h]).trim().length === 0;
    } catch { return false; }
  });
  // ── ★ **공지에 오른 커밋은 사람이 열 수 있는 것을 바꿨는가** ── (2026-11-30 · 벼림)
  //
  //   위 줄은 「파일을 바꿨나」만 본다. 그런데 **자(`check-*`)만 바꾼 커밋**은 파일을
  //   바꿨으니 그 줄을 통과하면서 공지함에 오른다 — 11/30 에 내 `a969031`
  //   (「자가 진짜 오류 보고서를 가짜로 덮고 있었다」)이 그렇게 떴다. 앱을 쓰는
  //   사람에게 그 줄은 아무 뜻이 없다.
  //
  //   거름을 **생성기에서 읽어 견주는** 것(위 `밖인가`)으로는 이 뿌리를 못 겨눈다 —
  //   생성기에서 거름 한 줄을 떼면 자도 같이 떼어져 **둘이 함께 거짓이 된다.**
  //   그래서 여기서는 **지어진 공지함 산출물**을 본다: 올라온 해시마다 파일을 긁어,
  //   **전부 사람 화면 밖이면 운다.** 생성기를 되돌리면 이 줄이 FAIL 로 울린다.
  const 사람밖만 = [...담긴것].filter((h) => {
    if (!창안.has(h)) return false;
    let files = [];
    try {
      files = git(['show', '--name-only', '--pretty=format:', h])
        .split('\n').map((f) => f.trim()).filter(Boolean);
    } catch { return false; }
    return files.length > 0 && files.every(밖인가);   // 빈 커밋은 위 줄이 본다
  });
  ok('★ 공지에 오른 커밋은 **사람이 열 수 있는 것**을 바꿨다', 사람밖만, []);
  if (사람밖만.length) {
    console.log('       사람 화면 밖만 바꾼 커밋이 공지에 올라 있다:');
    사람밖만.forEach((h) => {
      const r = 줄.find((x) => x.hash === h);
      console.log('         ' + h + '  ' + (r ? r.subject.slice(0, 64) : ''));
    });
    console.log('       → 생성기(`gen-changelog.mjs`)의 `사용자화면밖` · `자인가` 를 보고,');
    console.log('         그 자리가 **배포에 끼는지**로 가른 뒤 공지를 다시 뽑으세요.');
  }

  ok('공지에 오른 커밋은 **파일을 바꿨다** (빈 커밋이 아니다)', 빈것, []);
  if (빈것.length) {
    console.log('       빈 커밋이 공지에 올라 있다:');
    빈것.forEach((h) => {
      const r = 줄.find((x) => x.hash === h);
      console.log('         ' + h + '  ' + (r ? r.subject.slice(0, 64) : ''));
    });
    console.log('       → 그 고침의 코드가 **어느 커밋에 있는지** 찾아(`git log -- <파일>`),');
    console.log('         꼬리표가 붙은 커밋과 코드가 **같은 커밋**이 되게 고친 뒤 공지를 다시 뽑으세요.');
  }
}

// ── ★ 되돌려 FAIL — **길이가 섞인 해시**를 먹여 본다 (2026-12-04 · 벼림) ──
{
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + 무엇);
  };
  console.log('');
  console.log('── 되돌려: 짧은 해시 길이가 섞여도 같은 커밋으로 보는가 ──');
  울어야한다('★ 7자 ↔ 8자를 같은 커밋으로 본다 (오늘 터진 그 꼴)',
    같은커밋('bff48fb', 'bff48fb4') && 같은커밋('bff48fb4', 'bff48fb'));
  울어야한다('  40자 온 해시와도 같다', 같은커밋('bff48fb', 'bff48fb4' + '0'.repeat(32)));
  울어야한다('  머리가 다르면 다른 커밋이다', !같은커밋('bff48fb', 'bff48fc4'));
  울어야한다('  ★ 여섯 자 이하로는 **가리지 않는다**(모를 때는 안 같다고 한다)',
    !같은커밋('bff48f', 'bff48fb4'));
  울어야한다('  빈 값은 같지 않다', !같은커밋('', 'bff48fb4') && !같은커밋(null, 'bff48fb'));
  // ★ **글자로만 견주는 옛 손을 그 자리에서 되돌려 본다** — 그 손은 오늘 운다
  const 옛손 = (h) => 담긴것.has(h);
  울어야한다('★ 옛 손(글자만 견주기)은 오늘 이 저장소에서 **놓친다** — 그게 이 고침의 까닭이다',
    담긴해시.some((x) => x.length === 7) ? !옛손(담긴해시.find((x) => x.length === 7) + '0') : true);
}
console.log('\n' + (bad ? bad + '건 실패' : '전부 통과'));
process.exit(bad ? 1 : 0);
