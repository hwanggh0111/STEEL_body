// ── **힙 뚜껑이 두 곳에서 갈리지 않는가 · 벽이 그 수를 알고 있는가** ──
//    (2026-11-30 · 벼림 · 주인 「마저 봐봐」)
//
//   npm run heapcap   (backend/ · `npm run check` 에도 들어 있다)
//
// ── 왜 생겼나 ──
//
// 배포판이 뜨는 힙 뚜껑이 **두 곳**에 적혀 있다 — Render 가 쓰는 `render.yaml` 의
// `startCommand` 와, 손으로 띄울 때 쓰는 `backend/package.json` 의 `start`.
// **둘이 갈리면 재서 정한 수가 거짓이 된다** — 내 컴퓨터에서는 뜨는 판이 배포판에서는
// 안 뜨고, 그 까닭이 어디에도 안 보인다.
//
// ── ★ **두 곳이 아니었다 — 셋이었다** ── (2026-12-01 · 정석)
//
// 이 자가 둘만 견뤄서, **셋째 자리가 11/30 에 안 울었다**: `scripts/boot.cjs` 가
// `--max-old-space-size=256` 을 글자로 박아 서버를 띄웠다. 그 자는 **깨어나는
// 시간**을 재는 자리다 — Render 무료는 15분 놀면 잠들고 다음 사람이 깨우니, 그
// 수가 **사람이 실제로 기다리는 그 값**이다. 뚜껑을 올린 다음 날부터 그 자는
// **라이브가 아닌 서버**를 재고 있었다. `scripts/bench.cjs` 도 찍는 글에
// 「서버는 256 으로 뜬다」를 글자로 들고 있었다.
//
// 고친 꼴은 **베끼기를 없앤 것**이다 — 둘 다 이제 `render.yaml` 에서 읽는다. 그래서
// 여기서는 「그 수가 맞는가」가 아니라 **「재는 자가 수를 박아 쓰지 않는가」**를
// 묻는다(아래 ⑤). 수를 견주면 자도 같이 낡는다. 자 `check-benchenv` 가 같은 것을
// 재는 자 쪽에서 묻는다 — **두 자가 같은 못을 양쪽에서 박는다.**
//
// 그리고 `utils/dbCeiling.js` 의 **`벽`**(그 줄 수에서 서버가 **뜨지 못한다**)은
// **그 뚜껑에 달린 수**다. 뚜껑을 올리면 벽이 밀리고, 되돌리면 벽이 거짓이 된다.
// 11/30 에 재서 256 → 320 으로 올렸고(벽 48만 → 55만), 그때 이 자를 세웠다.
//
// ── 왜 320 인가 (재서 나온 수) ──
//
//     줄 수      판        힙 256       힙 320                힙 384
//      30,000   5.5MB     RSS  73MB    RSS  73MB (**같다**)   —
//     500,000  92.6MB     **FATAL**    떴다 RSS 434MB (85%)  떴다 435MB
//     550,000 101.9MB     —            떴다 RSS 471MB (92%)  —
//     600,000 111.2MB     —            **FATAL**             —
//     650,000 120.5MB     —            **FATAL**             떴다 544MB → **그릇 초과**
//
// ★★ **위 표는 부하가 없는 수다** — 9초 띄워 RSS 를 봤다. 같은 날 정석이 **사람
// 여섯이 동시에 쓰는 꼴**로 25~75초 돌려 받으니 **40만 줄에서 320 도 그릇을 넘었다**
// (563 · 579 · 673MB = 110~131%). 내 「55만은 떴다(471MB)」도 **재현되지 않았다.**
// 즉 **그릇은 뚜껑이 아니라 벽이 지킨다** — 그래서 벽을 60만 → **40만**으로 내렸다
// (`bfa0ed0` · 정석). 수를 내놓을 때는 **부하 조건까지** 적어야 한다.
//
// **평소 비용이 0 이다** — 힙 뚜껑은 상한일 뿐이라 작은 판에서는 RSS 가 똑같다
// (3만 줄 · 60초 · 704건 · 끊김 0 · 최고 117MB — 정석이 부하로 확인했다).
// **384 로 더 올리지 않는다** — 65만 줄에서 그릇(512MB)을 넘어 Render 가 **조용히**
// 죽인다. 힙에서 FATAL 로 죽는 쪽이 낫다: 로그에 남아 까닭을 알 수 있다.
//
// 되돌려-FAIL: `--되돌려` 를 주면 **`package.json` 쪽만 256 으로 되돌린 판**으로
// 읽는다(파일은 안 건드린다) → ①② 가 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const YAML = path.join(ROOT, 'render.yaml');
const PKG = path.join(ROOT, 'backend', 'package.json');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
if (되돌려) console.log('── 되돌려: `package.json` 쪽만 **256** 으로 되돌린 판으로 읽는다 — 아래에 FAIL 이 있어야 한다 ──');

