// **훑는 자가 「몇 자리를 봤는지」 말하는가 — 셈과 판정의 몸통** (2026-12-01 · 맵시)
//
// `frontend/scripts/check-census.cjs` 와 `backend/scripts/check-census.cjs` 가 **둘 다
// 부르는 몸통**이다. 자는 꾸러미마다 있어야 하고(`run-checks` 가 `cwd/scripts` 만
// 훑는다) **셈과 판정은 하나여야 한다.** 꾸러미가 드는 것은 **제 빚 목록과 비킴**뿐이다.
//
// ★ **왜 베껴 두지 않는가** — `backend/scripts/check-twins.cjs` 머리글이 하루에 여섯 번
// 물린 일로 적어뒀다: **「같은 값이 두 곳에 적히면 반드시 어긋난다. 그리고 어긋난 것을
// 아는 길은 그 날 그 화면을 쓰는 사람뿐이다.」** 자를 두 벌 두면 한쪽만 고치는 날이 오고
// 그날 **느슨해진 쪽이 조용히 통과**를 준다. 12/1 에 실제로 반나절 두 벌이었고(맵시
// frontend · 벼림 backend) **백틱 말머리를 한쪽만 읽는 일**이 바로 그 사이에 났다.
//
// ── 왜 이 자가 있나 ──
//
// 12/1 에 정석이 `check-zoom` 에서 2차를 닫았다. 그 자의 네 절이 전부 **`→ []` 만 찍고
// 몇 자리를 봤는지를 안 말했다.** 훑기가 조용히 꺼지면(파일 꼴이 바뀌거나 폴더가
// 옮겨지면) **출력이 글자 하나 다르지 않다** — `[]` 이고 통과다. 「볼 것이 없었다」와
// 「봤는데 깨끗했다」가 **같은 글자**로 나온다.
//
// ★★ **`--되돌려` 는 이 구멍을 막지 못한다.** 되돌려는 **글을 직접 먹이므로** 훑기가
// 0개를 돌아도 멀쩡히 빨개진다 — 식은 지켜지는데 **모집단은 안 지켜진다.** 즉
// **되돌려-FAIL 을 갖춘 자에도 이 구멍이 남는다.** 이 집이 세운 「0건은 통과가 아니다」의
// 마지막 한 칸이 거기였다.
//
// ── 축: **찾은 것을 읽는가** ──
//
// `readdirSync`(또는 `readdir(`) **그리고** `readFileSync`. 폴더만 읽고 안 읽는 자는
// 찌꺼기를 지우거나 자리만 보는 자다.
//
// ★ **축은 헐거운 쪽으로 틀려야 한다.** 헐거우면 치우는 자가 빚 목록에 들어오는 것뿐이고
// (`비킴` 에 까닭 적고 빼면 된다), **좁으면 진짜 훑는 자가 그물 밖으로 샌다** — 그게 이
// 자를 만들게 한 바로 그 사고다. 12/1 에 「모아서 쓰는가」(`.push(`·`.filter(`·`.map(`)로
// 좁혔다가 **진짜로 훑고 읽는 자 여섯을 흘렸다**(`check-bcrypt`·`check-join`·
// `check-reminder`·`check-tokenblock`·`check-heapcap`·`check-pickport`) — 모으는 자리가
// `readdirSync` 와 **다른 문장**에 있으면(`훑기(dir)` 꼴 · `walk` 꼴) 좁은 축이 못 본다.
// 그중 `check-api` 는 **진짜 눈먼 0** 이었다.
//
// ── 「말한다」는 무엇인가 ──
//
// **말머리에 「모집단」이 적힌 `ok(` 줄**이다. 까닭 둘 — ⑴ 자가 **글자 하나로** 알아본다
// (셈 이름을 쫓으면 `짝`·`영역`·`본부름` 을 놓친다. ★ **`\w` 는 한글을 안 읽는다**)
// ⑵ 사람이 출력에서 그 줄이 무엇인지 바로 본다. 주석에만 적은 것은 안 된다.
//
// ★ **말머리 갈래는 셋이다 — `'…'` · `"…"` · 백틱.** 이 집은 말머리에 수를 끼워 넣느라
// 백틱을 자주 쓴다(`check-owner` 가 `` ok(`${name.padEnd(16)} …`) `` 로 적는다).
// 12/1 에 백틱 갈래가 없어서 **메운 자 둘을 「안 말한다」로 세고 있었다** — 자가 **제
// 그물의 구멍으로 거짓 빚을 적는** 꼴이고, 거짓 빚은 다음 사람이 「이 목록은 못 믿는다」로
// 읽게 만든다.
//
// ── 선은 **낮게** 둔다 ──
//
//     ok('★ 모집단이 살아 있다 — 무엇을 몇 개 읽었나', 센것 > N, true);
//
// 파일이 줄어서 우는 것이 아니라 **훑기가 죽어서** 울게 하는 자리다.
// **화면이 하나 줄 때마다 우는 자는 사람이 꺼버린다** (12/1 에 `check-owner` 에 `> 30` 을
// 적었다가 지금 26개라 바로 FAIL 이 났다 — 선은 절반쯤 아래로).
'use strict';
const fs = require('fs');
const path = require('path');

