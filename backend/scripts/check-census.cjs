// ── **훑는 자가 「몇 자리를 봤는지」 말하는가** (backend 판) ── (2026-12-01 · 벼림)
//
//   npm run census   (backend/ · `npm run check` 가 찾아서 돈다)
//
// 12/1 에 정석이 맵시 자에서 잡아 넘긴 것이 뿌리다 — **「0건 통과」가 눈먼 0 이었다.**
// 폴더를 훑어 모아 「어긋난 자리 없다」로 적는 자는, **훑기가 조용히 0개를 돌면**
// 출력이 **글자 하나 다르지 않게** 통과한다. 자리 이름이 바뀌었거나 꼴이 바뀌었을 때다.
//
// ★★ **되돌려-FAIL 로는 이 구멍이 막히지 않는다.** 되돌려는 **글을 직접 먹이는** 쪽이라
// 훑기가 0개를 돌아도 멀쩡히 통과한다. 그래서 **되돌려를 갖춘 자에도 이 구멍이 남는다**
// — 모집단은 **따로** 지켜야 한다. (맵시가 frontend 판 `check-census` 를 같은 날 세웠다)
//
// ── 어떻게 세나 (맵시의 톱니바퀴를 그대로 쓴다) ──
//
// 한꺼번에 고치면 `npm run check` 가 수십 번 빨개져 남의 바퀴를 막는다. 그래서 **옛 것은
// 까닭 적어 비키고 세 방향으로 조인다**:
//
//   ⑴ **새로 지은 훑는 자**는 즉시 걸린다 (목록에 없으므로)
//   ⑵ **메우면 목록에서 빠져야 한다** — 목록에 있는데 이제 말하면 그것도 FAIL
//   ⑶ 목록에 적어둔 자가 **없어졌으면** 그것도 FAIL (낡은 목록은 거짓이다)
//
// 그래서 이 수는 **늘 수 없고 줄기만 한다.**
//
// ── 무엇을 「훑는 자」로 보나 ──
//
// `readdirSync` 가 있다고 훑는 자가 아니다 — **찌꺼기를 치우는 자**도 그것을 쓴다
// (`check-abuse` 가 `.abuse-check*` 를 지운다). 그래서 **모아서 쓰는지**로 가른다:
// 읽은 목록을 `push`/`filter`/`map` 으로 **모으는 자**만 센다. 그 축을 처음에 「글자로
// 긁어 세는」 쪽으로 잡았다가 거짓을 봤다(정석의 그 교훈) — 여기 그 까닭을 적어 둔다.
//
// ── 「말한다」는 무엇인가 ──
//
// **말머리에 「모집단」이 적혀 있는가.** 맵시가 frontend 판에서 못 박은 규칙이고 까닭이
// 둘이다 — ⑴ 자가 **글자 하나로** 알아본다(셈 이름을 쫓으면 한글 이름을 놓친다.
// `\w` 는 한글을 안 읽는다) ⑵ 사람이 출력에서 그 줄이 무엇인지 바로 본다.
'use strict';
const fs = require('fs');
const path = require('path');

const 자리 = __dirname;

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

/**
 * ── **아직 안 메운 옛 자** ── (2026-12-01 기준)
 *
 * 여기 적힌 것은 **봐주는 것이 아니라 빚이다.** 하나 메울 때마다 이 줄에서 빼라 —
 * 그래야 수가 줄고, 다시 늘지 않는다. 메우는 법은 한 줄이다:
 *
 *     ok('모집단 — 무엇을 몇 개 읽었나', 센것 > N, true);
 *
 * 선은 **낮게** 둔다. 파일이 줄어서 우는 것이 아니라 **훑기가 죽어서** 울게 하는 자리다.
 */
const 옛자 = [
  'check-api.cjs',
  'check-benchenv.cjs',
  'check-gate.cjs',
  'check-owner.cjs',
  'check-rate.cjs',
  'check-tidy.cjs',
];

