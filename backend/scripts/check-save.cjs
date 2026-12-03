// **저장하다 죽어도 기록이 남는가**, 그리고 **사람별 색인이 맞는 것을 주는가** (2026-09-19).
//
//   npm run save      (npm run check 에도 들어 있다)
//
// 9/18~19 에 `db.js` 의 저장 길을 둘로 바꿨다 —
//
//   1. **원자적 쓰기.** 여태 파일을 제자리에 덮어썼다. 그 사이에 죽으면(Render 는 메모리를
//      넘기면 바로 죽인다) **파일이 잘린 채 남고**, 다음에 뜰 때 `JSON.parse` 가 터지고,
//      `load()` 는 그것을 기본값으로 되돌린다 — **기록 전부가 사라진다는 뜻이다.**
//      이제 딴 이름으로 다 쓴 뒤 `rename` 으로 갈아끼운다
//   2. **사람별 색인.** 목록을 받을 때마다 모든 사람의 모든 줄을 훑던 것을, 내 줄만 모아
//      들고 있게 했다. 표(5초)와 달리 **저절로 낡지 않는다** — 줄이 생기거나 사라진 것을
//      놓치면 지운 기록이 계속 보인다
//
// 둘 다 **눈으로는 확인할 수 없는 자리다.** 1번은 하필 쓰는 중에 죽어야 보이고,
// 2번은 틀려도 화면은 멀쩡해 보인다 (지난 것을 보여줄 뿐이다).
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = require('./_tmpdb.cjs').임시길('save');
// 깨진 파일 몫 — 아래 「깨진 파일은 옆에 치워둔다」가 쓴다. `storage.keepBroken` 이
// 이 파일을 **`.broken-<날시각>` 으로 이름만 바꿔 옆에 둔다**(지우지 않는다). 그
// 자취가 여태 `backend/` 에 남아 **다음 check-save 가 들어오며 지울 때까지** 트리에
// 앉아 있었다 — 자리를 밖으로 옮겨 트리에 아무것도 안 남게 한다
const BROKEN = require('./_tmpdb.cjs').임시길('save-broken');
const BROKEN_표 = require('path').basename(BROKEN);
const DB_SRC = require.resolve('../src/db');
// ── ★ **내 것만 치운다** ── (2026-12-03 · 근호)
//
// 옛 판은 `backend/` 를 훑어 `.save-check` 로 시작하는 것을 **전부** 지웠다.
// 창 하나일 때는 맞았는데 창이 **넷**이 되면서 그것이 **남의 살아 있는 임시 DB를
// 지우는 손**이 됐다 — 내가 들어오며 비질하면 옆 창이 쓰던 판이 사라진다.
// 이제 자리는 `os.tmpdir()` 이고 이름에 **프로세스 번호**가 붙으니, 비질도
// **내 번호가 붙은 것만** 한다.
const clean = () => {
  const 방 = path.dirname(TMP);
  const 내표 = path.basename(TMP);          // hgh-check-save-<번호>.json
  for (const f of fs.readdirSync(방)) {
    if (f.startsWith(내표) || f.startsWith(BROKEN_표)) {
      try { fs.unlinkSync(path.join(방, f)); } catch { /* 없으면 그만 */ }
    }
  }
};
process.env.DB_FILE = TMP;
process.env.JWT_SECRET = 'x'.repeat(40);
clean();

const db = require('../src/db');

// 나가는 길에 임시 DB 를 치운다 — `db.js` 의 exit 손이 되살리는 것까지 (2026-10-28)

require('./_tmpdb.cjs')(TMP);

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

/**
 * 딴 프로세스에서 그 파일을 DB 로 읽게 한다.
 *
 * `db.js` 는 한 번 읽은 것을 메모리에 들고 있어서, **이 프로세스에서는 파일이 깨진 것을
 * 겪을 수 없다.** 다시 뜨는 자리를 보려면 프로세스를 새로 띄우는 수밖에 없다.
 */
