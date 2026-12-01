// ── **재는 자가 라이브를 베끼는가** ── (2026-11-30 · 벼림 · 주인 「최적화해」)
//
//   npm run benchenv   (backend/ · `npm run check` 에도 들어 있다)
//
// `npm run bench` 는 **짐작으로 고치지 않으려고** 만든 자리다. 그런데 11/30 에
// 재보니 **짐작보다 나쁜 수**를 주고 있었다 — `db.js` 의 `INDENT()` 가
// `NODE_ENV === 'production'` 이면 들여쓰기를 안 넣는데(라이브), `bench.cjs` 는
// 그 값을 안 세워서 **2칸을 넣은 판**을 재고 있었다. 사람 20명 5년치에서:
//
//     파일 크기   123.16 MB → **81.84 MB**      (1.5배)
//     멈추는 시간  480.9 ms → **431.5 ms**
//     힙 쓰는 중   320.4 MB → **237.7 MB**
//
// **그 수로 선 판단이 둘 있었다** — 저장 간격(`saveDelay`, 11/25 「20명에서 575ms」) ·
// 「운동 줄 30만 줄 한계」. 재는 자가 라이브를 안 베끼면 **그 자를 믿고 선 수가
// 전부 조금씩 틀린다.** 자는 「지금」이 아니라 **라이브**를 베껴야 한다.
//
// `bench` 자체는 `npm run check` 에 넣지 않는다(오래 걸리고 기계마다 다르다).
// 그래서 **조건만** 본다 — 그것은 글자로 볼 수 있고 빠르다.
//
// 되돌려-FAIL: `bench.cjs` 의 `process.env.NODE_ENV = ... || 'production'` 줄을
// 지우면 ⑴⑶ 이 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const BENCH = path.join(__dirname, 'bench.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const bench = fs.readFileSync(BENCH, 'utf8');

// ── ⑴ 라이브 조건을 **기본으로** 두는가 ────────────────────────────────────
console.log('── 재는 자가 라이브를 베끼는가 ──');
ok('★ `bench` 가 `NODE_ENV` 를 라이브 쪽으로 세운다',
  /process\.env\.NODE_ENV\s*=\s*process\.env\.NODE_ENV\s*\|\|\s*'production'/.test(bench), true);

// **밖에서 준 값은 그대로 쓴다** — 개발 조건으로도 볼 수 있어야 한다(`|| ` 가 그것이다).
// 덮어쓰는 꼴(`= 'production'`)로 바뀌면 그 길이 막힌다
ok('  밖에서 준 값을 덮어쓰지 않는다',
  !/process\.env\.NODE_ENV\s*=\s*'production'\s*;/.test(bench), true);

// ── ⑵ 라이브와 갈리는 환경값이 **더 있는가** ──────────────────────────────
//
//   `INDENT` 하나만 적어두면 다음에 갈리는 값이 하나 늘 때 또 모른다. `src/` 에서
//   `NODE_ENV` 로 갈리는 자리를 **긁어서** 센다. 늘어난 것이 있으면 사람이 보고
//   판단할 수 있게 **이름을 찍는다** — 여기서 울리지는 않는다(갈리는 것 자체는
//   잘못이 아니다. 재는 자가 그 조건을 모르는 것이 잘못이다)
const 긁기 = (디렉) => {
  const 답 = [];
  const 훑 = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') 훑(p); continue; }
      if (!/\.(js|cjs|mjs)$/.test(e.name)) continue;
      const 글 = fs.readFileSync(p, 'utf8');
      if (/NODE_ENV\s*===?\s*'production'/.test(글)) {
        답.push(path.relative(ROOT, p).replace(/\\/g, '/'));
      }
    }
  };
  훑(디렉);
  return 답.sort();
};
const 갈리는자리 = 긁기(path.join(ROOT, 'backend', 'src'));
ok('`src/` 에서 라이브와 갈리는 자리를 찾았다', 갈리는자리.length > 0, true);
console.log('       ' + 갈리는자리.join('\n       '));