/** 주석을 걷는다 — 머리글에 `readdirSync` 를 적어둔 자가 많다 (이 파일이 그렇다) */
function 알맹이(글) {
  // ★ **줄 주석을 먼저 걷는다** (2026-12-01 · 벼림 — 내 `check-import` 가 거짓 빚으로
  // 걸려서 찾았다). `//` 주석 안에 `/*` 가 드는 일이 있다 — 경로를 적을 때다:
  //
  //     // (`components/measure/*Section.jsx` 의 `SIZE_FIELDS` …)
  //
  // 덩이 주석을 먼저 걷으면 그 `/*` 가 **덩이 주석의 시작으로 읽히고**, 닫는 `*/` 가
  // 없으면 아래 `break` 가 **그 자리부터 파일 끝까지 버린다.** 그러면 뒤에 있는
  // `ok('모집단 …')` 줄이 사라져 **갚은 자가 「안 말한다」로 적힌다**(거짓 빚). 더 나쁜
  // 쪽으로도 틀린다 — 뒤쪽 알맹이를 못 보니 **진짜 빠진 것도 못 본다.**
  const 줄걷힌 = 글.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  let 밖 = '';
  let i = 0;
  for (;;) {
    const a = 줄걷힌.indexOf('/*', i);
    if (a < 0) { 밖 += 줄걷힌.slice(i); break; }
    밖 += 줄걷힌.slice(i, a);
    const b = 줄걷힌.indexOf('*/', a + 2);
    // ★ 닫는 짝이 없으면 **남은 것을 버리지 않고 그대로 든다.** 글 안에 든 `/*`
    // (정규식·글자)일 수 있고, 버리면 **안 본 자리를 「없다」로 적는** 그 사고가 된다
    if (b < 0) { 밖 += 줄걷힌.slice(a); break; }
    i = b + 2;
  }
  return 밖;
}

