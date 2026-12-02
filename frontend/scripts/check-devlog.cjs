// **개발 일지에 빠진 날 · 겹친 차수 · 어긋난 차례가 없는가** (2026-11-13, 정석).
//
//   npm run devlog       (npm run check 에도 들어 있다)
//
// ── 왜 자로 두나 ──
//
// 루트 `README.md` 의 개발 일지는 **상시 지시**다(개발할 때마다 그 날짜 머리글에 더한다).
// 그런데 **11/12 한 바퀴(커밋 20개)가 통째로 빠졌다** — 11/13 에 대표가 제 몫을 적으려다
// 알았다. 그날 손이 아닌 사람이 뒤늦게 적으면 **까닭이 빠진다.** 커밋 메시지에 까닭이
// 적혀 있어 되짚을 수는 있었지만(그렇게 메웠다), 그건 운이었다.
//
// 공지 쪽에는 자가 둘 있다(`check-changelog` · `check-feed`). 일지에는 **하나도 없었다** —
// 「커밋은 있는데 일지에 줄이 없는 날」을 아무도 안 보고 있었다.
//
// 그리고 메우는 그 자리에서 **둘이 더 나왔다** —
//   · `2026-11-13 (52차)` 를 적었는데 **52차가 이미 11/11 에 있었다** (겹친 차수)
//   · 그 머리글이 11/11 52차 **아래**에 들어갔다 (이 일지는 최신이 위다 — 어긋난 차례)
// 셋은 같은 류다. 한 자가 셋을 다 본다.
//
// ── 선을 어디에 긋나 ──
//
// ⑴ **오늘은 안 본다.** 하루의 일지는 그날 일이 끝난 뒤 적는다. 오늘 것을 조르면
//    아침 첫 커밋부터 `npm run check` 가 FAIL 로 울어 아무 일도 못 한다.
// ⑵ **`CUTOFF` 앞은 안 본다.** 10/02 · 10/05 는 차수를 **그날마다 1부터 다시** 적던
//    때다(10/06 에 2~11차로 이어 적으면서 전체 번호가 됐다). 지난 것을 고치는 자가
//    아니라 **앞으로 어긋나는 것을 잡는 자**다.
// ⑶ **`feat` · `fix` · `perf` 가 있는 날만 조른다.** `docs` · `chore` · `test` 만 있는
//    날은 사용자 화면이 안 바뀐 날이라 일지에 적을 것이 없다 (`gen-changelog` 와 같은 선).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// 되돌려-FAIL 을 위한 문 하나 — 새 축이 **진짜 어긋남을 잡는지**는 어긋남이 심긴
// 일지로 돌려 봐야 안다. 공유 트리의 `README.md` 를 잠깐 고쳐 재는 것은 창 셋이
// 같이 쓰는 파일을 흔드는 짓이라(`shared-tree-no-destructive-git`), 사본을 가리킨다.
// 운영에서는 비어 있다 — 기본은 루트 `README.md` 다.
const README = process.env.DEVLOG_README || path.join(__dirname, '..', '..', 'README.md');
const CUTOFF = '2026-10-06';

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

console.log('── 개발 일지 (README.md) ──');

const text = fs.readFileSync(README, 'utf-8');
const lines = text.split(/\r?\n/);

