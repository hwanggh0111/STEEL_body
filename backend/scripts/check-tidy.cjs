// **검사가 쓰고 간 임시 DB 가 남아 있지 않은가** (2026-10-28).
//
//   npm run tidy      (npm run check 의 **맨 끝**에 들어 있다)
//
// ── 왜 ──
//
// `backend/scripts/.check-fresh.photos.json` 이 **열흘 가까이 늘 바뀐 채로**
// git status 에 떠 있었다. 치우는 쪽은 멀쩡했다 — 끝에서 `unlinkSync` 로 둘을
// 지운다. 다시 만든 것은 **나가는 쪽**이었다: `db.js` 의 `process.on('exit')` 가
// `_flushPhotosSync()` 를 돌려서, 지운 파일을 `process.exit()` 뒤에 되살렸다.
// 본체는 `db.flushNow()` 를 불러 「안 쓴 것 없음」이 되어 안 되살아났고,
// **사진만 안 쓴 채로 남아 있었다.**
//
// 값이 작아 보이지만 둘을 끌고 온다 —
//   1. 날시각이 든 파일이 늘 바뀌어 **훅 나눠 커밋하는 자리가 매번 어긋난다**
//   2. 한 번 올라간 뒤에는 gitignore 로는 안 막힌다 (이미 들고 있는 파일)
//
// ── 여기가 지키는 것 ──
//
// **글자를 보지 않는다.** 이 검사는 `npm run check` 맨 끝에서 **그 앞의 검사
// 서른셋이 돌고 난 작업 트리를 본다** — 누가 무엇을 지웠다고 적어두었는지와
// 상관없이, 남아 있으면 남아 있는 것이다.
//   1. 임시 DB 모양의 파일이 작업 트리에 **있으면** FAIL (그 앞 검사가 안 치웠다)
//   2. 그 모양이 **git 에 올라가 있으면** FAIL (gitignore 가 못 막는 자리)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
// 주석 걷기는 **몸통 한 벌**을 쓴다 — 두 벌로 늘리면 한 벌만 고쳐진다 (`a085034`)
const { 알맹이 } = require('../../scripts/lib/census.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const ROOT = path.join(__dirname, '..', '..');

// 검사·재는 자리가 쓰는 임시 DB 의 이름 꼴. 사진 짝(`.photos.json`)까지 같이 걸린다.
// **이름 꼴이 두 가지다** — `.check-나.json` 과 `.나-check.json`(일곱). 좁게 보면
// 그 절반이 안 보인다 (gitignore 도 같은 자리에서 반만 막고 있었다)
const TEMP = /^\.[\w.-]*(check|bench|probe|boot)[\w.-]*\.json$/;

// 위 `TEMP` 와 **같은 이름 꼴을 코드가 글자로 들고 있는가** — 자가 임시 DB 를
// **작업 트리 안에** 짓는다는 표다(`path.join(__dirname, '..', '.check-나.json')`).
// `TEMP` 는 **파일 이름 하나**를 재고 이쪽은 **글 속의 따옴표 안**을 재므로 식이 둘이다
const 트리안이름 = /'\.[\w.-]*(?:check|bench|probe|boot)[\w.-]*\.json'/;

// 사람의 자료는 여기서 보지 않는다 — `blackiron.json` · `photos.json` 은 **살아 있는
// 파일**이고 gitignore 가 막는다. 여기서 보는 것은 **점으로 시작하는 임시 것**뿐이다
const DIRS = ['', 'backend', 'backend/scripts', 'frontend', 'frontend/scripts'];

console.log('── 작업 트리에 남은 임시 DB ──');
const left = [];
// ★ **모집단을 센다** (2026-12-01 · 맵시 · `check-census` 규칙).
// 이 자리는 **「없다」를 말하는 자**라서 눈먼 0 이 가장 조용하다 — 폴더가 옮겨지면
// `existsSync` 갈래로 **전부 건너뛰고** `left` 가 비어 「찌꺼기 없다」로 통과한다.
// 그래서 **본 폴더 수와 본 이름 수**를 먼저 말한다
let 본폴더 = 0;
let 본이름 = 0;
for (const d of DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir)) continue;
  본폴더 += 1;
  for (const name of fs.readdirSync(dir)) {
    본이름 += 1;
    if (TEMP.test(name)) left.push(path.posix.join(d || '.', name));
  }
}
ok(`★ 모집단이 살아 있다 — 본 폴더 ${본폴더}/${DIRS.length}개 · 본 이름 ${본이름}개`,
  본폴더 === DIRS.length && 본이름 > 30, true);
