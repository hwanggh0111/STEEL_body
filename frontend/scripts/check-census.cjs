// **훑는 자가 「몇 자리를 봤는지」 말하는가 — 화면 쪽 껍데기** (2026-12-01 · 맵시)
//
//   npm run census              (npm run check 에도 들어 있다)
//   npm run census -- --되돌려    일부러 어긋낸 꼴을 먹여 빨개지는지 본다
//
// **셈과 판정은 `scripts/lib/census.cjs`(저장소 뿌리) 한 자리에 있다.** 왜 베껴 두지
// 않는지는 그 파일 머리글에 있다 — `check-twins` 가 적어둔 「같은 값이 두 곳에 적히면
// 반드시 어긋난다」가 자에도 그대로 들어맞는다(12/1 에 반나절 두 벌이었고, 그 사이에
// **백틱 말머리를 한쪽만 읽는 일**이 났다).
//
// 여기 있는 것은 **이 꾸러미의 것**뿐이다 — 어디를 깔지 · 빚이 무엇인지 · 무엇을 비키는지.
'use strict';
const path = require('path');
const {
  세기, 판정, 훑는자인가, 모집단말한다, 알맹이, 되돌림꼴, 잘린판정세기, 잘린되돌려,
} = require('../../scripts/lib/census.cjs');

const 되돌려 = process.argv.includes('--되돌려');
let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

/**
 * ── **아직 안 갚은 빚** ── (2026-12-01 기준 서른여섯)
 *
 * 여기 적힌 것은 **봐주는 것이 아니라 빚이다.** 하나 갚을 때마다 이 줄에서 빼라 —
 * 그래야 수가 줄고 다시 늘지 않는다(안 빼면 톱니 ⑵ 가 FAIL 로 울린다). 갚는 법:
 *
 *     ok('★ 모집단이 살아 있다 — 무엇을 몇 개 읽었나', 센것 > N, true);
 *
 * 선은 **낮게** 둔다. 파일이 줄어서 우는 것이 아니라 **훑기가 죽어서** 울게 하는 자리다.
 *
 * ★ 12/1 에 **내 자 여덟**을 먼저 갚고 이 목록에서 뺐다 — 남을 시키기 전에 내 것부터다:
 * `check-zoom` · `check-modal`(「덮개 8 자리」를 **찍기만** 했다 · `ok` 손이 없어 집
 * 말투를 쓰게 했다) · `check-alert` · ★ `check-layer`(**진짜 구멍**이었다 — 훑은
 * `files` 를 아무도 단언하지 않아, 훑기가 꺼지면 「층수를 박아둔 자리가 없다」가 **눈먼
 * 0** 으로 통과했다) · `check-narrow` · `check-saysize` · `check-type` ·
 * `check-typedfield`(뒤 넷은 이미 단언했고 **말머리만** 고쳤다).
 * `check-guard` · `check-keys` · `check-live` 는 **처음부터 적혀 있었다** — 내 첫 그물이
 * 못 읽어 거짓 빚으로 적었던 것이라 뺐다.
 */
const 옛자 = [
  'check-afterauth.cjs', 'check-alive.cjs', 'check-basement.cjs',
  'check-brand.cjs', 'check-cardiohands.cjs', 'check-corner.cjs',
  'check-cut.cjs', 'check-data.cjs', 'check-datehands.cjs',
  'check-dayflip.cjs', 'check-daygap.cjs', 'check-dead.cjs',
  'check-devframe.cjs', 'check-export.cjs', 'check-font.cjs',
  'check-fontfeat.cjs', 'check-gone.cjs', 'check-hooks.cjs',
  'check-imports.cjs', 'check-isoday.cjs', 'check-keytap.cjs',
  'check-lists.cjs', 'check-loadfail.cjs', 'check-logo.cjs',
  'check-logtypes.cjs', 'check-name.cjs', 'check-nav.cjs',
  'check-phone.cjs', 'check-samekey.cjs', 'check-samename.cjs',
  'check-stuck.cjs', 'check-take.cjs', 'check-threestate.cjs',
  'check-watch.cjs', 'check-weight.cjs', 'check-weighthands.cjs',
];

/**
 * ── **훑지만 센 수가 뜻이 없는 자 — 까닭 적고 비킨다** ──
 *
 * 축은 **헐거운 쪽으로** 틀린다(몸통 머리글의 그 까닭). 그래서 「훑기는 하지만 센 수가
 * 뜻을 갖지 않는」 자가 들어올 수 있다. 그때 **까닭을 적어** 여기 둔다 — 빚이 아니다.
 * 지금 화면 쪽에는 그런 자가 없다. **비어 있는 것이 옳은 상태다** — 비킴은 늘어나는
 * 쪽이 아니라 **까닭이 생겼을 때만** 하나씩 는다.
 */
const 비킴 = {};

const 센것 = 세기({ 자리: path.join(__dirname), 옛자, 비킴 });

