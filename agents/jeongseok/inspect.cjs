#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  정석 검사소 — 하청 검사기 (2026-11-09)
 *
 *    node agents/jeongseok/inspect.cjs            전부
 *    node agents/jeongseok/inspect.cjs --offline  라이브 호출 없이
 *    node agents/jeongseok/inspect.cjs --json     보고서 JSON 만 찍는다
 *
 *  ── ★ **나가는 수를 쓰려는 사람에게** ── (2026-12-02 · 근호가 짚었다)
 *
 *    0  FAIL 없고 못 본 것도 없다        1  FAIL 이 있다
 *    2  **FAIL 은 없고 못 본 것이 있다**
 *
 *  ★ **이 자는 지금 늘 `2` 로 나간다.** `DATABASE_URL` 이 늘 없어서 「라이브 DB
 *  오류 기록을 봤는가」가 매 바퀴 `SKIP` 이기 때문이다(12/2 에 일부러 세웠다 —
 *  안 본 자리를 「0건」으로 덮지 않으려고). 뜻으로는 맞는 신호다.
 *
 *  **그래서 `&& ...` 로 뒤에 무엇을 엮으면 열쇠가 없다는 이유만으로 그 줄이 멈춘다.**
 *  지금 엮은 자리는 없다. 엮을 거라면 `|| [ $? -le 2 ]` 꼴로 2 를 받아 주거나,
 *  `--json` 으로 받아 `판` 을 읽어라.
 *
 *  ── 왜 따로 짰나 ──
 *
 *  본사 검사는 117개가 있고 **전부 초록이었다.** 그런데 그 초록이 뜬 바로 그때
 *  라이브에서는 고객센터 최신 공지 두 줄이 영영 「불러오는 중…」이었다.
 *  까닭은 검사의 질이 아니라 **보는 자리**다 —
 *
 *    본사 검사가 보는 것 : 작업 트리의 파일
 *    사람이 쓰는 것      : 커밋돼서 배포된 것
 *
 *  이 둘이 어긋나면 본사 검사는 **구조적으로** 못 본다. 작업 트리만 보니까.
 *  그래서 이 검사기는 본사 검사를 다시 하지 않는다. **본사 검사가 설 수 없는
 *  자리에만 선다** —
 *
 *    1. 대조   작업 트리 ↔ HEAD ↔ 라이브. 생성물이 미커밋이면 그것이 결함이다
 *    2. 실물   배포본이 가리키는 자원이 배포본에 실제로 있는가
 *    3. 분기   「받았는데 그 줄이 없음」을 로딩으로 삼키는 자리가 있는가
 *    4. 류     결함류별 후보 — 숫자는 결함 수가 아니라 **읽어야 할 자리 수**다
 *
 *  **후보와 결함을 가른다.** 4번이 뱉는 것은 후보다. 사람(정석)이 읽어서
 *  확정한 것만 결함으로 센다 — 후보를 결함으로 세면 비율이 거짓말을 한다.
 * ─────────────────────────────────────────────────────────────────────────────
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const LIVE = 'https://steel-body.onrender.com';
const OFFLINE = process.argv.includes('--offline');
const JSON_ONLY = process.argv.includes('--json');

const rows = [];
// ── ★ **판정을 두 번 셈하던 것** ── (2026-12-03 · 근호 검수 FAIL ④)
//
// `add()` 22곳 중 근거를 변수로 **한 벌** 쓰는 것은 1곳뿐이고, **19곳이 판 줄과
// 화면 줄을 따로** 적었다. 그중 **11곳은 판정식을 두 번** 적었다 —
//
//     add(…, 빠진것.length || 고아.length ? 'FAIL' : 'PASS', …);
//     say(`  ${빠진것.length || 고아.length ? 'FAIL' : 'OK  '} …`);   // ← 같은 식을 또
//
// 한쪽만 고치면 **판과 화면이 조용히 갈라진다.** 12/3 에 내가 밟은 「통과 −1」이
// 바로 이 꼴이었고(화면만 없는 수를 찍었다), `a085034`(주석 걷기가 두 벌) 와 같은
// 류다. 류를 하나 닫으면 **그 파일 전체를 훑는 것까지가 한 건**이다.
//
// 그래서 **판정은 한 번만 셈한다**: `add()` 가 그것을 **돌려주고**, 화면은
// `표()` 로 **글자만 옮긴다.** 식이 한 자리에만 있으면 갈라질 자리가 없다.
const add = (분류, id, 결과, 근거) => { rows.push({ 분류, id, 결과, 근거 }); return 결과; };
/** 판정 → 화면 글자. 판정식을 화면 쪽에서 **다시 적지 않게** 하는 한 벌 */
const 표 = (결과) => (결과 === 'PASS' ? 'OK  ' : 결과 === 'SKIP' ? '건너뜀' : 결과);
const say = (...a) => { if (!JSON_ONLY) console.log(...a); };

const git = (...args) => {
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }); }
  catch { return null; }
};
// `gen-changelog.mjs` 의 `SECRET_SCOPE` 를 **그 파일에서 읽어** 쓴다.
// 자에 상수를 베끼면 갈래가 늘 때 자만 모른다 (2026-11-16 · 벼림 지적).
let _비밀갈래 = undefined;
function 비밀갈래() {
  if (_비밀갈래 !== undefined) return _비밀갈래;
  _비밀갈래 = null;
  try {
    const src = fs.readFileSync(path.join(ROOT, 'frontend/scripts/gen-changelog.mjs'), 'utf8');
    const m = /const\s+SECRET_SCOPE\s*=\s*\/(.+?)\/([a-z]*)\s*;/.exec(src);
    if (m) _비밀갈래 = new RegExp(m[1], m[2]);
  } catch { /* 못 읽으면 보안 줄 판정을 건너뛴다 — 거짓 FAIL 보다 낫다 */ }
  return _비밀갈래;
}
// 묶음 조각의 목록 줄을 끊어 읽는다 — **열쇠를 긁는 것이 아니다**.
//
// 전에는 `key:"…"` 를 전부 긁어 「본문 없음」을 셌다. 그런데 11/13 부터
// **갈래에 「보안」이 든 커밋은 본문을 통째로 뺀다** (`gen-changelog.mjs` 의
// `SECRET_SCOPE`). 그런 줄은 묶음에도 `has` 가 아예 안 붙는다 — 눌러도 본문을
// 안 받는다. `has` 를 안 보면 **없는 것이 당연한 줄**을 FAIL 로 낸다
// (11/16 에 `bbe7372`·`ea80aef` 로 실제로 났다 — 내 자의 거짓이었다).
//
// 그래서 **`has` 가 붙은 줄만** 본문을 요구하고, 거꾸로 **보안 줄에 본문이
// 있으면** 그것을 FAIL 로 낸다 — 그쪽이 진짜 사고다 (11/13 뿌리 `85783ec`).
function 묶음줄(조각글, 비밀) {
  const 줄 = [...조각글.matchAll(/key:"([^"]+)"((?:(?!key:")[\s\S]){0,800})/g)]
    .map((m) => ({ key: m[1], 뒤: m[2] }));
  return {
    줄,
    열쇠: [...new Set(줄.filter((r) => /has:(?:!0|true)/.test(r.뒤)).map((r) => r.key))],
    보안줄: !비밀 ? [] : 줄.filter((r) => {
      const m = /scope:"([^"]*)"/.exec(r.뒤);
      return m && 비밀.test(m[1]);
    }).map((r) => r.key),
  };
}