ok('검사가 쓰고 간 임시 DB 가 없다', left, []);
if (left.length) {
  console.log('     ↑ 이 파일을 만든 검사가 끝에서 안 지웠다. 지우는 줄이 있는데도');
  console.log('       남아 있으면 **나가는 쪽**을 본다 — `db.js` 의 process.on(\'exit\') 가');
  console.log('       `_flushPhotosSync()` 를 돌린다. `db.flushPhotosNow()` 를 지우기 **전에** 부른다');
}

// ── ★ **원자적 쓰기의 임시 파일은 안 보고 있었다** ── (2026-11-26 · 정석, 전수검사 ③)
//
// 위 `TEMP` 는 **임시 DB 모양**(`.check-*.json`)만 본다. 그런데 쓰는 중에 프로세스가
// 죽으면 **`파일.writing`** 이 남는다(`storage.js` 의 원자적 쓰기) — 오늘 트리에 셋
// 있었다(`.check-order.json.writing` · `.check-range…` · `.check-session…`).
// 이 자가 세우려던 것이 「**작업 트리에 찌꺼기를 남기지 않는다**」인데 그 꼴을
// 안 봤다. 이름을 세는 자는 또 새므로 — **꼬리로** 본다(`.writing` 로 끝나는 것 전부).
//
// 뜰 때 치우는 손도 같이 뒀다(`storage.sweepTemp`). 그래도 **검사가 남기고 간 것**은
// 서버를 안 띄우면 안 치워지므로 여기서 운다
console.log('');
console.log('── 원자적 쓰기가 남긴 임시 파일 (`*.writing`) ──');
{
  const 남은것 = [];
  for (const d of DIRS) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (/\.writing(\.sync)?$/.test(name)) 남은것.push(path.posix.join(d || '.', name));
    }
  }
  ok('남은 `.writing` 이 없다', 남은것, []);
  if (남은것.length) {
    console.log('     ↑ 쓰다 죽은 자취다. 지워도 된다 — 본 파일은 그 옆에 온전히 있다');
    console.log('       (서버를 띄우면 `storage.init` 의 `sweepTemp` 가 본 DB 옆의 것은 치운다)');
  }
}

