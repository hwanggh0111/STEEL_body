// 뽑아둔 소식 목록이 원본과 어긋나지 않는가 (2026-10-06).
//
//   npm run checkfeed     (npm run check 에도 들어 있다)
//
// ── 왜 뽑아뒀나 ──
//
// 홈페이지(`/site`)의 「소식」 칸은 **날짜와 한 줄, 다섯 개**를 쓴다. 그런데 그걸
// 그리려고 두 파일을 통째로 받고 있었다 — `notices.json` + `changelog.json`,
// **gzip 29,451B.** 무게의 거의 전부가 「자세히」의 `detail` 이고(공지 41개에
// 18,125자) **이 화면은 그것을 한 줄도 안 쓴다.**
//
//     전   83,999B  gzip 29,451B
//     후    3,027B  gzip  1,105B
//
// 여기는 로그인도 앱 설치도 없이 처음 오는 사람이 보는 자리다. 그리고 **공지가
// 쌓일수록 더 벌어진다** — 10/6 하루에 열다섯 개를 더해서 notices 가 10KB 늘었다.
//
// ── 뽑은 파일은 썩는다 ──
//
// `feedList.json` 은 **뽑아 적은 파일**이다(`gen-feed.mjs` 가 만든다). 뽑은 파일의
// 위험은 하나다 — **원본이 바뀌었는데 안 돌려서 낡는 것.** `SiteHome` 의 옛 주석이
// 걱정한 것이 바로 그것이었다(「한쪽만 낡는 날이 온다」).
//
// 그래서 **여기서 다시 뽑아 지금 파일과 맞춰본다.** 어긋나면 `npm run feed` 를
// 돌리라고 말한다. `check-parts.cjs` 가 사전과 부위 표를 맞추는 것과 같은 방식이다.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'src', 'data');

