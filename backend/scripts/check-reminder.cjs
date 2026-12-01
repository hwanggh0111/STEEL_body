// 알림을 언제 보낼지 정하는 부분을 한 번에 돌린다.
//
//   npm run check   (backend/)
//
// 이 로직은 바깥과 아무 상관이 없다 — 시간과 설정만 받아서 보낼지 말지를 답한다.
// 그래서 그대로 돌려볼 수 있는데, 그동안은 고칠 때마다 임시 파일을 만들고 지웠다.
//
// 여기서 보는 것은 두 가지다.
//   1. **시간대** — 서버는 UTC 로 돌고 사람은 자기 시간대로 산다. 저녁 7시는 그 사람의 7시다
//   2. **몇 번 보내나** — 한 번 보낼 것을 날마다 보내면 알림 자체를 꺼버린다
const {
  decide, messageOf, localDateOf, localTimeOf, localDayOf, daysBetween, STREAK_GAP,
  DEFAULTS, withDefaults,
  SEND_WINDOW_MIN, sinceTime,
} = require('../src/utils/reminderSchedule');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// 한국은 UTC 보다 9시간 앞이라 getTimezoneOffset() 이 -540 이다
const KST = -540;
const at = (iso) => new Date(iso).getTime();

console.log('── 시간대 (서버는 UTC, 사람은 자기 시간) ──');
// UTC 로 8/26 22:00 은 한국에서 8/27 07:00 이다 — 날짜도 요일도 넘어간다
ok('UTC 22:00 → 한국 날짜', localDateOf(at('2026-08-26T22:00:00Z'), KST), '2026-08-27');
ok('UTC 22:00 → 한국 시각', localTimeOf(at('2026-08-26T22:00:00Z'), KST), '07:00');
ok('UTC 22:00(수) → 한국 요일(목=4)', localDayOf(at('2026-08-26T22:00:00Z'), KST), 4);
ok('시간대를 안 주면 UTC 그대로', localTimeOf(at('2026-08-27T10:30:00Z'), 0), '10:30');
ok('날 수 세기', daysBetween('2026-08-24', '2026-08-27'), 3);
ok('없는 날짜는 null', daysBetween(null, '2026-08-27'), null);

// 한국 시각 19:00 = UTC 10:00
const SEVEN_PM = '2026-08-27T10:00:00Z';   // 목요일
const base = { enabled: true, time: '19:00', tzOffset: KST, days: [4], streakGuard: false };

console.log('\n── 정한 요일 ──');
ok('그 요일 그 시각이면 보낸다', decide(base, at(SEVEN_PM), '2026-08-20').send, true);
ok('시각이 다르면 안 보낸다', decide(base, at('2026-08-27T09:00:00Z'), '2026-08-20').reason, 'not-time');

// ── **그 1분을 놓치면 그날은 안 갔다** ── (2026-11-03)
//
// 여태 분까지 정확히 맞아야 보냈다. 그 문이 **조용히 닫히는 날**이 있다 —
// 배포할 때마다 서버가 다시 뜨고, 무료 판은 깨워두는 자가 한 번 못 닿으면 잠든다.
// 안 간 것은 **아무도 모른다**(사람은 「켰는데 안 온다」로만 겪는다).
// 그래서 **정한 시각 뒤 30분 안**이면 보낸다 — 「몇 시간 뒤」는 여전히 안 보낸다
console.log('');
console.log('── 늦어도 30분 안이면 보낸다 ──');
ok('창이 30분이다', SEND_WINDOW_MIN, 30);
const 서울 = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return Date.UTC(2026, 7, 27, h - 9, m);   // 8/27(목) 서울 시각 → UTC
};
for (const [때, 보내나] of [['18:59', false], ['19:00', true], ['19:01', true],
                            ['19:15', true], ['19:29', true], ['19:30', false], ['20:00', false]]) {
  ok(`  서울 ${때}`, decide(base, 서울(때), '2026-08-20').send, 보내나);
}
ok('  시각 전은 아직 아니다 (음수)', sinceTime('18:30', '19:00'), -30);
ok('  못 읽는 값은 null', [sinceTime('', '19:00'), sinceTime('19:00', 'x')], [null, null]);
// **같은 날 두 번 가지 않는다** — 창이 넓어졌어도 이 자가 막는다
ok('  창 안이어도 이미 보냈으면 안 보낸다',
  decide({ ...base, last_sent_date: '2026-08-27' }, 서울('19:15'), '2026-08-20').reason, 'already');
