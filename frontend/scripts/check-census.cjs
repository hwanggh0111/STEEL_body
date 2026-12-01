// **훑는 자가 「몇 자리를 봤는지」를 말하는가** (2026-12-01 · 맵시 · 정석 2차에서 나온 규칙)
//
//   npm run census     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 12/1 에 정석이 내 `check-zoom` 에서 2차를 하나 닫았다. 그 자의 네 절이 전부
// **`→ []` 만 찍고 몇 자리를 봤는지를 안 말했다.** 훑기가 조용히 꺼지면 —
// 파일 꼴이 바뀌어 `style={{` 를 못 찾거나, 폴더가 옮겨져 훑기가 0개를 돌거나 —
// **출력이 글자 하나 다르지 않다.** `[]` 이고 통과다. 「볼 것이 없었다」와
// 「봤는데 깨끗했다」가 **같은 글자**로 나온다.
//
// ★★ **`--되돌려` 는 이 구멍을 막지 못한다.** 되돌려는 **글을 직접 먹이므로**
// 훑기가 0개를 돌아도 멀쩡히 빨개진다 — 식은 지켜지는데 **모집단은 안 지켜진다.**
// 즉 **되돌려-FAIL 을 갖춘 자에도 이 구멍이 남는다.** 이 집이 세운 「0건은 통과가
// 아니다」의 **마지막 한 칸**이 여기였다.
//
// 그래서 규칙이 섰다 — **훑는 자는 `ok('모집단이 살아 있다', 센것 > N, true)` 를
// 같이 박는다.** 이 자는 그 규칙을 지킨다. 규칙을 사람 기억에 두면 다음 자에서 또 빠진다.
//
// ── 무엇을 훑는 자로 보는가 ──
//
// `readdirSync` 로 **폴더를 돌면서** 파일을 모으는 자다. 파일 **한 장**을 열어 보는
// 자(`readFileSync('src/x.jsx')`)는 아니다 — 그 자리는 파일이 없어지면 **터진다**
// (조용하지 않다. `run-checks` 가 「터진 것」으로 따로 센다).
//
// ── 무엇을 모집단 선언으로 보는가 ──
//
// **말머리에 「모집단」이 적힌 `ok(…)` 줄**이고, 그 줄이나 바로 다음 줄에서 **수와
// 견주는** 것이다 (`ok('★ 모집단이 살아 있다', 센것.칸 > 300, true)`). 글로만
// 「본 것: …」을 **찍는 것은 선언이 아니다** — 아무도 그 수를 단언하지 않으면
// 0 이 되어도 통과한다 (`check-modal` 이 바로 그 꼴이었다: 「덮개 8 자리」를 찍기만 했다).
// `ok()` 손이 없는 자는 **이름에 `모집단` 이 든 변수**로 받는다(`check-modal`).
//
// ── 비키는 자리 ──
//
// 이 자 자신뿐이다 — 제 모집단은 제가 따로 센다. 그 밖에 비킬 것이 생기면
// `비킴` 에 **까닭과 함께** 적는다. 조용히 빼지 않는다.
//
//   node scripts/check-census.cjs --되돌려     일부러 어긋낸 꼴을 먹여 빨개지는지 본다
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

/** 주석을 걷는다 — 머리글에 `readdirSync` 를 적어둔 자가 많다 (이 자가 그렇다) */
const 알맹이 = (글) => {
  let 밖 = '';
  let i = 0;
  for (;;) {
    const a = 글.indexOf('/*', i);
    if (a < 0) { 밖 += 글.slice(i); break; }
    밖 += 글.slice(i, a);
    const b = 글.indexOf('*/', a + 2);
    if (b < 0) break;
    i = b + 2;
  }
  return 밖.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
};

/** 훑는 자인가 — 폴더를 돌며 파일을 모은다 */
const 훑는자인가 = (몸) => /readdirSync/.test(몸);