// ── ⑶ **찍어서 말하는가** (조건을 안 적으면 다음 사람이 또 모른다) ────────
//
//   진짜로 돌려 **머리줄 한 줄만** 받는다. `--조건만` 같은 깃발을 새로 들이지 않고,
//   사람 1명으로 돌려 첫 줄들을 읽는다 — 1명은 1초 안이다(5년치 2.9만 줄)
console.log('\n── 조건을 찍어 말하는가 ──');
let 머리 = '';
try {
  머리 = execFileSync(process.execPath, [BENCH], {
    cwd: path.join(ROOT, 'backend'), encoding: 'utf8',
    env: Object.assign({}, process.env, { NODE_ENV: '' }),   // 밖에서 안 준 꼴
  }).split('\n').slice(0, 3).join('\n');
} catch (err) {
  머리 = '(bench 가 터졌다: ' + (err && err.message ? err.message.slice(0, 80) : '?') + ')';
}
ok('★ 잰 조건을 머리에 적는다', /조건: NODE_ENV=/.test(머리), true);
ok('★ 밖에서 안 줘도 **라이브 조건**으로 잰다', /NODE_ENV=production/.test(머리), true);
ok('  라이브와 같다고 말한다', /라이브와 같다/.test(머리), true);
// **딱지에 수를 적지 않는다** (2026-12-01 · 정석) — 여기 「서버는 256 으로 뜬다」고
// 적혀 있었고 라이브는 11/30 에 **320** 이 됐다. 딱지도 베낌이다
ok('  힙 뚜껑도 적는다', /힙 뚜껑 \d+MB/.test(머리), true);
console.log('       ' + 머리.split('\n').filter((l) => /조건:/.test(l)).join(''));

// ── ⑷ ★ **재는 자가 `bench` 한 장이 아니다** ── (2026-12-01 · 정석)
//
// 11/30 에 이 자를 세울 때 `bench.cjs` **한 장만** 봤다. 그래서 12/1 에 같은 류가
// **둘 더** 살아 있었다 —
//
//   · `bench-http.cjs` : `NODE_ENV = 'test'` (라이브는 `production`). 그 한 글자에
//     `preCompressed`(`index.js:571`) 와 라우트 폴백의 압축 길이 통째로 꺼진다.
//     게다가 누르는 세기를 **`level: 5`** 로 박아 뒀는데 라이브는 **`1`** 이고,
//     바로 윗 주석은 「같은 세기(**3**)」였다 — **셋이 다 달랐다**
//   · `boot.cjs` : 힙 깃발을 **`256`** 으로 박아 뒀다. 라이브는 11/30 에 **320**
//     (`8438b76`). Render 무료는 15분 놀면 잠드니 이 자가 재는 「깨어나는 시간」이
//     **사람이 실제로 기다리는 그 값**이다
//
// 고친 꼴은 **베끼지 않고 읽는 것**이다(`render.yaml` · `src/index.js`). 그래서 이
// 자는 「맞는 수인가」를 묻지 않고 **「박아 쓰지 않는가」**를 묻는다 — 수를 견주면
// 자도 같이 낡는다. 재는 자가 늘면 아래 표에 한 줄 더한다.
console.log('\n── 재는 자 전수 — 라이브를 베끼지 않고 읽는가 ──');