let bad = 0;
const ok = (label, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${label} → ${JSON.stringify(got)}${pass ? '' : ` (기대: ${JSON.stringify(want)})`}`);
};

const readJson = (name) => {
  const p = path.join(DATA, name);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

console.log('── 뽑아둔 소식 목록이 원본과 맞나 ──');

const list = readJson('feedList.json');
ok('feedList.json 이 있다', !!list, true);

if (list) {
  // **지금 것을 적어두고 다시 뽑아 견준다.** 돌려보는 것이 가장 확실하다 —
  // 뽑는 규칙을 여기 또 적으면 그 규칙이 두 벌이 된다.
  //
  // ── 다만 **보고 있는 파일을 고쳐놓지 않는다** ── (2026-10-07, 코드 검토에서 잡혔다)
  //
  // 처음에는 그냥 다시 뽑아 덮어쓰고 견줬다. 그러면 **낡은 것을 한 번만 잡는다** —
  // `notices.json` 을 고치고 `npm run feed` 를 안 돌린 채 올린 사람이 `npm run check`
  // 를 하면 FAIL 이 뜨는데, **그때 이미 파일이 고쳐져 있다.** 다시 돌리면 통과하고,
  // 다음 사람은 **까닭 모를 고쳐진 파일**과 초록 불을 같이 보게 된다.
  //
  // 검사는 **보기만 한다.** 뽑아본 것은 되돌려 놓는다.
  const p = path.join(DATA, 'feedList.json');
  const before = fs.readFileSync(p, 'utf8');
  let after = before;
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'gen-feed.mjs')], { cwd: ROOT, stdio: 'pipe' });
    after = fs.readFileSync(p, 'utf8');
  } finally {
    // 뽑기가 도중에 터져도 **원래 것을 돌려놓는다**
    if (fs.readFileSync(p, 'utf8') !== before) fs.writeFileSync(p, before);
  }
  ok('다시 뽑아도 같다 (아니면 npm run feed)', before === after, true);

  // ── 담은 것이 화면이 쓰는 것뿐인가 ──
  //
  // `detail` 이 한 줄이라도 들어가면 이 파일을 만든 까닭이 없어진다
  const keys = new Set();
  for (const r of list.items || []) Object.keys(r).forEach((k) => keys.add(k));
  ok('detail 을 담지 않았다', keys.has('detail'), false);
  ok('  담은 칸이 셋뿐이다', [...keys].sort(), ['date', 'pinned', 'text']);

  // 홈페이지는 다섯 줄을 쓴다. 고정한 공지가 여럿이면 날짜순이 밀리므로 여유를 둔다
  ok('  다섯 줄보다 넉넉히 담았다', (list.items || []).length >= 5, true);
  // **차례는 뽑을 때 이미 맞춰둔다** — 화면에서 또 정렬하지 않는다
  const dates = (list.items || []).filter((r) => !r.pinned).map((r) => r.date);
  ok('  고정하지 않은 줄은 날짜 역순이다',
    dates.every((d, i) => i === 0 || dates[i - 1] >= d), true);
}

console.log('');
console.log('── 홈페이지가 그것만 받나 ──');
const site = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'SiteHome.jsx'), 'utf8')
  .replace(/(^|[\s{])\/\*[\s\S]*?\*\//g, '$1')
  .split(String.fromCharCode(10)).filter((l) => !/^\s*\/\//.test(l)).join(String.fromCharCode(10));
ok('feedList 를 받는다', /import\('\.\.\/data\/feedList\.json'\)/.test(site), true);
// 큰 파일을 다시 받으면 이 일이 없던 것이 된다
ok('  notices.json 을 안 받는다', /notices\.json/.test(site), false);
ok('  changelog.json 을 안 받는다', /changelog\.json/.test(site), false);
// **받는 때는 그대로 미룬다** — 위에서 그냥 들여오면 첫 화면에 딸려 온다
ok('  화면이 뜬 뒤에 받는다 (위에서 안 들여온다)',
  /^import .*feedList/m.test(site), false);

// ── 운동 사전도 같은 일이었다 ── (2026-10-20)
//
// 이 화면이 사전에서 쓰는 것은 **부위 이름 일곱 글자**뿐인데(「부위로도 찾을 수
// 있어요 — 가슴 · 등 …」) 그걸 쓰려고 **사전 조각 22KB(gzip 10.2KB)를 첫 화면에서
// 같이 받고 있었다.** 미리 받는 목록(`route-chunks.json`)에까지 올라가 있었다.
//
// 이제 **칠 때 받는다** — 두 글자를 치거나 부위 이름을 치면 그때 온다.
ok('사전을 위에서 안 들여온다', /^import .*exerciseDict/m.test(site), false);
ok('  칠 때 받는다', /import\('\.\.\/data\/exerciseDict'\)/.test(site), true);
ok('  부위 이름은 partNames 에서 온다', /from '\.\.\/data\/partNames'/.test(site), true);
// 받는 동안 「못 찾았어요」가 뜨면 없는 운동이라고 믿는다 — 그 사이는 「찾는 중」이다
ok('  받는 동안은 「찾는 중」이다', /찾는 중/.test(site), true);
// **못 받은 것은 못 받았다고 말한다** (2026-10-20). 처음에는 `catch` 가 비어 있어서
// 한 번 못 받으면 글자를 더 쳐도 다시 받지 않았다 — 의존 목록이 `[wants, dict]` 뿐이라
// 글자가 바뀌어도 안 돌았고, **「찾는 중…」이 영원히 남았다**(지하 헬스장)
ok('  못 받은 것을 적어둔다 (catch 가 비어 있지 않다)', /setFailed\(true\)/.test(site), true);
ok('    다시 받는 길을 준다', /다시 받기/.test(site), true);
ok('    못 찾은 것과 다른 말을 한다', /사전을 못 불러왔어요/.test(site), true);

// **두 벌이 되지 않게** — 부위 이름을 고치는 자리는 `partNames.js` 하나다
const partNames = fs.readFileSync(path.join(DATA, 'partNames.js'), 'utf8');
const dict = fs.readFileSync(path.join(DATA, 'exerciseDict.js'), 'utf8');
ok('부위 이름의 원본은 partNames.js 다', /export const PARTS = \[/.test(partNames), true);
ok('  사전은 그것을 다시 내보낸다', /export \{ PARTS \}/.test(dict), true);
ok('  사전에 또 적혀 있지 않다', /export const PARTS = \[/.test(dict), false);
// 떼어낸 것이 사전을 다시 끌고 오면 떼어낸 것이 아니다
ok('  partNames 는 사전을 안 들여온다', /exerciseDict/.test(
  partNames.split(String.fromCharCode(10)).filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join(String.fromCharCode(10))), false);
// 노드가 그대로 불러오는 파일이라 확장자가 있어야 한다 (`gen-parts.mjs`)
ok('  사전은 확장자를 적어 들여온다 (노드가 부른다)', /from '\.\/partNames\.js'/.test(dict), true);

// ── 미리 받는 목록에 사전이 없나 ──
//
// 조각을 갈라도 `route-chunks.json` 이 /site 에 적어두면 **첫 화면에서 같이 받는다.**
// 여기가 이 일의 진짜 결과다
const rc = path.join(ROOT, 'dist', 'route-chunks.json');
if (fs.existsSync(rc)) {
  const pre = (JSON.parse(fs.readFileSync(rc, 'utf8')).chunks || {})['/site'] || [];
  ok('/site 가 미리 받는 것에 사전이 없다', pre.some((f) => /exerciseDict/.test(f)), false);
} else {
  console.log('--   dist 가 없어 미리 받는 목록은 건너뜀 (npm run build 뒤에 본다)');
}

console.log('');
console.log('── 공지함은 그대로 전체를 받나 ──');
// 거기는 `detail` 을 펼치고 **그 글까지 검색**한다. 거기서까지 목록만 받으면
// 「자세히」가 빈 채로 열린다
const feedData = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'feedData.js'), 'utf8');
ok('공지함은 notices.json 을 본다', /notices\.json/.test(feedData), true);
ok('  changelog.json 도 본다', /changelog\.json/.test(feedData), true);
ok('  detail 을 싣는다', /detail/.test(feedData), true);

// 뽑아 적은 파일이라는 말이 그 파일에 적혀 있나 — 손으로 고치면 다음 빌드에 덮인다
if (list) ok('뽑아 적은 파일이라고 적어뒀다', /손으로 고치지 않는다/.test(list.note || ''), true);

// ── 펼친 자리의 상태는 셋이 아니라 넷이다 ── (2026-11-09, 라이브 검사에서 넘어온 것)
//
// 라이브 고객센터의 최신 공지 두 줄에 더하기 표시가 보이는데, 눌러도 본문이 영영
// 안 왔다. 뿌리는 둘이었다.
//
//   ⑴ 캐시 — 목록은 번들(해시가 박혀 즉시 새것)인데 본문은 정적 파일이라
//      브라우저가 최장 이레 묵은 것을 내준다(라이브에서 재봤다: max-age=604800).
//      그래서 새 줄의 열쇠가 옛 본문에 없다. 본문 주소에 내용 해시를 붙여 막았다
//   ⑵ 화면 — 그때 「묶음은 왔는데 그 줄이 없다」는 분기가 없어서
//      「불러오는 중...」이 영영 돌았다. 사람은 그 앞에서 기다린다
//
// 아래는 ⑵ 를 값으로 본다. JSX 를 그대로 묶어 불러 함수를 직접 부른다.
{
  const esbuild = require('esbuild');
  const out = path.join(ROOT, '.feedlist.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src', 'pages', 'support', 'FeedDetailBody.jsx')],
    bundle: true, format: 'cjs', outfile: out, platform: 'node',
    // JSX 를 **작은 대역**으로 바꿔 받는다 — React 를 띄우지 않고 조각의 모양만 본다
    jsx: 'transform', jsxFactory: 'h', jsxFragment: '"frag"', logLevel: 'silent',
    external: ['react', 'react-dom'],
    banner: {
      js: 'const h = (t, p, ...c) => ({ props: { ...(p || {}), '
        + 'children: c.length > 1 ? c : c[0] } });',
    },
  });
  const detailBody = require(out).default;
  fs.unlinkSync(out);

  // React 조각에서 글자만 긁어낸다 (중첩된 children 까지)
  //
  // ── **글을 `text` 로 받는 조각도 있다** ── (2026-11-30 · 맵시)
  //
  // 본문이 이제 `<NoticeNav text={body} />` 를 지나 그려진다(공지 본문의
  // `[이름](/주소)` 를 **누를 수 있는 줄**로 바꾸는 손이다 — 기능 지도를 공지로
  // 띄우면서 붙였다). 위의 `h` 대역은 **컴포넌트 함수를 부르지 않으므로** 그 글은
  // `children` 이 아니라 `props.text` 에 있다 — 그래서 이 자가 빈 글자를 받고
  // FAIL 했다. **틀린 것은 자**였다(화면은 같은 글을 그대로 그린다).
  const textOf = (el) => {
    if (el == null || typeof el === 'boolean') return '';
    if (typeof el === 'string' || typeof el === 'number') return String(el);
    if (Array.isArray(el)) return el.map(textOf).join('');
    const p = el.props || {};
    if (p.children == null && typeof p.text === 'string') return p.text;
    return textOf(p.children);
  };
  const say = (details, failed) => textOf(detailBody({ itemKey: 'abc123', details, failed, retry: () => {} }));

  console.log('\n── 펼친 자리가 말하는 것 (상태 넷) ──');
  ok('본문이 있으면 그 글', say({ abc123: '여기가 본문이다' }, false), '여기가 본문이다');
  ok('아직 안 왔으면 불러오는 중', /불러오는 중/.test(say(null, false)), true);
  ok('못 받았으면 다시 해볼 수 있다', /못 불러왔어요/.test(say(null, true)) && /다시/.test(say(null, true)), true);
  // ★ 여기가 11/09 에 비어 있던 넷째 자리다
  ok('묶음은 왔는데 그 줄이 없으면 없다고 말한다', /본문이 아직 안 올라왔어요/.test(say({ other: '남의 본문' }, false)), true);
  ok('  그때 불러오는 중이라고 하지 않는다', /불러오는 중/.test(say({ other: '남의 본문' }, false)), false);
  ok('  빈 묶음도 같다', /본문이 아직 안 올라왔어요/.test(say({}, false)), true);
  // 못 받은 것이 먼저다 - 묶음이 없는데 실패했으면 다시 해볼 자리를 준다
  ok('실패가 없음보다 앞선다', /못 불러왔어요/.test(say(null, true)), true);

  console.log('\n── 본문을 받는 주소에 판이 붙는가 ──');
  const fd = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'feedData.js'), 'utf8');
  // 그 파일은 **컴포넌트만** 내보낸다 — 함수를 하나 더 얹으면 개발 중에 화면이
  // 통째로 다시 그려진다 (`FeedList` 머리글이 적어둔 규칙이다)
  const fl = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'FeedList.jsx'), 'utf8');
  ok('목록 파일은 컴포넌트만 내보낸다', (fl.match(/^export /gm) || []).length, 1);

  // ── ★ **날짜를 두 번 말하지 않는가** ── (2026-12-02 · 맵시 · 라이브에서 찾았다)
  //
  // 12/2 에 줄을 두 줄 꼴로 돌렸다(날짜·갈래를 제목 위로). 고객센터에서는 맞는데
  // **공지함(`NoticeArchive`)은 줄을 날짜별로 묶고 묶음 머리에 그 날짜를 적는다** —
  // 그래서 묶음 머리 바로 아래에 **같은 날짜가 또 섰다.** 152줄에서 묶음마다 두 번이다.
  // 눈으로만 보이는 꼴이라 어떤 자도 안 보고 있었고, **라이브에 올라간 뒤에 찾았다.**
  //
  // 그래서 **구조로 못 박는다** — 목록은 날짜를 끌 수 있어야 하고, 날짜를 이미 말하는
  // 자리는 꺼서 불러야 한다. 되돌리면(`showDate` 를 안 넘기면) 이 자가 운다.
  const na = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'NoticeArchive.jsx'), 'utf8');
  const 부르는곳 = [
    ['NoticeArchive.jsx', na, true],   // 묶음 머리가 날짜를 적는다 → 줄은 끈다
    ['SupportPage.jsx',
      fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'SupportPage.jsx'), 'utf8'), false],
  ];
  console.log('     ★ 모집단이 살아 있다 — `FeedList` 를 부르는 곳 '
    + 부르는곳.filter(([, s]) => /<FeedList/.test(s)).length + '곳을 읽는다 (전수 '
    + 부르는곳.length + '곳)');
  ok('  목록이 날짜를 끌 수 있다 (`showDate`)', /showDate/.test(fl), true);
  ok('  묶음 머리가 날짜를 적는 자리는 줄에서 끈다',
    부르는곳.filter(([, src, 꺼야함]) => {
      const m = /<FeedList[^/>]*/.exec(src);
      if (!m) return false;                       // 안 부르는 파일은 셈에서 빠진다
      const 껐나 = /showDate=\{false\}/.test(m[0]);
      return 껐나 !== 꺼야함;
    }).map(([f]) => f), []);
  // 묶음 머리가 날짜를 적는다는 **전제**도 같이 본다 — 그 줄이 사라지면 위 판정이 거꾸로다
  ok('    그 묶음 머리가 실제로 날짜를 적는다', /\{date\.replace\(/.test(na), true);
  ok('내용 해시를 주소에 붙여 받는다', /feed-detail\.json\?v=\$\{FEED_INDEX\.detailVersion\}/.test(fd), true);
  ok('  판이 없는 옛 묶음도 그냥 받는다', /:\s*'\/feed-detail\.json'/.test(fd), true);
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'feedIndex.json'), 'utf8'));
  ok('목록에 그 판이 적혀 있다', /^[0-9a-f]{10}$/.test(String(idx.detailVersion || '')), true);
  // 적힌 판이 실제 본문 파일의 해시와 같은가 - 다르면 캐시가 안 빗나간다
  const detailRaw = fs.readFileSync(path.join(ROOT, 'public', 'feed-detail.json'), 'utf8');
  const real = require('crypto').createHash('sha1').update(detailRaw).digest('hex').slice(0, 10);
  ok('  그 판이 본문 파일의 해시와 같다', idx.detailVersion, real);

  console.log('\n── 짝이 어긋나면 빌드가 깨지는가 ──');
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-feed.mjs'), 'utf8');
  ok('본문이 있다고 적혔는데 없으면 깬다', /본문이 있다고 적혔는데 없는 줄/.test(gen) && /process\.exit\(1\)/.test(gen), true);
  ok('  열쇠가 겹치면 깬다 (남의 본문이 열린다)', /열쇠가 겹칩니다/.test(gen), true);
  // 목록과 본문의 짝이 실제로 맞는가 - 지금 파일로 직접 센다
  const want = (idx.items || []).filter((r) => r.has).map((r) => r.key);
  const have = new Set(Object.keys(JSON.parse(detailRaw)));
  ok('지금 파일의 짝이 맞다', want.filter((k) => !have.has(k)), []);
  ok('  본문만 있고 목록이 모르는 줄도 없다', [...have].filter((k) => !want.includes(k)), []);
  ok('  열쇠가 겹치지 않는다',
    (idx.items || []).map((r) => r.key).filter((k, i, a) => a.indexOf(k) !== i), []);
}


console.log('\n── ★ 받은 것이 JSON 인지 보는가 (2026-11-11) ──');
// 서버 폴백이 없는 주소에 `index.html` 을 **200 으로** 주던 일이 있었다. 그러면
// `r.ok` 만 보는 코드는 통과하고 `r.json()` 에서 터져, 사람에게는 까닭 없이
// 「못 불러왔어요」만 뜬다. 서버는 같은 날 404 로 끊었지만(`npm run assets`),
// **받은 것의 종류를 보는 것은 받는 쪽 일**이다 — 이 파일이 빠진 배포가 한 번이라도
// 나면 그때 또 같은 자리에 선다
{
  const src = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'support', 'feedData.js'), 'utf8');
  const code = src.replace(/(^|[\s{])\/\*[\s\S]*?\*\//g, '$1').replace(/^\s*\/\/.*$/gm, '');
  ok('본문을 받는 자리가 `content-type` 을 본다', /content-type/.test(code), true);
  ok('  JSON 이 아니면 거절한다', /includes\('json'\)/.test(code) && /Promise\.reject/.test(code), true);
  ok('  `r.ok` 만 보고 바로 `json()` 하지 않는다', /r\.ok \? r\.json\(\)/.test(code), false);
}

// ── ★ **사람이 읽는 글에 우리 쪽 표시가 날것으로 안 남는다** ── (2026-11-12)
//
// 공지함 40줄 전부가 커밋 제목의 별표 둘 · 백틱 · 머리의 ★ 를 그대로 보여줬다(라이브에서도).
// 걷는 것은 `gen-feed.mjs` 한 곳이다 — 화면 셋이 다 그 산출물을 읽는다
{
  const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
  const raw = (s) => /\*\*|`/.test(String(s)) || /^\s*★/.test(String(s));
  const idx = read('src/data/feedIndex.json');
  const list = read('src/data/feedList.json');
  const det = read('public/feed-detail.json');
  // **코드 표시 안의 별표는 글이다** — 「`**` · 백틱」처럼 별표를 말하는 제목에서는 남는 것이
  // 맞다. 그래서 **원본의 코드 표시 안에 있던 수만큼만** 남아도 된다. 백틱은 하나도 안 남는다.
  // 맞대는 열쇠는 화면이 쓰는 그것이다(공지 id · 커밋 hash)
  const cl = read('src/data/changelog.json').items || [];
  const nt = read('src/data/notices.json').items || [];
  const stars = (s) => (String(s ?? '').match(/\*\*/g) || []).length;
  const codeStars = (s) => (String(s ?? '').match(/`[^`\n]*`/g) || []).reduce((n, c) => n + stars(c), 0);
  const src = new Map();
  nt.forEach((n, i) => src.set(n.id ?? `notice-${i}`, n));
  cl.forEach((c, i) => src.set(c.hash ?? `change-${i}`, c));
  const badTitle = (idx.items || []).filter((r) => /`/.test(r.text) || /^\s*★/.test(r.text)
    || stars(r.text) > codeStars(src.get(r.key)?.text)).map((r) => r.text);
  ok('공지 · 소식 제목에 `**` · 백틱 · 머리 ★ 가 없다 (코드 표시 안의 글은 빼고)', badTitle.slice(0, 3), []);
  // ★ 자른 목록에는 총수를 붙인다 (2026-12-02, 맵시) — 제목이 150건인데 어긋남을
  // 세 건만 보여주면 「셋만 고치면 된다」로 읽힌다. 모집단도 같이 말한다
  console.log('     ★ 모집단이 살아 있다 — 제목 ' + (idx.items || []).length + '건을 봤다 · 어긋남 '
    + badTitle.length + '건' + (badTitle.length > 3 ? ' (3건만 보여줬다)' : ''));
  // 펼칠 본문이 없는 줄도 센다 — 짝이 어긋난 것이 아니라(그건 `gen-feed` 가 깬다)
  // **한 줄 커밋이라 본문이 애초에 없는** 줄이다. 공지함에서 그 줄만 펼침 표시가
  // 없어 꼴이 어긋나 보이고, 사람은 무엇이 바뀌었는지 제목 한 줄로만 안다
  const 본문없는줄 = (idx.items || []).filter((r) => r.has !== true);
  console.log('     펼칠 본문이 없는 줄 ' + 본문없는줄.length + '건'
    + (본문없는줄.length ? ' — ' + 본문없는줄.slice(0, 5).map((r) => r.key).join(' · ') : ''));
  void raw;
  // 머리 ★ 는 갈래를 붙인 뒤에도 없어야 한다(「서버 · ★ …」). 글 **가운데**의 ★ 는 그 제목의 말이다
  const headStar = cl.filter((c) => (list.items || []).some((r) => r.text.startsWith(`${c.scope ? `${c.scope} · ` : ''}★`)));
  ok('  갈래 뒤의 머리 ★ 도 없다 (「서버 · ★ …」)', headStar.length, 0);
  ok('  홈페이지 벽 목록에도 백틱이 없다', (list.items || []).filter((r) => /`/.test(r.text)).length, 0);
  // ── **표본을 박아두지 않는다** ── (2026-11-16 고침 · 정석)
  //
  // 여기에 「목록에 `40줄이 ** · 백틱` 이라는 줄이 있어야 한다」가 박혀 있었다.
  // 그런데 `feedList.json` 은 **최근 스물**만 담는다 — 커밋이 쌓이면 그 줄이 창
  // 밖으로 밀려나고, **아무것도 안 깨졌는데 자가 운다.** 11/16 에 실제로 났고
  // `npm run check` 가 그 상태로 빨갛게 서 있었다(11/13 이후 밀려났다).
  // 표본을 박는 자는 날짜가 지나면 거짓이 된다 — **규칙으로 바꾼다.**
  //
  // 규칙: 원본 제목의 **코드 표시 안에 별표가 있던 줄**은, 걷은 뒤에도 그 수만큼
  // 별표가 남아 있어야 한다. 창이 아니라 **사전 전수**(`feedIndex`)에서 본다.
  const 별표말하는줄 = (idx.items || [])
    .map((r) => ({ r, v: src.get(r.key) }))
    .filter(({ v }) => v && codeStars(v.text) > 0);
  const 뭉개진것 = 별표말하는줄.filter(({ r, v }) => stars(r.text) !== codeStars(v.text)).map(({ r }) => r.key);
  if (!별표말하는줄.length) {
    console.log('건너뜀 별표를 말하는 제목이 사전에 없다 — 볼 것이 없다');
  } else {
    ok(`  **별표를 말하는 제목은 안 뭉개진다** (사전 ${별표말하는줄.length}건 전수)`, 뭉개진것, []);
  }
  const badDet = Object.entries(det).filter(([k, s]) => /`/.test(s) || stars(s) > codeStars(src.get(k)?.detail));
  ok('  펼친 본문에 `**` · 백틱이 없다 (코드 표시 안의 글은 빼고)', badDet.map(([k]) => k).slice(0, 3), []);
  console.log('     ★ 모집단이 살아 있다 — 본문 ' + Object.keys(det).length + '건을 봤다 · 어긋남 '
    + badDet.length + '건' + (badDet.length > 3 ? ' (3건만 보여줬다)' : ''));
  const gen = fs.readFileSync(path.join(ROOT, 'scripts', 'gen-feed.mjs'), 'utf8');
  ok('  걷는 손은 생성기 한 곳이다', /const plainMd = /.test(gen) && /const plainTitle = /.test(gen), true);
}

console.log('\n' + (bad ? `${bad}건 실패` : '전부 통과'));
process.exit(bad ? 1 : 0);