// ── ★ 모집단 — `## 날짜` 머리글을 하나도 흘리지 않는가 (2026-12-02, 맵시) ──
//
// 12/2 아침에 이 자가 「12/1 일지가 빠졌다」로 울었는데 **12/1 일지는 일곱 칸이
// 있었다.** 내 머리글 정규식이 `(66차)` 만 읽고 `(66차·일곱째)` 를 못 읽어서,
// 하루에 여러 번 적는 지금 꼴(창 셋이 같은 날 열세 칸까지 적는다)을 **통째로
// 흘리고 있었다** — 10/06 뒤 105칸 중 **72칸만** 보고 있었다.
//
// 거짓으로 운 것만 해가 아니다. 흘린 33칸 안에서는 **겹친 차수도 어긋난 차례도
// 안 보고 통과**였다 — 「0건」이 눈먼 0 이던 자리다. 그래서 셈을 둘로 나눠 견준다:
// `## 날짜` 꼴 전부(모집단)와 차수를 읽어낸 것. 흘린 칸이 있으면 그 자리에서 FAIL.
const dateHeads = [];
const heads = [];
lines.forEach((line, i) => {
  if (!/^## \d{4}-\d{2}-\d{2}/.test(line)) return;
  dateHeads.push({ line: i + 1, date: line.slice(3, 13), text: line });
  // `(66차)` · `(66차·일곱째)` 둘 다 읽는다 — 차수 뒤 괄호 안의 꼬리가 「째」다
  const m = line.match(/^## (\d{4}-\d{2}-\d{2}) \((\d+)차([^)]*)\)/);
  if (m) heads.push({ line: i + 1, date: m[1], n: Number(m[2]), nth: m[3] });
});
ok('날짜 머리글이 있다', heads.length > 0, true);
if (!heads.length) process.exit(1);

const kept = heads.filter((h) => h.date >= CUTOFF);
const keptDates = dateHeads.filter((h) => h.date >= CUTOFF);
// 차수를 안 적던 마지막 하루 — 10/06 에 전체 번호로 옮겨 적으며 한 칸이 남았다
const NO_N_OK = ['2026-10-06 — 배포본을'];
const dropped = keptDates
  .filter((h) => !kept.some((k) => k.line === h.line))
  .filter((h) => !NO_N_OK.some((x) => h.text.includes(x)))
  .map((h) => h.line + '행 — ' + h.text.slice(3, 40));
console.log('     ★ 모집단이 살아 있다 — `## 날짜` 머리글 ' + dateHeads.length + '개 · '
  + CUTOFF + ' 뒤 ' + keptDates.length + '개 · 그중 차수를 읽어낸 것 ' + kept.length + '개');
ok('  차수 머리글을 하나도 흘리지 않는다', dropped, []);
console.log('     최신 ' + kept[0].date + ' ' + kept[0].n + '차' + kept[0].nth
  + ' · 까닭을 적어 비킨 칸 ' + NO_N_OK.length + '곳 (차수를 안 적던 10/06)');

// ── ⑵ 겹친 차수 — 「한 차수가 두 날짜에」다 ──
//
// 11/13 에 이 자를 세울 때는 하루에 한 칸이라 「차수가 두 번 나오면 겹침」이 맞았다.
// 지금은 한 날에 열세 칸까지 적고 **같은 날은 같은 차수에 「째」로 갈린다** —
// 그래서 겹침의 뜻을 옮긴다: **한 차수가 서로 다른 날짜에 걸리면** 겹친 것이다.
const dates = new Map();
const dup = [];
for (const h of kept) {
  if (!dates.has(h.n)) dates.set(h.n, new Map());
  dates.get(h.n).set(h.date, h.line);
}
for (const [n, m] of dates) {
  if (m.size > 1) {
    dup.push(n + '차가 날짜 ' + m.size + '곳에 — '
      + [...m].map(([d, l]) => d + '(' + l + '행)').join(' · '));
  }
}
ok('  한 차수가 두 날짜에 걸리지 않는다', dup, []);

// ── ⑵′ 같은 날 안에서 「째」가 겹치지 않는가 ──
//
// 창 셋이 같은 날 같은 차수에 적으니, 어긋나는 자리가 차수에서 **「째」로 옮겨
// 갔다.** 11/30 에 「셋째」를 맵시와 벼림이 같이 썼다 — 읽는 사람은 어느 것이 먼저인지
// 모른다. 그날은 **남의 줄을 고치지 않는 결**로 그대로 두고 벼림이 제 글을 여섯째로
// 이어 적었고, 그 까닭을 README 에 적어 뒀다(11/30 여섯째 칸). 그래서 그 하나는
// 까닭을 적어 비키고, **그 밖의 겹침은 조른다.**
const NTH_OK = ['2026-11-30|·셋째'];
const perDay = new Map();
for (const h of kept) {
  if (!h.nth) continue; // 「째」 없는 칸(그날 첫 글)은 하루 하나뿐인 꼴이라 ⑵ 가 본다
  const key = h.date + '|' + h.nth;
  if (!perDay.has(key)) perDay.set(key, []);
  perDay.get(key).push(h.line);
}
const nthDup = [...perDay]
  .filter(([, ls]) => ls.length > 1)
  .filter(([key]) => !NTH_OK.includes(key))
  .map(([key, ls]) => key.replace('|', ' ') + ' — ' + ls.join('행 · ') + '행');
ok('  같은 날 같은 「째」가 두 번 나오지 않는다', nthDup, []);
console.log('     까닭을 적어 비킨 칸 ' + NTH_OK.length + '곳: ' + NTH_OK.join(' · ')
  + ' ← 그날 남의 줄을 고치지 않고 다음 번호로 이었다 (README 11/30 여섯째 칸)');

// ── ⑶ 어긋난 차례 — 위가 최신이다 (차수는 내림차순 · 날짜는 거꾸로 가지 않는다) ──
const order = [];
for (let i = 1; i < kept.length; i += 1) {
  const up = kept[i - 1];
  const down = kept[i];
  // 같은 날 같은 차수는 여러 칸이 맞다 — 아래가 **더 큰** 차수일 때만 어긋난 것이다
  if (down.n > up.n) order.push(up.n + '차 아래에 ' + down.n + '차 (' + down.line + '행)');
  if (down.date > up.date) order.push('날짜가 거꾸로 — ' + up.date + ' 아래에 ' + down.date
    + ' (' + down.line + '행)');
}
ok('  차례가 최신부터다', order, []);

// ── ⑴ 빠진 날 ──
//
// 깃이 없거나 얕게 받은 저장소에서는 **조르지 않는다** — 커밋이 안 보이는 것을
// 「일지가 빠졌다」로 읽으면 안 된다 (`gen-changelog.mjs` 와 같은 결).
let log = null;
try {
  log = execFileSync('git', ['log', '--since=' + CUTOFF, '--date=short',
    '--pretty=%ad\t%s'], { cwd: path.join(__dirname, '..', '..'), encoding: 'utf-8' });
} catch { /* 깃이 없다 */ }

if (log === null) {
  console.log('     (깃이 없어 「빠진 날」은 못 본다 — 자리를 비워 둔다)');
} else {
  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  // 서울 시각으로 오늘을 센다 — UTC 로 세면 아침에 어제가 「오늘」이 된다
  const TODAY = iso(new Date(today.getTime() + 9 * 3600 * 1000));
  const shown = /^(feat|fix|perf)(\([^)]*\))?!?:/;
  const days = new Map();
  for (const row of log.split(/\r?\n/)) {
    const [date, subject] = row.split('\t');
    if (!date || !subject || !shown.test(subject)) continue;
    if (date >= TODAY || date < CUTOFF) continue;
    if (!days.has(date)) days.set(date, subject);
  }
  const logged = new Set(kept.map((h) => h.date));
  const missing = [...days.keys()].filter((d) => !logged.has(d)).sort();
  console.log('     화면이 바뀐 날 ' + days.size + '개 (오늘 ' + TODAY + ' 은 안 본다)');
  ok('  커밋이 있는 날은 일지에 줄이 있다', missing.map((d) => d + ' — ' + days.get(d).slice(0, 44)), []);
}

console.log('');
console.log(bad === 0 ? '전부 통과' : '개발 일지가 ' + bad + '건 어긋납니다');
process.exit(bad === 0 ? 0 : 1);