/** 폴더를 훑고 **찾은 것을 읽는** 자인가 (위 머리글의 그 축) */
function 훑는자인가(글) {
  return /readdirSync|readdir\(/.test(글) && /readFileSync/.test(글);
}

/** 말머리에 「모집단」이 적힌 `ok(` 줄이 있는가 — 갈래 셋 (주석은 걷은 뒤에 본다) */
function 모집단말한다(글) {
  return /ok\(\s*'[^']*모집단/.test(글)
    || /ok\(\s*"[^"]*모집단/.test(글)
    || /ok\(\s*`[^`]*모집단/.test(글);
}

/**
 * 한 꾸러미의 자들을 센다.
 *
 * @param {string} 옵션.자리  그 꾸러미의 `scripts` 폴더
 * @param {string[]} 옵션.옛자  아직 안 갚은 빚 (`check-foo.cjs` 꼴)
 * @param {Record<string,string>} 옵션.비킴  `{ 파일: 까닭 }` — 조용히 빼지 않는다
 */
function 세기({ 자리, 옛자 = [], 비킴 = {} }) {
  const 자들 = fs.readdirSync(자리).filter((f) => /^check-.*\.cjs$/.test(f)).sort();
  const 훑는자 = [];
  const 말안함 = [];
  const 비켠것 = [];
  for (const f of 자들) {
    if (f === 'check-census.cjs') continue;      // 제 자신은 껍데기가 따로 말한다
    let 글 = '';
    try { 글 = fs.readFileSync(path.join(자리, f), 'utf-8'); } catch { continue; }
    if (!훑는자인가(글)) continue;
    if (비킴[f]) { 비켠것.push(f); continue; }
    훑는자.push(f);
    if (!모집단말한다(알맹이(글))) 말안함.push(f);
  }
  return { 자들, 훑는자, 말안함, 비켠것 };
}

/**
 * 톱니바퀴 넷 + 비킴 못 둘을 건다. **규칙은 여기 한 자리에만 있다.**
 *
 * @param {(name:string, got:unknown, want:unknown)=>void} ok  껍데기의 손
 */
function 판정(ok, 센것, { 옛자 = [], 비킴 = {} }) {
  const { 자들, 훑는자, 말안함 } = 센것;

  // ⑴ **새로 지은 훑는 자는 즉시 걸린다** — 빚 목록에 없으므로
  ok('★ 새로 지은 훑는 자는 모집단을 말한다', 말안함.filter((f) => !옛자.includes(f)), []);

  // ⑵ **갚았으면 목록에서 빠져 있다.** 갚고도 적혀 있으면 수가 안 줄고, 다음 사람이
  //    「이건 봐주는 것」으로 읽는다
  ok('★ 메운 자는 옛 목록에서 빠졌다',
    옛자.filter((f) => 훑는자.includes(f) && !말안함.includes(f)), []);

  // ⑶ **없어진 자가 목록에 남아 있지 않다** — 이름이 바뀌면 조용히 비켜진다
  ok('옛 목록에 없는 자가 적혀 있지 않다', 옛자.filter((f) => !자들.includes(f)), []);

  // ⑶-2 **훑지 않는 자를 빚 목록에 적어두지 않는다** — 적어두면 수가 부풀어 아래 ⑷ 의
  //      「많지 않다」가 헐거워지고, 다음 사람이 갚을 것을 두 배로 읽는다
  ok('빚 목록에 훑지 않는 자가 끼어 있지 않다', 옛자.filter((f) => !훑는자.includes(f)), []);

  // ⑷ **수는 줄기만 한다**
  ok('모집단을 말하지 않는 자가 옛 목록보다 많지 않다', 말안함.length <= 옛자.length, true);

  // ⑸ 비킴은 **까닭이 붙은 면제**다. 없어진 파일을 비켜 두면 다음 사람이 「면제가 하나
  //    있다」로 읽고, 빚 목록과 겹치면 **둘 중 하나는 거짓**이다.
  //    ★ 비켜 적는 줄은 **받아 보고** 적는다 — 정석이 같은 날 비킴에 「공개여도 된다」를
  //    적었다가 받아 보니 **401** 이어서, **지켜지는 자리를 자가 안 보게** 만들고 있었다
  ok('비킨 자가 아직 있다', Object.keys(비킴).filter((f) => !자들.includes(f)), []);
  ok('  비킨 자가 빚 목록에 겹쳐 있지 않다', Object.keys(비킴).filter((f) => 옛자.includes(f)), []);
}

/** `--되돌려` 가 먹이는 꼴들 — 양쪽 껍데기가 **같은 것**을 먹인다 */
const 되돌림꼴 = {
  훑되말안함: "const fs=require('fs');for(const f of fs.readdirSync(d)){fs.readFileSync(f)}ok('없다', 난것, []);",
  글로만찍음: "const fs=require('fs');fs.readdirSync(d);fs.readFileSync(f);console.log('본 것: '+센것);ok('없다', 난것, []);",
  작은따옴표: "const fs=require('fs');fs.readdirSync(d);fs.readFileSync(f);ok('★ 모집단이 살아 있다', 센것 > 30, true);",
  큰따옴표: 'const fs=require(\'fs\');fs.readdirSync(d);fs.readFileSync(f);ok("★ 모집단이 살아 있다", 센것 > 30, true);',
  백틱: 'const fs=require(\'fs\');fs.readdirSync(d);fs.readFileSync(f);ok(`★ 모집단 — 읽은 것 ${센것}개`, 센것 > 30, true);',
  주석에만: '// ok(\'★ 모집단이 살아 있다\', 센것 > 30, true) 라고 적어만 뒀다\nconst fs=require(\'fs\');fs.readdirSync(d);fs.readFileSync(f);ok(\'없다\', 난것, []);',
  안읽는자: "const fs=require('fs');for(const n of fs.readdirSync(d)) fs.unlinkSync(n);ok('없다', 난것, []);",
  // ★ 줄 주석 속 `/*` 뒤에 모집단 줄이 오는 꼴 — **조용해야 한다**(갚은 자다).
  // 걷는 순서를 되돌리면 이 줄이 통째로 먹혀 **거짓 빚**이 된다 (2026-12-01 · 벼림)
  줄주석속덩이시작: "// 경로: components/measure/*Section.jsx 를 본다\nconst fs=require('fs');fs.readdirSync(d);fs.readFileSync(f);ok('모집단 — 읽은 것', 센것 > 3, true);",
};

module.exports = {
  알맹이, 훑는자인가, 모집단말한다, 세기, 판정, 되돌림꼴,
};
