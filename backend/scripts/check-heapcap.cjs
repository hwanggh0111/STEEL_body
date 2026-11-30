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
// **평소 비용이 0 이다** — 힙 뚜껑은 상한일 뿐이라 작은 판에서는 RSS 가 똑같다.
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

console.log('\n── ③ 그릇 안에 머무는 수인가 ──');
//   무료 판 그릇은 512MB 다. 65만 줄 · 힙 384 에서 RSS 544MB 로 **넘었다** —
//   그러면 Render 가 조용히 죽인다. 그래서 **384 이상은 두지 않는다**
ok('★ 뚜껑이 384 보다 작다 (그릇 512MB 안에서 멈춘다)', 배포뚜껑 < 384, true);
//   그리고 **아래로도 선이 있다** — 256 에서는 50만 줄에 아예 뜨지 못했다
ok('★ 뚜껑이 256 보다 크다 (그릇을 절반만 쓰지 않는다)', 배포뚜껑 > 256, true);

console.log('\n── ④ 까닭이 적혀 있는가 ──');
//   256 은 **까닭이 적혀 있지 않은 수**였다. 그래서 아무도 의심하지 않았다 —
//   같은 일이 다시 나지 않게, 수 옆에 재서 나온 표가 있는지 본다
ok('`render.yaml` 에 재서 나온 표가 적혀 있다', /평소 비용이 0/.test(yaml), true);
ok('`dbCeiling` 에도 그 표가 적혀 있다',
  /벽은 힙 뚜껑에 달려 있다/.test(fs.readFileSync(path.join(ROOT, 'backend', 'src', 'utils', 'dbCeiling.js'), 'utf8')), true);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