// ── ★ **찌꺼기를 치우는 손을 등록했는가** ── (2026-11-27 · 정석)
//
// 위 꼬리 검사는 **그 자리에 남아 있을 때만** 운다. 그런데 그 꼴이 나는 자리는
// **서버를 띄워 `kill()` 로 끊는 자 넷**이고(윈도 `kill()` 은 `TerminateProcess` 라
// 끝내는 손이 아예 안 돈다), 그 찌꺼기는 **그 자를 다시 돌릴 때까지** 트리에 앉아
// 있는다. 즉 전수를 한 바퀴 돌린 **뒤에** 남는다 — 돌리는 중에 보는 이 자는
// 그때 조용하다. 11/27 에 둘이 또 남았다(`.check-order.json.writing` ·
// `.check-range.json.writing`).
//
// 고친 뒤 **같은 구멍이 다시 생기지 않게** 보는 자리는 여기다 —
// **임시 DB 를 쓰는 자가 공용 손(`_tmpdb.cjs`)을 등록하는가.** 그 손은 들어올 때와
// 나갈 때 `.json` · `.photos.json` · `.writing` · `.writing.sync` 를 다 치운다.
// 자 서른이 그것을 쓰는데 **서버를 띄우는 넷만 제 목록을 들고 있었고, 거기에
// `.writing` 이 빠져 있었다.** 새 자를 쓰는 사람이 그것을 기억해야 하는 구조였다.
//
// **꼴을 베끼지 않는다** — 「`_tmpdb` 라는 글자가 있나」가 아니라, `DB_FILE` 을 제
// 임시 파일로 돌리는 자를 **찾아서** 그 자가 그 손을 걸었는지 본다
console.log('');
console.log('── 임시 DB 를 쓰는 자가 어디에 두고, 치우는 손을 걸었는가 ──');
{
  const 자리 = path.join(ROOT, 'backend', 'scripts');
  const 빠진것 = [];
  const 안에둔것 = [];
  let 센것 = 0;
  for (const name of (fs.existsSync(자리) ? fs.readdirSync(자리) : [])) {
    // ★ 이 줄의 `\.` 도 셸에 한 번 먹혔다(`.*.cjs`) — 12/3 에 넷째로 밟은 자리다.
    //   되돌려가 **안 울었다**: `.` 은 literal `.` 도 받으니 실제 이름은 전부 그대로
    //   걸려서 셈이 안 변했다. **거짓이 아니라 넓어진 식**이라 조용했다. 식을 손으로
    //   적는 것만으로는 안 되고, **넣은 뒤 `\.` 수를 세는 것**까지가 한 건이다
    if (!/^check-.*\.cjs$/.test(name)) continue;
    // 제 몸통은 세지 않는다 — 위 까닭 글이 **보기로** 임시 파일 이름을 들고 있다
    if (name === 'check-tidy.cjs') continue;
    const src = fs.readFileSync(path.join(자리, name), 'utf-8');
    // ★ **주석을 걷는 손은 몸통 한 벌을 쓴다** — 옛 판은 줄 주석만 걷는 제 손을
    //   들고 있었다. 이 파일의 까닭 글이 **덩이 주석 안에** 임시 파일 이름을
    //   보기로 들고 있으니, 줄 주석만 걷으면 **제 설명이 코드로 읽혀** 거짓 FAIL
    //   이 난다. 12/2 에 「걷기가 두 벌이었다」로 닫은 그 류다 (`a085034`)
    const 코드 = 알맹이(src);
    if (!코드.includes("DB_FILE")) continue;
    센것 += 1;
    // 트리 안에 짓는가 — 위 `TEMP` 와 **같은 이름 꼴**을 코드가 글자로 들고 있으면
    // 그렇다. 이름 꼴 둘(`.check-나.json` · `.나-check.json`)을 한 식으로 본다.
    //
    // ★ **이 줄을 손으로 적는다.** 처음에 셸을 거쳐 넣었더니 역슬래시가 먹혀
    // `[w.-]` 가 됐다 — **아무것도 안 잡는 식**이고 자는 조용히 통과했다.
    // 되돌려-FAIL(② 한 자를 트리 안으로 되돌림)이 그것을 잡았다 (12/3 · 근호)
    if (트리안이름.test(코드)) 안에둔것.push(name);
    // ★ **글자가 아니라 「부르는 꼴」을 본다** ── (2026-12-03 · 근호)
    //
    // 옛 판은 `코드.includes("_tmpdb.cjs")` 였다. 그런데 자리를 옮기면서 **같은
    // 파일에서 `_tmpdb.cjs` 의 `임시길()` 을 불러 길을 받게** 했더니, 옮긴 자
    // **마흔다섯이 치우는 손을 안 걸어도 그 글자를 들고 있게** 됐다 —
    // **내 고침이 이 판정을 통째로 거짓 통과로 만들었다.** 되돌려-FAIL ④(한 자에서
    // 손을 뗌)가 안 울어서 잡았다. **고치면서 더 먹은 자리**다.
    //
    // 그래서 **함수로 부르는 꼴**만 손으로 센다 — `require('./_tmpdb.cjs')(…)`.
    // `.임시길(` 은 길을 받는 손이고 치우는 손이 아니다
    if (!/require\(['"]\.\/_tmpdb\.cjs['"]\)\s*\(/.test(코드)) 빠진것.push(name);
  }
  // **0건은 통과가 아니다** — 찾는 꼴이 어긋나면 조용히 다 지나간다
  // 말머리에 **「모집단」**을 적는다 — `check-census` 가 이 낱말로 알아본다 (12/1 규칙)
  ok('★ 모집단이 살아 있다 — DB_FILE 을 제 임시 파일로 돌리는 자 ' + 센것 + '개 (예순은 넘는다)',
    센것 > 60, true);
  ok('★ 임시 DB 를 작업 트리 안에 두는 자가 없다', 안에둔것, []);
  if (안에둔것.length) {
    console.log('     ↑ 창이 넷이고 트리는 하나다 — 이름이 같으면 **남의 판을 덮고**,');
    console.log('       이 자가 남의 살아 있는 파일을 집어 **거짓 FAIL** 을 낸다.');
    console.log("       고치는 법: `const TMP = require('./_tmpdb.cjs').임시길('<표>');`");
    console.log('       (`os.tmpdir()` + 프로세스 번호 — 창마다 다른 파일이 된다)');
  }
  // ── ★ **옛 빚 열여덟을 글자로 박는다** ── (2026-12-03 · 근호)
  //
  // 옛 판은 모집단을 **「트리 안에 두는 자」**로 좁혀서, 밖에 두는 자는 손을 걸었나
  // **아예 안 봤다.** 자리를 전부 밖으로 옮기고 모집단을 `DB_FILE` 쓰는 자 전부로
  // 넓히니 **열여덟이 손을 안 걸고 있던 것**이 드러났다.
  //
  // 이것은 내가 만든 결함이 **아니고**, 그렇다고 좁혀서 덮을 것도 **아니다**
  // (좁히면 다음 사람이 같은 구멍을 다시 못 본다). 그래서 **수를 글자로 박고**
  // 새로 생기는 것만 FAIL 한다 — 빚은 줄어들 때만 이 줄을 고친다.
  //
  // ★ 자리가 `os.tmpdir()` 라도 손은 필요하다 — 이름에 프로세스 번호가 붙어
  // **겹치지는 않지만 지워지지도 않는다.** 돌릴수록 쌓인다.
  // ── ★ **열여덟 중 여섯은 갚았다 — 그리고 목록의 뜻을 좁힌다** ── (2026-12-03 · 벼림)
  //
  // 열여덟을 **하나씩 돌려** 임시 자리의 파일 수를 전후로 셌다. 「손이 안 걸렸다」와
  // 「찌꺼기가 남는다」는 **다른 말이었다** —
  //
  //   실제로 남긴 것 **여섯** — errorlog 114 · blocked 117 · logfile 115 ·
  //                            hygiene 96 · lockpair 103 · gymkey 80 (임시 자리에 쌓여 있던 수)
  //   남기지 않은 것 **열둘** — 자식 프로세스로만 돌거나(`DB_FILE:` env), `never.json`
  //                            처럼 **안 쓰는 자리**를 가리키거나, 흐름 안에서 제 손으로 지운다
  //
  // ★ 글자만 읽어 가른 첫 판은 **셋을 틀렸다**(`pwkick`·`tables`·`unban` 을 「샌다」로
  // 집었는데 안 샜다). **돌려 보기 전에는 알 수 없었다.** 그래서 이 목록을 「새는 자」로
  // 읽지 마라 — **「공용 손이 없는 자」**다. 끊겼을 때(Ctrl+C)는 남을 수 있으니 갚을 자리는
  // 맞지만, 급한 쪽은 **돌릴 때마다 쌓이던 여섯**이었고 그것은 닫혔다.
  //
  // 갚은 여섯은 까닭이 하나다 — 지우는 줄이 **`db.js` 보다 먼저** 걸려 있었다. 나가는
  // 손은 등록 순서대로 도니까 `db.js` 의 `_flushImmediate()` 가 **지운 파일을 되살린다.**
  const 옛빚 = [
    'check-pgrun.cjs', 'check-photoram.cjs', 'check-pwkick.cjs', 'check-routinerow.cjs',
    'check-seclogdisk.cjs', 'check-shrinkold.cjs', 'check-storage.cjs', 'check-sweep.cjs',
    'check-tables.cjs', 'check-triage.cjs', 'check-unban.cjs', 'check-web.cjs',
  ];
  const 새로생긴것 = 빠진것.filter((n) => !옛빚.includes(n));
  // 갚은 것은 목록에서 빼야 한다 — 안 빼면 목록이 썩어 **다시 생긴 것을 덮는다**
  const 이미갚은것 = 옛빚.filter((n) => !빠진것.includes(n));
  ok('★ 공용 손이 빠진 자가 새로 생기지 않았다 (옛 빚 ' + 옛빚.length + '개는 따로 센다)',
    새로생긴것, []);
  ok('★ 옛 빚 목록이 썩지 않았다 — 갚은 것은 목록에서 뺀다', 이미갚은것, []);
  if (새로생긴것.length) {
    console.log('     ↑ 그 자가 끝내도(또는 끊겨도) 찌꺼기가 남는다 — 자리가 밖이어도 그렇다.');
    console.log("       고치는 법: `const 치운다 = require('./_tmpdb.cjs')(TMP_DB);` 를 걸고");
    console.log('       끝에서 `치운다()` 를 부른다 (제 목록을 들고 있으면 꼴이 하나 빠진다)');
  }
  console.log('     (옛 빚 ' + 빠진것.filter((n) => 옛빚.includes(n)).length + '개 — 자리는 밖이라 트리는 깨끗하다. 갚을 자리로 적어둔다)');
}

console.log('');
console.log('── git 이 들고 있는 것 ──');
let tracked = [];
try {
  const out = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  tracked = out.split('\n').filter((l) => TEMP.test(path.posix.basename(l.trim())));
} catch (err) {
  console.log('SKIP git 을 못 불렀다 (' + err.message.split('\n')[0] + ')');
  tracked = null;
}
if (tracked !== null) {
  ok('임시 DB 가 git 에 올라가 있지 않다', tracked, []);
  if (tracked.length) {
    console.log('     ↑ `git rm --cached <파일>` 로 빼고 .gitignore 에 그 자리를 적는다.');
    console.log('       **이미 들고 있는 파일은 gitignore 로 안 막힌다** — 그래서 빼는 것이 먼저다');
  }
}

console.log('');
// ── **`backend/scripts/` 아래의 `.json` 은 전부 임시다** ── (2026-10-31)
//
// 위 `TEMP` 는 **이름 꼴**로 센다(`check`·`bench`·`probe`·`boot`). 오늘 한 번
// 재보려고 `.x.json` 을 만들었더니 **그 꼴에 안 걸려 커밋에 끼어 올라갔다** —
// 10/28 ① 이 바로 그 자리였고(「gitignore 가 이름 꼴 반만 막고 있었다」) 그날 꼴을
// 둘로 늘렸는데, **셋째 꼴을 내가 또 만들었다. 이름을 세는 자는 또 새는 자다.**
//
// 그래서 그 칸만은 **이름을 안 센다** — 올려야 할 `.json` 이 하나도 없는 자리다
// (검사·재는 자가 쓰고 지우는 것뿐이다). 남은 것도, git 에 든 것도 FAIL 한다
console.log('');
console.log('── backend/scripts 아래의 json (전부 임시다) ──');
{
  const dir = path.join(ROOT, 'backend', 'scripts');
  const 남은것 = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')) : [];
  ok('남아 있는 json 이 없다', 남은것, []);
  let 든것 = [];
  try {
    const out = execFileSync('git', ['ls-files', 'backend/scripts'], { cwd: ROOT, encoding: 'utf8' });
    든것 = out.split(String.fromCharCode(10)).map((l) => l.trim()).filter((l) => l.endsWith('.json'));
  } catch { 든것 = []; }
  ok('git 이 들고 있는 json 이 없다', 든것, []);
  if (든것.length) {
    console.log('     ↑ `git rm --cached <파일>` 로 먼저 뺀다 — **이미 들고 있는 파일은 gitignore 로 안 막힌다**');
  }
}
console.log(bad === 0 ? '모두 통과' : bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