// **자정을 넘기지 않는다** — 23:50 의 창은 00:20 까지 열리지 않는다(날이 바뀐다)
const 자정 = { ...base, time: '23:50', days: [4, 5] };
ok('  23:50 에 23:55 는 보낸다', decide(자정, 서울('23:55'), '2026-08-20').send, true);
ok('  날이 바뀐 00:10 은 안 보낸다',
  decide(자정, Date.UTC(2026, 7, 27, 15, 10), '2026-08-20').reason, 'not-time');
ok('요일이 다르면 안 보낸다', decide(base, at('2026-08-28T10:00:00Z'), '2026-08-20').reason, 'not-a-day');
ok('꺼져 있으면 안 보낸다', decide({ ...base, enabled: false }, at(SEVEN_PM), null).reason, 'off');
ok('오늘 이미 운동했으면 안 보낸다', decide(base, at(SEVEN_PM), '2026-08-27').reason, 'done-today');
ok('오늘 이미 보냈으면 안 보낸다',
  decide({ ...base, last_sent_date: '2026-08-27' }, at(SEVEN_PM), '2026-08-20').reason, 'already');

console.log('\n── 오래 쉬었을 때 (한 번만 가야 한다) ──');
// 정한 요일이 아닌 날. 마지막 운동은 8/24 라 8/27 이면 사흘째다
const guard = { ...base, days: [1], streakGuard: true };
ok('사흘 지나면 보낸다', decide(guard, at(SEVEN_PM), '2026-08-24').reason, 'streak');
ok('며칠 쉬었는지 같이 준다', decide(guard, at(SEVEN_PM), '2026-08-24').gap, STREAK_GAP);
ok('이틀은 아직 아니다', decide(guard, at(SEVEN_PM), '2026-08-25').reason, 'not-a-day');
ok('운동한 적이 없으면 안 보낸다', decide(guard, at(SEVEN_PM), null).reason, 'not-a-day');
ok('꺼두면 안 보낸다', decide({ ...guard, streakGuard: false }, at(SEVEN_PM), '2026-08-24').reason, 'not-a-day');

// 여기가 고친 자리다. 예전에는 쉬는 동안 날마다 갔다
const nudged = { ...guard, last_streak_workout: '2026-08-24' };
ok('같은 쉼에 두 번 안 보낸다', decide(nudged, at(SEVEN_PM), '2026-08-24').reason, 'streak-already');
ok('나흘째에도 안 보낸다', decide(nudged, at('2026-08-28T10:00:00Z'), '2026-08-24').reason, 'streak-already');
ok('열흘째에도 안 보낸다', decide(nudged, at('2026-09-03T10:00:00Z'), '2026-08-24').reason, 'streak-already');
// 다시 운동하고 또 사흘 쉬면 그때는 간다
ok('다시 운동한 뒤 또 사흘 쉬면 보낸다',
  decide(nudged, at('2026-09-10T10:00:00Z'), '2026-09-07').reason, 'streak');
ok('보낼 때 어느 쉼인지 적어 보낸다',
  decide(nudged, at('2026-09-10T10:00:00Z'), '2026-09-07').streakFor, '2026-09-07');

