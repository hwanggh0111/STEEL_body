// 사진을 **폰 밖으로 내보내는 길**이 서 있는가 (2026-10-15)
//
//   npm run share     (npm run check 에도 들어 있다)
//
// ── 왜 이 검사가 있나 ──
//
// 여태 길은 `a.download` 하나였다. PC 에서는 된다 — 그래서 **내 컴퓨터에서는 아무
// 문제가 없어 보인다.** 폰에서만 막힌다(앱 웹뷰는 `blob:` 내려받기를 잡아줄 자리가
// 없고, 폰 브라우저도 여러 장을 연달아 받으면 둘째부터 막는다).
//
// 그래서 공유 시트를 먼저 쓰게 했다. 그런데 이 자리는 **되돌아가기 쉽다** —
// 공유는 PC 에서 시험이 안 되니, 누가 「안 되는 것 같다」며 내려받기만 남겨도
// 검사 없이는 아무도 모른다.
//
// 보는 것 셋 —
//   1. 취소를 **실패와 가르는가** (사람이 시트를 닫은 것에 「못 보냈어요」가 뜨면 안 된다)
//   2. 공유가 안 되는 기기에서 **내려받기로 이어지는가**
//   3. 전·후를 **한 장으로 합치는 계산**이 맞는가 (비율 · 한 장만 있을 때)

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── 브라우저 흉내 ──
// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `sharePhotos` 를 **진짜로 돌려** 「사진을 폰 밖으로 보내는 길」을 재는데
// **되돌려가 없었다.**
// 
// 지키는 선 — **보낼 수 없는 기기에서 보내지 않는다 · 한 장이 망가져도 나머지는
// 보낸다 · 사람이 취소한 것을 실패로 적지 않는다.**
// 첫째가 무너지면 **누르면 아무 일도 안 나는 단추**가 되고(사람은 제 폰이 고장난
// 줄 안다), 셋째가 무너지면 **제가 취소한 것을 「실패했습니다」**로 읽는다.
// 
// ★ **참 독이 아니던 것을 갈아냈다** (12/4) — 처음에 `canShare` 가 없는지 보는 줄
// (`if (typeof navigator.canShare !== 'function') return false;`)을 독으로 삼았는데,
// **걷어도 답이 안 바뀐다**: 바로 아래 `try { navigator.canShare({files}) } catch`
// 가 같은 false 를 낸다. 즉 그 줄은 **이중 방어**고 행동을 안 바꾼다 — 되돌려가
// 「운 칸 0」으로 그것을 말해줬다. **안 바뀌는 것을 독으로 세면 거짓 FAIL 이 난다.**
// (그 기기 꼴을 보는 칸은 그대로 둔다 — 행동을 적어두는 값은 있다)
//
// ★ 과녁은 **번들된 꼴**로 적는다 — esbuild 가 `export const` 를 `var` 로 바꾸고
// 한글을 유니코드 escape 로 적는다. 못 찾으면 되돌려가 「독이 안 들어갔다」로 말한다.
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "한 장이 망가지면 나머지까지 못 보낸다", 과녁: "if (!blob) continue;", 바꿈: "if (false) continue;" },
  '2': { 이름: "사람이 취소한 것을 취소로 안 적는다", 과녁: "if (name === \"AbortError\") return \"cancelled\";", 바꿈: "if (false) return \"cancelled\";" },
};
const 독번호 = process.env.SHARE_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({
    entryPoints: [entry], bundle: true, format: 'cjs', outfile: out,
    platform: 'node', define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /sharePhotos/.test(entry)) {
    const 독 = 독들[독번호];
    const 글 = fs.readFileSync(out, 'utf-8');
    if (!글.includes(독.과녁)) {
      console.log('터졌다: 되돌림 과녁을 번들에서 못 찾았다 — ' + 독.이름);
      process.exit(1);
    }
    fs.writeFileSync(out, 글.replace(독.과녁, 독.바꿈), 'utf-8');
    console.log('※ 되돌림 ' + 독번호 + ' — ' + 독.이름 + ' (아래에 FAIL 이 있어야 한다)');
  }
  const m = require(path.resolve(out));
  fs.unlinkSync(out);
  return m;
};