const inFreshProcess = (file, expr) => {
  const code = 'const d=require(' + JSON.stringify(DB_SRC) + ');console.log(' + expr + ')';
  const out = execFileSync(process.execPath, ['-e', code], {
    // ── **색을 끄고 부른다** ── (2026-10-28)
    //
    // 이 검사는 새 프로세스가 찍은 글자를 **그대로 견준다**(`'2'`). 그런데 자리에
    // `FORCE_COLOR` 가 켜져 있으면 Node 가 **숫자에 색 코드를 붙인다** —
    // `\u001b[33m2\u001b[39m` 과 `'2'` 는 다른 글자다. 그러면 멀쩡한 코드를 두고
    // **검사가 거짓 FAIL** 한다(이 자리에서 두 건이 그렇게 걸렸다).
    // 10/26 에 세운 자와 같다 — **검사가 자리의 사정에 기대지 않게 둔다.**
    env: {
      ...process.env, DB_FILE: file, JWT_SECRET: 'x'.repeat(40),
      FORCE_COLOR: '0', NO_COLOR: '1',
    },
    encoding: 'utf-8',
  });
  // 그래도 섞여 오면 걷는다 — 자리마다 색을 켜는 길이 여럿이다
  // eslint-disable-next-line no-control-regex
  return out.replace(/\u001b\[[0-9;]*m/g, '').trim().split('\n').pop();
};

const A = db.createUser('a@t.local', 'x', '가', 'aaaa').lastInsertRowid;
const B = db.createUser('b@t.local', 'x', '나', 'bbbb').lastInsertRowid;

console.log('── 사람별 색인이 맞는 것을 주는가 ──');
db.createWorkout(A, '2026-09-17', '벤치프레스', '80', 5, 8);
db.createWorkout(A, '2026-09-19', '스쿼트', '100', 5, 5);
db.createWorkout(B, '2026-09-18', '데드리프트', '140', 3, 5);
ok('내 줄만 온다', db.getWorkouts(A).map((w) => w.exercise), ['스쿼트', '벤치프레스']);
ok('  남의 줄은 안 섞인다', db.getWorkouts(B).map((w) => w.exercise), ['데드리프트']);
ok('  최신이 앞이다', db.getWorkouts(A)[0].date, '2026-09-19');

// **색인은 버리지 않고 그 자리만 고친다.** 그래서 빠뜨리기 쉬운 자리다 — 셋 다 본다
const w = db.getWorkouts(A).find((r) => r.exercise === '벤치프레스');
db.updateWorkout(w.id, A, { weight: '90' });
ok('고친 값이 보인다', db.getWorkouts(A).find((r) => r.id === w.id).weight, '90');
db.deleteWorkout(w.id, A);
ok('지운 줄은 사라진다', db.getWorkouts(A).map((r) => r.exercise), ['스쿼트']);

// **돌려주는 것은 사본이어야 한다.** 색인이 들고 있는 배열을 그대로 주면, 받은 쪽이
// 정렬하거나 뒤집는 순간 다음 사람이 뒤집힌 것을 본다 (화면 코드가 흔히 하는 일이다)
const handed = db.getWorkouts(A);
handed.reverse();
handed.push({ id: 999, exercise: '없는 것' });
ok('돌려준 것을 고쳐도 다음 조회는 멀쩡하다', db.getWorkouts(A).map((r) => r.exercise), ['스쿼트']);

// 색인으로 고른 것과 **통째로 훑어 고른 것**이 같아야 한다 — 색인이 틀리면 여기서 갈린다
ok('통째로 훑은 것과 같은 수다',
  db.getWorkouts(A).length,
  db.snapshot().workouts.filter((r) => r.user_id === A).length);

db.createInbody(A, '2026-09-17', 175, 80, 18, 35, 40, 24);
db.createInbody(A, '2026-09-19', 175, 79, 17, 35, 40, 24);
ok('인바디도 최신이 앞이다', db.getInbody(A).map((r) => r.date), ['2026-09-19', '2026-09-17']);
const rec = db.getInbody(A)[0];
db.deleteInbody(rec.id, A);
ok('  지우면 사라진다', db.getInbody(A).map((r) => r.date), ['2026-09-17']);

// 계정 삭제는 **줄을 세지 않고 통째로 버리는 길**이다. 여기서 안 버리면 없는 사람의
// 기록이 계속 나온다 — 표(5초)와 달리 색인은 저절로 낡지 않는다
db.deleteUserCompletely(B);
ok('계정을 지우면 그 사람 줄도 빠진다', db.getWorkouts(B).length, 0);
ok('  내 기록은 그대로다', db.getWorkouts(A).map((r) => r.exercise), ['스쿼트']);

console.log('');
console.log('── 날짜 비교를 바꿨는데 답이 같은가 ──');
// `localeCompare` 를 그냥 비교로 바꿨다 (29,200줄 정렬에 29.1ms → 4.3ms).
// ISO 날짜는 사전 순서가 곧 시간 순서라 같은 답이 나온다 — **값으로 맞춰본다**
const sign = (n) => (n < 0 ? -1 : n > 0 ? 1 : 0);
const desc = (a, b) => (a < b ? 1 : a > b ? -1 : 0);
const dates = ['2026-01-05', '2025-12-31', '2026-01-05', '2026-09-19', '2024-02-29', ''];
const pairs = [];
for (const a of dates) for (const b of dates) pairs.push([a, b]);
ok('모든 짝에서 localeCompare 와 같다',
  pairs.every(([a, b]) => sign(b.localeCompare(a)) === desc(a, b)), true);
const iso = ['2026-09-19T10:00:00.000Z', '2026-09-19T09:59:59.999Z', '2026-09-18T23:00:00.000Z'];
ok('  시각까지 붙은 것도 같은 차례다',
  [...iso].sort(desc),
  [...iso].sort((a, b) => b.localeCompare(a)));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = (fn, limit = 4000) => new Promise((resolve) => {
  const until = Date.now() + limit;
  const tick = () => {
    if (fn()) return resolve(true);
    if (Date.now() > until) return resolve(false);
    setTimeout(tick, 50);
  };
  tick();
});

(async () => {
  console.log('');
  console.log('── 저장이 파일까지 가는가 (기다리지 않고 쓴다) ──');
  // 이제 파일에 쓰는 몫은 비동기다. **잠시 뒤에는 파일에 있어야 한다** — 안 그러면
  // 서버가 안 죽고 도는 동안 기록이 메모리에만 있는 셈이다
  db.createWorkout(A, '2026-09-19', '풀업', '0', 4, 10);
  const onDisk = () => {
    try { return JSON.parse(fs.readFileSync(TMP, 'utf-8')).workouts.some((r) => r.exercise === '풀업'); }
    catch { return false; }   // 쓰는 중이면 못 읽을 수 있다 — 그래서 기다린다
  };
  ok('기다리지 않고 부른 저장이 파일까지 간다', await waitFor(onDisk), true);
  ok('  다 쓴 뒤 임시 파일이 안 남는다', fs.existsSync(TMP + '.writing'), false);

  console.log('');
  console.log('── 쓰다 죽어도 앞의 것이 남는가 ──');
  // 잘린 임시 파일을 손으로 만들어 둔다 — **본체는 멀쩡해야 하고, 임시 파일은 읽지 않는다**
  fs.writeFileSync(TMP + '.writing', '{"workouts":[{"exer', 'utf-8');
  ok('잘린 임시 파일이 있어도 기록을 읽는다',
    inFreshProcess(TMP, 'd.getWorkouts(' + A + ').length'),
    String(db.getWorkouts(A).length));
  fs.unlinkSync(TMP + '.writing');

  // **깨진 파일을 만나면 지우지 말고 옆에 치워둔다.** 여태 조용히 기본값으로 되돌렸다 —
  // 그러면 사람은 「기록이 전부 사라졌다」를 보고, 되살릴 파일도 없다
  const broken = BROKEN;
  fs.writeFileSync(broken, '{"workouts":[{"exer', 'utf-8');
  ok('깨진 파일은 빈 DB 로 시작한다', inFreshProcess(broken, 'd.getWorkouts(1).length'), '0');
  ok('  모집단 — 깨진 파일은 옆에 치워둔다 (되살릴 수 있게 · 훑기가 산다)',
    fs.readdirSync(path.dirname(BROKEN)).filter((f) => f.startsWith(BROKEN_표 + '.broken-')).length, 1);
  // 세고 난 뒤 **내 자취를 걷는다** — `storage.keepBroken` 은 깨진 파일을
  // **이름만 바꿔 옆에 두고 지우지 않는다.** 여기서 안 걷으면 `os.tmpdir()` 에
  // 쌓인다 (트리는 안 더럽히지만 찌꺼기는 찌꺼기다 — 다음 사람이 그 자리를 못 믿는다)
  clean();

  // ── 차례를 색인이 들고 있다 (2026-09-30, `npm run bench` 로 잡았다) ──
  //
  // 읽을 때마다 29,200줄을 정렬하던 것을 **넣는 자리**로 옮겼다(저장 뒤 첫 조회 6.5ms).
  // 그래서 이제 **색인의 차례가 곧 화면의 차례**다 — 한 자리라도 어긋나면 기록이
  // 뒤섞여 보인다. 화면으로는 「좀 이상하다」로만 보이는 자리라 값으로 지킨다.
  console.log('\n── 차례가 지켜지는가 (색인이 차례를 든다) ──');
  const S = db.createUser('sort@t.local', 'x', '차례', 'sort1').lastInsertRowid;
  const dates = ['2026-09-10', '2026-09-30', '2026-09-20'];
  const ids = dates.map((d) => db.createWorkout(S, d, '벤치프레스', '80', 5, 8).lastInsertRowid);
  // 최신이 앞이다. **어제 것을 오늘 적어도** 제자리에 꽂혀야 한다
  ok('넣는 차례와 상관없이 최신이 앞', db.getWorkouts(S).map((w) => w.date),
    ['2026-09-30', '2026-09-20', '2026-09-10']);

  // 같은 날이 여럿이면 **적은 때**로 가른다 (늦게 적은 것이 앞).
  // **시각을 벌려 넣는다** — `created_at` 이 밀리초라 한 번에 넣으면 둘이 같은 값이 된다.
  // 여기서 보려는 것은 **시각이 다를 때** 늦게 적은 것이 앞에 오는가다.
  //
  // 시각까지 같은 경우는 아래 「같은 밀리초에 들어간 줄」이 따로 본다 —
  // 2026-10-21 까지 **그 자리가 틀려 있었다.** 여기서 비켜간 것이 거기였다
  await wait(8);
  db.createWorkout(S, '2026-09-20', '스쿼트', '100', 5, 5);
  const sameDay = db.getWorkouts(S).filter((w) => w.date === '2026-09-20').map((w) => w.exercise);
  ok('  같은 날은 늦게 적은 것이 앞', sameDay, ['스쿼트', '벤치프레스']);

  // **날짜를 고치면 자리가 옮겨져야 한다.** 여태는 읽는 쪽이 매번 정렬해서 괜찮았다
  db.updateWorkout(ids[1], S, { date: '2026-09-01' });
  ok('날짜를 고치면 자리가 옮겨진다', db.getWorkouts(S).map((w) => w.date),
    ['2026-09-20', '2026-09-20', '2026-09-10', '2026-09-01']);
  ok('  값만 고치면 차례는 그대로', (() => {
    db.updateWorkout(ids[0], S, { weight: '85' });
    return db.getWorkouts(S).map((w) => w.date);
  })(), ['2026-09-20', '2026-09-20', '2026-09-10', '2026-09-01']);
  ok('  고친 값은 들어갔다', db.getWorkouts(S).find((w) => w.id === ids[0]).weight, '85');

  // 지우면 그 자리만 빠진다 (`ids[2]` 는 9/20 벤치프레스다 — 9/20 스쿼트는 남는다)
  db.deleteWorkout(ids[2], S);
  ok('지운 것만 빠진다', db.getWorkouts(S).map((w) => w.date),
    ['2026-09-20', '2026-09-10', '2026-09-01']);

  // 인바디도 같은 규칙이다
  const i1 = db.createInbody(S, '2026-09-05', 175, 70, 15, 33, 40, 22).lastInsertRowid;
  db.createInbody(S, '2026-09-25', 175, 71, 15, 33, 40, 22);
  ok('인바디도 최신이 앞', db.getInbody(S).map((r) => r.date), ['2026-09-25', '2026-09-05']);
  db.updateInbody(i1, S, { date: '2026-09-28' });
  ok('  날짜를 고치면 옮겨진다', db.getInbody(S).map((r) => r.date), ['2026-09-28', '2026-09-25']);

  // 색인을 통째로 버렸다 다시 지어도 같은 차례여야 한다 (`_dropDerived` 가 지나는 길)
  ok('다시 지어도 같은 차례', (() => {
    const before = db.getWorkouts(S).map((w) => w.id);
    db.invalidateQueryCache?.();
    return before.join() === db.getWorkouts(S).map((w) => w.id).join();
  })(), true);

  // ── 슈퍼세트 · 드롭세트 표시 ── (2026-10-05)
  //
  // 「이 줄은 앞 줄과 이어진 것」이라는 표시 하나로 둘을 적는다. 한 줄 안에 세트별
  // 무게를 담는 모양으로 바꾸면 5년치 기록을 전부 옮겨야 하기 때문이다.
  const w1 = db.createWorkout(S, '2026-10-05', '벤치프레스', 80, 1, 8).lastInsertRowid;
  const w2 = db.createWorkout(S, '2026-10-05', '벤치프레스', 65, 1, 6, null, 'drop').lastInsertRowid;
  const rows = db.getWorkouts(S).filter((w) => w.date === '2026-10-05');
  const byId = (id) => rows.find((w) => w.id === id);
  ok('이어진 줄에 표시가 남는다', byId(w2).link, 'drop');
  // **없으면 칸을 안 만든다.** 옛 줄과 모양이 같아야 섞어 읽을 때 갈라지지 않는다
  ok('  안 이어진 줄에는 칸이 없다', 'link' in byId(w1), false);
  // 고치다 표시가 날아가면 드롭세트가 혼자 떨어져 「무게를 왜 내렸지」가 된다
  db.updateWorkout(w2, S, { reps: 5 });
  ok('  고쳐도 표시가 안 날아간다', db.getWorkouts(S).find((w) => w.id === w2).link, 'drop');

  // ── 같은 밀리초에 들어간 줄 ── (2026-10-21)
  //
  // 바로 위에서 **일부러 비켜간 자리다** — 「한 번에 넣으면 둘이 같은 값이 되고,
  // 그러면 차례를 가릴 것이 없어 넣은 차례가 그대로 남는다」고 적고 시각을 벌려 넣었다.
  // 그런데 **그 자리가 틀려 있었다.**
  //
  // 루틴 한 판을 「운동 기록에 남기기」로 저장하면 네 줄이 같은 밀리초에 들어간다.
  // `date` 도 `created_at` 도 같으니 견주는 자가 「같다(0)」를 준다. 그러면 —
  //
  //     적은 직후                   가슴 → 등 → 어깨
  //     등의 날짜를 고쳤다 되돌린 뒤    가슴 → 어깨 → 등     ← 등이 저절로 내려갔다
  //     서버가 다시 뜨면              가슴 → 등 → 어깨     ← 또 저절로 올라온다
  //
  // 색인은 옮긴 줄을 「같은 것들 뒤」에 꽂고, 파일을 다시 정렬하면 적힌 차례로 돌아온다.
  // **두 길이 서로 다른 답을 줬다.**
  //
  // ── **전제를 못 박는다** ── (2026-10-26)
  //
  // 이 검사는 네 줄을 한 번에 넣어 「같은 밀리초」를 만들었다. 그런데 그것은 **운이다** —
  // 밀리초 경계가 그 사이에 떨어지면 전제가 깨지고, 그러면 아래 두 줄은 **다른 것을
  // 재면서 FAIL 한다.** 실제로 컴퓨터가 바쁠 때 거짓 FAIL 을 봤다. 검사가 거짓으로
  // 울면 다음부터 그 검사를 안 믿게 되고, 그건 검사가 없는 것보다 나쁘다.
  //
  // 그래서 **같은 밀리초가 될 때까지 다시 넣는다.** 램에 넣는 일이라 네 줄은 보통
  // 같은 밀리초에 들어가고, 경계에 걸리면 지우고 한 번 더 한다.
  //
  // **그리고 이 모양은 「루틴 한 판」이 아니다** — 앱은 줄마다 따로 올린다
  // (`HomeworkoutPage` 의 `for` + `await addWorkout`). 서버에서 **한 번에** 여러 줄이
  // 들어가는 자리는 **CSV 가져오기**(`routes/importData.js`)다. 거기서 적힌 차례가
  // 뒤섞이면 가져온 기록이 제 차례를 잃는다.
  const M = db.createUser('ms@t.local', 'x', '한판', 'ms1').lastInsertRowid;
  const PLAN = ['가슴', '등', '어깨', '하체'];
  let batch = [];
  for (let tries = 0; tries < 20; tries += 1) {
    batch = PLAN.map((n) => db.createWorkout(M, '2026-06-06', n, '60', 3, 10).lastInsertRowid);
    if (new Set(db.getWorkouts(M).map((w) => w.created_at)).size === 1) break;
    for (const id of batch) db.deleteWorkout(id, M);     // 경계에 걸렸다 — 다시
  }
  const names = () => db.getWorkouts(M).map((w) => w.exercise);
  ok('한 판 네 줄이 같은 밀리초에 들어갔다',
    new Set(db.getWorkouts(M).map((w) => w.created_at)).size, 1);
  ok('  적은 차례로 보인다', names(), ['가슴', '등', '어깨', '하체']);
  db.updateWorkout(batch[1], M, { date: '2026-06-07' });
  db.updateWorkout(batch[1], M, { date: '2026-06-06' });
  ok('날짜를 고쳤다 되돌려도 자리가 그대로다', names(), ['가슴', '등', '어깨', '하체']);
  // 서버가 다시 뜨면 색인을 **파일에서 다시 짓는다** — 그 차례와 같아야 한다
  // (색인을 버리는 손은 밖으로 안 나와 있어서, 파일 쪽을 그 자로 직접 정렬해 견준다)
  const fresh = db.rawSnapshot().workouts.filter((w) => w.user_id === M).slice()
    .sort((a2, b2) => (a2.date < b2.date ? 1 : a2.date > b2.date ? -1 : 0)
      || (String(a2.created_at) < String(b2.created_at) ? 1
        : String(a2.created_at) > String(b2.created_at) ? -1 : 0)
      || (a2.id - b2.id));
  ok('  파일에서 다시 지어도 같다', fresh.map((w) => w.exercise), names());

  // ── 아무 차례로 2천 번 흔들어도 색인이 진짜와 같은가 ── (2026-10-21)
  //
  // 위의 것들은 **내가 떠올린 경우**다. 색인은 그 자리만 고치는 식이라, 떠올리지 못한
  // 차례에서 어긋난다 — 위의 버그를 찾은 것이 바로 이 판이다.
  // 진짜는 **파일에 든 것을 그 자리에서 걸러 정렬한 것**이다 (색인을 전혀 안 쓴다).
  {
    let seed = 20261021;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick2 = (arr) => arr[Math.floor(rnd() * arr.length)];
    const dayOf = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
    const desc = (a2, b2) => (a2 < b2 ? 1 : a2 > b2 ? -1 : 0);
    const CMP = {
      workouts: (a2, b2) => desc(a2.date, b2.date)
        || desc(a2.created_at || '', b2.created_at || '') || (a2.id - b2.id),
      inbody: (a2, b2) => desc(a2.date, b2.date) || (a2.id - b2.id),
    };
    const truth = (table, who) => (db.rawSnapshot()[table] || [])
      .filter((r) => r && r.user_id === who).slice().sort(CMP[table]);

    const WHO = [0, 1, 2, 3].map((k) => db.createUser(`fz${k}@t.local`, 'x', '흔들' + k, 'fz' + k).lastInsertRowid);
    const held = { workouts: {}, inbody: {} };
    WHO.forEach((w) => { held.workouts[w] = []; held.inbody[w] = []; });
    const OPS = ['addW', 'addW', 'addW', 'updW', 'updWdate', 'delW', 'addI', 'addI', 'updIdate', 'delI'];
    const off = [];
    for (let step = 0; step < 2000 && off.length === 0; step += 1) {
      const who = pick2(WHO);
      const op = pick2(OPS);
      if (op === 'addW') {
        held.workouts[who].push(db.createWorkout(who, dayOf(Math.floor(rnd() * 400)),
          '벤치' + step, String(60 + (step % 40)), 1 + (step % 5), 8).lastInsertRowid);
      } else if (op === 'addI') {
        held.inbody[who].push(db.createInbody(who, dayOf(Math.floor(rnd() * 400)),
          180, 80 + (step % 10), null, null, null, null).lastInsertRowid);
      } else if (op === 'updW' && held.workouts[who].length) {
        db.updateWorkout(pick2(held.workouts[who]), who, { weight: String(100 + (step % 30)) });
      } else if (op === 'updWdate' && held.workouts[who].length) {
        db.updateWorkout(pick2(held.workouts[who]), who, { date: dayOf(Math.floor(rnd() * 400)) });
      } else if (op === 'updIdate' && held.inbody[who].length) {
        db.updateInbody(pick2(held.inbody[who]), who, { date: dayOf(Math.floor(rnd() * 400)) });
      } else if (op === 'delW' && held.workouts[who].length) {
        const id = pick2(held.workouts[who]);
        db.deleteWorkout(id, who);
        held.workouts[who] = held.workouts[who].filter((x) => x !== id);
      } else if (op === 'delI' && held.inbody[who].length) {
        const id = pick2(held.inbody[who]);
        db.deleteInbody(id, who);
        held.inbody[who] = held.inbody[who].filter((x) => x !== id);
      }
      // **흔들 때마다 네 사람 모두를** 견준다 — 남의 저장이 내 목록을 건드리는지도 본다
      for (const who2 of WHO) {
        for (const [table, get] of [['workouts', db.getWorkouts], ['inbody', db.getInbody]]) {
          const got = get(who2).map((r) => r.id);
          const want = truth(table, who2).map((r) => r.id);
          if (JSON.stringify(got) !== JSON.stringify(want)) {
            off.push(`${step}걸음 ${op} — ${table}/${who2}`);
            break;
          }
        }
      }
    }
    ok('2천 번 흔들어도 색인이 진짜와 같다', off, []);

    // 돌려주는 목록은 **사본**이다 — 받은 쪽이 고쳐도 색인이 안 망가져야 한다
    const mine = db.getWorkouts(WHO[0]);
    const was = mine.length;
    mine.push({ id: -1, user_id: WHO[0], date: '2099-01-01' });
    ok('받은 목록을 고쳐도 색인은 그대로', db.getWorkouts(WHO[0]).length, was);
  }

  db.flushNow();
  clean();
  console.log('\n' + (bad ? bad + '건 실패' : '전부 통과'));
  process.exit(bad ? 1 : 0);
})();