// ── ★ **괄호를 세지 않는다** ── (2026-12-01 · 맵시, 두 번 틀려 여기 왔다)
//
// 처음엔 `ok(` 부터 괄호가 닫히는 데까지를 집었다. 그런데 **문자열·정규식 속의
// 괄호**에 셈이 넘어가 **엉뚱하게 멀리까지** 집어오고, 거기 끼어든 수를 보고
// 「메웠다」고 적었다 — `check-afterauth` · `check-basement` 를 그렇게 **거짓
// 수락**했다. 그 반대도 겪었다: 이름으로 고르다가(`length` · `센것`) 셈 이름이
// `짝` · `영역` · `본부름` · `watched` 인 자 다섯을 **「안 메웠다」고 거짓 적었다**
// (`check-guard` · `check-keys` · `check-live` · `check-stuck` · `check-modal`).
//
// **두 방향으로 틀려 보고 알았다 — 이름으로도, 괄호로도 안 된다.** 그래서 줄
// 단위로 보고, 아래 ★★ 처럼 **말머리를 규칙으로 못 박았다.**
// ★★ **말투를 쫓다 네 번 틀렸다 — 그래서 규칙을 하나로 못 박는다** (12/1 · 맵시)
//
// 「찾았다」를 받아주니 「찾은 자리가 있다」가 빠졌고(`check-alert`), 「봤다」를
// 받아주니 「한 자리라도 봤다」만 걸렸다(`check-stuck`). 사람이 쓰는 말은 끝이 없다 —
// **자연어를 쫓는 자는 영영 반쯤 눈을 감는다.**
//
// 그래서 **규칙을 바꾼다: 모집단을 단언하는 줄은 말머리에 「모집단」을 적는다.**
// 이미 그렇게 적은 자가 넷이고(`check-zoom` · `check-keys` · `check-guard` ·
// `check-live`), 안 적은 자는 **말머리 한 낱말만 고치면 된다.** 그러면
//   ⑴ 이 자가 **글자 하나로** 알아본다 — 괄호도 이름도 안 센다
//   ⑵ 사람이 출력을 읽을 때 **그 줄이 무엇인지 바로 보인다**
//   ⑶ 「모집단」이라는 말이 집 안에서 **한 뜻**으로 굳는다
const 말투 = /모집단/;
// ★ `\w` 는 **한글을 안 읽는다.** 처음에 `\b[\w.]+` 로 이름까지 집었더니
// `본부름 > 10` · `짝 > 0` 이 안 잡혔다 — 한글 이름을 쓰는 이 집에서는 **이름을
// 보는 자가 조용히 반쯤 눈을 감는다.** 말투는 위에서 이미 봤으니 여기서는
// **수와 견주는 것**만 본다
const 수견줌 = /(?:>=|>|<=|<|===)\s*\d+/;