// ── 되돌려-FAIL ── `--되돌려` 로 돈다.
// 고쳐 놓고 「PASS 가 떴다」로 끝내면 자가 장식이 된다. 일부러 어긋난 묶음을
// 먹여 **FAIL 이 보이는지**까지 본다 (2026-11-16 · 벼림 요청).
function 되돌려(조용히 = false) {
  const 말 = (t) => { if (!조용히) console.log(t); };
  const 비밀 = 비밀갈래();
  if (!비밀) {
    말('되돌려: SECRET_SCOPE 를 못 읽었다 — 자부터 고쳐라');
    // ★ `진이름` 을 **빼놓고 돌리면 부르는 쪽이 `.slice` 에서 터진다** — 12/3 에
    // 「0건이 통과로 새나」를 되돌려 보다가 내가 바로 밟았다. 꼴을 **한 벌로** 돌린다
    return { 총수: 0, 진수: 1, 진이름: ['되돌려를 한 건도 못 돌렸다'], 까닭: 'SECRET_SCOPE 를 못 읽었다' };
  }
  const 보안줄글 = 'key:"aaa1111",date:"2026-11-13",text:"t",label:"고침",scope:"보안"';
  const 보통줄글 = 'key:"bbb2222",date:"2026-11-13",text:"t",label:"고침",scope:"가져오기",has:!0';
  const 본문없는보통 = 'key:"ccc3333",date:"2026-11-13",text:"t",label:"고침",scope:"꼴",has:!0';
  const 판 = [];
  const 보다 = (이름, 조건) => { 판.push([이름, 조건]); 말(`  ${조건 ? 'OK  ' : 'FAIL'} ${이름}`); };

  // ① 보안 줄은 본문이 없어야 PASS — `has` 가 없으니 「빠진」에도 안 들어간다
  let r = 묶음줄([보안줄글, 보통줄글].join(','), 비밀);
  보다('보안 줄은 본문을 요구하지 않는다', !r.열쇠.includes('aaa1111') && r.보안줄.includes('aaa1111'));
  보다('보안 줄 없는 본문이 FAIL 을 안 만든다', r.열쇠.filter((k) => !(k in { bbb2222: 1 })).length === 0);

  // ② 보안 줄에 본문이 **있으면** FAIL 이어야 한다 (11/13 뿌리)
  보다('보안 줄 본문이 실리면 잡는다', r.보안줄.filter((k) => k in { aaa1111: 1 }).length === 1);

  // ③ 보통 줄이 본문을 잃으면 FAIL 이어야 한다 — 자가 눈 감으면 안 된다
  r = 묶음줄([보통줄글, 본문없는보통].join(','), 비밀);
  보다('has 붙은 줄이 본문을 잃으면 잡는다', r.열쇠.filter((k) => !(k in { bbb2222: 1 })).join() === 'ccc3333');

  // ④ 갈래가 늘어도 자가 따라간다 — 상수를 베끼지 않았는지
  보다('SECRET_SCOPE 를 원본에서 읽는다', 비밀.test('관리자·보안') && !비밀.test('가져오기'));

  // ── ⑤ **셈 0 은 통과가 아니다 — 류 식이 살아 있는가** ── (2026-11-19 · 정석)
  //
  // 11/19 에 네 류의 식을 조여 후보 **46 → 3** 으로 내렸다(읽어 보니 46 이 다 거짓이었다).
  // 그런데 조이다가 **다 꺼버리면** 「후보 0」이 통과처럼 보인다. 그래서 **가짜 조각
  // 넷**을 같은 식에 먹여, 식이 **진짜 결함은 잡는지** 본다.
  const 걸린것 = 류훑기(가짜조각);
  const 잡나 = (류, 자리) => (걸린것[류] ? 걸린것[류].후보 : []).some((p) => p.startsWith(자리));
  보다('가짜 분모 0 을 잡는다 (`합 / 값들.length`)', 잡나('E 분모 0', '가짜/분모0.js'));
  보다('안 치우는 타이머를 잡는다 (`setInterval` 뒤 `clearInterval` 없음)', 잡나('D 구독·타이머 누수', '가짜/누수.jsx'));
  보다('받은 글을 그대로 푸는 `JSON.parse` 를 잡는다', 잡나('B JSON.parse 무방비', '가짜/파스.js'));
  보다('`.catch` 없는 화면 부르기를 잡는다', 잡나('A 조용한 실패', '가짜/조용히.jsx'));

  // ── ⑥ **라이브가 옛 판본인 것을 잡는가** ── (2026-12-01 · 정석)
  //
  // 12/1 에 이 자가 없어서 「전부 통과」라고 적었고, 라이브는 11/11 판본이었다.
  // 셋을 먹인다 — 옛 판본(FAIL) · 한 칸 지연(READ) · 오늘 판(PASS).
  {
    const 옛라이브 = ['4590314', 'aaa1111', 'n-2026-10-26-c'];
    const 옛거리 = { 4590314: 542, aaa1111: 600 };
    보다('라이브가 옛 판본이면 FAIL 이다',
      라이브판정(옛라이브, 'de57af0', 옛거리).판정 === 'FAIL');
    보다('뒤처진 수를 가장 가까운 커밋으로 잰다',
      라이브판정(옛라이브, 'de57af0', 옛거리).뒤처짐 === 542);
    보다('공지 산출물 한 칸 지연은 READ 다 (FAIL 로 안 낸다)',
      라이브판정(['bbb2222'], 'de57af0', { bbb2222: 1 }).판정 === 'READ');
    보다('HEAD 판이 라이브 본문에 있고 분해능 0 이면 PASS 다',
      라이브판정(['de57af0', '4590314'], 'de57af0', { de57af0: 0, 4590314: 542 }, 0).판정 === 'PASS');
    보다('git 이 모르는 열쇠만이면 뒤처짐은 null 이고 FAIL 이다',
      라이브판정(['n-2026-10-26-c'], 'de57af0', {}).판정 === 'FAIL'
      && 라이브판정(['n-2026-10-26-c'], 'de57af0', {}).뒤처짐 === null);
  }

  // ── ⑦ **못 잰 것을 「0개 뒤」로 적지 않는가** ── (2026-12-03 · 정석)
  //
  // 12/3 아침의 실물 그대로 먹인다 — `build.json` 이 박은 판(`ddb4366`)은 라이브
  // 본문에 **있는데**, 그 판에서 HEAD 까지 커밋이 **15개**다. 자는 `7190963` 인지
  // `3303d9e` 인지 구분을 못 한다. 옛 판은 이 자리에서 **PASS · 뒤처짐 0** 을 냈다.
  //
  // ★ 여기서 보는 것은 **두 가지**다 — 판정이 READ 로 떨어지는가, 그리고
  // **`뒤처짐` 이 숫자로 안 돌아오는가.** 뒤 줄이 빠지면 부르는 쪽이 그 숫자를
  // 「잰 수」로 적어 같은 구멍이 다시 난다 [[ruler-copies-now]].
  {
    const 라이브 = ['ddb4366', 'n-2026-10-26-c'];
    const 거리 = { ddb4366: 15 };
    const r = 라이브판정(라이브, 'ddb4366', 거리, 15);
    보다('★ 구분 불가 커밋이 정상지연을 넘으면 PASS 가 아니다 (READ)', r.판정 === 'READ');
    보다('★ 못 쟀으면 뒤처짐을 숫자로 돌리지 않는다 (null)', r.뒤처짐 === null);
    보다('못 쟀다고 글자로 말한다 (`수를쟀나 === false`)', r.수를쟀나 === false);
    보다('분해능을 그대로 들고 나온다 (부르는 쪽이 수를 적게)', r.분해능 === 15);

    // 분해능을 못 센 경우 — 숫자가 없으면 PASS 를 줄 근거가 없다
    const n = 라이브판정(라이브, 'ddb4366', 거리, null);
    보다('분해능을 못 세면 READ 다 (PASS 로 안 샌다)', n.판정 === 'READ' && n.뒤처짐 === null);

    보다('분해능 0 이면 뒤처짐 0 이 **잰 수**다',
      라이브판정(['ddb4366'], 'ddb4366', { ddb4366: 0 }, 0).뒤처짐 === 0);

    // ── ★ **짧은 해시가 7자 → 8자로 늘었다** ── (2026-12-04 · 벼림이 `abcc3584` 로
    // 같은 류를 고쳤다 · 「아무도 아무것도 안 고쳤는데 전수가 빨개진다」)
    //
    // `git rev-parse --short` 가 이 저장소에서 이미 **8자**를 낸다(커밋이 늘어 7자로는
    // 모호해졌다). `build.json` 은 아직 7자지만 **다음 생성에서 8자가 적히는 날** 이
    // 자가 열쇠를 하나도 못 센다. 내 쪽에 그 가정이 **세 자리** 있었다
    보다('★ 8자 짧은 해시도 센다 (`rev-parse --short` 가 이미 8자다)',
      라이브판정(['abcc3584'], 'abcc3584', { abcc3584: 0 }, 0).판정 === 'PASS');
    보다('  7자도 그대로 센다 (`build.json` 은 아직 7자다)',
      라이브판정(['ddb4366'], 'ddb4366', { ddb4366: 0 }, 0).판정 === 'PASS');
    보다('★ 되돌려: 7자만 받던 식은 8자 열쇠를 **하나도 못 센다**',
      ['abcc3584'].filter((k) => /^[0-9a-f]{7}$/.test(k)).length === 0
      && ['abcc3584'].filter((k) => /^[0-9a-f]{7,40}$/.test(k)).length === 1);
    // ★ **내 첫 못이 틀렸다 — 그 자리는 원래 동작했다.** 조각에서 목록을 찾는 식
    // (`key:"…"`)은 **앵커가 없어** 8자 열쇠의 **접두 7자**를 매치한다. 즉 존재
    // 판정으로는 멀쩡했다. 앵커(`$`)가 붙은 **두 자리**가 진짜 결함이었고 그 둘을
    // 고쳤다. 그래도 `{7,40}` 로 적어 두는 쪽이 낫다 — **열쇠를 통째로** 잡는다
    보다('  라이브 목록 식은 8자를 **통째로** 잡는다 (옛 식은 7자로 잘라 잡았다)',
      (/key:"(?:([0-9a-f]{7,40})|n-20)/.exec('key:"abcc3584"') || [])[1] === 'abcc3584'
      && (/key:"(?:([0-9a-f]{7})|n-20)/.exec('key:"abcc3584"') || [])[1] === 'abcc358');

    // ── ★ **내 자가 거짓 PASS 를 못으로 박고 있었다** ── (2026-12-03 · 근호 FAIL ①)
    //
    // 여기 있던 줄이 이것이었다 —
    //
    //     보다('공지 한 칸 지연(분해능 1)은 PASS 로 남는다',
    //       라이브판정(라이브, 'ddb4366', 거리, 1).판정 === 'PASS');
    //
    // **분해능 1 이면 내용을 안 보고 PASS** 를 주는 것을 자가 **지키고** 있었다.
    // 분해능은 공지 커밋이 아니라 **모든 커밋**을 세니, 저 줄은 「앱 코드 한 커밋이
    // 라이브에 없어도 PASS 여야 한다」를 못으로 박은 것이다. **자가 구멍을 지키면
    // 고치는 손이 자기 자에 걸린다.**
    //
    // 이제 **코드 자리 수로 가른다** — 봐주는 선이 아니라 잰 것이다.
    보다('★ 분해능 1 이어도 **코드 자리가 있으면** PASS 가 아니다 (READ)',
      라이브판정(라이브, 'ddb4366', 거리, 1, 1).판정 === 'READ');
    보다('★ 분해능 3(옛 정상지연)도 코드 자리가 있으면 READ 다',
      라이브판정(라이브, 'ddb4366', 거리, 3, 2).판정 === 'READ');
    보다('★ 코드 자리가 있으면 뒤처짐을 숫자로 돌리지 않는다',
      라이브판정(라이브, 'ddb4366', 거리, 3, 2).뒤처짐 === null);
    보다('창이 커도 **코드 자리 0** 이면 PASS 다 — 잰 것이다',
      라이브판정(라이브, 'ddb4366', 거리, 15, 0).판정 === 'PASS');
    보다('코드 자리를 **못 셌으면**(null) PASS 로 안 샌다',
      라이브판정(라이브, 'ddb4366', 거리, 15, null).판정 === 'READ');
    보다('★ 까닭을 판정이 들고 나온다 — 부르는 쪽이 글을 지어내지 않게',
      /글자 바뀐 자리 2개/.test(라이브판정(라이브, 'ddb4366', 거리, 3, 2).까닭 || '')
      && /앱 코드에 안 닿는다/.test(라이브판정(라이브, 'ddb4366', 거리, 15, 0).까닭 || ''));
    // ── ★ **모집단 축을 뒤집은 것** ── (12/3 · 근호가 거짓 PASS 꼴 넷을 받아냈다)
    //
    // 옛 `앱범위`(허락 목록)는 적지 않은 경로를 **조용히 PASS 쪽으로 흘렸다.**
    // 근호가 받아낸 넷을 **그대로 못으로 박는다** — 이 넷이 PASS 로 돌아가면 울어야
    // 한다. 그리고 `frontend/index.html` 은 옛 식에서 **한 번도 일한 적이 없었다**
    // (묶음 뒤 `\/` 를 요구해 `frontend/index.html/…` 만 걸렸다) — 그 꼴도 센다.
    {
      const 코드자리 = 코드자리들;   // ★ 몸통 한 벌을 그대로 쓴다 — 베끼면 안 운다
      const 넷 = ['frontend/index.html', 'frontend/vite.config.js', 'render.yaml', 'frontend/package.json'];
      보다('★ 근호가 받아낸 거짓 PASS 꼴 넷이 **코드 자리로 든다**',
        넷.every((f) => 코드자리([f]).length === 1));
      보다('★ 그 넷이면 판정이 READ 다 (「앱 코드에 안 닿는다」로 PASS 가 안 난다)',
        넷.every((f) => 라이브판정(['ddb4366'], 'ddb4366', { ddb4366: 1 }, 1, 코드자리([f]).length).판정 === 'READ'));
      보다('`frontend/index.html` 은 **옛 허락 목록에서 한 번도 안 걸렸다**(죽은 줄)',
        !/^(frontend\/(src|public|index\.html)|backend\/src)\//.test('frontend/index.html'));
      보다('자·일지·문서는 앱 밖이다 — 코드 자리로 안 든다',
        코드자리(['agents/jeongseok/inspect.cjs', 'README.md', 'scripts/lib/census.cjs',
          'backend/scripts/check-abuse.cjs', 'frontend/scripts/check-stale.cjs', 'docs/BUGS.md']).length === 0);
      보다('공지 산출물 다섯은 코드 자리가 아니다 (`생성물` 한 벌을 본다)',
        코드자리(생성물).length === 0 && 생성물.length === 5);
      보다('앱 코드는 코드 자리로 든다 (그물이 살아 있다)',
        코드자리(['frontend/src/pages/PrivacyPage.jsx', 'backend/src/routes/auth.js']).length === 2);
      // ★ 되돌려 — 옛 허락 목록을 그 자리에 다시 두면 넷이 **0개**로 세어진다
      const 옛범위 = (f) => /^(frontend\/(src|public|index\.html)|backend\/src)\//.test(f);
      보다('★ 되돌려: 옛 허락 목록은 그 넷을 코드 자리 0 으로 센다 (그래서 PASS 가 났다)',
        넷.every((f) => [f].filter((x) => 옛범위(x) && !공지물인가(x)).length === 0));
    }

    // ── ★ **누가 지은 커밋인가 — 꼬리표의 `(이름` 으로 가른다** ──
    //    (2026-12-04 · 근호 권고 · 「파일이 아니라 커밋 글의 이름으로 갈라라」)
    {
      보다('★ 내 꼬리표는 내 것이다',
        내글인가('fix(자): 뭘 고쳤다 (정석 · 근호 검수 대기)') === true
        && 내글인가('docs(검사): 글을 박는다 (정석)') === true);
      보다('★ **남이 내 이름을 글에 쓴 것은 내 것이 아니다** (느슨하면 여기서 샌다)',
        내글인가('fix(공지): 공지 문을 고친다 (벼림 · 정석 넘김)') === false
        && 내글인가('perf(로그인): 해시를 옮긴다 (벼림 · 정석이 FAIL 둘을 갈라 넘겼다)') === false);
      보다('남의 글은 남의 것이다',
        ['docs(일지): 12/3 칸 (벼림 · 총괄)', 'fix(UI): ✕ 과녁 (맵시)',
          'test(자): 빈 칸 넷 (근호)'].every((s) => 내글인가(s) === false));
      보다('빈 값·글자가 아닌 것은 내 것이 아니다',
        ['', null, undefined, 42].every((s) => 내글인가(s) === false));
      // ★ 되돌려 — `/정석/` 로 느슨하게 보면 **남이 내 이름을 쓴 글**이 내 것이 된다
      보다('★ 되돌려: `/정석/` 로 느슨하게 보면 「(벼림 · 정석 넘김)」이 내 것이 된다',
        /정석/.test('fix(공지): 공지 문을 고친다 (벼림 · 정석 넘김)') === true
        && 내글인가('fix(공지): 공지 문을 고친다 (벼림 · 정석 넘김)') === false);

      // ── ★ **「0건」과 「안 봤다」는 다르다** ── (근호가 받아냈다 · `3db72428` FAIL)
      //
      // 자름(성능 보호)이 걸리면 공유 자리를 아예 안 보는데, 첫 판은 그 바퀴의 0 을
      // **PASS** 로 줬다. 근호가 자름을 2로 줄여 재니 2건이 **1건**으로 줄고 「못 쟀다」
      // 류 말이 **하나도 없었다.** 이 자가 다른 두 자리에서 지키는 선이 여기만 빠졌다
      보다('섞인 것도 없고 못 본 것도 없으면 PASS 다', 담김판정(0, 0) === 'PASS');
      보다('섞인 것이 있으면 READ 다', 담김판정(2, 0) === 'READ');
      보다('★ **섞인 것이 0 이어도 못 본 커밋이 있으면 PASS 가 아니다** (눈먼 0)',
        담김판정(0, 1) === 'READ');
      보다('  둘 다 있어도 READ 다', 담김판정(1, 1) === 'READ');
      // ★ 되돌려 — 「섞인 수만 보면」 눈먼 0 이 PASS 로 샌다
      보다('★ 되돌려: 섞인 수만 보면 **못 본 커밋이 있는데 PASS** 가 난다',
        (((섞인수, 자른수) => (섞인수 ? 'READ' : 'PASS'))(0, 1)) === 'PASS'
        && 담김판정(0, 1) === 'READ');
    }

    // ── ★ **코드 자리인데 「글자」가 안 바뀐 것** ── (2026-12-04 · 정석)
    //
    // 자가 **경로로만** 세어 주석 커밋을 「코드 자리」로 적고 있었다. 파서로 가른다.
    // 못은 **저장소에 실제로 있는 커밋 쌍**으로 박는다 — 지어낸 글이 아니고, 그 판은
    // 영구히 남으니 다음 세션에도 같은 답이 나온다.
    {
      const 앞 = '742d314';
      const 뒤 = '95c7846';
      보다('★ 주석만 바뀐 자리는 **글자 안 바뀜**이다 (`password.js` · 뼈 2181자 ↔ 2181자)',
        글자바뀌었나(앞, 뒤, 'backend/src/utils/password.js') === false);
      보다('★ 코드가 바뀐 자리는 **글자 바뀜**이다 (`HackingSecurityPanel.jsx` · 종류 둘)',
        글자바뀌었나(앞, 뒤, 'frontend/src/components/HackingSecurityPanel.jsx') === true);
      보다('`scripts` 칸만 늘어난 `package.json` 은 글자 안 바뀜이다 (자 등록 한 줄)',
        글자바뀌었나('507e9a5', '636031a', 'backend/package.json') === false);
      // ★ **비대칭** — 못 가르는 꼴은 **남는다**(글자 있음 쪽). 그래서 거짓 PASS 가 안 난다
      보다('★ yaml 은 **못 가른다** → `null` (PASS 쪽으로 안 샌다)',
        글자바뀌었나('8438b76', '8c2fcef', 'render.yaml') === null);
      보다('★ 없는 파일도 `null` 이다 (생겼거나 사라진 자리는 모른다)',
        글자바뀌었나(앞, 뒤, 'frontend/src/없는파일.jsx') === null);
      // ★ 셋을 **한 창에서** 본다 — 판 쌍을 섞으면 못이 거짓이 된다(처음에 `render.yaml`
      // 을 넣었는데 이 창에서는 그 파일이 **안 바뀌어** `false`(빠짐)였다. 내 못이 틀렸다)
      보다('걸러내기가 **코드 자리를 줄인다** — 셋 중 둘만 남는다',
        글자자리들(앞, 뒤, ['backend/src/utils/password.js',
          'frontend/src/components/HackingSecurityPanel.jsx',
          'frontend/src/없는파일.jsx']).length === 2);
      보다('  ★ 남은 둘에 **못 가른 것**이 든다 (비대칭이 셈에 실제로 보인다)',
        글자자리들(앞, 뒤, ['backend/src/utils/password.js',
          'frontend/src/없는파일.jsx']).join() === 'frontend/src/없는파일.jsx');
      보다('★ 창이 40 자리를 넘으면 안 가른다 (`null` — git 을 여든 번 안 부른다)',
        글자자리들(앞, 뒤, new Array(41).fill('backend/src/utils/password.js')) === null);
      // ── ★ 되돌려 ──
      // 비대칭을 뒤집어 「못 가르면 글자 없음」으로 하면 `render.yaml` 이 셈에서
      // 사라지고 **글자 자리 0 → PASS** 가 난다. 그것이 거짓 PASS 다 — 12/1·12/3 에
      // 두 번 밟은 바로 그 꼴이다. 이 못이 그 길을 막는다
      const 못가름 = ['frontend/src/없는파일.jsx'];
      const 뒤집은 = (ㅍ) => ㅍ.filter((f) => 글자바뀌었나(앞, 뒤, f) === true);
      보다('★ 되돌려: 「못 가르면 글자 없음」으로 뒤집으면 그 자리가 빠져 **PASS** 가 난다',
        뒤집은(못가름).length === 0
        && 라이브판정(['ddb4366'], 'ddb4366', { ddb4366: 1 }, 1, 뒤집은(못가름).length).판정 === 'PASS');
      보다('  바른 쪽은 같은 자리에서 **READ** 다 (못 가른 것을 들고 있다)',
        라이브판정(['ddb4366'], 'ddb4366', { ddb4366: 1 }, 1,
          글자자리들(앞, 뒤, 못가름).length).판정 === 'READ');
    }

    // ── ★ **미커밋에 담을 것이 있나 — 해시로 가른다** ── (2026-12-04 · 정석)
    //
    // 창 넷이 세션마다 `git status` 의 `M` 을 두고 「내 것인가」를 서로에게 물었다.
    // 가르는 손은 **blob 해시**다. 못은 **비대칭**을 지킨다 — 못 가르면 「담을 것
    // 있음」이고, 그쪽으로 기울어야 **남의 미커밋이 「없다」로 안 덮인다.**
    {
      const 가 = 'a'.repeat(40);
      const 나 = 'b'.repeat(40);
      보다('★ 해시가 같으면 담을 것이 없다', 해시같나(가, 가) === true);
      보다('★ 해시가 다르면 담을 것이 있다', 해시같나(가, 나) === false);
      보다('★ 빈 글자는 **못 가른 것** — 담을 것 있음쪽이다 (남의 것을 안 덮는다)',
        해시같나('', '') === false && 해시같나(가, '') === false && 해시같나('', 가) === false);
      보다('★ `null`·`undefined` 도 담을 것 있음쪽이다',
        해시같나(null, null) === false && 해시같나(undefined, 가) === false);
      보다('짧은 해시(7자)는 못 가른 것으로 본다 — 두 꼴을 섞어 재지 않는다',
        해시같나('a'.repeat(7), 'a'.repeat(7)) === false);
      보다('대문자 해시도 못 가른 것이다 (git 은 소문자로 낸다)',
        해시같나('A'.repeat(40), 'A'.repeat(40)) === false);
      // ★ 되돌려 — 「빈 글자면 같다」로 느슨하게 풀면 **해시를 못 읽은 자리가 전부
      // 「담을 것 없음」**이 된다. 그러면 남의 미커밋이 판에서 사라진다
      const 느슨 = (ㄱ, ㄴ) => ㄱ === ㄴ;
      보다('★ 되돌려: 느슨하게 풀면 빈 글자 둘이 **「담을 것 없음」**이 된다 (거짓)',
        느슨('', '') === true && 해시같나('', '') === false);
    }

    // ── ★ **`scripts` 칸을 통째로 비키면 라이브 변화가 비켜진다** ──
    //    (2026-12-04 · 정석 · **근호가 커밋을 만들어 받아냈다** · `c7da212` FAIL)
    //
    // 근호가 딴 작업나무에서 `backend/package.json` 의 `start` 를
    // `--max-old-space-size=320` → `256` 으로 바꾼 **커밋**을 만들어 먹였더니, 이 자가
    // 「주석·`scripts` 칸만 1개 — **라이브에 과녁이 없다**」로 비켰다. 내가 이 자를
    // 세울 때 「`scripts` 안에 라이브에 닿는 것이 들어가는 날」을 스스로 적어 뒀는데,
    // **그 날이 오늘이 아니라 이미 지나 있었다.**
    //
    // ★ 미커밋으로는 안 재진다 — 이 자는 `build.json 판..HEAD` 의 **커밋된 창**을 본다.
    // 근호의 1판이 미커밋으로 먹여 과녁을 못 집었다. **되돌려는 커밋으로 먹인다.**
    {
      보다('★ `start` 줄은 자 등록이 아니다 — **견준다** (근호가 먹인 그 줄)',
        자등록인가('node --max-old-space-size=320 --optimize-for-size src/index.js') === false);
      보다('자 등록 한 줄은 비킨다', 자등록인가('node scripts/check-window.cjs') === true);
      보다('자 묶음(`&&` 로 이은 것)도 비킨다',
        자등록인가('node scripts/check-odd-api.cjs && node scripts/check-shield.cjs') === true);
      보다('★ 자와 빌드가 **섞이면 견준다** (하나라도 다른 명령이 끼면 안 비킨다)',
        자등록인가('node scripts/check-foo.cjs && npm run build') === false);
      보다('관문·생성기·빌드는 견준다',
        ['node ../scripts/run-checks.cjs', 'node scripts/gen-changelog.mjs', 'vite build']
          .every((v) => 자등록인가(v) === false));
      보다('빈 값·글자가 아닌 것은 비키지 않는다',
        ['', '   ', null, undefined, 42, {}].every((v) => 자등록인가(v) === false));
      // ★ 닿는 열쇠는 **`render.yaml` 에서 끌어온 것**이다 — 목록을 여기 베끼면
      // 자가 제 사본을 보게 되고, `render.yaml` 이 바뀌어도 자만 모른다
      보다('★ 닿는 열쇠를 `render.yaml` 에서 끌어왔다 (`npm install` · `npm run build`)',
        (() => { const s = 닿는열쇠(); return !!s && s.has('postinstall') && s.has('build') && s.has('prebuild'); })());
      // ★ **주석 안 `npm run …` 은 안 끌어온다** (근호가 받아낸 그 자리 · `render.yaml:121`)
      보다('★ 주석 안 `npm run …` 은 **안 끌어온다** (`oauth` 가 그렇게 들어와 있었다)',
        (() => { const s = 닿는열쇠(); return !!s && !s.has('oauth'); })());
      보다('  그래서 순수 자 등록(`"oauth": "node scripts/check-oauth.cjs"`)은 비켜진다',
        JSON깎기('{"scripts":{"oauth":"node scripts/check-oauth.cjs"}}')
        === JSON깎기('{"scripts":{"oauth":"node scripts/check-oauth2.cjs"}}'));
      // ★ 되돌려 — 주석을 안 걷으면 그 열쇠가 들어와 **거짓 경보**가 난다
      보다('★ 되돌려: 주석을 안 걷으면 주석 안 `npm run X` 가 끌려온다',
        (() => {
          const 가짜 = '    # (`npm run 되돌려시험` 이 돈다)\n    buildCommand: npm install\n';
          const 식 = /npm\s+run\s+([\w가-힣:.-]+)/g;
          const 안걷음 = new Set([...가짜.matchAll(식)].map((m) => m[1]));
          const 걷음 = new Set([...가짜.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
            .matchAll(식)].map((m) => m[1]));
          return 안걷음.has('되돌려시험') && !걷음.has('되돌려시험');
        })());
      // ★ **한글 열쇠를 끌어온다** — 실재한다(`backend/package.json` 의 `"오류"`)
      보다('★ 한글 `npm run` 열쇠도 끌어온다 (`\\w` 는 ASCII 뿐이라 못 봤다)',
        (() => {
          const 가짜 = '    buildCommand: npm run 오류 && npm install\n';
          const 끌 = new Set([...가짜.matchAll(/npm\s+run\s+([\w가-힣:.-]+)/g)].map((m) => m[1]));
          const 옛 = new Set([...가짜.matchAll(/npm\s+run\s+([\w:.-]+)/g)].map((m) => m[1]));
          return 끌.has('오류') && !옛.has('오류');   // ★ 되돌려가 같은 줄에 있다
        })());
      보다('★ 빌드 열쇠는 **이름으로** 막는다 — 값이 자 등록처럼 보여도',
        JSON깎기('{"scripts":{"prebuild":"node scripts/check-foo.cjs"}}')
        !== JSON깎기('{"scripts":{"prebuild":"node scripts/check-bar.cjs"}}'));
      보다('  자·개발용 열쇠는 **그대로 비켜진다** (거꾸로도 잰다 · 근호 검수 ⑵)',
        JSON깎기('{"scripts":{"check":"node scripts/check-a.cjs"}}')
        === JSON깎기('{"scripts":{"check":"node scripts/check-b.cjs"}}'));
      // ── ★ 되돌려 — 근호의 재현을 자로 굳힌다 ──
      const 램 = (n) => JSON.stringify({
        name: 'b',
        scripts: { start: `node --max-old-space-size=${n} src/index.js`, window: 'node scripts/check-window.cjs' },
      });
      const 옛깎기 = (글) => { const o = JSON.parse(글); delete o.scripts; return JSON.stringify(o); };
      보다('★ 되돌려: `delete o.scripts` 는 램 한도 **320→256 을 못 본다** (그 거짓 PASS 다)',
        옛깎기(램(320)) === 옛깎기(램(256)));
      보다('  지금 꼴은 그것을 **본다**', JSON깎기(램(320)) !== JSON깎기(램(256)));
      보다('  그러면서 **자 등록만 늘어난 것은 안 본다** (비킴이 살아 있다)',
        JSON깎기('{"name":"b","scripts":{"a":"node scripts/check-a.cjs"}}')
        === JSON깎기('{"name":"b","scripts":{"a":"node scripts/check-a.cjs","b":"node scripts/check-b.cjs"}}'));
    }

    // ── ★ **먹힌 백슬래시 자** ── (12/3 · 근호가 류를 열었다)
    //
    // 울어야 하는 셋 · 조용해야 하는 넷을 먹인다. **조용해야 하는 쪽이 더 중요하다** —
    // 첫 판은 글자열을 정규식으로 읽어 **거짓 126건**을 냈다.
    {
      const r = 먹힌escape.훑기(먹힌escape.가짜식);
      const 꼴 = (이름) => r.걸린것.filter((h) => h.자리.startsWith(이름)).length;
      보다('먹힌 `.cjs` 를 잡는다 (근호가 찾은 그 꼴)', 꼴('가짜/먹힌점') === 1);
      보다('먹힌 `.json` 을 잡는다', 꼴('가짜/먹힌판') === 1);
      보다('먹혀 글자가 된 `d+` 를 잡는다', 꼴('가짜/먹힌숫자') === 1);
      보다('제대로 쓴 식은 **조용하다**', 꼴('가짜/제대로') === 0);
      보다('★ **글자열** 안의 `.cjs` 는 조용하다 (첫 판이 거짓 126건을 낸 자리)', 꼴('가짜/글자열') === 0);
      보다('★ **주석** 안의 식은 조용하다', 꼴('가짜/주석') === 0);
      보다('글자 묶음(`[.]`·`[ds]`) 안은 조용하다', 꼴('가짜/묶음안') === 0);
      보다('걸린 수는 **셋**이다 — 그물 셈이 그대로다', r.걸린것.length === 3);
      보다('식을 **읽기는 했다** (정규식 0개면 0건이 거짓이다)', r.식수 >= 7);
    }

    보다('★ 되돌려: 옛 봐주는 선(분해능 ≤3 이면 PASS)은 이 자리에서 PASS 를 낸다',
      (((구, ) => (구 != null && 구 <= 정상지연) ? 'PASS' : 'READ'))(3) === 'PASS');

    // ★ 되돌려 — 옛 셈(`if (있나) return { 판정:'PASS', 뒤처짐:0 }`)을 그 자리에 다시
    // 두면 이 넷이 다 무너지는지 본다. 자가 장식이 아닌지 보는 자리다
    const 옛셈 = (라이브열쇠, head판) => (라이브열쇠.includes(head판)
      ? { 판정: 'PASS', 뒤처짐: 0 } : { 판정: 'FAIL', 뒤처짐: null });
    const o = 옛셈(라이브, 'ddb4366');
    보다('★ 되돌려: 옛 셈은 이 자리에서 PASS·0 을 낸다 (그래서 FAIL 이어야 한다)',
      o.판정 === 'PASS' && o.뒤처짐 === 0);
  }

  const 진 = 판.filter(([, ok]) => !ok);
  말(진.length ? `되돌려: ${진.length}건이 안 잡힌다 — 자가 거짓이다` : `되돌려: ${판.length}건 전부 잡는다`);
  return { 총수: 판.length, 진수: 진.length, 진이름: 진.map(([n]) => n) };
}

const 먹힌escape = require('./eaten-escape.cjs');
const readJSON = (s) => { try { return JSON.parse(s); } catch { return null; } };
const live = async (p) => {
  if (OFFLINE) return null;
  try {
    const r = await fetch(LIVE + p, { signal: AbortSignal.timeout(20000) });
    return { status: r.status, text: await r.text(), type: r.headers.get('content-type') || '' };
  } catch (e) { return { status: 0, text: '', type: '', err: String(e.message || e) }; }
};

// ── 생성물 목록 ──
//
// **미커밋을 결함으로 세지 않는다** (2026-11-09 고침). 처음 판은 그렇게 셌는데 틀렸다 —
// 까닭 둘이다.
//
//   · 배포가 이것을 **다시 만든다.** `render.yaml` 의 `buildCommand` 가 `npm run build`
//     이고 그 `prebuild` 가 `gen-feed.mjs` 를 돌린다. 커밋된 본문은 애초에 실리지 않는다
//   · 공지 피드는 **커밋 해시로 열쇠를 매긴다.** 커밋은 제 해시를 제 안에 담을 수 없으니
//     커밋 N 의 줄은 N+1 에 실린다 — 빌드를 한 번 돌리면 **정상적으로** 더러워진다
//
// 그래서 더러운 것은 **적어만 둔다**(READ). 진짜로 깨져야 하는 자는 아래 「HEAD 짝」이다 —
// 그것이 어긋나면 한쪽만 커밋된 것이고, 사람이 눌러도 본문이 안 오는 줄이 생긴다.
// ── ★ **공지 산출물이 한 파일 안에서 넷과 다섯으로 갈려 있었다** ── (12/3 · 근호 FAIL ②)
//
// 이 배열은 **넷**이었고 `frontend/src/data/build.json` 이 **없었다.** 그런데 같은
// 파일 아래쪽 「라이브가 HEAD 인가」의 `공지물` 정규식은 **다섯**을 적었다
// (`build` 포함). 그래서 섹션 1 「대조」는 **`build.json` 이 HEAD 와 같은지,
// 커밋에 담겼는지를 아예 안 봤다** — ★ **그 파일이 바로 오늘 버그의 원인이었다.**
// 자가 재는 다섯 중 **원인이 된 하나만 자 밖에** 있었다. 오늘 아침 출력에 생성물
// 줄이 넷만 뜬 것이 그 자취다.
//
// 같은 다섯을 **두 벌로 적었고 한 벌만 고쳐진** 것이다 — `a085034`(주석 걷기가
// 두 벌) 와 같은 류다. 그래서 **한 자리에서만 적는다**: 아래 배열이 원본이고,
// 「공지 산출물인가」는 **이 배열만 본다**(`공지물인가()`).
const 생성물 = [
  'frontend/src/data/feedIndex.json',
  'frontend/public/feed-detail.json',
  'frontend/src/data/feedList.json',
  'frontend/src/data/changelog.json',
  'frontend/src/data/build.json',
];

/** 「이 파일이 공지 산출물인가」 — **`생성물` 배열 하나만 본다.**
 *
 * 정규식으로 지어 쓰려다 식을 꼬았다(`node --check` 가 잡았다). `git diff
 * --name-only` 가 주는 것은 **저장소 기준 경로 그대로**라 정규식이 애초에
 * 필요 없다 — 글자를 견주면 된다. **식을 안 쓰면 식이 어긋날 일도 없다.** */
const 공지물인가 = (f) => 생성물.includes(f);

// ── ★ **「이 변화가 앱 코드에 닿는가」는 한 벌로 세운다** ── (12/3 · 되돌려가 잡았다)
//
// 처음에는 이 식을 `실물()` 안에 두고 **자에도 똑같이 한 벌 더 적었다.** 그랬더니
// **실물의 축을 옛 허락 목록으로 되돌려도 자가 안 울었다** — 자가 제 사본을 보고
// 있었으니 당연하다. [[ruler-copies-now]] 그 류를 **되돌려를 돌리다 내 손에서**
// 다시 냈다. `a085034`(주석 걷기가 두 벌) 와 같은 꼴이다.
//
// 축은 **비킴 목록**이다(허락 목록이 아니다). 허락 목록은 적지 않은 경로가 생기면
// 조용히 PASS 로 샌다 — 근호가 옛 식에서 거짓 PASS 꼴 넷을 받아냈다
// (`index.html` · `vite.config.js` · `render.yaml` · `frontend/package.json`).
// **모르는 새 경로의 기본값은 PASS 가 아니라 READ** 다.
const 앱밖인가 = (f) => /^(agents\/|docs\/|README|\.github\/|scripts\/|[\w.-]+\/scripts\/)/.test(f);
/** 창 안 파일 중 **앱 코드에 닿는 것**. 공지 산출물은 코드가 아니다 */
// ── ★ **`scripts` 칸을 통째로 비키면 빌드가 비켜진다** ── (2026-12-04 · 정석)
//
// 아래 `글자바뀌었나` 의 JSON 갈래가 `delete o.scripts` 로 **칸 전체**를 비켰다.
// 자를 등록하는 줄은 라이브에 안 닿으니 맞는 뜻인데, **그 칸에는 라이브에 닿는
// 열쇠도 산다.** `render.yaml` 을 읽어 쟀다 —
//
//     buildCommand: cd frontend && npm install && npm run build && cd ../backend && npm install
//     startCommand: cd backend && node --max-old-space-size=320 … src/index.js
//
// ★ **`start` 는 안 쓴다** — `startCommand` 가 `node` 를 직접 부른다(내가 근호에게
// 「Render 가 `start` 를 쓴다」고 말했는데 **틀렸다.** 재서 철회한다). 그러나
// `npm install` 과 `npm run build` 는 쓰므로 **`build` · `prebuild` · `postinstall` ·
// `preinstall` · `prepare` 는 라이브에 닿는다.** 그것이 바뀐 커밋을 「글자 안 바뀜」
// 으로 세면 **거짓 PASS** 다.
//
// 그래서 두 겹으로 좁힌다 —
//   ⑴ **값이 자 등록 꼴**(`node …scripts/check-*.cjs` 들만, `&&` 로 이은 묶음 포함)
//      인 항목만 비킨다. 하나라도 다른 명령이 끼면 **견준다**
//   ⑵ 그래도 **빌드 열쇠는 이름으로 막는다** — 값이 자 등록처럼 보여도 비키지 않는다
//      (`prebuild` 에 자를 걸어 두면 그것은 **빌드를 막는 자**이고 라이브에 닿는다)
// ── ★ **닿는 열쇠를 목록으로 박지 않는다 — `render.yaml` 에서 끌어온다** ──
//    (2026-12-04 · 근호 권고)
//
// 처음에는 `['build','prebuild','postinstall',…]` 로 **적어** 뒀다. 근호가 그 길을
// 짚었다: 「**목록으로 박지 말고 `render.yaml` 이 실제로 부르는 것에서 끌어와라** —
// 목록을 적는 길은 또 잊는다(오늘 우리 둘이 그걸로 틀렸다)」. 맞는 말이다.
// 「이름을 하나 더 적는」 길은 이 집에서 **다섯 번** 났고, 오늘 공지 꼬리표(`자`)에서
// 또 났다.
//
// 끌어오는 법 — `render.yaml` 의 명령 글에서
//   · `npm install` / `npm ci`  → `preinstall` · `install` · `postinstall` · `prepare`
//   · `npm run X`               → `X` · `preX` · `postX`
//   · `npm start` 류             → 그 열쇠와 `pre`/`post`
//
// ★ **`start` 는 이 집합에 안 든다** — `startCommand` 가 `node` 를 직접 부르기
// 때문이다(근호에게 「Render 가 `start` 를 쓴다」고 한 내 말은 **철회한다**).
// 그래도 `start` 의 **값**은 자 등록 꼴이 아니므로 `자등록인가` 가 false 를 내어
// **그 줄은 그대로 견준다** — 근호가 먹인 램 320→256 이 그렇게 잡힌다.
//
// ★★ **못 읽으면 `null` 이고, 그때는 `scripts` 를 아예 안 비킨다.** 비대칭이 여기도
// 선다 — 자가 모르는 만큼 「글자 있음」 쪽으로 기운다
let _닿는열쇠 = undefined;
function 닿는열쇠() {
  if (_닿는열쇠 !== undefined) return _닿는열쇠;
  _닿는열쇠 = null;
  try {
    const 날 = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
    // ── ★ **주석을 먼저 걷는다** ── (2026-12-04 · 근호가 받아냈다 · `52fdad7` FAIL)
    //
    // `render.yaml:121` 은 **주석 줄**이다 —
    //
    //     # 넷 다 **길은 코드에 살아 있다**(`npm run oauth` 가 끝까지 돌려본다).
    //
    // 첫 판이 주석을 안 가려 **`oauth` 가 「라이브에 닿는 열쇠」로 들어갔다.** 그래서
    // `backend/package.json` 의 `"oauth": "node scripts/check-oauth.cjs"`(**순수 자
    // 등록**) 한 줄을 바꾸면 「글자 바뀐 자리」가 **1 → 2** 로 늘었다(근호가 재서 봤다).
    //
    // ★ **거짓 PASS 는 아니지만 거짓 경보다** — 자용 열쇠를 건드리는 커밋마다
    // 「라이브에 안 들었다」가 떠서 사람이 **헛되게 라이브 조각을 뒤진다.** 이 자의
    // 비대칭은 「모르면 견준다」인데, 여기서는 **아는 것을 모른다고 적는** 쪽이라
    // 비대칭의 값이 아니라 그냥 낭비다.
    //
    // 걷는 법 — 줄 앞이 공백+`#` 이면 **줄을 버리고**, 아니면 `#` 앞까지만 본다.
    // (따옴표 안 `#` 은 지금 이 파일에 없다 — 근호와 내가 둘 다 봤다. 생기는 날
    // 이 줄을 다시 읽어라: 그때는 `#` 앞을 자르는 쪽이 명령을 잘라 **덜 끌어오고**,
    // 덜 끌어오면 그 열쇠를 **견주는** 쪽으로 기운다 — 안전한 방향이다)
    const y = 날.split('\n')
      .filter((l) => !/^\s*#/.test(l))
      .map((l) => (l.includes('#') ? l.slice(0, l.indexOf('#')) : l))
      .join('\n');
    const s = new Set();
    if (/npm\s+(?:install|ci)\b/.test(y)) {
      for (const k of ['preinstall', 'install', 'postinstall', 'prepare']) s.add(k);
    }
    // ★ **한글 열쇠를 끌어온다** — `\w` 는 ASCII 뿐이라 `npm run 오류` 를 못 봤다.
    // 내 되돌려 못이 그것을 찾아냈다(가짜에 한글 이름을 먹였더니 안 잡혔다).
    // 실재한다: `backend/package.json` 에 `"오류"`(근호 전담 `npm run 오류`)가 있고,
    // 이 집은 **자 파일 이름엔 한글을 안 쓰지만 `scripts` 열쇠엔 쓴다.** 지금
    // `render.yaml` 이 한글 `npm run` 을 안 부르지만, **부르는 날 그 열쇠가 조용히
    // 비켜진다** — 거짓 PASS 갈래다
    for (const m of y.matchAll(/npm\s+run\s+([\w가-힣:.-]+)/g)) {
      s.add(m[1]); s.add('pre' + m[1]); s.add('post' + m[1]);
    }
    for (const m of y.matchAll(/npm\s+(start|test|stop|restart)\b/g)) {
      s.add(m[1]); s.add('pre' + m[1]); s.add('post' + m[1]);
    }
    if (s.size) _닿는열쇠 = s;      // 하나도 못 끌어왔으면 `null` 로 둔다 (안 비킨다)
  } catch { /* 못 읽으면 null */ }
  return _닿는열쇠;
}
/** 값이 **자 등록**뿐인가 — `node (…/)?scripts/check-….cjs` 들을 `&&` 로 이은 것 */
const 자등록인가 = (값) => {
  if (typeof 값 !== 'string' || !값.trim()) return false;
  const 조각들 = 값.split('&&').map((x) => x.trim()).filter(Boolean);
  if (!조각들.length) return false;
  return 조각들.every((x) => {
    const 토큰 = x.split(' ').filter(Boolean);
    if (토큰.length < 2 || 토큰[0] !== 'node') return false;
    const 길 = 토큰[1];
    const 자리 = (길.startsWith('scripts/check-') || 길.includes('/scripts/check-'));
    return 자리 && 길.endsWith('.cjs');
  });
};

/**
 * `package.json` 류에서 **자 등록 줄만 걷어낸** 꼴. 견줄 때 쓴다.
 *
 * ★ **몸통 한 벌이다** — 자기점검도 이것을 부른다. 자 안에 사본을 적으면 몸통을
 * 되돌려도 자는 제 사본을 보니 **되돌려가 안 운다**(12/3 에 창 넷이 각자 밟았다)
 */
function JSON깎기(글) {
  const o = JSON.parse(글);
  if (o && o.scripts && typeof o.scripts === 'object') {
    const 닿 = 닿는열쇠();
    if (닿 == null) return JSON.stringify(o);     // ★ 못 끌어왔으면 **아예 안 비킨다**
    const 남긴다 = {};
    for (const [k, v] of Object.entries(o.scripts)) {
      if (닿.has(k) || !자등록인가(v)) 남긴다[k] = v;   // ★ 비키는 쪽이 좁다
    }
    o.scripts = 남긴다;
  }
  return JSON.stringify(o);
}

/**
 * 그 커밋 글이 **내 글**인가 — 꼬리표의 `(정석…` 으로 가른다.
 *
 * ★ `/정석/` 로 느슨하게 보면 **남이 내 이름을 글에 쓴 것**까지 내 것으로 센다
 * (`(벼림 · 정석 넘김)` · `(벼림 · 정석이 FAIL 둘을 갈라 넘겼다)`). 이 집 관습은
 * 꼬리에 **`(누가)`** 를 적는 것이고, 그 여는 괄호까지 보면 지은 사람만 남는다
 */
const 내글인가 = (제목) => /\(정석/.test(String(제목 || ''));

/**
 * 「내 방이 남의 글로 담겼나」의 판정 — **섞인 것이 0 이어도 못 본 커밋이 있으면
 * PASS 가 아니다.**
 *
 * ★ 이 집의 선이다: 「0건」과 「안 봤다」는 다르다. 자름(성능 보호)이 걸린 커밋은
 * 공유 자리를 아예 안 보므로, 그 바퀴의 0 은 **잰 0 이 아니다**
 */
const 담김판정 = (섞인수, 자른수) => (섞인수 || 자른수 ? 'READ' : 'PASS');

/**
 * 작업트리 blob 해시 ↔ index 해시 — **같으면 담을 것이 없다**(stat 만 어긋났다).
 *
 * ★ 못 가르면 `false` 다 — 「담을 것 있음」쪽에 둔다. 「없다」를 넓게 말하면
 * **남의 미커밋을 덮는다.** 빈 글자·짧은 해시는 둘 다 못 가른 것으로 본다
 */
const 해시같나 = (트리, 색인) => (
  typeof 트리 === 'string' && typeof 색인 === 'string'
  && /^[0-9a-f]{40}$/.test(트리) && /^[0-9a-f]{40}$/.test(색인)
  && 트리 === 색인
);

const 코드자리들 = (창파일) => 창파일.filter((f) => !앱밖인가(f) && !공지물인가(f));

// ── ★ **코드 자리인데 「글자」가 안 바뀐 것** ── (2026-12-04 · 정석)
//
// 위 `코드자리들` 은 **경로로만** 가른다. 그래서 주석만 고친 커밋도 「코드 자리」로
// 센다 — 12/4 에 그 꼴이 났다. 창 `742d314..60e43ed` 의 코드 자리 셋 중 —
//
//     backend/src/utils/password.js          **주석만** (뼈 2181자 ↔ 2181자)
//     backend/package.json                   `scripts` 칸 한 줄 (자 등록)
//     frontend/…/HackingSecurityPanel.jsx    **코드** (종류 둘이 늘었다)
//
// **라이브 동작에 닿는 것은 하나**인데 자는 셋이라 적었다. 읽는 사람이 세 자리를
// 라이브 조각에서 글자로 뒤져야 한다 — 둘은 뒤져도 과녁이 없다.
//
// ★ **거짓 PASS 갈래가 바로 여기 있다.** `scripts/lib/census.cjs` 의 `알맹이`(주석
// 걷기) 머리글이 그것을 미리 적어 뒀다 — 「`알맹이` 를 다른 판정이 쓰게 되면 거짓
// PASS 갈래가 열린다. 그때 이 줄을 다시 읽어라」. 걷기는 글을 **잘라내기만** 하므로
// **더 많이 걷히면 두 판이 같아 보인다** → 「안 닿는다」로 적고 PASS. 그래서
// **걷기로는 안 가른다.** 그 줄을 읽고 길을 돌렸다.
//
// 대신 **파서**로 가른다 — `esbuild.transformSync(minify)` 의 결과(뼈)를 견준다.
// 토큰 수준이라 주석·공백만 다르면 **정확히 같고**, 글자가 하나 바뀌면 다르다.
//
// ★ **비대칭을 선으로 박는다 — 못 가르면 「글자 있다」다.** 파서가 없거나(esbuild
// 미설치) 던지거나 갈래를 모르는 꼴(yaml·html·그림)은 **그대로 코드 자리로 남긴다.**
// 그러면 자가 모르는 만큼 READ 쪽으로 기울고 **거짓 PASS 는 안 난다.** 퇴화도
// 안전하다 — esbuild 가 없으면 이 자는 12/3 판과 **똑같이** 움직인다.
const 뼈갈래 = { '.js': 'js', '.jsx': 'jsx', '.mjs': 'js', '.cjs': 'js', '.ts': 'ts', '.tsx': 'tsx' };
let _esbuild = undefined;
function esbuild얻기() {
  if (_esbuild !== undefined) return _esbuild;
  _esbuild = null;
  // ── ★ **작업나무에는 `node_modules` 가 없다** ── (2026-12-04 · 정석)
  //
  // 근호가 되돌려를 **작업나무**(`git worktree add`)에서 잰다 — 미커밋으로는 이 자를
  // 못 재기 때문이다(커밋된 창을 본다). 그런데 작업나무에는 `frontend/node_modules`
  // 가 **없어서** esbuild 를 못 찾고, 비대칭대로 **못 넷이 울었다**(「통과 69 ·
  // 안 잡히는 것 4」). ★ **조용히 기운 것이 아니라 운 것**이라 그 자체는 맞게 섰다 —
  // 그래도 **검수하는 사람이 매번 그 넷을 손으로 걸러야** 한다.
  //
  // 그래서 **본 트리 쪽도 찾는다.** `git rev-parse --git-common-dir` 가 공유 저장소의
  // `.git` 을 가리키고, 그 부모가 본 트리다(작업나무에서도 이 값은 본 트리를 가리킨다).
  const 자리들 = [path.join(ROOT, 'frontend/node_modules/esbuild')];
  const 공통 = git('rev-parse', '--git-common-dir');
  if (공통 && 공통.trim()) {
    const 본트리 = path.resolve(ROOT, 공통.trim(), '..');
    if (본트리 !== ROOT) 자리들.push(path.join(본트리, 'frontend/node_modules/esbuild'));
  }
  for (const p of 자리들) {
    try { _esbuild = require(p); break; }
    catch { /* 다음 자리 */ }
  }
  // 둘 다 없으면 `null` — 안 가른다. 코드 자리로 남는다 (거짓 PASS 쪽이 아니다)
  return _esbuild;
}

/**
 * 두 판 사이에서 그 파일의 **글자(토큰)가 바뀌었나.**
 *
 *   `true`  바뀌었다
 *   `false` 안 바뀌었다 — 주석·공백·`scripts` 칸만
 *   `null`  **못 갈랐다** (부르는 쪽은 이것을 `true` 와 같이 다룬다)
 */
function 글자바뀌었나(앞판, 뒤판, f) {
  // ★ `git` 한 벌은 stderr 를 화면에 흘린다. 여기서는 **없는 파일을 일부러**
  // 묻는다(자기점검의 `null` 못) — 그때마다 `fatal:` 두 줄이 판에 끼어 **FAIL 처럼
  // 보인다.** 그래서 이 자리만 stderr 를 삼킨다. 삼키는 것은 **화면뿐**이고, 실패는
  // 그대로 `null` 로 올라간다 — 조용한 실패가 아니다
  const 판글 = (판) => {
    try {
      return execFileSync('git', ['show', `${판}:${f}`],
        { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { return null; }
  };
  const 앞 = 판글(앞판);
  const 뒤 = 판글(뒤판);
  if (앞 == null || 뒤 == null) return null;   // 생겼거나 사라진 파일 — 못 가른다
  if (앞 === 뒤) return false;                  // 날글이 같다 (창 안에서 갔다 왔다)
  const ext = path.extname(f).toLowerCase();
  if (뼈갈래[ext]) {
    const es = esbuild얻기();
    if (!es) return null;
    try {
      const 뼈 = (글) => es.transformSync(글, {
        loader: 뼈갈래[ext], minify: true, legalComments: 'none',
      }).code;
      return 뼈(앞) !== 뼈(뒤);
    } catch { return null; }                    // 파싱 못 하면 **모른다**
  }
  // ★ JSON 은 `scripts` 칸 **하나만** 비킨다. 자를 등록하는 줄은 라이브 동작에
  // 안 닿는다. 그러나 `dependencies` 는 **닿으므로 그대로 견준다**
  if (ext === '.json') {
    try {
      return JSON깎기(앞) !== JSON깎기(뒤);   // ★ 몸통 한 벌을 부른다 (사본 금지)
    } catch { return null; }
  }
  return null;                                  // yaml · html · 그림 — 못 가른다
}

/**
 * 코드 자리 중 **글자가 바뀐 것**(+ **못 가른 것**)만. 상한을 넘으면 `null`.
 *
 * ★ `!== false` 다 — `null`(못 가름)을 남기는 것이 위 비대칭이다.
 */
function 글자자리들(앞판, 뒤판, 코드자리) {
  if (!Array.isArray(코드자리)) return null;
  if (코드자리.length > 40) return null;        // 창이 크면 git 을 여든 번 부르지 않는다
  return 코드자리.filter((f) => 글자바뀌었나(앞판, 뒤판, f) !== false);
}


// ─── 1. 대조 ──────────────────────────────────────────────────────────────
function 대조() {
  say('\n── 1. 대조 — 작업 트리 ↔ HEAD ↔ 라이브 ──');

  const status = git('status', '--porcelain') || '';
  const 더러운 = status.split('\n').map(l => l.slice(3).trim()).filter(Boolean);

  for (const f of 생성물) {
    if (!fs.existsSync(path.join(ROOT, f))) { add('대조', `생성물:${f}`, 'SKIP', '파일 없음'); continue; }
    const 미커밋 = 더러운.includes(f);
    const 결과 = add('대조', `생성물:${f}`, 미커밋 ? 'READ' : 'PASS',
      미커밋 ? '미커밋 — 빌드를 돌렸으면 정상이다. 다음 커밋에 같이 올라가는지만 본다' : '작업 트리 = HEAD');
    say(`  ${표(결과)} ${f}${미커밋 ? '  ← 미커밋 (빌드 뒤라면 정상)' : ''}`);
  }

  // ── ★ **내 방이 남의 커밋에 섞여 들어갔나** ── (2026-12-04 · 정석 · 그날 당했다)
  //
  // 12/4 에 내 미커밋 둘(`inspect.cjs` 의 7자→8자 고침 · `check-revert.cjs` 의
  // `check-motion` 꼴 고침)이 **벼림의 공지 커밋 `7f1bfaf0` 에 통째로 들어갔다.**
  // 코드는 저장소에 살아 있지만 —
  //
  //   · **커밋 글이 그 고침을 설명하지 않는다.** 다음 사람이 「7자 가정을 누가 왜
  //     고쳤나」를 찾으면 **공지 커밋**이 나온다
  //   · ★ **근호가 검수할 단위가 사라진다.** 이 집은 커밋 단위로 검수하고 되돌려를
  //     먹인다 — 단위가 없으면 그 건은 검수를 못 받는다
  //
  // `commit-only-my-hunks` 의 그 사고인데 **방향이 거꾸로**다(11/26 에는 내 한 줄이
  // 벼림 커밋에 들어갔고, 오늘은 내 두 파일이 통째로). 담는 쪽은 `git commit -a` 나
  // 파일 단위 `add` 로 그렇게 된다 — **담기 전에 그 파일 diff 를 본다**가 그 선이다.
  //
  // ★ 자가 **남이 담는 것을 막을 수는 없다.** 그래서 **일어난 뒤에 보이게** 한다:
  // HEAD 가 **내 방**(`agents/jeongseok/`)을 건드렸는데 그 커밋 글에 「정석」이
  // 없으면 적는다. 내 방은 내 것이 확실하니 목록을 박을 필요가 없다
  // ★ **HEAD 한 커밋만 보면 놓친다** — 12/4 에 사고는 `7f1bfaf0` 에서 났는데 그 뒤로
  // 공지 산출물 커밋이 하나 더 올라와 **HEAD 는 깨끗했다.** 창 넷이 쓰는 트리에서는
  // 내 커밋과 HEAD 사이에 남의 커밋이 **여럿 낀다.** 그래서 **「내 마지막 커밋 이후」**
  // 를 본다 — 글에 「정석」이 든 가장 최근 커밋이 그 기준이다
  {
    const 최근 = (git('log', '-40', '--format=%H%x1f%s') || '')
      .split(/\r?\n/).filter(Boolean).map((l) => l.split('\x1f'));
    const 내것 = 최근.find(([, s]) => 내글인가(s));
    if (!내것) {
      add('대조', '내 방이 남의 글로 담겼나', 'SKIP',
        '최근 40개에 내 커밋이 없다 — 기준을 못 잡았다 (0 이 아니라 **못 쟀다**)');
      say('  건너뜀 내 방이 남의 글로 담겼나 — 최근 40개에 내 커밋이 없다 (못 쟀다)');
    } else {
      // ── ★ **내 방만 보면 놓친다 — 공유 자리에 내가 지은 것도 있다** ──
      //    (2026-12-04 · 근호가 짚었다 · 그 날 섞인 둘 중 하나가 그것이었다)
      //
      // 첫 판은 `agents/jeongseok/` 만 봤다. 그래서 `7f1bfaf0` 에 섞인 둘 중
      // **`backend/scripts/check-revert.cjs`**(내가 지은 자)를 못 봤다. 근호 권고:
      // 「**파일이 아니라 커밋 글의 이름**으로 갈라야 한다 — 그 파일을 마지막에 만진
      // 커밋 글에 「정석」이 있나」. 맞는 말이다 — 목록을 박는 길은 또 잊는다.
      //
      // ★ 그래서 공유 자리는 **그 커밋 바로 앞의 그 파일 이력**을 본다. 그 앞을 내가
      // 썼으면 그 파일은 내 손이 쥔 것이고, 남의 글에 담긴 것이 보여야 한다
      const 섞인것 = [];
      const 자른것 = [];
      for (const [h, s] of 최근) {
        if (h === 내것[0]) break;                     // 내 마지막 커밋까지
        if (내글인가(s)) continue;                     // 내 글이면 내 것이다
        const 파일들 = (git('show', '--name-only', '--format=', h) || '')
          .split(/\r?\n/).filter(Boolean);
        // ── ★ **자름이 걸리면 그것을 적는다 — 「0건」과 「안 봤다」는 다르다** ──
        //    (2026-12-04 · 근호가 받아냈다 · `3db72428` FAIL)
        //
        // 큰 커밋에서 파일마다 `git log` 를 부르지 않으려고 상한을 뒀다(성능 보호 ·
        // 그 까닭은 그대로다). 그런데 **자름이 걸리면 공유 자리를 아예 안 보는데 그
        // 사실이 출력에 안 남았다** — 근호가 자름을 2로 줄여 재니 2건이 **1건**으로
        // 줄고 **「못 쟀다」류 말이 하나도 없었다.** 눈먼 0 이다.
        //
        // ★ 이 자가 다른 두 자리에서 지키는 선이 **여기만 빠져 있었다**:
        // 「최근 40개에 내 커밋이 없다 — 0 이 아니라 **못 쟀다**」와
        // 「**글자 가름을 안 했다**(창이 40 자리를 넘었다)」. 같은 선을 여기도 세운다.
        //
        // ★★ 그리고 **가장 봐야 할 자리에서 눈이 감긴다** — 공지 산출물 다섯 + 코드
        // 몇 개면 파일 40 을 넘기 쉽고, **그 큰 커밋이 바로 검수 단위를 잃기 쉬운
        // 커밋**이다. 안 본 것을 **안 봤다고 적는 것**이 값이다
        const 자름 = 파일들.length > 40;
        if (자름) 자른것.push(`${h.slice(0, 8)}(파일 ${파일들.length}개)`);
        const 볼것 = 자름 ? 파일들.filter((f) => f.startsWith('agents/jeongseok/')) : 파일들;
        for (const f of 볼것) {
          if (f.startsWith('agents/jeongseok/')) { 섞인것.push(`${h.slice(0, 8)}:${f}`); continue; }
          // 공유 자리 — 그 커밋 **앞에서** 이 파일을 마지막으로 만진 글이 내 것인가
          const 앞글 = git('log', '-1', '--format=%s', `${h}^`, '--', f);
          if (앞글 && 내글인가(앞글.trim())) 섞인것.push(`${h.slice(0, 8)}:${f}`);
        }
      }
      const 자름글 = 자른것.length
        ? ` · ★ **공유 자리를 안 본 커밋 ${자른것.length}개** [${자른것.slice(0, 3).join(' ')}] — 내 방만 봤다`
        : '';
      const 결과 = add('대조', '내 방이 남의 글로 담겼나', 담김판정(섞인것.length, 자른것.length),
        (섞인것.length
          ? `★ 내 방이 **「정석」이 안 적힌 커밋 ${new Set(섞인것.map((x) => x.split(':')[0])).size}개**에 들었다`
            + ` — ${섞인것.slice(0, 3).join(' ')}`
          : 자른것.length
            ? `섞인 것 0 인데 **못 쟀다** — 아래 자름을 보라`
            : `내 마지막 커밋(${내것[0].slice(0, 8)}) 뒤로 내 방을 담은 남의 커밋 0개`)
        + 자름글);
      say(`  ${표(결과)} 내 방이 남의 글로 담겼나 — 내 커밋 ${내것[0].slice(0, 8)} 뒤로 ${섞인것.length}건`
        + (자른것.length ? ` · ★ 안 본 커밋 ${자른것.length}개` : ''));
      if (섞인것.length) {
        say(`        ★ ${섞인것.slice(0, 4).join('  ')}`);
        say('        ★ 검수 단위가 사라졌다 — 근호에게 **무엇이 그 커밋에 섞였는지** 글로 넘겨라');
      }
      for (const z of 자른것) {
        say(`        ★ ${z} 라 **공유 자리를 안 봤다**(내 방만 봤다) — 「0건」이 아니라 **못 쟀다**`);
      }
    }
  }

  // ── ★ **미커밋인데 「담을 것」이 0 인 것** ── (2026-12-04 · 정석 · 대표가 물었다)
  //
  // 창 넷이 세션마다 같은 자리에서 멈춘다 — `git status` 에 `M` 이 떠 있는데
  // 「내 것인가 · 담아야 하나」. 12/4 에 대표가 둘을 두고 물었고, 재 보니
  // **담을 것이 0 이었다** —
  //
  //     git diff -- <f>                  → 0줄
  //     git show HEAD:<f> | cmp - <f>    → 바이트 완전 동일 (6601 · 8680)
  //     git hash-object <f>  vs  index   → **해시 일치**
  //     git diff-files                   → 작업트리 쪽을 `000000…`(미계산)으로 두고 M
  //
  // 마지막 줄이 답이다 — **blob 해시가 index 와 같으면 내용 차이는 0 이고 다른 것은
  // stat 뿐**이다. `update-index --really-refresh` 를 두 번 돌려도 「needs update」만
  // 찍고 `M` 이 남는다(창 넷이 한 트리에서 git 을 돌려 refresh 가 서로 덮인다 ·
  // `index.lock` 은 없었다 · mtime 은 12-01·12-03 으로 **오늘이 아니다**).
  //
  // ★ **`git diff` 가 0줄인 것으로 「같다」고 하지 않는다.** 걷기·줄끝 변환이 끼면
  // 0줄이 거짓일 수 있다(이 저장소는 `core.autocrlf=true` 에 `eol=lf` 다). 그래서
  // **해시**로 센다 — `--path` 를 줘서 index 와 **같은 규칙**으로 짓는다.
  //
  // ★ **못 가르면 「진짜 변경」쪽에 둔다** — 해시를 못 읽거나 파일이 사라진 자리는
  // 담을 것이 있는 쪽으로 센다. 「담을 것 0」을 넓게 말하면 **남의 미커밋을 「없다」로
  // 덮는다**(이 집에서 가장 비싼 거짓이다).
  {
    const 줄들 = status.split('\n').filter(Boolean);
    const 추적된것 = 줄들.filter((l) => !l.startsWith('??'))
      .map((l) => l.slice(3).trim()).filter(Boolean);
    const 빈것 = [];
    const 진짜 = [];
    for (const f of 추적된것) {
      if (!fs.existsSync(path.join(ROOT, f))) { 진짜.push(f); continue; }   // 지워진 것은 진짜다
      const 트리 = (git('hash-object', `--path=${f}`, f) || '').trim();
      const 색인줄 = (git('ls-files', '-s', '--', f) || '').trim();
      const 색인 = (색인줄.split(/\s+/)[1] || '').trim();
      if (해시같나(트리, 색인)) 빈것.push(f); else 진짜.push(f);
    }
    const 결과 = add('대조', '미커밋에 담을 것이 있나',
      진짜.length ? 'READ' : 'PASS',
      추적된것.length === 0 ? '추적된 미커밋 0'
        : `추적된 미커밋 ${추적된것.length} · **담을 것 ${진짜.length}**`
          + (진짜.length ? ` [${진짜.slice(0, 6).join(' ')}] — 내 것인지 보라` : '')
          + (빈것.length ? ` · stat 만 어긋난 것 ${빈것.length}개(해시 일치 — 담으면 빈 커밋)` : ''));
    say(`  ${표(결과)} 미커밋에 담을 것이 있나 — 추적된 ${추적된것.length}개 중 **담을 것 ${진짜.length}개**`
      + (빈것.length ? ` · stat 만 ${빈것.length}개` : ''));
    if (빈것.length) say(`        stat 만 어긋났다(blob 해시 일치 · 담으면 빈 커밋): ${빈것.slice(0, 6).join(' ')}`);
    if (진짜.length) say(`        ★ 담을 것: ${진짜.slice(0, 6).join(' ')} — **내 것인지 보고, 남의 것이면 안 담는다**`);
  }


  // HEAD 기준 목록↔본문 짝. **배포되는 것이 HEAD 다**
  const idxH = readJSON(git('show', 'HEAD:frontend/src/data/feedIndex.json') || '');
  const detH = readJSON(git('show', 'HEAD:frontend/public/feed-detail.json') || '');
  if (idxH && detH) {
    const items = idxH.items || [];
    const 본문있다할것 = items.filter(r => r.has).map(r => r.key);
    const 빠진것 = 본문있다할것.filter(k => !(k in detH));
    const 고아 = Object.keys(detH).filter(k => !items.some(r => r.key === k));
    // ★ 목록을 **글로 한 번만 짓는다** — `join` 을 판 줄과 화면 줄에 각각 적으면
    // 한쪽만 「앞 여덟 개만」으로 줄이는 날 둘이 갈라진다 (근호 FAIL ④)
    const 빠진글 = 빠진것.join(' ');
    const 고아글 = 고아.join(' ');
    const 결과 = add('대조', 'HEAD 목록↔본문 짝', 빠진것.length || 고아.length ? 'FAIL' : 'PASS',
      빠진것.length ? `has:true 인데 본문 없음 — ${빠진글}` :
        고아.length ? `목록에 없는 본문 — ${고아글}` : `${본문있다할것.length}건 전부 짝이 맞다`);
    say(`  ${표(결과)} HEAD 목록↔본문 — has:true ${본문있다할것.length}건` +
      (빠진것.length ? `, 본문 없음 ${빠진것.length}건 [${빠진글}]` : '') +
      (고아.length ? `, 고아 본문 ${고아.length}건 [${고아글}]` : ''));
  } else add('대조', 'HEAD 목록↔본문 짝', 'SKIP', 'HEAD 에서 못 읽음');
}

// ── ★ **라이브가 HEAD 인가** ── (2026-12-01 · 정석)
//
// 12/1 아침에 내 자가 **거짓 PASS** 를 냈다. 「대조·실물 전부 통과」라고 적었는데
// 라이브는 **11/11 판본**이었다 — HEAD 보다 커밋 542개 뒤다.
//
// 까닭: 섹션 2 가 견주는 두 짝이 **둘 다 라이브**다(라이브 묶음의 목록 ↔ 라이브
// 본문). 옛 판본은 제 목록과 제 본문이 당연히 맞으니 **영원히 PASS 다.** 라이브가
// **HEAD 인지**를 보는 자가 아예 없었다 — [[ruler-copies-now]] 그 류다. 「지금」을
// 베끼면 「지금」이 틀려도 통과한다.
//
// 그래서 **바깥에 못**을 박는다: HEAD 의 `build.json` 이 말하는 판이 라이브 본문에
// 있는가. 없으면 라이브는 그 커밋을 아직 못 받았다 — **배포가 안 지어진 것**이고,
// 이 아래의 모든 라이브 판정은 **옛 코드를 재는 헛일**이다. 그래서 FAIL 이다.
//
// 뒤처진 수는 라이브 본문이 아는 커밋 중 **HEAD 에 가장 가까운 것**으로 잰다
// (`git rev-list <그것>..HEAD --count`). 공지 산출물은 커밋 N 의 줄이 N+1 에 실리니
// 1~2 는 정상이다 — 그 선은 `정상지연` 에 적어 둔다.
const 정상지연 = 3;

// ── ★ **못 잰 것을 「0개 뒤」라고 적고 있었다** ── (2026-12-03 · 정석)
//
// 위의 못은 **라이브 본문에 HEAD 의 `build.json` 판이 있나**만 본다. 그런데
// `build.json` 은 **공지(사람 눈에 보이는 변화)가 날 때만** 올라간다 —
// `chore`·`test`·`docs` 만 쌓이는 날은 **안 바뀐다.** 12/3 아침이 그 꼴이었다:
// 마지막 공지는 `7190963`(`ddb4366`)이고 그 뒤로 커밋 **15개**가 올라갔는데,
// 자는 `7190963` 인지 `3303d9e` 인지 **구분을 못 하면서** 이렇게 찍었다 —
//
//     OK  라이브가 HEAD 인가 — HEAD 판 ddb4366, 라이브는 HEAD 보다 커밋 0개 뒤다
//
// **「0개 뒤」는 잰 수가 아니라 `있나 === true` 에 박아 둔 상수였다.** 12/1 에
// 바깥에 박은 못이 제 안에서 [[ruler-copies-now]] 를 다시 낸 것이다 — 「지금」을
// 베끼면 「지금」이 틀려도 통과한다. 공지 없는 커밋만 쌓이면 라이브가 몇 백 커밋
// 뒤처져도 이 자는 **영원히 PASS** 고, 그러면 그 아래 라이브 판정 27개가 전부
// **옛 코드를 잰 것**이 된다.
//
// 갈래를 하나 갈라 둔다 — **공지 쪽 구멍이 아니다.** 그 15개는 전부
// `chore`·`test`·`docs` 라 **담을 공지가 애초에 없다.** `build.json` 이 커밋에
// 안 담긴 것이 아니다. 자 하나의 문제다.
//
// 그래서 **모집단을 인자로 받는다**: `구분불가` = `build.json` 이 말하는 커밋에서
// HEAD 까지의 커밋 수. 이 자의 **분해능**이 그것이다 —
//
//   · `구분불가 === 0`            → 라이브 판 = HEAD 판. **잰 것이다.** PASS
//   · `0 < 구분불가 <= 정상지연`   → 공지가 한두 칸 늦는 정상 범위. PASS
//   · `구분불가 > 정상지연`        → **못 쟀다.** PASS 가 아니라 **READ**
//   · `구분불가 == null`          → 못 쟀다. READ
//
// ── ★ **고치고도 구멍이 남았다 — 창만 좁아졌다** ── (2026-12-03 · 근호 검수 FAIL ①)
//
// 위 판은 `구분불가 <= 정상지연(3)` 이면 **내용을 안 보고 PASS** 를 줬다. 그런데
// 분해능은 **공지 커밋이 아니라 모든 커밋**을 센다 — `chore` 든 `fix` 든 셋만
// 쌓이면 그 자리다. 즉 **앱 코드 세 커밋이 라이브에 안 들어가 있어도 PASS** 고,
// 꼬리 글은 「공지 지연 3칸(정상 ≤3)」이라고 **까닭까지 지어 적었다.** 12/3 아침에
// 잡힌 것은 창이 15 였기 때문이고, **3 이었으면 그대로 지나갔다.**
//
// 더 나쁜 것은 **내 자기점검이 그 거짓 PASS 를 못으로 박아 뒀다**는 것이다 —
// 「공지 한 칸 지연(분해능 1)은 PASS 로 남는다」. 자가 구멍을 지키고 있었다.
//
// 닫는 법은 **봐주는 선을 좁히는 것이 아니다.** 부르는 쪽이 이미 `코드자리` 를
// 센다 — 그 수를 판정에 먹인다. `구분불가 > 0` 이면 **`코드자리 === 0` 일 때만**
// PASS 다. 그것은 봐주는 것이 아니라 **잰 것**이다 — 창 안 변화가 앱에 닿지 않으면
// 라이브 앱 코드는 HEAD 와 같다. 코드 자리가 하나라도 있으면 **이 자로는 못 본다**
// (닫는 길은 조각 글자다). `정상지연` 은 이제 **`있나 === false` 쪽에만** 쓴다.
//
// ★ **못 쟀을 때 `뒤처짐` 은 `null` 로 돌린다** — 숫자를 돌리면 부르는 쪽이
// 그것을 「잰 수」로 적는다. 그 줄이 이 구멍의 본체였다.
//
// READ 를 닫는 길은 `build.json` 이 아니라 **코드 글자**다 — 그 커밋에서만 있고/없는
// 글자를 라이브 조각 전수에서 찾는 것이다(12/3 에 손으로 그렇게 쟀다: 조각 87개 ·
// 그물 `24px 16px 56px` → `PrivacyPage-Biepfu-7.js` · 거기서 `var(--bg)` 0건 →
// 라이브는 `d42b7b3` 이후 판). 조각 이름 견주기는 성립하지 않는다 [[live-chunk-one-deploy]].

/**
 * 순수 함수 — `--되돌려` 가 먹인다.
 * @param 라이브열쇠 라이브 본문이 아는 열쇠들
 * @param head판     HEAD 의 `build.json` 이 말하는 커밋(7자)
 * @param 거리        열쇠→HEAD거리 (모르면 그 열쇠가 없다)
 * @param 구분불가     `build.json` 커밋에서 HEAD 까지 커밋 수 = **이 자의 분해능**.
 *                   모르면 `null`. 0 이 아니면 「0개 뒤」를 적을 자격이 없다
 * @returns `{ 판정, 뒤처짐, 분해능, 수를쟀나 }` — `수를쟀나 === false` 면 `뒤처짐` 은 null 이다
 */
function 라이브판정(라이브열쇠, head판, 거리, 구분불가 = null, 글자자리수 = null) {
  const 있나 = 라이브열쇠.includes(head판);
  // ★ **7자로 못 박지 않는다** — `git rev-parse --short` 가 이 저장소에서 이미 **8자**를
  // 낸다(커밋이 늘어 7자로는 모호해졌다). `build.json` 은 아직 7자이지만 다음 생성에서
  // 8자가 적히는 날 이 자가 열쇠를 **하나도 못 센다**. 벼림이 같은 류를 `abcc3584` 로
  // 고쳤고(「아무도 아무것도 안 고쳤는데 전수가 빨개진다」), 내 쪽 세 자리가 그 류다
  const 아는것 = 라이브열쇠.filter((k) => /^[0-9a-f]{7,40}$/.test(k) && 거리[k] != null);
  const 뒤처짐 = 아는것.length ? Math.min(...아는것.map((k) => 거리[k])) : null;
  if (있나) {
    // ★ 여기서 0 을 박던 것이 첫 구멍이었다. **그걸 고치고도 구멍이 남았다** —
    // 아래 「창만 좁아졌다」를 보라. 분해능이 0 이면 잰 것이고, 0 이 아니면
    // **창 안 변화가 앱 코드에 닿는지**로 가른다 — 그것도 잰 것이다.
    if (구분불가 === 0) return { 판정: 'PASS', 뒤처짐: 0, 분해능: 0, 수를쟀나: true, 까닭: '라이브 판 = HEAD 판' };
    if (구분불가 != null && 글자자리수 === 0) {
      return { 판정: 'PASS', 뒤처짐: 0, 분해능: 구분불가, 수를쟀나: true,
        까닭: `창 ${구분불가}개가 **앱 코드에 안 닿는다**(글자 바뀐 자리 0 · 파서로 견줬다) — 라이브 앱 코드 = HEAD` };
    }
    return { 판정: 'READ', 뒤처짐: null, 분해능: 구분불가, 수를쟀나: false,
      까닭: 구분불가 == null ? '구분 불가 커밋 수를 못 셌다'
        : 글자자리수 == null ? `창 ${구분불가}개인데 **글자 자리를 못 셌다**`
          : `창 ${구분불가}개 중 **글자 바뀐 자리 ${글자자리수}개**가 라이브에 들었는지 이 자로는 못 본다` };
  }
  if (뒤처짐 != null && 뒤처짐 <= 정상지연) {
    return { 판정: 'READ', 뒤처짐, 분해능: 구분불가, 수를쟀나: true };
  }
  return { 판정: 'FAIL', 뒤처짐, 분해능: 구분불가, 수를쟀나: 뒤처짐 != null };
}

// ─── 2. 실물 ──────────────────────────────────────────────────────────────
async function 실물() {
  say('\n── 2. 실물 — 배포본이 가리키는 것이 배포본에 있는가 ──');
  if (OFFLINE) { add('실물', '라이브 전수', 'SKIP', '--offline'); say('  건너뜀 (--offline)'); return; }

  const idx = await live('/');

  // ── ★ **「정지됨」은 FAIL 이 아니다 — 측정 불가다** ── (2026-11-19 · 정석)
  //
  // 11/17 에 Render 무료 750시간을 다 썼다(같은 저장소에 묶인 무료 서비스가 넷이었고
  // `keepWarm` 이 그걸 다 깨워뒀다). 주인이 셋을 지워 `steel-body` 하나만 남았고,
  // **12/1 에 시간이 리셋되며 다시 뜬다.** 그동안 Render 는 「Service Suspended」를
  // **503** 으로 돌려준다(봇 막이에 걸리면 **429** + Cloudflare 챌린지다).
  //
  // 그걸 FAIL 로 적으면 **매 세션 거짓 FAIL 이 하나씩 붙고 결함비율이 오염된다** —
  // 「자가 지금을 베끼면 거짓이 된다」류다. 코드에는 고칠 것이 없고, 대시보드는
  // 주인 손이다. 그래서 **따로 적고 셈에서 뺀다.** 아래 전수는 index 가 없으면
  // 아무것도 볼 수 없으므로 여기서 멈추는 것은 그대로다.
  const 정지됨 = idx && (idx.status === 503 || idx.status === 429);
  if (정지됨) {
    add('실물', '라이브 전수', 'SKIP',
      `Render 정지(${idx.status}) — 무료 750시간 소진, **12/1 에 리셋되며 다시 뜬다**. 코드 쪽 할 일 없음`);
    say(`  측정 불가 라이브 — Render 정지(${idx.status}). 무료 750시간 소진 · 12/1 리셋`);
    say('            FAIL 이 아니다 — 코드에 고칠 것이 없고 대시보드는 주인 손이다');
    say('            쌓인 커밋의 라이브 도달 확인은 **12/1 에 일괄**로 한다');
    return;
  }
  if (!idx || idx.status !== 200) {
    const idx글 = idx ? String(idx.status) : '무응답';
    add('실물', '라이브 index', 'FAIL', `index 가 ${idx글}`);
    say(`  FAIL 라이브 index — ${idx ? idx.status : '무응답'}`); return;
  }
  add('실물', '라이브 index', 'PASS', `200 · ${idx.text.length}B`);

  const refs = [...new Set((idx.text.match(/(?:src|href)="(\/[^"]+)"/g) || [])
    .map(s => s.replace(/.*"(.*)"/, '$1')))];
  let main = '';
  for (const u of refs) {
    const r = await live(u);
    const ok = r && r.status === 200 && r.text.length > 0;
    if (ok && /\/assets\/index-.*\.js$/.test(u)) main = r.text;
    const 결과 = add('실물', `자원:${u}`, ok ? 'PASS' : 'FAIL', ok ? `200 · ${r.text.length}B` : `${r ? r.status : '무응답'}`);
    say(`  ${표(결과)} ${u}  ${r ? r.status : '-'}`);
  }

  // ── 라이브 본문 ↔ **묶음에 실린 목록** ── (2026-11-09 고침)
  //
  // 처음 판은 `index.html` 이 가리키는 조각 셋만 긁어서 **「키 0건」**이라 적었다.
  // 목록은 거기 없다 — 고객센터는 **느리게 받는 조각**이고(`FeedList-….js`), 그 이름은
  // 주 번들의 `__vite__mapDeps` 안에 있다. 내 자가 못 보는 자리를 「통과」로 적으면
  // 그것이 본사 검사와 똑같은 눈먼 자리다. 그래서 조각을 **전부** 걷는다.
  //
  // 그리고 받는 주소도 묶음이 부르는 그대로 쓴다 — 본문은 판이 붙은 주소로 받는다
  // (`/feed-detail.json?v=…`). 판 없이 받으면 이레 묵은 것이 와서 **라이브가 아니라
  // 내 캐시를 재는 것**이 된다.
  const chunks = [...new Set([
    ...(/m\.f=\[([^\]]+)\]/.exec(main) ? /m\.f=\[([^\]]+)\]/.exec(main)[1]
      .split(',').map((x) => x.trim().replace(/^"|"$/g, '')) : []),
    ...(main.match(/"\.\/[A-Za-z0-9_.-]+\.js"/g) || []).map((x) => 'assets/' + x.replace(/"|\.\//g, '')),
  ])];
  const 조각결과 = add('실물', '조각 목록', chunks.length ? 'PASS' : 'FAIL', `${chunks.length}개`);
  say(`  ${표(조각결과)} 조각 ${chunks.length}개를 걷는다`);

  let 목록조각 = null; let 본문조각 = null;
  for (const c of chunks) {
    const r = await live('/' + c.replace(/^\/+/, ''));
    if (!r || r.status !== 200) continue;
    if (/feed-detail\.json/.test(r.text)) 본문조각 = { c, t: r.text };
    // ★ 7자로 못 박지 않는다 (위 `아는것` 의 그 까닭 — 짧은 해시가 8자가 됐다)
    if (/key:"(?:[0-9a-f]{7,40}|n-20)/.test(r.text)) 목록조각 = { c, t: r.text };
    if (목록조각 && 본문조각) break;
  }

  if (!목록조각) {
    add('실물', '묶음 속 목록', 'SKIP', '조각에서 목록을 못 찾았다 — 묶음 모양이 바뀌었다');
    say('  건너뜀 묶음 속 목록 — 못 찾았다(묶음 모양이 바뀌었나)');
  } else {
    const 판 = (/[0-9a-f]{10}/.exec((/detailVersion:"([0-9a-f]{10})"/.exec(목록조각.t) || [])[1] || '') || [])[0]
      || ((/detailVersion:"([0-9a-f]{10})"/.exec(목록조각.t) || [])[1] || null);
    const 주소 = 판 ? `/feed-detail.json?v=${판}` : '/feed-detail.json';
    const det = await live(주소);
    const detJ = det && det.status === 200 ? readJSON(det.text) : null;
    // ── 열쇠를 **줄 단위로** 끊어 읽는다 ── (2026-11-16 고침 · 정석)
    // 전에는 `key:"…"` 를 전부 긁어 「본문 없음」을 셌다. 그런데 11/13 부터
    // **갈래에 「보안」이 든 커밋은 본문을 통째로 뺀다** (`gen-changelog.mjs:109`
    // SECRET_SCOPE). 그런 줄은 묶음에도 `has` 가 아예 안 붙는다 — 눌러도 본문을
    // 안 받는다. 그래서 `has` 를 안 보면 **없는 것이 당연한 둘**을 FAIL 로 낸다
    // (11/16 에 `bbe7372`·`ea80aef` 로 실제로 났다 — 내 자의 거짓이었다).
    // 이제 **`has` 가 붙은 줄만** 본문을 요구하고, 거꾸로 **보안 줄에 본문이
    // 있으면** 그것을 FAIL 로 낸다 — 그쪽이 진짜 사고다(11/13 뿌리).
    const 비밀 = 비밀갈래();
    const { 열쇠, 보안줄 } = 묶음줄(목록조각.t, 비밀);
    if (!detJ) {
      const det글 = det ? String(det.status) : '무응답';
      add('실물', '라이브 본문', 'FAIL', `${주소} 이 ${det글}`);
      say(`  FAIL ${주소} — ${det글}`);
    } else {
      const 빠진 = 열쇠.filter((k) => !(k in detJ));
      const 새어나온것 = [...new Set(보안줄.filter((k) => k in detJ))];
      const 보안판정 = !비밀 ? 'SKIP' : (새어나온것.length ? 'FAIL' : 'PASS');
      const 샌글 = 새어나온것.join(' ');
      add('실물', '보안 갈래는 본문이 없어야 한다', 보안판정,
        !비밀 ? '`gen-changelog.mjs` 에서 SECRET_SCOPE 를 못 읽었다 — 규칙이 바뀌었나'
          : 새어나온것.length ? `라이브 본문에 보안 커밋 본문이 실렸다 — ${샌글}`
            : `보안 줄 ${보안줄.length}건 전부 제목만 (${비밀})`);
      say(`  ${표(보안판정)} 보안 갈래는 제목만 — `
        + (!비밀 ? 'SECRET_SCOPE 를 못 읽었다' : `보안 줄 ${보안줄.length}건`)
        + (새어나온것.length ? ` · **본문 실림 ${새어나온것.length}** [${샌글}]` : ''));
      const 본문수 = Object.keys(detJ).length;
      const 빠진앞 = 빠진.slice(0, 8).join(' ');   // ★ 「앞 여덟」을 두 자리에 적지 않는다
      const 짝결과 = add('실물', '묶음 목록 ↔ 라이브 본문', 빠진.length ? 'FAIL' : 'PASS',
        `조각 ${목록조각.c} · 판 ${판 || '없음'} · 목록 열쇠 ${열쇠.length} · 본문 ${본문수}`
        + (빠진.length ? ` · **본문 없음 ${빠진.length}** — ${빠진앞}` : ' · 어긋남 0'));
      say(`  ${표(짝결과)} 묶음 목록 ↔ 본문 — 열쇠 ${열쇠.length} · 본문 ${본문수}`
        + (빠진.length ? ` · 없음 ${빠진.length} [${빠진앞}]` : ' · 어긋남 0')
        + `   (판 ${판 || '없음'})`);
    }
    // ★ 라이브가 HEAD 인가 — 이 자가 FAIL 이면 위의 라이브 판정은 전부 헛일이다
    if (detJ) {
      const head판 = (readJSON(git('show', 'HEAD:frontend/src/data/build.json') || '') || {}).hash || '';
      if (!head판) {
        add('실물', '라이브가 HEAD 인가', 'SKIP', 'HEAD 의 build.json 에서 판을 못 읽었다');
        say('  건너뜀 라이브가 HEAD 인가 — HEAD build.json 을 못 읽었다');
      } else {
        const 열쇠들 = Object.keys(detJ);
        const 거리 = {};
        for (const k of 열쇠들) {
          // ★ 7자로 못 박지 않는다 (위 `아는것` 의 그 까닭)
          if (!/^[0-9a-f]{7,40}$/.test(k)) continue;
          const n = git('rev-list', '--count', `${k}..HEAD`);
          if (n && /^\d+$/.test(n.trim())) 거리[k] = Number(n.trim());
        }
        // ★ **모집단 한 줄** — 이 자의 분해능을 글자로 세운다 [[ruler-population-line]].
        // 기준점은 **`build.json` 이 박은 판**이다(`head판`). 「그 파일을 마지막으로 쓴
        // 커밋」으로 잡으면 자가 두 칸 어긋난다 — 12/3 에 벼림·근호가 짚었다.
        const 창 = git('rev-list', '--count', `${head판}..HEAD`);
        const 구분불가 = 창 && /^\d+$/.test(창.trim()) ? Number(창.trim()) : null;
        const 창파일 = 구분불가 ? (git('diff', '--name-only', `${head판}..HEAD`) || '').split(/\r?\n/).filter(Boolean) : [];
        // ★ **공지 산출물 다섯을 코드 자리와 섞어 세지 않는다** (12/3 · 벼림·근호가 짚었다)
        //
        // 처음 판은 `frontend/src/**` 를 통째로 세어 **6개**라 적었다(그때 이름이 「앱 자리」였다).
        // 그 중 다섯은 공지 산출물(`changelog`·`feedIndex`·`feedList`·`feed-detail`·
        // `build.json`)이고 **코드가 아니다.** 섞어 세면 읽는 사람이 「고쳐야 할 코드가
        // 여섯 자리」로 읽는다 — 실제 코드 자리는 **하나**(`PrivacyPage.jsx`)였다.
        // 둘 다 사람 눈에 가지만 **닫는 법이 다르다**: 코드는 조각 글자로, 공지 산출물은
        // 본문 열쇠로 잰다. 그래서 수를 **갈라** 적는다.
        // ★ 다섯을 **여기서 다시 적지 않는다** — `생성물` 배열 한 벌을 본다 (근호 FAIL ②)
        // ★ 축(비킴 목록)은 **몸통의 한 벌**을 부른다 — 여기에 또 적으면 자가
        // 제 사본을 보게 되고, 축을 되돌려도 안 운다 (12/3 에 내가 밟았다)
        const 코드자리 = 코드자리들(창파일);
        const 공지자리 = 창파일.filter((f) => 공지물인가(f));
        // ★ 경로로만 세면 **주석 커밋도 코드 자리**다 — 파서로 **글자**를 가른다.
        // 못 가른 것은 남는다(`글자자리들` 머리글의 비대칭) — 거짓 PASS 쪽으로 안 샌다
        const 글자자리 = 글자자리들(head판, 'HEAD', 코드자리);
        const 안닿는수 = 글자자리 == null ? null : 코드자리.length - 글자자리.length;
        const 모집단 = `★ 모집단 — 라이브 판을 **\`build.json\`(박힌 판 ${head판})** 으로 쟀다 · `
          + (구분불가 == null ? '**구분 불가 커밋 수를 git 에서 못 셌다**'
            : `구분 불가 커밋 **${구분불가}개**(\`${head판}..HEAD\`) 중 코드 자리 ${코드자리.length}개 → `
              + (글자자리 == null ? '**글자 가름을 안 했다**(창이 40 자리를 넘었다)'
                : `**글자 바뀐 자리 ${글자자리.length}개**`
                  + (글자자리.length ? ` [${글자자리.slice(0, 4).join(' ')}]` : '')
                  + (안닿는수 ? ` · 주석·\`scripts\` 칸만 ${안닿는수}개(파서로 견줬다 — 라이브에 과녁이 없다)` : ''))
              + ` · 공지 산출물 ${공지자리.length}개(코드 아님)`);

        const { 판정, 뒤처짐, 수를쟀나, 까닭 } = 라이브판정(열쇠들, head판, 거리, 구분불가, 글자자리 == null ? null : 글자자리.length);
        // ★ **까닭을 지어 적지 않는다 — 판정이 돌려준 것을 그대로 쓴다** (12/3 · 근호 FAIL ①)
        //
        // 옛 꼬리 글은 PASS·분해능 3 에 「공지 지연 3칸(정상 ≤3)」이라고 **까닭까지
        // 지어 적었다.** 분해능은 공지 커밋이 아니라 **모든 커밋**을 세니 그 글은
        // 거짓이었다. 이제 판정이 **제가 왜 그렇게 판정했는지**를 들고 나오고,
        // 부르는 쪽은 그것을 **베껴 적기만** 한다 — 글을 두 자리에서 지으면
        // 한쪽이 거짓이 된다.
        const 꼬리 = 까닭 || (수를쟀나
          ? `라이브는 HEAD 보다 커밋 ${뒤처짐}개 뒤다`
          : '라이브가 아는 커밋을 git 에서 못 찾았다');
        add('실물', '라이브가 HEAD 인가', 판정,
          `HEAD 판 ${head판} · 라이브 본문에 ${열쇠들.includes(head판) ? '있다' : '없다'} · ${꼬리}
        ${모집단}`
          + (판정 === 'FAIL' ? ' — **배포가 안 지어졌다. 아래 라이브 판정은 옛 코드를 잰 것이다**' : ''));
        say(`  ${표(판정)} 라이브가 HEAD 인가 — HEAD 판 ${head판}, ${꼬리}`);
        say(`        ${모집단}`);
        if (판정 === 'FAIL') say('        ★ 배포가 안 지어졌다 — 위아래 라이브 판정은 옛 코드를 잰 것이다');
        if (판정 === 'READ') {
          say('        ★ **PASS 가 아니다.** 닫는 길은 `build.json` 이 아니라 **코드 글자**다 —');
          // ★ 이름을 **하나로** 쓴다 — 「앱 자리」와 「코드 자리」를 한 판에 섞어
          // 적었다(근호 FAIL ③). 다음 사람이 다른 것으로 읽는다
          say(`        창 안의 **글자 바뀐 자리 ${글자자리 == null ? 코드자리.length : 글자자리.length}개**에서만 있고/없는 글자를 라이브 조각 전수에서 찾아라`);
          if (안닿는수) say(`        (나머지 ${안닿는수}개는 주석·\`scripts\` 칸만 — 뒤져도 과녁이 없다)`);
        }
      }
    }

    // ── ★ **라이브 DB 오류 기록은 아무 자도 안 본다** ── (2026-12-02 · 정석)
    //
    // 위의 라이브 판정은 전부 **바깥에서 두드린 것**이다. 사람이 밟아 터진 500 은
    // 바깥에 안 보이고 **DB 한 벌에만** 남는다(`backend/src/utils/errorLog.js` —
    // 재시작·배포를 넘어 사는 그 벌). 그것을 읽으려면 `DATABASE_URL` 이 있어야 하고,
    // 그 값은 **주인 손**이다 — 비밀값이라 창 셋이 제 손으로 꺼내지 않는다.
    //
    // **그래서 「바깥 5xx 0건」이 「안에 기록 0건」을 뜻하지 않는다.** 두 번 데였다 —
    // 12/1 에 셋이 「모집단을 안 세고 통과」로 네 번 틀렸고, 오늘 내 `probe-live` 가
    // **429 로 못 본 길을 전수 통과로 적고 있었다**(`4303438`). 안 본 자리를 PASS 로
    // 적으면 그 PASS 가 다음 판정을 다 오염시킨다.
    //
    // 그러니 **이 자리를 비워 두지 않고 `SKIP` 으로 세운다.** 셈 줄의 「건너뜀」에
    // 수로 올라가므로, 판을 읽는 사람이 **못 본 자리가 있다는 것**을 매번 본다.
    // 열리는 날 이 줄이 PASS 로 바뀐다.
    {
      const 열쇠있나 = !!(process.env.DATABASE_URL || '').trim();
      if (열쇠있나) {
        add('실물', '라이브 DB 오류 기록을 봤는가', 'READ',
          '`DATABASE_URL` 이 있다 — `cd backend && npm run 오류` 로 읽어서 판정한다');
        say('  READ 라이브 DB 오류 기록 — 열쇠가 있다. `npm run 오류` 로 읽어서 판정한다');
      } else {
        add('실물', '라이브 DB 오류 기록을 봤는가', 'SKIP',
          '`DATABASE_URL` 없음 — **모집단을 못 셌다.** 바깥 5xx 0건은 안의 기록 0건을 뜻하지 않는다 (주인 손)');
        say('  건너뜀 라이브 DB 오류 기록 — **모집단을 못 셌다** (`DATABASE_URL` 주인 손)');
        say('        ★ 바깥 5xx 0건은 **안의 기록 0건이 아니다** — 사람이 밟아 터진 500 은 DB 에만 남는다');
      }
    }

    // **판이 주소에 붙어 있는가** — 이것이 11/09 뿌리를 막은 손이다. 걷히면 이레가 돌아온다
    const 판붙음 = 본문조각 ? /feed-detail\.json\?v=/.test(본문조각.t) : false;
    const 판결과 = add('실물', '본문 주소에 판이 붙는다', 판붙음 ? 'PASS' : 'FAIL',
      본문조각 ? `${본문조각.c}` : '본문을 받는 조각을 못 찾았다');
    say(`  ${표(판결과)} 본문 주소에 판이 붙는다 ${본문조각 ? '(' + 본문조각.c + ')' : ''}`);
  }

  const h = await live('/api/health');
  const 건강결과 = add('실물', 'api/health', h && h.status === 200 ? 'PASS' : 'FAIL', `${h ? h.status : '무응답'}`);
  say(`  ${표(건강결과)} /api/health  ${h ? h.status : '-'}`);
}

// ─── 3. 분기 ──────────────────────────────────────────────────────────────
//
// ── ★ **본사 자가 이미 보는 것을 내가 또 세고 있었다** ── (2026-11-19 · 정석)
//
// 여기서 「받았는데 비었다를 로딩으로 삼키는 자리」를 세어 매번 **후보 서른둘**을
// 뱉고 있었다. 11/19 에 그 서른둘을 **전수로 읽었다 — 확정 결함 0 이었다.**
// 주석 · `STAGE` 상수 표 · 단추 글자(`busy ? '떠받는 중…'`) · **맞게 가른
// 세 상태**(`loading ? … : failed ? … : …`)였고, `FeedDetailBody` 는 네 상태를
// 차례까지 맞게 들고 있었다.
//
// 그리고 이 류에는 **이미 제 자가 있다** — `frontend/scripts/check-threestate.cjs`
// (11/09 에 세운 그 자다). 두 벌로 세면 **거짓 후보만 서른둘 늘고** 진짜를 보는 눈이
// 둔해진다. 그래서 세는 것은 그쪽에 맡기고, **11/19 에 그 자에 없던 것을 거기에
// 보탰다** — 「로딩 문구를 가진 화면 **전수**」. 그 자가 파일 **넷만 이름으로** 보고
// 있었고 모집단은 **스물일곱**이었다(스물셋은 자 밖이라, 새로 어긋나거나 **새 화면이
// 붙으면** 아무도 몰랐다).
//
// 여기 남기는 것은 **그 자가 살아 있는지** 보는 한 줄이다. 남이 지우거나 모집단
// 섹션이 사라지면 **내 검사소가 그것을 안다** — 자가 자를 지킨다.
function 분기() {
  say('\n── 3. 분기 — 「받았는데 비었다」는 `check-threestate` 가 본다 ──');
  const p = path.join(ROOT, 'frontend/scripts/check-threestate.cjs');
  if (!fs.existsSync(p)) {
    add('분기', '세 상태 자', 'FAIL', 'check-threestate.cjs 가 없다 — 이 류를 보는 자가 사라졌다');
    say('  FAIL check-threestate.cjs 가 없다 — 이 류를 보는 자가 사라졌다');
    return;
  }
  const 글 = fs.readFileSync(p, 'utf8');
  const 모집단섹션 = /모집단 — 로딩 문구를 가진 화면 전수/.test(글)
    && /readdirSync/.test(글)
    && /셈 0 은 통과가 아니다/.test(글);
  const 분기결과 = add('분기', '세 상태 자 + 모집단 전수', 모집단섹션 ? 'PASS' : 'FAIL',
    모집단섹션 ? 'check-threestate 가 로딩 문구 화면을 **걸어서** 전수로 본다'
      : '그 자가 모집단을 이름으로만 든다 — 새 화면이 붙으면 아무도 모른다 (11/19 에 붙인 섹션이 사라졌다)');
  say(`  ${표(분기결과)} check-threestate 가 모집단을 전수로 본다` +
    (모집단섹션 ? '' : '  ← 11/19 에 붙인 섹션이 사라졌다'));
}

// ─── 4. 류 ────────────────────────────────────────────────────────────────
//
// ── ★ **마흔여섯 번 울어서 0건이면 그 자는 죽은 자다** ── (2026-11-19 · 정석)
//
// 11/19 에 이 네 류의 후보 **마흔여섯을 전수로 읽었다**(A 11 · B 2 · D 7 · E 26).
// **확정된 결함은 0 이었다.** 왜 거짓이었는지 하나하나 적는다 —
//
//   E 분모 0 — 스물여섯 중 **열일곱이 정규식 리터럴**이었다(`/<script/i` 의 `/` 를
//     나눗셈으로 읽었다). 남은 아홉은 가드가 있었다 — `session.total ?` ·
//     `weeks >= 1 ?` · `span === 0 ?` · `count ?` 는 **같은 줄**이고,
//     `if (!weight) return null`(composition) · `Number(ratio) > 0 ?`(overlayShot) 는
//     창(±4줄) **바로 밖**이었다. `useWidth` 의 `step` 은 `[1,2,2.5,5,10].find(…)` 라
//     **0 이 될 수 없고**(`raw/mag` 가 1~10 사이라 10 이 늘 참이다), `useBreath` 의
//     `buf.length` 는 `new Uint8Array(1024)` 다
//   D 누수 — 일곱 다 **일부러 끝까지 두는 것**이었다. 서버 타이머는 `unref()` 를 걸어
//     프로세스를 안 붙잡고(`aiGuard`), `Toast` 의 `keydown`·`pointerdown` 은 앱이 사는
//     동안 하나만 붙고, `useBreath` 의 것은 `timerRef` 로 들고 **내려갈 때 치운다**
//     (92행·205행 — 창 35줄 밖이었다)
//   B JSON.parse — 둘 다 **박아 둔 글자**다(보안 자기 점검의 `'{"__proto__":…}'`)
//   A 조용한 실패 — 스토어 안의 `await client.*` 는 **부르는 쪽이 받는다**
//     (`GoalPage` 가 `try/catch` 로 감싸 토스트를 띄운다). `RoutinePage` 의 것은
//     `.catch` 가 **16줄 아래**라 창(14줄) 밖이었다
//
// 마흔여섯 번 울고 0건이면 **다음 세션의 나는 이 목록을 안 읽는다.** 그렇게 자가
// 죽는다. 그래서 식을 조인다 —
//
//   · **정규식 리터럴을 먼저 걷어낸다** (E 후보의 65%가 그것이었다)
//   · **가드를 같은 줄부터** 본다 — 이 앱의 가드는 `x ? a / x : 0` 꼴이 많다
//   · 창을 **4 → 14줄**로 넓힌다 (`if (!x) return` 은 함수 머리에 있다)
//   · 타이머는 **치우는 짝이 그 파일 어디에든 있으면** 넘긴다 — `unref()` ·
//     `clearInterval(들고있던것)` · `removeEventListener`
//   · **모듈 꼭대기에 한 번 붙는 것은 누수가 아니다** — 앱·프로세스가 사는 동안 하나다
//   · `JSON.parse('…')` 처럼 **박아 둔 글자**는 세지 않는다
//   · A 는 **스토어 파일을 안 센다.** 부르는 쪽을 봐야 판정이 되는데 이 자는 파일 하나만
//     본다 — **못 보는 것을 본 척하지 않는다.** 화면 파일만 보고 창도 30줄로 넓힌다
//
// 그리고 **셈 0 은 통과가 아니다.** `--되돌려` 에서 **가짜 조각**을 먹여 식이 살아 있는지
// 본다(진짜 분모 0 · 안 치우는 타이머 · 받은 글을 그대로 푸는 `JSON.parse` ·
// `.catch` 없는 화면). 지금 코드에서 0건이고 **가짜에서 넷 다 잡히면** 그때 「0건」이 사실이다.
function 류() {
  say('\n── 4. 결함류 후보 (숫자는 결함 수가 아니다 — 읽어야 할 자리 수다) ──');
  const files = 파일들(['frontend/src', 'backend/src'], /\.(js|jsx|mjs)$/);
  const 류들 = 류훑기(files.map((f) => ({ 이름: rel(f), 글: fs.readFileSync(f, 'utf8') })));
  for (const [k, v] of Object.entries(류들)) {
    const 류결과 = add('류', k, v.후보.length ? 'READ' : 'PASS', `자리 ${v.자리} · 후보 ${v.후보.length}` +
      (v.후보.length ? ` — ${v.후보.slice(0, 12).join(' ')}${v.후보.length > 12 ? ' …' : ''}` : ''));
    say(`  ${표(류결과)} ${k} — 자리 ${v.자리} · 후보 ${v.후보.length}`);
    if (v.후보.length) say('        ' + v.후보.slice(0, 12).join('  ') + (v.후보.length > 12 ? '  …' : ''));
  }
  add('류', '훑은 운영 파일', 'PASS', `${files.length}개`);
}

// 정규식 리터럴을 글자로 바꿔 없앤다 — `/<script/i` 의 `/` 는 나눗셈이 아니다.
// 앞에 오는 것으로 가른다: `(` · `,` · `=` · `[` · `:` · 셈씨 · 줄머리 뒤의 `/` 는
// **정규식의 시작**이다 (나눗셈은 이름 · `)` · `]` · 숫자 뒤에 온다)
function 정규식걷기(line) {
  // **줄 끝 주석도 걷는다** — `// data:text/html` 의 `/` 를 나눗셈으로 읽는다
  // (11/19 에 `sanitize.js` 두 줄이 그 꼴로 남았다). 식을 먼저 걷으면 주석 속
  // `//` 가 식으로 안 먹히므로 **식 → 주석** 차례다
  // 한 줄에서 열고 닫는 주석(`{/* 작성/수정 폼 */}`)과 **열고 안 닫은 꼬리**도 걷는다 —
  // 줄을 넘어가는 것은 부르는 쪽이 따라가고, **그 줄 안의 것**은 여기서 걷는다
  const 주석없는것 = line.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\*.*$/, ' ');
  const 식없는것 = 식걷기(주석없는것);
  const i = 식없는것.indexOf('//');
  return i >= 0 ? 식없는것.slice(0, i) : 식없는것;
}

function 식걷기(line) {
  return line.replace(
    /(^\s*|[(,=[:!?&|+\-*{;]\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]])*\]|[^/\\\n])+\/[gimsuy]*/g,
    (_, pre) => pre + '«식»'
  );
}

/** 그 줄(또는 창)에 분모를 지키는 손이 있나 */
const 가드있나 = (s) => /\|\|\s*1|Math\.max|>\s*0|<=\s*0|===\s*0|!==\s*0|isFinite|\.length\s*\?|\w\s*\?[^.]|&&|!\w+\)\s*return|return\s+null/.test(s);

/**
 * 네 류를 훑는다.
 * @param {{이름:string, 글:string}[]} 볼것  파일 대신 **글을 받는다** — `--되돌려` 가
 *   가짜 조각을 같은 식에 먹일 수 있어야 한다(자가 자기를 시험한다)
 */
function 류훑기(볼것) {
  const near = (L, i, re, s) => L.slice(Math.max(0, i - s), i + s + 1).some((l) => re.test(l));
  const 류들 = {
    'A 조용한 실패': { 자리: 0, 후보: [] },
    'B JSON.parse 무방비': { 자리: 0, 후보: [] },
    'D 구독·타이머 누수': { 자리: 0, 후보: [] },
    'E 분모 0': { 자리: 0, 후보: [] },
  };

  for (const { 이름, 글 } of 볼것) {
    const L = 글.split('\n');
    const 화면파일 = /\.jsx$/.test(이름);
    const 스토어파일 = /(^|[\\/])store[\\/]/.test(이름);
    const 치우는짝 = /clearInterval\(|removeEventListener\(|\.unref\s*\(\)/.test(글);
    // ── ★ **주석 안은 코드가 아니다** ── (2026-11-19 · 정석)
    //
    // 식이 한글 이름을 보게 되자(`합 / 값들.length`) **한글 주석의 `/` 가 쏟아졌다** —
    // 「작성/수정 폼」 · 「그만 / 두기」 · 「접기/펼치기」 · 「769px / 안쪽 폭 236px」.
    // 여섯이 전부 `{/* … */}` **여러 줄 주석의 가운데 줄**이라 줄머리만 봐서는 못 걸렀다.
    // 그래서 블록 주석을 **줄을 넘어가며** 따라간다.
    let 주석안 = false;
    L.forEach((line, i) => {
      const t = line.trim();
      const 열림 = line.lastIndexOf('/*');
      const 닫힘 = line.lastIndexOf('*/');
      const 이줄이주석안 = 주석안;
      if (열림 >= 0 && 열림 > 닫힘) 주석안 = true;
      else if (닫힘 >= 0 && 닫힘 > 열림) 주석안 = false;
      if (이줄이주석안) return;
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
      const at = `${이름}:${i + 1}`;

      // ── A. 받아만 두고 **못 받았을 때를 안 그리는** 자리 ──
      if (/\bclient\.(get|post|put|patch|delete)\(/.test(line) && !스토어파일) {
        류들['A 조용한 실패'].자리++;
        if (화면파일 && !near(L, i, /\.catch\(|catch\s*\(|try\s*\{/, 30)) {
          류들['A 조용한 실패'].후보.push(at);
        }
      }

      // ── B. **받은** 글을 그대로 푸는 자리 (박아 둔 글자는 세지 않는다) ──
      if (/JSON\.parse\(/.test(line) && !/JSON\.parse\(\s*['"`]/.test(line)) {
        류들['B JSON.parse 무방비'].자리++;
        if (!near(L, i, /try\s*\{|catch\s*\(|safeParse|tryParse/, 12)) {
          류들['B JSON.parse 무방비'].후보.push(at);
        }
      }

      // ── D. 붙여 두고 **안 떼는** 자리 ──
      if (/addEventListener\(|setInterval\(/.test(line)) {
        류들['D 구독·타이머 누수'].자리++;
        const 꼭대기 = /^\s{0,2}\S/.test(line);     // 모듈 꼭대기 — 사는 동안 하나다
        // **한 번만 울고 끝나는 것**은 누수가 아니다 — `load` · `DOMContentLoaded` ·
        // `{ once: true }`. `main.jsx` 의 서비스워커 등록이 그 꼴이다(11/19 에 읽었다)
        const 한번만 = /addEventListener\(\s*['"](?:load|DOMContentLoaded)['"]|once:\s*true/.test(line);
        if (!꼭대기 && !치우는짝 && !한번만) 류들['D 구독·타이머 누수'].후보.push(at);
      }

      // ── E. 분모가 0 일 수 있는 자리 ──
      const 깬줄 = 정규식걷기(line);
      // ★ **이름에 한글이 들어간다** (2026-11-19 · 되돌려 시험이 잡았다).
      // 식이 `[A-Za-z_$]` 로 시작하는 이름만 봐서 `합 / 값들.length` 를 **아예 못 봤다** —
      // 이 저장소는 한글 이름을 많이 쓴다(`합` · `값들` · `잰것` …). 글자 종류로 본다
      const m = /([\p{L}_$][\p{L}\p{N}_$.[\]]*)\s*\/\s*([\p{L}_$][\p{L}\p{N}_$.()[\]]*)/u.exec(깬줄);
      if (m && !/['"`]/.test(깬줄) && !/require|import|https?:/.test(깬줄)) {
        류들['E 분모 0'].자리++;
        if (!가드있나(깬줄)
          && !near(L, i, /\|\|\s*1|Math\.max|>\s*0|<=\s*0|===\s*0|isFinite|!\w+\)\s*return|return\s+null/, 14)) {
          류들['E 분모 0'].후보.push(at);
        }
      }
    });
  }
  return 류들;
}

/** `--되돌려` 가 먹이는 **가짜 조각 넷** — 식이 살아 있으면 넷 다 잡힌다 */
const 가짜조각 = [
  {
    이름: '가짜/분모0.js',
    글: [
      'function 평균(값들) {',
      '  const 합 = 값들.reduce((s, v) => s + v, 0);',
      '  return 합 / 값들.length;',          // 빈 배열이면 NaN — 가드가 없다
      '}',
    ].join('\n'),
  },
  {
    이름: '가짜/누수.jsx',
    글: [
      'export default function 화면() {',
      '  useEffect(() => {',
      '    setInterval(() => 똑딱(), 1000);',  // 치우는 짝이 없다
      '  }, []);',
      '}',
    ].join('\n'),
  },
  {
    이름: '가짜/파스.js',
    글: [
      'export function 읽기(받은것) {',
      '  const v = JSON.parse(받은것);',       // 박은 글이 아니다 · try 가 없다
      '  return v;',
      '}',
    ].join('\n'),
  },
  {
    이름: '가짜/조용히.jsx',
    글: [
      'export default function 목록() {',
      '  useEffect(() => {',
      '    client.get(\'/things\').then(({ data }) => set(data));',   // `.catch` 가 없다
      '  }, []);',
      '}',
    ].join('\n'),
  },
];

// ── 거들이 ──
function 파일들(roots, re) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); }
      else if (re.test(e.name)) out.push(p);
    }
  };
  roots.forEach(r => walk(path.join(ROOT, r)));
  return out;
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

// ─── 달리기 ───────────────────────────────────────────────────────────────
(async () => {
  if (process.argv.includes('--되돌려') || process.argv.includes('--selftest')) {
    say('정석 자 되돌려-FAIL — 일부러 어긋난 묶음을 먹인다');
    process.exit(되돌려().진수 ? 1 : 0);
  }
  say('정석 검사소 — ' + new Date().toISOString().slice(0, 16).replace('T', ' ') +
    (OFFLINE ? ' · offline' : ' · ' + LIVE));
  대조();
  await 실물();
  분기();
  류();

  // ── ★ **이 자의 자기점검 22건이 아무 셈에도 안 들어갔다** ── (2026-12-03 · 벼림 결정)
  //
  // 이 자는 **라이브 그물을 탄다.** 그래서 `npm run check` 묶음에는 **안 넣는다** —
  // 그물이 없거나 라이브가 자는 자리에서 묶음 전체가 FAIL/터짐이 되고, 그때 사람이
  // 배우는 것은 「자를 무시하자」다. 세션 첫 걸음으로 손으로 도는 자로 둔다.
  //
  // ★ 대신 **제 셈을 제가 찍는다.** 여태 `--되돌려` 는 **따로 돌려야만** 보였고
  // 평소 셈(`판정한 항목 N`)에 **한 건도 안 들어갔다** — 22건 중 하나가 썩어도
  // 수가 안 줄어든다. `29fdbad`(「건너뛴 자가 아무도 안 돌린다」)와 같은 류를
  // **이 자 자신이** 가지고 있었다. 그래서 매번 조용히 돌려 **판에 한 줄로 올린다.**
  {
    const 자기 = 되돌려(true);
    const 됐나 = 자기.총수 > 0 && !자기.진수;
    // ★ **화면 줄과 판 줄을 한 벌로 쓴다** — 둘로 적었더니 0건 갈래에서 화면만
    // 「통과 -1」이라는 **없는 수**를 지어냈다 (12/3 · 되돌려가 잡았다)
    const 셈글 = 자기.총수 === 0
      ? `**한 건도 못 돌렸다** — ${자기.까닭 || '까닭 모름'}`
      : `자기점검 ${자기.총수}건 · 통과 ${자기.총수 - 자기.진수}`
        + (자기.진수 ? ` · **안 잡히는 것 ${자기.진수}건** [${자기.진이름.slice(0, 3).join(' · ')}]` : '');
    const 자기결과 = add('자기점검', '이 자의 되돌려-FAIL', 됐나 ? 'PASS' : 'FAIL', 셈글);
    say('\n── 5. 자기점검 — 이 자가 거짓을 내지 않는가 (`--되돌려` 를 조용히 돌린다) ──');
    say(`  ${표(자기결과)} ${셈글}`);
  }

  // ── ★ **먹힌 백슬래시** ── (12/3 · 근호가 류를 열었다)
  //
  // 오늘 창 넷이 **같은 병을 여섯 번** 밟았다(내 손에서 둘 · 근호 셋 · 11/17 셋은 옛것).
  // 껍데기가 백슬래시를 하나 먹으면 `\.` → `.` 로 **넓어지고**, `\d` → `d` 로
  // **글자**가 된다. 넓어진 쪽은 **실제 이름이 전부 그대로 걸려 셈이 안 변하니
  // 되돌려가 안 운다** — 근호의 `check-tidy.cjs:134` 가 그 자리였다.
  // 「식을 넣은 뒤 `\.` 수를 세는 것까지가 한 건」을 **사람 손에서 자로** 옮긴다.
  {
    // ★ **모집단에서 빌드 산출물을 뺀다.** 첫 판은 경로를 **Windows 구분자 그대로**
    // 걸러서 `frontend/dist` 가 들어왔고, **압축된 조각에서 나눗셈을 정규식으로 읽어**
    // 거짓 165건을 냈다. 사람이 적는 자리만 본다 — 산출물은 고칠 자리가 아니다.
    const 볼것 = 파일들([''], /\.(cjs|js|mjs)$/)
      .map((f) => rel(f))
      .filter((r) => !/(^|\/)(node_modules|dist|build|coverage|android|ios|\.vite|\.git)(\/|$)/.test(r))
      .map((r) => ({ 이름: r, 글: fs.readFileSync(path.join(ROOT, r), 'utf8') }));
    const { 식수, 제대로, 걸린것 } = 먹힌escape.훑기(볼것);
    // ★ **0건은 통과가 아니다** — 가짜를 먹여 그물이 살아 있는지 먼저 본다
    const 가짜 = 먹힌escape.훑기(먹힌escape.가짜식);
    const 그물 = 가짜.걸린것.length === 3;
    const escape셈 = `조각 ${볼것.length}개 · 정규식 리터럴 ${식수}개 · 역슬래시를 제대로 쓴 식 ${제대로}개`
      + ` · 가짜 일곱에서 ${가짜.걸린것.length}/3 잡힘`;
    const escape결과 = add('먹힌escape', '정규식에서 먹힌 백슬래시',
      !그물 ? 'FAIL' : (걸린것.length ? 'FAIL' : 'PASS'),
      !그물 ? `**그물이 죽었다** — 가짜 일곱에서 ${가짜.걸린것.length}건만 잡힌다(셋이어야 한다). 아래 0건은 통과가 아니다`
        : 걸린것.length ? `먹힌 자리 ${걸린것.length}건 — ${걸린것.slice(0, 6).map((h) => h.자리 + '(' + h.꼴 + ')').join(' ')}`
          : `먹힌 자리 0건 · ${escape셈}`);
    say('\n── 6. 먹힌 백슬래시 — 껍데기가 역슬래시를 먹은 식이 남았는가 ──');
    say(`  ${표(escape결과)} 먹힌 자리 ${걸린것.length}건`);
    say(`        ★ 모집단 — ${escape셈}`);
    if (!그물) say('        ★ **그물이 죽었다 — 위 0건은 통과가 아니다**');
    const 겹침없이 = [...new Map(걸린것.map((h) => [h.자리 + h.꼴, h])).values()];
    for (const h of 겹침없이.slice(0, 12)) say(`        ${h.자리}  [${h.꼴}]  /${h.몸}/`);
  }

  const 판정 = (r) => rows.filter(x => x.결과 === r).length;
  const 센것 = rows.filter(x => x.결과 === 'PASS' || x.결과 === 'FAIL').length;
  const FAIL = 판정('FAIL');
  const 보고서 = {
    때: new Date().toISOString(),
    라이브: OFFLINE ? null : LIVE,
    HEAD: (git('rev-parse', '--short', 'HEAD') || '').trim(),
    센것, FAIL, READ: 판정('READ'), SKIP: 판정('SKIP'),
    결함비율: 센것 ? +(FAIL / 센것 * 100).toFixed(1) : 0,
    항목: rows,
  };
  fs.writeFileSync(path.join(__dirname, 'last-report.json'), JSON.stringify(보고서, null, 2), 'utf8');

  if (JSON_ONLY) { console.log(JSON.stringify(보고서, null, 2)); process.exit(FAIL ? 1 : (판정('SKIP') ? 2 : 0)); }

  // ── ★ **나가는 수도 「못 본 것」을 알린다** ── (2026-12-02 · 근호가 짚었다)
  //
  // `FAIL ? 1 : 0` 은 **미검증을 통과로 내보낸다.** 글 쪽에서는 오늘 그 병을
  // 고쳤는데(`SKIP` 을 판에 올리고 끝줄을 가른다) **수 쪽에 남겨 두면** 받는 쪽이
  // 생기는 날 그게 바로 「FAIL 아닌 것을 전부 통과」다.
  // **2 는 「FAIL 은 없고 못 본 것이 있다」** 를 뜻한다 (1 = FAIL).
  const 줄 = '─'.repeat(62);
  say('\n' + 줄);
  say(`판정한 항목 ${센것} · PASS ${센것 - FAIL} · **FAIL ${FAIL}** · 읽을 자리 ${판정('READ')} · 건너뜀 ${판정('SKIP')}`);
  say(`결함비율 ${보고서.결함비율}%   (FAIL ÷ 판정한 항목)`);
  if (FAIL) rows.filter(x => x.결과 === 'FAIL').forEach(x => say(`  FAIL  [${x.분류}] ${x.id} — ${x.근거}`));
  say('읽을 자리(READ)는 결함이 아니다 — 정석이 읽어서 확정한다');
  say(줄);
  // **끝줄이 「전부 통과」로 못 본 것을 덮지 않게 한다** — 건너뜀은 통과가 아니고
  // 「안 본 것」이다. 셈 줄에는 수로 있는데 끝줄만 보고 넘기면 그대로 묻힌다
  // (2026-12-02 · `probe-live` 에서 같은 자리를 고쳤다 · `4303438`)
  const 못본것 = 판정('SKIP');
  say(FAIL ? `${FAIL}건이 통과하지 못했다`
    : (못본것 ? `본 것은 대조·실물 전부 통과 — 다만 **${못본것}건은 못 봤다**` : '대조·실물 전부 통과'));
  process.exit(FAIL ? 1 : (판정('SKIP') ? 2 : 0));
})();