console.log('');
console.log('── 서울 기준 「오늘」 (관리자 화면의 숫자) ──');
// 서버는 UTC 로 돈다. 그대로 자르면 한국 시간 자정~오전 9시가 어제로 밀린다 —
// 그 사이에 가입한 사람이 「오늘 가입」에서 조용히 빠졌다
const { seoulDay } = require('../src/utils/seoulDay');
ok('한국 8/28 새벽 1시는 8/28', seoulDay('2026-08-27T16:00:00.000Z'), '2026-08-28');
ok('한국 8/28 밤 11시도 8/28', seoulDay('2026-08-28T14:00:00.000Z'), '2026-08-28');
ok('한국 8/28 자정 직전은 8/27', seoulDay('2026-08-27T14:59:00.000Z'), '2026-08-27');
ok('UTC 로 자르면 틀린다는 것', '2026-08-27T16:00:00.000Z'.slice(0, 10), '2026-08-27');
ok('없는 값은 빈 문자열', seoulDay(undefined), '');

console.log('\n── 남의 기기 알림을 끌 수 있었다 (2026-09-04) ──');
//
// 화면의 「이 기기 끄기」는 구독 주소를 서버로 보내 그 줄을 지운다. 그런데 지우는
// 갈래가 **주인을 안 봤다** — 주소만 맞으면 지웠다. 구독 주소를 아는 사람은
// 남의 기기 알림을 끌 수 있었고, 알림은 **조용히 안 오는 것**이라 당한 사람은
// 한참 뒤에야 안다.
//
// 주인을 안 보는 갈래(`deletePushSubByEndpoint`)는 **그대로 둔다** — 브라우저가
// 404/410 을 돌려준 죽은 구독을 서버가 스스로 걷는 자리다. 사람이 부르는 길만
// 주인을 보는 갈래로 옮겼다.
//
// 진짜 DB 는 건드리지 않는다 — DB_FILE 로 임시 파일을 가리킨 뒤 지운다.
{
  const fs = require('fs');
  const path = require('path');
  const TMP = path.join(__dirname, '..', '.check-reminder.json');
  for (const f of [TMP, TMP.replace(/\.json$/, '') + '.photos.json']) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  process.env.DB_FILE = TMP;
  const db = require('../src/db');
  // 나가는 길에 임시 DB 를 치운다 — `db.js` 의 exit 손이 되살리는 것까지 (2026-10-28)
  require('./_tmpdb.cjs')(TMP);

  const A = 1;   // 나
  const B = 2;   // 남
  const mine = 'https://push.example.com/aaa';
  const yours = 'https://push.example.com/bbb';
  db.savePushSub(A, { endpoint: mine, keys: { p256dh: 'x', auth: 'y' } });
  db.savePushSub(B, { endpoint: yours, keys: { p256dh: 'x', auth: 'y' } });

  ok('내 기기는 내가 끌 수 있다', db.deletePushSubOfUser(A, mine).changes, 1);
  ok('  목록에서 빠진다', db.getPushSubs(A).length, 0);

  ok('**남의 기기는 못 끈다**', db.deletePushSubOfUser(A, yours).changes, 0);
  ok('  남의 목록은 그대로다', db.getPushSubs(B).length, 1);

  ok('없는 주소를 지우려 해도 안 터진다', db.deletePushSubOfUser(A, '없는주소').changes, 0);

  // 죽은 구독을 걷는 쪽은 주인을 안 본다. **그래야 맞다** — 서버가 스스로 부른다
  ok('죽은 구독은 주인 없이 걷는다', db.deletePushSubByEndpoint(yours).changes, 1);
  ok('  걷히고 나면 없다', db.getPushSubs(B).length, 0);

  // 사람이 부르는 길이 주인을 보는 갈래를 쓰는가. 여기가 어긋나면 위 검사가 다 통과해도
  // 구멍은 그대로다
  const route = fs.readFileSync(path.join(__dirname, '..', 'src/routes/reminders.js'), 'utf-8');
  ok('화면이 부르는 길은 주인을 본다', /deletePushSubOfUser\(req\.userId/.test(route), true);
  ok('  주인 안 보는 갈래를 안 쓴다', /deletePushSubByEndpoint/.test(route), false);

  // ── 화면이 서버의 규칙을 그대로 알고 있나 ── (2026-10-06)
  //
  // 서버는 두 가지를 혼자 정한다. 화면이 그것을 모르면 **눌러보고 나서야 아는
  // 자리**가 되는데, 알림 화면의 원칙이 「못 하는 것을 누를 수 있게 두지 않는다」다.
  //
  //   1. `enabled` 가 거짓이면 그 자리에서 돌아선다 — 요일 · 시간 · 오래 쉬면 ·
  //      식은 부위가 **전부 아무 일도 안 한다**
  //   2. 「켜져 있고 · 요일 0개 · 오래 쉬면 꺼짐」은 400 이다
  //
  // 서버 쪽을 고치고 화면을 안 고치면 **조용히 어긋난다** — 화면은 멀쩡해 보이고
  // 알림만 안 온다. 그래서 둘을 여기서 맞춰본다.
  const sched = fs.readFileSync(path.join(__dirname, '..', 'src/utils/reminderSchedule.js'), 'utf-8');
  const page = fs.readFileSync(
    path.join(__dirname, '..', '..', 'frontend', 'src', 'pages', 'RemindersPage.jsx'), 'utf-8');

  // 2026-10-22: `reminder?.enabled` 에서 꼬리표를 뗐다 — 이제 빈 칸에 기본값을 입힌
  // 뒤라(`withDefaults`) 늘 객체다. **없는 줄은 `enabled: false` 가 되어 여기서 걸린다**
  ok('서버는 꺼져 있으면 그 자리에서 돌아선다', /!reminder\.enabled\)\s*return no\('off'\)/.test(sched), true);
  ok('  화면도 그것을 안다 (const off)', /const off = !settings\.enabled/.test(page), true);
  // 딸린 것 넷이 다 `off` 에 걸려야 한다. 하나만 빠져도 그 칸만 live 로 보인다
  ok('  딸린 칸이 다 걸린다', (page.match(/busy \|\| off/g) || []).length >= 5, true);

  ok('서버는 요일 0개 + 오래 쉬면 꺼짐을 막는다',
    /merged\.enabled && merged\.days\.length === 0 && !merged\.streakGuard/.test(route), true);
  ok('  화면이 같은 조건으로 마지막 요일을 잠근다',
    /settings\.enabled && !settings\.streakGuard && settings\.days\.length === 1/.test(page), true);
  ok('  왜 안 눌리는지 적어준다', /마지막 요일은 끌 수 없어요/.test(page), true);

  for (const f of [TMP, TMP.replace(/\.json$/, '') + '.photos.json']) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

console.log('');
console.log('── 폰에 뜨는 말에 괄호가 없나 ── (2026-10-21)');
//
// 알림 제목이 이랬다 — **"등이(가) 9일째 식었어요"**. 괄호가 **폰 알림에 그대로** 뜬다.
// 화면 문구는 10/20 에 조사를 다 맞췄는데 여기만 남았다. 게다가 여섯 부위 중
// **셋(어깨 · 코어 · 하체)은 받침이 없어서 「가」가 맞다** — 괄호를 떼기만 해도 안 된다.
{
  const fs = require('fs');
  const path = require('path');
  const PARTS = ['가슴', '등', '어깨', '팔', '코어', '하체'];
  const WANT = { 가슴: '가슴이', 등: '등이', 어깨: '어깨가', 팔: '팔이', 코어: '코어가', 하체: '하체가' };
  const titles = PARTS.map((p) => messageOf('scheduled', 0, { part: p, days: 9 }).title);
  ok('부위마다 조사가 맞다', titles, PARTS.map((p) => `${WANT[p]} 9일째 식었어요`));

  // 서버가 사람에게 보내는 말 어디에도 괄호를 둘 다 적어두지 않는다
  const BRACKET = /(이\(가\)|은\(는\)|을\(를\)|와\(과\)|\(으\)로)/;
  const srcDir = path.join(__dirname, '..', 'src');
  const said = [];
  let 읽은서버파일 = 0;
  (function walk(d) {
    for (const n of fs.readdirSync(d)) {
      const f = path.join(d, n);
      if (fs.statSync(f).isDirectory()) walk(f);
      else if (/\.c?js$/.test(n)) {
        읽은서버파일 += 1;
        // 주석은 뺀다 — 거기서는 그 괄호를 **이야기**한다
        const body = fs.readFileSync(f, 'utf-8').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
        const m = body.match(BRACKET);
        if (m) said.push(n + ': ' + m[1]);
      }
    }
  })(srcDir);
  // ★ **모집단** — 아래 「괄호가 없다」는 **읽은 것이 있을 때만** 뜻이 있다
  // (2026-12-01 · 벼림). 훑기가 조용히 0개를 돌면 사람에게 「이(가)」가 그대로 나가는데
  // 자는 **눈먼 0** 으로 통과한다
  ok('모집단 — 서버 파일을 몇 개 읽었나', 읽은서버파일 > 20, true);
  ok('서버가 보내는 말에 괄호가 없다', said, []);

  // ── 조사 표가 두 벌이다. 답이 같은가 ──
  //
  // 서버와 화면이 각자 하나씩 들고 있다(두 패키지라 가져다 쓸 수가 없다).
  // 어긋나면 **폰에 뜬 말과 열어본 화면의 말이 다르다** — 그게 여기서 걸려야 한다.
  const mine = require(path.join(__dirname, '..', 'src', 'utils', 'particle.js'));
  const theirs = fs.readFileSync(
    path.join(__dirname, '..', '..', 'frontend', 'src', 'data', 'particle.js'), 'utf-8',
  );
  const cut = theirs.slice(theirs.indexOf('export function hasFinalConsonant'))
    .replace('export function', 'function');
  const body = cut.slice(0, cut.indexOf('\n}') + 2);
  // eslint-disable-next-line no-new-func
  const front = new Function(`${body}\nreturn hasFinalConsonant;`)();
  const words = PARTS.concat(['스쿼트', '풀업', '벤치프레스', '랫풀다운', 'row', 'bench', '', '1', '3', '2', '5', '10']);
  ok('두 표의 답이 같다', words.filter((w) => mine.hasFinalConsonant(w) !== front(w)), []);
  ok('  받침을 제대로 본다', PARTS.map((w) => mine.hasFinalConsonant(w)),
    [true, true, false, true, false, false]);

  // 미리보기는 **서버가 보내는 말 그대로**여야 한다 (9/17 에 캡처로 잡은 자리)
  const prev = fs.readFileSync(
    path.join(__dirname, '..', '..', 'frontend', 'src', 'pages', 'RemindersPage.jsx'), 'utf-8',
  );
  ok('알림 설정 미리보기가 그 말과 같다',
    prev.includes('>' + messageOf('scheduled', 0, { part: '등', days: 9 }).title + '<'), true);
}

console.log('\n── 「켜기」만 누른 사람에게도 가는가 ── (2026-10-22)');
// 화면은 **바뀐 것만** 보낸다(`RemindersPage` 의 `patch`). 그래서 토글만 누른 사람의
// 줄은 `{ enabled, tzOffset }` 뿐이다 — `time` 도 `days` 도 없다. 그런데 보낼지
// 판단하는 자리가 그 칸을 그대로 읽어서 **하루 1440분 중 가는 분이 0** 이었다.
// 화면에는 기본값이 입혀져 「월·수·금 19:00」으로 보이니 아무도 모른다.
{
  // 서울. 2026-10-21 은 수요일이고 기본값 월·수·금에 들어 있다
  const row = { user_id: 1, enabled: true, tzOffset: -540 };
  const minutesThatSend = [];
  for (let m = 0; m < 1440; m += 1) {
    const t = Date.UTC(2026, 9, 21, 0, m, 0);
    if (decide(row, t, '2026-10-10').send) minutesThatSend.push(m);
  }
  // **창이 생겨 「가는 분」이 30이 됐다** (2026-11-03). 지키려던 뜻은 그대로다 —
  // 「0 이 아니다」(켜기만 누른 줄에도 간다)와 「**하루 한 번만** 간다」.
  // 하루 한 번은 분의 수가 아니라 `last_sent_date` 가 지킨다 — 그것까지 본다
  ok('켜기만 누른 줄에도 간다 (0분이 아니다)', minutesThatSend.length > 0, true);
  ok('  가는 분이 창만큼이다', minutesThatSend.length, SEND_WINDOW_MIN);
  ok('  그 분들이 잇닿아 있다 (창 하나다)',
    minutesThatSend[minutesThatSend.length - 1] - minutesThatSend[0], SEND_WINDOW_MIN - 1);
  // **보낸 뒤에는 그날 안 간다** — 창 안의 모든 분을 다시 돌려본다
  const 보낸뒤 = { ...row, last_sent_date: '2026-10-21' };
  ok('  보낸 뒤에는 창 안에서도 안 간다',
    minutesThatSend.filter((m) => decide(보낸뒤, Date.UTC(2026, 9, 21, 0, m, 0), '2026-10-10').send), []);
  // 600분 = 10:00Z = 서울 19:00 (기본 시각)
  ok('  그 시각이 기본값과 같다', localTimeOf(Date.UTC(2026, 9, 21, 0, minutesThatSend[0], 0), -540), DEFAULTS.time);

  // **적어둔 값은 기본값을 이긴다**
  const mine = { ...row, time: '06:30', days: [3] };
  ok('내가 고른 시각이 이긴다', decide(mine, Date.UTC(2026, 9, 20, 21, 30), '2026-10-10').send, true);
  ok('  기본 시각에는 안 간다', decide({ ...mine, streakGuard: false }, Date.UTC(2026, 9, 21, 10, 0), '2026-10-10').send, false);

  // **일부러 비운 것은 비운 대로 둔다** — 요일을 다 끈 사람에게 월·수·금을 입히면
  // 끈 것이 되살아난다. `[]` 는 「없음」이고 `undefined` 가 「안 적었음」이다
  ok('요일을 비운 것은 되살리지 않는다', withDefaults({ days: [] }).days, []);
  ok('  안 적은 것은 기본값', withDefaults({}).days, DEFAULTS.days);
  ok('  null 도 안 적은 것으로 본다', withDefaults({ time: null }).time, DEFAULTS.time);

  // 꺼둔 사람에게는 가지 않는다 (기본값이 켜짐을 덮어쓰면 안 된다)
  ok('꺼둔 사람에게는 안 간다', decide({ ...row, enabled: false }, Date.UTC(2026, 9, 21, 10, 0), '2026-10-10').reason, 'off');
  ok('  적어둔 것이 아예 없으면 꺼진 것으로 본다', decide({}, Date.UTC(2026, 9, 21, 10, 0), '2026-10-10').reason, 'off');
}

console.log('\n── 기본값이 두 곳에 적혀 있지 않은가 ──');
{
  // 라우트가 제 손으로 또 적어두면 어긋난다 — 그래서 이 버그가 났다
  const fs = require('fs');
  const path = require('path');
  const route = fs.readFileSync(path.join(__dirname, '..', 'src', 'routes', 'reminders.js'), 'utf-8');
  ok('라우트는 기본값을 받아 쓴다', /DEFAULTS \} = require\('\.\.\/utils\/reminderSchedule'\)/.test(route), true);
  ok('  제 손으로 다시 적지 않는다', /const DEFAULTS = \{/.test(route), false);
  // 새로 만드는 줄은 파일에도 온전하게 적힌다
  const dbSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'db.js'), 'utf-8');
  ok('새 줄에 기본값을 깔아둔다', /\.\.\.REMINDER_DEFAULTS/.test(dbSrc), true);
}