/** 모집단을 **단언**하는가 — 글로만 찍는 것은 선언이 아니다 */
const 모집단선언 = (몸) => {
  const 줄들 = 몸.split('\n');
  for (let i = 0; i < 줄들.length; i += 1) {
    const 줄 = 줄들[i];
    if (!/\bok\(/.test(줄) || !말투.test(줄)) continue;
    if (수견줌.test(줄) || 수견줌.test(줄들[i + 1] || '')) return true;
  }
  // `ok()` 손이 없는 자도 있다 — `check-modal` 은 OK/FAIL 을 손으로 찍고
  // `process.exit` 로 끝낸다. 그 꼴은 **이름에 `모집단` 이 든 변수**로 받는다.
  // 주석은 이미 걷혔으니 「주석에만 적어두고 아무것도 안 하는」 꼴은 안 걸린다
  if (/(?:const|let)\s+모집단\w*/.test(몸) && 수견줌.test(몸)) return true;
  return false;
};

const 자들 = [
  ...fs.readdirSync(path.join(ROOT, 'scripts'))
    .filter((f) => /^check-.*\.cjs$/.test(f))
    .map((f) => ({ 이름: 'frontend/scripts/' + f, 자리: path.join(ROOT, 'scripts', f) })),
];

// 까닭을 적어 비킨 자 — **조용히 빼지 않는다**
const 비킴 = {
  'frontend/scripts/check-census.cjs': '이 자 자신 — 아래에서 제 모집단을 따로 센다',
};

// ── **옛 자 서른여덟 — 톱니바퀴로 메운다** ── (2026-12-01 · 맵시)
//
// 규칙이 선 날(12/1) **이미 있던** 훑는 자 중 서른여덟이 말머리에 「모집단」을 안
// 적었다. 한꺼번에 고치면 `npm run check` 가 서른여덟 번 빨개져 **전수 중인 사람을 막는다** — 그래서
// 여기 적어 비킨다. 다만 **두 방향으로 조인다**:
//
//   ⑴ **새로 지은 훑는 자는 즉시 걸린다** (이 목록에 없으므로)
//   ⑵ **고치면 목록에서 빠져야 한다** — 이 목록에 있는데 이제 모집단을 말하는 자가
//      있으면 그것도 FAIL 이다. 그래야 목록이 **줄기만 한다**
//
// 즉 이 수는 **늘 수 없고 줄기만 한다.** 메운 사람이 한 줄을 지우면 그만큼 줄어든다.
const 옛자 = [
  'check-afterauth', 'check-alive', 'check-basement', 'check-brand',
  'check-cardiohands', 'check-contrast', 'check-corner', 'check-cut',
  'check-data', 'check-datehands', 'check-dayflip', 'check-daygap',
  'check-dead', 'check-devframe', 'check-export', 'check-font',
  'check-fontfeat', 'check-gone', 'check-hooks', 'check-imports',
  'check-isoday', 'check-keytap', 'check-lists', 'check-loadfail',
  'check-logo', 'check-logtypes', 'check-name', 'check-reach',
  'check-samekey', 'check-samename', 'check-screens', 'check-scroll',
  'check-stuck', 'check-take', 'check-tap', 'check-watch',
  'check-weight', 'check-weighthands',
  // 12/1 에 **내 자 일곱**을 먼저 메우고 목록에서 뺐다 — 남을 시키기 전에 내 것부터다:
  // `check-zoom` · `check-modal` · `check-alert` · `check-layer`(여기는 진짜 구멍이었다,
  // 훑은 `files` 를 아무도 단언하지 않았다) · `check-narrow` · `check-saysize` ·
  // `check-type` · `check-typedfield` (뒤 넷은 이미 단언했고 **말머리만** 고쳤다).
  // 그리고 `check-guard` · `check-keys` · `check-live` 는 **처음부터 적혀 있었다** —
  // 내 첫 그물이 못 읽어 거짓으로 적었던 것이라 뺀다
].map((n) => 'frontend/scripts/' + n + '.cjs');

const 훑는것 = [];
const 빠진것 = [];
const 비킨것 = [];
const 메워진것 = [];
const 남은옛것 = [];
for (const 자 of 자들) {
  const 몸 = 알맹이(fs.readFileSync(자.자리, 'utf8'));
  if (!훑는자인가(몸)) continue;
  훑는것.push(자.이름);
  if (비킴[자.이름]) { 비킨것.push(자.이름 + ' ← ' + 비킴[자.이름]); continue; }
  const 말한다 = 모집단선언(몸);
  if (옛자.includes(자.이름)) {
    // **메우면 목록에서 빠져야 한다** — 안 그러면 목록이 영영 안 줄어든다
    if (말한다) 메워진것.push(자.이름);
    else 남은옛것.push(자.이름);
    continue;
  }
  if (!말한다) 빠진것.push(자.이름);
}
// 목록에 적어뒀는데 **파일이 없어진** 것도 걸러낸다 — 이름이 바뀌면 조용히 비켜진다
const 없는옛것 = 옛자.filter((n) => !훑는것.includes(n));

console.log('── 훑는 자가 「몇 자리를 봤는지」를 단언하는가 ──');
// ★ 이 자도 훑는 자다 — **제 모집단부터 센다.** 안 세면 이 자가 그 구멍의 본보기가 된다
ok('★ 모집단이 살아 있다 (읽은 자 · 그중 훑는 자)',
  자들.length > 80 && 훑는것.length > 20, true);
console.log(`       본 것: 자 ${자들.length}개 · 그중 폴더를 훑는 자 ${훑는것.length}개`);
ok('훑는데 모집단을 안 말하는 자 (12/1 이후에 지은 것)', 빠진것, []);
console.log('     ↑ 걸리면 그 자에 한 줄을 박는다:');
console.log("       ok('★ 모집단이 살아 있다', 센것 > N, true)   ← 글로만 찍는 것은 선언이 아니다");
if (비킨것.length) {
  console.log('     까닭을 적어 비킨 자 ' + 비킨것.length + '개:');
  for (const x of 비킨것) console.log('       · ' + x);
}

console.log('');
console.log('── 옛 자 톱니바퀴 (줄기만 한다) ──');
console.log('     아직 안 메운 옛 자 ' + 남은옛것.length + '개 (12/1 에 38개였다)');
ok('메웠으면 목록에서 뺐다 (안 빼면 목록이 영영 안 줄어든다)', 메워진것, []);
ok('  목록에 적어둔 자가 다 제자리에 있다 (이름이 바뀌면 조용히 비켜진다)', 없는옛것, []);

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
  const 훑되말안함 = "const fs=require('fs');for(const f of fs.readdirSync(d)){}ok('없다', 난것, []);";
  const 글로만찍음 = "const fs=require('fs');fs.readdirSync(d);console.log('본 것: '+센것);ok('없다', 난것, []);";
  const 단언함 = "const fs=require('fs');fs.readdirSync(d);ok('모집단이 살아 있다', 센것.칸 > 300, true);ok('없다', 난것, []);";
  const 주석에만 = "// readdirSync 를 쓰던 자였다\nok('없다', 난것, []);";
  울어야한다('훑는데 모집단을 안 말하는 꼴', 훑는자인가(훑되말안함) && !모집단선언(훑되말안함));
  울어야한다('수를 글로만 찍는 꼴 (단언이 아니다)', 훑는자인가(글로만찍음) && !모집단선언(글로만찍음));
  조용해야한다('수를 `ok` 로 단언하는 꼴', 훑는자인가(단언함) && 모집단선언(단언함));
  조용해야한다('주석에만 `readdirSync` 가 있는 꼴 (훑는 자가 아니다)', !훑는자인가(알맹이(주석에만)));
}

console.log('');
if (bad === 0) console.log('훑는 자가 전부 제 모집단을 말합니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