global.File = class FakeFile {
  constructor(parts, name, opts) { this.parts = parts; this.name = name; this.type = (opts || {}).type; }
};
global.Blob = class FakeBlob {
  constructor(parts, opts) { this.parts = parts; this.type = (opts || {}).type || ''; }
};
global.atob = (b64) => Buffer.from(b64, 'base64').toString('binary');

// Node 24 는 `navigator` 를 **제 것으로 들고 있다** — `global.navigator = …` 는
// 조용히 안 먹는다(그래서 처음에 여섯 건이 「공유를 못 하는 기기」로 읽혔다 —
// 코드가 아니라 흉내가 틀린 것이었다). 자리를 바꿔 끼운다
function setNavigator(v) {
  Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true, writable: true });
}

let shareCalls = [];
let shareBehavior = 'ok';
setNavigator({
  canShare: (data) => Array.isArray(data.files) && data.files.length > 0,
  share: async (data) => {
    shareCalls.push(data);
    if (shareBehavior === 'cancel') { const e = new Error('닫음'); e.name = 'AbortError'; throw e; }
    if (shareBehavior === 'blocked') { const e = new Error('손짓 차례가 끊김'); e.name = 'NotAllowedError'; throw e; }
  },
});

const share = bundle('src/data/sharePhotos.js', '.share.cjs');

// 1×1 짜리 참 jpeg (base64) — 모양만 맞으면 된다
const TINY = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDIzNP/AABEIAAEAAQMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoLDBAAEQACAgEDAgQDBQUEBAAAAX0AAQIDAAQRBSExQQYSUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoLDBAAEQACAgEDAgQDBQUEBAAAAX0AAQIDBAUGBwgJCgv/2gAMAwEAAhEDEQA/AJQA/9k=';

console.log('── 무엇을 보낼 수 있나 ──');
ok('파일이 없으면 공유를 안 묻는다', share.canShareFiles([]), false);
ok('파일이 있으면 공유할 수 있다', share.canShareFiles([new File([], 'a.jpg')]), true);
ok('단추 글자를 정할 수 있다 (share · canShare 둘 다 있다)', share.shareSheetLikely(), true);

const files = share.toFiles([{ type: 'before', dataUrl: TINY, at: '2026-06-02' }]);
ok('사진을 파일로 만든다', files.length, 1);
ok('이름에 날짜가 들어간다', /2026-06-02/.test(files[0].name), true);
ok('망가진 것은 건너뛴다', share.toFiles([{ dataUrl: 'data:text/plain;base64,aaa' }]).length, 0);
// ── ★ **한 장이 망가져도 나머지는 보낸다** ── (2026-12-04 · 벼림 · 되돌려가 빈 칸을 찾았다)
//
// 머리글에 적힌 약속인데 **섞어 먹이는 칸이 없었다.** 망가진 것 하나만 먹이면
// 「0장」이라 그 줄을 걷어도 티가 덜 난다 — **섞어야** 「나머지는 살아 나온다」가 보인다.
// 사진을 한 장이라도 못 챙기면 사람은 **그 비교 사진을 영영 못 보낸다.**
ok('★ 망가진 것이 섞여도 멀쩡한 것은 보낸다',
  share.toFiles([
    { dataUrl: 'data:text/plain;base64,aaa' },
    { type: 'before', dataUrl: TINY, at: '2026-06-02' },
  ]).length, 1);