/** 폴더를 읽고 **모아서 쓰는** 자인가 — 찌꺼기 치우기(`unlinkSync`)만 하는 자는 뺀다 */
function 훑는자인가(글) {
  if (!/readdirSync|readdir\(/.test(글)) return false;
  const 줄들 = 글.split('\n');
  for (let i = 0; i < 줄들.length; i += 1) {
    if (!/readdirSync|readdir\(/.test(줄들[i])) continue;
    // 그 자리에서 바로 모으는 꼴 (`.filter(…)` · `.map(…)`)
    if (/readdirSync\([^)]*\)\s*\.\s*(filter|map)/.test(줄들[i])) return true;
    // 또는 아래 여섯 줄 안에서 모으는 꼴 (`out.push(…)` · `jsx.push(…)`)
    const 뒤 = 줄들.slice(i + 1, i + 7).join('\n');
    if (/\.push\(/.test(뒤)) return true;
  }
  return false;
}

const 자들 = fs.readdirSync(자리).filter((f) => /^check-.*\.cjs$/.test(f)).sort();
// ★ 이 자도 훑는 자다 — 제 모집단을 먼저 말한다 (제 규칙을 제가 지킨다)
ok('모집단 — 자를 몇 개 읽었나', 자들.length > 50, true);

const 훑는자 = [];
const 말안함 = [];
for (const f of 자들) {
  if (f === 'check-census.cjs') continue;         // 제 자신은 위에서 이미 말했다
  let 글 = '';
  try { 글 = fs.readFileSync(path.join(자리, f), 'utf-8'); } catch { continue; }
  if (!훑는자인가(글)) continue;
  훑는자.push(f);
  // ★ 말머리에 「모집단」이 적힌 `ok(` 줄이 있는가 (주석만으로는 안 된다)
  const 말한다 = /ok\(\s*'[^']*모집단/.test(글) || /ok\(\s*"[^"]*모집단/.test(글);
  if (!말한다) 말안함.push(f);
}
console.log('       자 ' + 자들.length + '개 · 그중 훑는 자 ' + 훑는자.length + '개'
  + ' · 모집단을 말하지 않는 자 ' + 말안함.length + '개');

// ── ⑴ 새로 지은 훑는 자는 즉시 걸린다 ──────────────────────────────────────
ok('★ 새로 지은 훑는 자는 모집단을 말한다', 말안함.filter((f) => !옛자.includes(f)), []);

// ── ⑵ 메웠으면 목록에서 빠져 있다 ──────────────────────────────────────────
//
// 목록은 **빚 목록**이다. 갚고도 적혀 있으면 수가 안 줄고, 다음 사람이 「이건 봐주는
// 것」으로 읽는다. 그래서 갚은 것이 남아 있는 것도 FAIL 로 센다
ok('★ 메운 자는 옛 목록에서 빠졌다', 옛자.filter((f) => 훑는자.includes(f) && !말안함.includes(f)), []);

// ── ⑶ 없어진 자가 목록에 남아 있지 않다 ────────────────────────────────────
ok('옛 목록에 없는 자가 적혀 있지 않다', 옛자.filter((f) => !자들.includes(f)), []);
// ⑶-2 **훑지 않는 자를 빚 목록에 적어두지 않는다** — 적어두면 수가 부풀어 ⑷ 의
// 「많지 않다」가 헐거워지고, 다음 사람이 「메울 것이 열한 개가 아니라 스물둘」로 읽는다
ok('빚 목록에 훑지 않는 자가 끼어 있지 않다', 옛자.filter((f) => !훑는자.includes(f)), []);

// ── ⑷ 수는 줄기만 한다 ─────────────────────────────────────────────────────
ok('모집단을 말하지 않는 자가 옛 목록보다 많지 않다', 말안함.length <= 옛자.length, true);

console.log('');
if (bad === 0) {
  console.log(말안함.length === 0
    ? '훑는 자 전부가 몇 자리를 봤는지 말한다'
    : `훑는 자 ${훑는자.length}개 중 ${말안함.length}개가 아직 안 말한다 (전부 옛 목록에 있다 — 빚이다)`);
} else {
  console.log(`${bad}건 실패`);
}
process.exitCode = bad === 0 ? 0 : 1;