// ── ★ **주석을 먼저 걷는다** ── (2026-12-01 · 정석. 맵시가 같은 날 `check-zoom`
//    에서 밟은 그 꼴이다)
//
// 「박아 쓰지 않는가」를 글자로 묻는 자는 **고친 까닭을 적은 주석에 걸린다.** 여기서
// 실제로 그랬다 — `boot.cjs` 에 「여태 `--max-old-space-size=256` 을 박아 뒀다」고
// 적은 그 줄이 FAIL 을 냈다. 까닭을 적은 벌을 받는 자는 **다음 사람이 까닭을 안
// 적게 만든다.** 그래서 코드만 본다.
const 주석걷기 = (글) => 글
  .replace(/\/\*[\s\S]*?\*\//g, ' ')     // 덩이 주석
  .replace(/^[ \t]*\/\/.*$/gm, ' ');      // 줄 주석 (줄 끝 주석은 코드가 앞에 있어 안 걷는다)

const 읽기 = (이름) => 주석걷기(fs.readFileSync(path.join(__dirname, 이름), 'utf8'));
const HTTP = 읽기('bench-http.cjs');
const BOOT = 읽기('boot.cjs');
const BENCH2 = 읽기('bench.cjs');

// `bench-http` — 환경과 누르는 세기 둘 다
ok('★ `bench-http` 가 `NODE_ENV` 를 라이브 쪽으로 세운다',
  /process\.env\.NODE_ENV\s*=\s*process\.env\.NODE_ENV\s*\|\|\s*'production'/.test(HTTP), true);
ok('  `bench-http` 가 누르는 세기를 **박아 쓰지 않는다**',
  !/compression\(\{[^}]*level:\s*\d/.test(HTTP), true);
ok('★ `bench-http` 가 누르는 세기를 `src/index.js` 에서 읽는다',
  /index\.js'\)/.test(HTTP) && /compression\\\(\\\{/.test(HTTP), true);

// `boot` — 힙 깃발과 환경
ok('★ `boot` 가 힙 깃발을 **박아 쓰지 않는다**',
  !/--max-old-space-size=\d/.test(BOOT), true);
ok('★ `boot` 가 깃발을 `render.yaml` 에서 읽는다',
  /render\.yaml'\)/.test(BOOT) && /startCommand/.test(BOOT), true);
ok('  `boot` 가 띄우는 서버에 `NODE_ENV` 를 넘긴다',
  /NODE_ENV:\s*배포환경/.test(BOOT) && /process\.env\.NODE_ENV\s*\|\|\s*'production'/.test(BOOT), true);

// ── ⑸ **재는 자 목록이 늘었는데 이 자가 모르는 것** ────────────────────────
//
// 위 셋은 이름을 적어 봤다. 넷째가 생기면 또 모른다 — 그래서 `scripts/` 에서
// **「재는 자」 꼴**을 긁어 이 자가 아는 목록과 견준다. 늘어나면 **FAIL 로 울린다**
// (갈리는 자리를 찍기만 하는 ⑵ 와 다르다 — 여기는 자의 눈이 짧아진 것이다).
// ── ★ **내 전수도 눈먼 0 이었다** ── (2026-12-01 · 정석. 벼림이 `check-heapcap` 에서
//    같은 것을 잡아 넘겼다)
//
// 아래 「재는 자가 늘지 않았다」와 위 ⑷ 의 「박아 쓰지 않는가」 여섯은 **`scripts/` 를
// 훑어** 나온 수다. 그런데 **몇 개를 읽고 하는 말인지** 안 말했다 — 훑기가 조용히
// 0개를 돌면 `재는자` 가 빈 묶음이 되고, 그러면 아래 단언이 **빈 것 ↔ 아는 것**을
// 견주다 FAIL 로 울기는 하지만, ⑷ 의 「박아 쓴 자가 없다」 쪽은 **조용히 통과**한다.
// 그게 `boot.cjs` 가 깃발 256 을 다시 박아도 안 우는 꼴이다.
//
// 내가 오늘 남에게 두 번 지적한 그 결함을 **같은 날 내가 세운 자에 내가 냈다.**
// 그래서 **읽은 수를 먼저 단언한다.** 선은 낮게 — 자가 줄어서 우는 것이 아니라
// **훑기가 죽어서** 울게 한다.
const 읽은수 = fs.readdirSync(__dirname).filter((f) => /\.(c?js|mjs)$/.test(f)).length;
ok('★ 모집단 — `backend/scripts/` 를 몇 개 읽었나', 읽은수 > 50, true);
console.log(`       자 ${읽은수}개를 읽고 하는 말이다`);

const 아는것 = ['bench.cjs', 'bench-http.cjs', 'boot.cjs'].sort();
const 재는자 = fs.readdirSync(__dirname)
  .filter((f) => /^(bench|boot)[-.]/.test(f) || /^(bench|boot)\.cjs$/.test(f))
  .sort();
ok('★ 재는 자가 늘지 않았다 (늘면 위에 한 줄 더한다)', 재는자, 아는것);

// ── ⑹ **찍는 글에도 수를 박지 않는다** ── (2026-12-01 · 정석)
//
// `bench.cjs` 는 11/30 에 `NODE_ENV` 를 라이브 쪽으로 고쳤는데, 찍는 머리줄에
// 「서버는 **256** 으로 뜬다」가 **글자로** 남아 있었다 — 그리고 같은 날 라이브가
// **320** 이 됐다. 즉 **고친 다음 날부터 틀린 말을 찍었다.** 사람이 읽는 줄도 베낌이다.
ok('★ `bench` 가 라이브 뚜껑을 **박아 쓰지 않는다**',
  !/서버는 \d+\s*으?로 뜬다/.test(BENCH2), true);
ok('★ `bench` 가 라이브 뚜껑을 `render.yaml` 에서 읽는다',
  /render\.yaml'\)/.test(BENCH2) && /startCommand/.test(BENCH2), true);
ok('  `bench` 가 제 뚜껑이 라이브와 다를 때 그것을 말한다',
  /라이브의 힙 거동이 아니다/.test(BENCH2), true);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