// 보내는 자리를 **실제로 불러** 보는 칸이 있어 끝을 비동기로 감싼다 (2026-11-24)
(async () => {
  // ── **보내는 자리도 주소를 보는가** ── (2026-11-24 · 정석 2차)
  //
  // 11/23 이 「푸시 구독이 아무 https 주소를 받아 서버가 그곳을 두드렸다」를 고쳤다.
  // 고친 자리는 **받는 문**이었다. 그런데 알림을 보낼 때 서버가 **담긴 주소로 직접
  // POST** 하므로, **11/23 이전에 담긴 줄**은 검사를 한 번도 안 지난 채 지금도
  // 두드려진다. 40d7824(소셜 모양 아이디)가 배운 것과 같은 꼴이다 —
  // **문을 닫는 것과 이미 안에 있는 것을 보는 것은 다른 일이다.**
  //
  // 그래서 **보내는 손을 실제로 불러** 본다. 적힌 꼴을 보는 것이 아니라 값으로 본다.
  {
    const webpushLib = require('web-push');
    const keys = webpushLib.generateVAPIDKeys();
    // push.js 는 **들일 때** 열쇠를 읽는다 — 그래서 들이기 전에 넣는다
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    const { isPushEndpoint } = require('../src/utils/pushHost');
    const push = require('../src/utils/push');
    const db2 = require('../src/db');

    // ① 손 자체 — 알림 서비스의 것만 참이다
    const 참 = [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://abc-1.notify.windows.com/w/?token=x',
      'https://web.push.apple.com/abc',
    ];
    const 거짓 = [
      'https://10.1.2.3/secret',              // 내부망
      'https://evil.example.com/hook',        // 아무 곳
      'http://fcm.googleapis.com/fcm/send/x', // https 가 아니다
      'https://fcm.googleapis.com.evil.io/x', // 비슷한 이름
      'not a url',
      '',
    ];
    ok('알림 서비스 주소는 받는다', 참.filter((u) => !isPushEndpoint(u)), []);
    ok('  그 밖은 받지 않는다', 거짓.filter((u) => isPushEndpoint(u)), []);

    // ② **보내는 자리**가 담긴 주소를 보는가 — 이미 담긴 나쁜 줄을 먹인다.
    //    닿을 수 없는 주소를 쓴다(127.0.0.1:1) — 지킴이가 없으면 **진짜로 나간다**
    const C = 77;
    db2.savePushSub(C, { endpoint: 'https://127.0.0.1:1/already-stored', keys: { p256dh: 'x', auth: 'y' } });
    const 적힌것 = [];
    const 원래error = console.error;
    console.error = (...a) => { 적힌것.push(a.join(' ')); };
    let 보낸수 = -1;
    try { 보낸수 = await push.sendToUser(C, { title: '자', body: '자' }); } finally { console.error = 원래error; }
    ok('이미 담긴 나쁜 주소로는 한 통도 안 나간다', 보낸수, 0);
    ok('  건너뛴 까닭을 적어둔다', 적힌것.some((l) => l.includes('알림 서비스의 주소가 아니라')), true);
    // 나간 적이 없다는 증거 — 실제로 쐈다면 그 자리에서 다른 까닭이 적힌다
    ok('  나가서 실패한 것이 아니다', 적힌것.some((l) => l.includes('보내기 실패')), false);

    // ③ 두 벌로 적지 않았나 — 브라우저가 새 주소를 쓰는 날 한쪽만 고쳐진다
    const fs2 = require('fs');
    const path2 = require('path');
    const 적은자리 = [];
    (function w(d) {
      for (const e of fs2.readdirSync(d, { withFileTypes: true })) {
        const p = path2.join(d, e.name);
        if (e.isDirectory()) { w(p); continue; }
        if (!e.name.endsWith('.js')) continue;
        // ★ 과녁에 **점을 두지 않는다** — 그 목록은 식이라 점이 `.` 로 적혀 있고
      //   `notify.windows.com` 으로 찾으면 **한 자리도 못 찾아** 0건이 통과로 보인다
      //   (11/24 에 이 자를 세우다 그대로 밟았다)
      const 글 = fs2.readFileSync(p, 'utf8');
      if (글.includes('notify') && 글.includes('windows') && 글.includes('mozilla')) {
          적은자리.push(path2.relative(path2.join(__dirname, '..'), p).split(path2.sep).join('/'));
        }
      }
    }(path2.join(__dirname, '..', 'src')));
    ok('알림 서비스 목록은 한 자리에만 있다', 적은자리, ['src/utils/pushHost.js']);
  }


  console.log('\n' + (bad ? bad + '건 실패' : '전부 통과'));
  process.exit(bad ? 1 : 0);
})();