console.log('\n── 보냈나 · 닫았나 · 막혔나 ──');
(async () => {
  shareBehavior = 'ok'; shareCalls = [];
  ok('보내면 shared', await share.shareFiles(files, { title: 'ㅅ' }), 'shared');
  ok('공유 시트를 한 번만 띄웠다', shareCalls.length, 1);

  // **여기가 이 검사의 핵심이다.** 사람이 그냥 닫은 것에 「못 보냈어요」가 뜨면,
  // 아무 일도 안 했는데 뭔가 고장난 것처럼 보인다
  shareBehavior = 'cancel';
  ok('사람이 닫으면 cancelled (실패가 아니다)', await share.shareFiles(files), 'cancelled');

  // iOS 가 손짓 차례를 끊었을 때 — 부르는 쪽이 **내려받기로 이어가야** 한다
  shareBehavior = 'blocked';
  ok('막히면 failed (부르는 쪽이 내려받기로 간다)', await share.shareFiles(files), 'failed');

  // 공유 자체가 없는 기기(PC) — 길이 갈려야 한다
  const saved = globalThis.navigator;
  setNavigator({});
  const share2 = bundle('src/data/sharePhotos.js', '.share2.cjs');
  ok('공유가 없는 기기에서는 unsupported', await share2.shareFiles([new File([], 'a.jpg')]), 'unsupported');
  ok('그 기기 단추는 「내려받기」로 적는다', share2.shareSheetLikely(), false);

  // ── ★ **`share` 는 있는데 `canShare` 가 없는 기기** ── (2026-12-04 · 벼림)
  //
  // 되돌려가 빈 칸을 찾았다 — `canShareFiles` 의 `typeof navigator.canShare !==
  // 'function'` 줄을 걷어도 **아무 칸도 안 울었다.** 위의 「공유가 없는 기기」는
  // `navigator` 를 **통째로 비운** 꼴이라 그 줄을 지나지 않는다.
  //
  // 이 꼴은 실제로 있다 — 옛 안드로이드 웹뷰·일부 데스크톱 브라우저가 `share` 는
  // 들고 `canShare` 는 안 든다. 그때 **「보낼 수 있다」고 말하면 누르고 아무 일도
  // 안 난다** — 사람은 제 폰이 고장난 줄 안다. 길이 갈려 내려받기로 가야 한다.
  const saved2 = globalThis.navigator;
  setNavigator({ share: async () => {} });          // `canShare` 만 없다
  const share3 = bundle('src/data/sharePhotos.js', '.share3.cjs');
  ok('★ `canShare` 가 없으면 보낼 수 있다고 말하지 않는다',
    share3.canShareFiles([new File([], 'a.jpg')]), false);
  ok('  그 기기도 unsupported 로 갈린다 (내려받기로 이어간다)',
    await share3.shareFiles([new File([], 'a.jpg')]), 'unsupported');
  setNavigator(saved2);
  setNavigator(saved);

  console.log('\n── 화면이 길을 둘 다 들고 있는가 ──');
  // 공유만 남기고 내려받기를 지우면 PC 에서 사진을 못 챙긴다.
  // 내려받기만 남기면 폰에서 못 챙긴다. **둘 다 있어야 한다**
  const page = fs.readFileSync('src/pages/ComparePage.jsx', 'utf8');
  ok('공유를 먼저 쓴다', /shareFiles\(/.test(page), true);
  ok('내려받기가 그대로 남아 있다', /a\.download/.test(page), true);
  ok('취소를 조용히 넘긴다', /cancelled'\)\s*return/.test(page.replace(/\s+/g, ' ').replace(/ /g, ' ')) || /'cancelled'/.test(page), true);
  ok('전·후 한 장 길이 있다', /mergeBeforeAfter/.test(page), true);
  // 예시 숫자가 그림에 박히면 거짓이 된다
  ok('예시로 그려진 숫자는 그림에 안 적는다', /isExample \|\| sameDay \? null/.test(page), true);

  console.log('');
  if (bad) {
    console.log(bad + '건 실패 — 폰에서 사진을 못 챙길 수 있습니다.');
    process.exit(1);
  }
  
console.log('');
console.log('── 남이 링크를 보낼 때 보이는 것 ── (2026-10-20)');
//
// 카카오톡 · X · 슬랙에 주소를 붙이면 **제목도 그림도 없는 맨 링크**였다. 앱에
// 공유 단추를 붙여둔 날(10/15)부터 이 자리가 비어 있던 셈이다.
//
// **눈으로는 안 보인다** — 내 브라우저에서는 아무 차이가 없고, 남이 보낸 링크를
// 받아본 사람만 안다. 그래서 검사가 센다.
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const meta = (prop) => (html.match(new RegExp(`property="${prop}" content="([^"]*)"`)) || [])[1] || '';

  ok('제목·설명·그림이 있다',
    ['og:title', 'og:description', 'og:image'].filter((k) => !meta(k)), []);
  // 크롤러는 **상대 주소를 못 푼다** — 통째로 적어야 그림이 뜬다
  ok('  그림 주소를 통째로 적었다', /^https:\/\//.test(meta('og:image')), true);
  const img = meta('og:image').replace(/^https?:\/\/[^/]+/, '');
  ok('  그 그림이 진짜 있다', fs.existsSync(path.join(__dirname, '..', 'public', img)), true);
  // X 는 이 한 줄이 없으면 작은 네모로 펴고, 그러면 글자가 안 읽힌다
  ok('  X 가 크게 펴게 적었다', /name="twitter:card" content="summary_large_image"/.test(html), true);
  // 크기를 적어두면 받는 쪽이 자리를 먼저 잡는다(그림이 늦게 와도 안 흔들린다)
  ok('  크기도 적어뒀다', [meta('og:image:width'), meta('og:image:height')], ['1024', '500']);
  // 사람이 처음 닿아야 하는 자리는 `/site` 다 — `/` 는 로그인으로 보낸다
  ok('  주소가 /site 를 가리킨다', /\/site$/.test(meta('og:url')), true);
}

// ── ★ 되돌려 FAIL — 저를 여러 번 돌려 **독마다 어느 칸이 우는지** 적는다 ──
if (process.argv.includes('--되돌려') && !독번호) {
  console.log('');
  console.log('── 되돌려 FAIL — 지키는 선을 하나씩 걷어 본다 ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + 무엇);
  };
  const { spawnSync } = require('child_process');
  const 돌리기 = (번호) => {
    const r = spawnSync(process.execPath, [__filename],
      { encoding: 'utf-8', env: { ...process.env, SHARE_REVERT: 번호 || '' } });
    const 글 = (r.stdout || '') + (r.stderr || '');
    return {
      나간값: r.status,
      운칸: [...글.matchAll(/^FAIL (.+?) →/gm)].map((m) => m[1].trim()),
      // ★ **「터졌다」와 「칸이 없다」를 가른다** — 둘 다 「운 칸 0」으로 보이면
      // 과녁이 바뀐 날(= 독이 안 들어간 날)을 「자에 칸이 없다」로 잘못 읽는다
      터졌나: /터졌다:/.test(글),
    };
  };
  const 대조 = 돌리기(null);
  울어야한다('★ 대조군 — 그대로 돌리면 조용하다 (나간 값 0 · FAIL 0)',
    대조.나간값 === 0 && 대조.운칸.length === 0 && !대조.터졌나);
  for (const 번호 of Object.keys(독들)) {
    const 결 = 돌리기(번호);
    울어야한다('★ 독 ' + 번호 + ' — ' + 독들[번호].이름
      + ' → 운다 (나간 값 ' + 결.나간값 + ' · 운 칸 ' + 결.운칸.length + '개'
      + (결.터졌나 ? ' · ★**독이 안 들어갔다 — 과녁을 못 찾아 터졌다**' : '') + ')',
      결.나간값 === 1 && 결.운칸.length > 0 && !결.터졌나);
    for (const n of 결.운칸.slice(0, 4)) console.log('         · ' + n);
    if (결.운칸.length > 4) console.log('         … 그리고 ' + (결.운칸.length - 4) + '개 더');
  }
}
// ── ★ **끝에서 다시 판정한다** ── (2026-12-04 · 벼림)
//
// 판정(`if (bad) … exit 1`)이 **파일 중간**에 있었고, 그 뒤에 칸 **여섯**이 더
// 있었다 — 남이 링크를 보낼 때 보이는 것(제목·설명·그림·X 카드·주소)이다.
// 그 칸들은 `FAIL` 을 **찍기만** 하고 **나간 값에 안 들었다.**
//
// ★ 실측(딴 작업나무 · 12/4) — 그 구역의 칸 하나를 일부러 어긋내니
//   `FAIL   X 가 크게 펴게 적었다 → false` 를 찍고 **나간 값 0** 에,
//   「공유와 내려받기 두 길이 다 서 있습니다」까지 찍었다. **묶음은 통과로 센다.**
//
// 12/2 에 맵시가 잡은 「자가 FAIL 을 찍고도 `exit 0`」 그 류다. 같은 꼴을
// `check-lock` 은 이미 막아 뒀고(머리글에 까닭이 적혀 있다) 여기만 빠져 있었다.
console.log('');
  if (bad) {
    console.log(bad + '건 실패 — 폰에서 사진을 못 챙길 수 있습니다.');
    process.exit(1);
  }
  console.log('공유와 내려받기 두 길이 다 서 있습니다');
})();