/** 그 글에서 힙 뚜껑(MB)을 꺼낸다 */
const 뚜껑 = (글) => {
  const m = /--max-old-space-size=(\d+)/.exec(글);
  return m ? Number(m[1]) : null;
};

const yaml = fs.readFileSync(YAML, 'utf8');
let pkg = fs.readFileSync(PKG, 'utf8');
if (되돌려) pkg = pkg.replace(/--max-old-space-size=\d+/, '--max-old-space-size=256');

// `render.yaml` 은 주석에도 그 수가 적혀 있다 — **`startCommand` 줄에서만** 읽는다
const 시작줄 = /^\s*startCommand:.*$/m.exec(yaml);
const 배포뚜껑 = 시작줄 ? 뚜껑(시작줄[0]) : null;
const 손뚜껑 = 뚜껑(/"start"\s*:\s*"[^"]*"/.exec(pkg)?.[0] || '');

console.log('── ① 두 곳이 같은가 ──');
ok('`render.yaml` 의 `startCommand` 에서 뚜껑을 읽었다', typeof 배포뚜껑, 'number');
ok('`backend/package.json` 의 `start` 에서도 읽었다', typeof 손뚜껑, 'number');
ok('★ 배포판과 손으로 띄우는 쪽의 뚜껑이 **같다**', 배포뚜껑, 손뚜껑);
console.log('       render.yaml ' + 배포뚜껑 + 'MB · package.json ' + 손뚜껑 + 'MB');

console.log('\n── ② 벽이 그 뚜껑을 알고 있는가 ──');
const 바닥 = require(path.join(ROOT, 'backend', 'src', 'utils', 'dbCeiling.js'));
ok('`dbCeiling` 이 전제한 뚜껑을 적어 뒀다', typeof 바닥.전제힙MB, 'number');
ok('★ 그 전제가 **실제 깃발과 같다**', 바닥.전제힙MB, 배포뚜껑);
if (바닥.전제힙MB !== 배포뚜껑) {
  console.log('       → 깃발을 바꿨으면 **벽을 다시 재야 한다.** 재지 않고 바꾸면');
  console.log('         `벽` 이 거짓이 되고, 관리자 화면이 틀린 수를 말한다');
}

console.log('\n── ③ 선 안에 머무는 수인가 ──');
//   ★ **이 줄의 까닭을 고쳤다** (2026-11-30 밤 · 벼림, 정석의 부하 재기를 받아서).
//
//   처음엔 「320 은 그릇 안에서 멈춘다」고 적었다. **그것이 틀렸다** — 내 수는 부하가
//   없는 수였고, 사람 여섯이 동시에 쓰는 꼴에서는 **40만 줄에서 320 도 그릇을 넘었다.**
//   즉 뚜껑이 그릇을 지켜주는 것이 아니다 — **그릇은 벽이 지킨다.**
//
//   그러면 뚜껑의 선은 무엇인가. **뚜껑을 올릴수록 「조용히 죽는 쪽」(그릇 초과 ·
//   OOM kill)이 먼저 오고, 힙 FATAL 은 로그에 남는다.** 그래서 위로는 384 를 넘기지
//   않고(65만 줄에서 544MB), 아래로는 256 을 두지 않는다(**50만 줄에 뜨지도 못한다** —
//   열리지 않으면 앱 안에서 지울 길도 없다). **벽 아래에서는 두 뚜껑이 똑같다.**
ok('★ 뚜껑이 384 보다 작다 (조용히 죽는 쪽을 먼저 부르지 않는다)', 배포뚜껑 < 384, true);
ok('★ 뚜껑이 256 보다 크다 (50만 줄에 뜨지도 못하는 자리를 피한다)', 배포뚜껑 > 256, true);
//   ★ **그릇은 뚜껑이 아니라 벽이 지킨다** — 그 벽이 서 있는지 함께 본다
ok('★ 벽이 그릇을 넘기기 전 수로 서 있다 (40만 — 재서 **매번** 넘긴 첫 수)',
  바닥.벽 <= 400000, true);