console.log('── 훑는 자가 「몇 자리를 봤는지」 단언하는가 (화면) ──');
// ★ 이 자도 훑는 자다 — **제 모집단을 제가 먼저 말한다** (제 규칙을 제가 지킨다)
ok('★ 모집단이 살아 있다 — 읽은 자 · 그중 훑는 자',
  센것.자들.length > 80 && 센것.훑는자.length > 20, true);
console.log('       자 ' + 센것.자들.length + '개 · 그중 훑는 자 ' + 센것.훑는자.length + '개'
  + ' · 모집단을 말하지 않는 자 ' + 센것.말안함.length + '개');

판정(ok, 센것, { 옛자, 비킴 });
if (센것.비켠것.length) console.log('       비킴: ' + 센것.비켠것.join(' '));

// ── ★ **잘라 판정하면 총수를 말하는가** ── (2026-12-02 · 맵시 · 대표가 자리 줌)
//
// 「모집단」 다음 모양이다. 까닭과 그물의 구멍 다섯은 `scripts/lib/census.cjs` 의
// `잘린판정` 머리글에 적었다 — 창 넷이 그물을 **셋이 따로 던졌고 구멍이 다 달랐다.**
// 빚은 12/2 에 **전부 갚았다**(맵시 셋 · 벼림 여섯 · 근호 하나). 그래서 비킴 없이 0 이다.
{
  console.log('\n── 어긋남을 잘라 보여주면 「모두 몇 곳」인지 말하는가 (화면) ──');
  const 잘린것 = 잘린판정세기({ 자리: __dirname });
  // 제 모집단을 제가 먼저 말한다 — 「빚 0」이 **그물이 죽어서 0** 인지 아닌지는 이 수로만 안다
  ok('★ 모집단이 살아 있다 — 자를 읽고 자르는 자리를 세었다',
    잘린것.자수 > 80 && 잘린것.자르는자리 > 0, true);
  console.log('       자 ' + 잘린것.자수 + '개 · 잘라 판정하는 자리 ' + 잘린것.자르는자리
    + '곳 · 그중 총수를 말하는 것 ' + 잘린것.말하는자리 + '곳');
  ok('  잘라 보여주면서 총수를 안 말하는 자리', 잘린것.빚, []);
  if (잘린것.읽을자리.length) {
    console.log('       읽을 자리 ' + 잘린것.읽을자리.length + '곳 — 결함이 아니다, 사람이 읽어 확정한다:');
    잘린것.읽을자리.forEach((r) => console.log('         · ' + r));
  }
}

if (되돌려) {
  console.log('');
  console.log('── 되돌려-FAIL (일부러 어긋낸 꼴을 먹인다) ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '울어야 한다 — ' + 무엇);
  };
  const 조용해야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + '조용해야 한다 — ' + 무엇);
  };
  const 안말한다 = (글) => 훑는자인가(글) && !모집단말한다(알맹이(글));
  울어야한다('훑고 읽는데 모집단을 안 말하는 꼴', 안말한다(되돌림꼴.훑되말안함));
  울어야한다('수를 글로만 찍는 꼴 (단언이 아니다)', 안말한다(되돌림꼴.글로만찍음));
  울어야한다('주석에만 적어둔 꼴 (아무것도 안 한다)', 안말한다(되돌림꼴.주석에만));
  // ★ 말머리 갈래 셋을 **다** 먹인다 — 12/1 에 백틱 갈래가 없어 거짓 빚이 생겼다
  조용해야한다('작은따옴표 말머리', !안말한다(되돌림꼴.작은따옴표));
  조용해야한다('큰따옴표 말머리', !안말한다(되돌림꼴.큰따옴표));
  조용해야한다('★ 백틱 말머리 (12/1 에 이 갈래가 빠져 있었다)', !안말한다(되돌림꼴.백틱));
  조용해야한다('폴더만 읽고 안 읽는 자 (치우는 자는 축 밖이다)', !훑는자인가(되돌림꼴.안읽는자));
  // ★ 줄 주석 속 `/*` 뒤에 모집단 줄이 오는 꼴 — 걷는 순서를 되돌리면 그 줄이 통째로
  // 먹혀 **거짓 빚**이 된다 (12/1 · 벼림이 자기 `check-import` 가 걸려서 찾았다)
  조용해야한다('★ 줄 주석 속 `/*` 뒤의 모집단 줄 (걷는 순서)', !안말한다(되돌림꼴.줄주석속덩이시작));
  // ★ 잘린판정 축의 되돌려 여덟 — 몸통이 **양쪽에 같은 것**을 먹인다 (12/02 · 맵시)
  잘린되돌려(울어야한다, 조용해야한다);
}

console.log('');
if (bad === 0) {
  console.log(센것.말안함.length === 0
    ? '훑는 자 전부가 몇 자리를 봤는지 말한다 (화면)'
    : `훑는 자 ${센것.훑는자.length}개 중 ${센것.말안함.length}개가 아직 안 말한다 (전부 빚 목록에 있다)`);
} else {
  console.log(bad + '건 FAIL');
}
process.exitCode = bad === 0 ? 0 : 1;