console.log('\n── ④ 까닭이 적혀 있는가 ──');
//   256 은 **까닭이 적혀 있지 않은 수**였다. 그래서 아무도 의심하지 않았다 —
//   같은 일이 다시 나지 않게, 수 옆에 재서 나온 표가 있는지 본다
ok('`render.yaml` 에 재서 나온 표가 적혀 있다', /평소 비용이 0/.test(yaml), true);
ok('`dbCeiling` 에도 그 표가 적혀 있다',
  /벽은 힙 뚜껑에 달려 있다/.test(fs.readFileSync(path.join(ROOT, 'backend', 'src', 'utils', 'dbCeiling.js'), 'utf8')), true);

// ── ⑤ ★ **깃발을 베낀 자리가 더 없는가** ── (2026-12-01 · 정석)
//
// 두 자리를 견주는 것으로는 **셋째**를 못 본다(11/30 에 실제로 못 봤다). 그래서
// `backend/scripts/` 전수에서 `--max-old-space-size=` 를 **코드로** 들고 있는 파일을
// 센다. 0 이어야 한다 — 띄우는 자는 `render.yaml` 에서 읽어야 한다.
//
// **주석은 걷는다** — 고친 까닭을 적은 줄에 걸리면 다음 사람이 까닭을 안 적는다
// (12/1 에 맵시가 `check-zoom` 에서 같은 것을 밟았다).
const 주석걷기 = (글) => 글
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/^[ \t]*\/\/.*$/gm, ' ');

const SCRIPTS = path.join(ROOT, 'backend', 'scripts');
// **이 자 자신은 뺀다** — `--되돌려` 가 쓰는 되돌림 글자를 들고 있다(위 ①②를
// 울려 보는 그 수다). 띄우는 자리가 아니라 **시험 거리**다.
const 나 = path.basename(__filename);
const 읽은자수 = fs.readdirSync(SCRIPTS).filter((f) => /\.(c?js|mjs)$/.test(f)).length;
const 박은것 = fs.readdirSync(SCRIPTS)
  .filter((f) => /\.(c?js|mjs)$/.test(f) && f !== 나)
  .filter((f) => /--max-old-space-size=\d/.test(주석걷기(fs.readFileSync(path.join(SCRIPTS, f), 'utf8'))))
  .sort();
// ★ **모집단** — 아래 둘은 **훑은 것이 있을 때만** 뜻이 있다 (2026-12-01 · 벼림).
// 12/1 에 정석이 이 전수를 세운 까닭이 **`boot.cjs` 가 깃발 256 을 박아 띄우던 것**이다.
// 훑기가 조용히 0개를 돌면 그 꼴이 다시 생겨도 「박아 쓴 자가 없다」로 통과한다
ok('모집단 — `scripts/` 를 몇 개 읽었나', 읽은자수 > 50, true);
ok('★ `scripts/` 에 깃발을 박아 쓴 자가 없다 (`render.yaml` 에서 읽어야 한다)', 박은것, []);
if (박은것.length) {
  console.log('       박아 쓴 자리: ' + 박은것.join(' · ')
    + '  ← `render.yaml` 의 `startCommand` 에서 읽게 고친다');
}

// 「서버는 N 으로 뜬다」처럼 **사람이 읽는 줄**에 수를 박은 자리도 센다 —
// 11/30 에 `bench.cjs` 가 그 꼴로 다음 날부터 틀린 말을 찍었다
const 찍는것 = fs.readdirSync(SCRIPTS)
  .filter((f) => /\.(c?js|mjs)$/.test(f))
  .filter((f) => /서버는 \d+\s*으?로 뜬다/.test(주석걷기(fs.readFileSync(path.join(SCRIPTS, f), 'utf8'))))
  .sort();
ok('★ 찍는 글에 뚜껑을 박아 쓴 자가 없다', 찍는것, []);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
