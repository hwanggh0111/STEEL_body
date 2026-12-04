// **쉬는 시간이 끝난 것을 폰이 알리는가** (2026-10-16)
//
//   npm run alarm              (npm run check 에도 들어 있다)
//   npm run alarm -- --되돌려    칸마다 그 글을 **걷어** 그 칸이 우는지 본다
//
// ── 왜 이 검사가 있나 ──
//
// 이 길은 **PC 에서 시험이 안 된다.** 브라우저에서는 통째로 꺼지도록 만들었기 때문에,
// 여기를 잘못 건드려도 내 컴퓨터에서는 아무 일도 안 일어난다 — 알림이 안 가는 것은
// 진짜 폰에서 90초를 쉬어 봐야 안다. 공유 시트(`check-share.cjs`)와 같은 자리다.
//
// 그리고 **되돌아가기 쉬운 선이 넷** 있다. 넷 다 「고장」이 아니라 「조금 거슬림」으로
// 나타나서, 검사가 없으면 슬그머니 풀린다 —
//
//   1. **앱에서만 건다.** 브라우저에서 켜지면 지금 울리는 방식과 겹친다
//   2. **뒤로 갈 때 걸고 돌아오면 지운다.** 늘 걸어두면 띠의 삑 소리와 OS 알림이
//      **두 번 울린다**
//   3. **이미 울린 뒤에 돌아왔으면 띠는 조용하다.** 주머니에서 알림을 받고 3분 뒤에
//      앱을 열었는데 그제서야 삑 소리가 나면 사람은 시계를 다시 본다
//   4. **정확한 알람을 제멋대로 조르지 않는다.** 플러그인 기본값(`isExactNotification`)
//      그대로 두면 **예약할 때마다 안드로이드 설정 화면이 열린다** — 세트 사이에
//
// ── ★ **칸을 표로 내렸다 — 되돌려가 같은 식을 쓰게** ── (2026-12-04 · 벼림 · 근호 155 순서 12번)
//
// 이 자는 칸이 **전부 글자(정규식)**다. 그래서 되돌려를 붙이려면 「그 글을 걷으면
// 우는가」를 봐야 하는데, 식을 되돌려 쪽에 **또 적으면 두 벌**이 된다 — 오늘
// `check-cssvar`·`check-suitepair`·`check-searchmine` 에서 두 벌이 어긋난 것을
// 세 번 고쳤다. 그래서 **칸을 표 하나로 내리고**, 평소 바퀴와 되돌려가 **그 표**를 쓴다.
//
// 되돌림은 칸마다 **그 글을 걷는다**(기본은 「그 식에 처음 맞는 자리를 지운다」).
// 그러면 그 칸이 **반드시** 울어야 한다 — 안 울면 그 칸은 **아무것도 지키지 않는 칸**이다.
//
// ★ 바라는 값이 `false` 인 칸(「맨 위에서 받지 않는다」 꼴)은 **거꾸로** — 그 글을
// **심어서** 우는지 본다. 그 셋은 `심기` 를 손으로 적었다.
'use strict';
const fs = require('fs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
const read = (f) => fs.readFileSync(f, 'utf-8');

const 글들 = {
  alarm: read('src/data/restAlarm.js'),
  hook: read('src/data/useRestAlarm.js'),
  bar: read('src/components/RestBar.jsx'),
  layout: read('src/components/Layout.jsx'),
};

// ── 칸 표 ──
//
// `{ 절, 이름, 글, 식, 바람?, 보기?, 심기? }`
//   절     화면에 찍는 묶음 머리
//   글     어느 파일을 보나 (`글들` 의 열쇠)
//   식     그 글에서 찾는 것
//   바람   바라는 값 (없으면 `true`)
//   보기   `식.test(글)` 말고 다르게 셀 때 (셈 칸)
//   심기   바람이 `false` 인 칸의 되돌림 — **심을 글**
const 칸들 = [
  { 절: '1. 앱에서만', 이름: '앱인지 보고 돌아선다', 글: 'alarm', 식: /isNativePlatform\(\)/ },
  { 절: '1. 앱에서만', 이름: '  예약도 그 문을 지난다', 글: 'alarm', 식: /scheduleRestAlarm[\s\S]{0,200}?if \(!canRestAlarm\(\)/ },
  { 절: '1. 앱에서만', 이름: '  지우는 것도', 글: 'alarm', 식: /cancelRestAlarm[\s\S]{0,120}?if \(!canRestAlarm\(\)/ },
  { 절: '1. 앱에서만', 이름: '플러그인은 쓸 때 받는다 (첫 화면 무게)', 글: 'alarm', 식: /await import\('@capacitor\/local-notifications'\)/ },
  {
    절: '1. 앱에서만', 이름: '  맨 위에서 받지 않는다', 글: 'alarm',
    식: /^import .*local-notifications/m, 바람: false,
    심기: "import { LocalNotifications } from '@capacitor/local-notifications';\n",
  },

  { 절: '2. 뒤로 갈 때만 건다', 이름: '앱 상태를 듣는다', 글: 'hook', 식: /appStateChange/ },
  { 절: '2. 뒤로 갈 때만 건다', 이름: '  돌아오면 지운다', 글: 'hook', 식: /if \(active\) \{[\s\S]{0,200}?cancelRestAlarm\(\)/ },
  { 절: '2. 뒤로 갈 때만 건다', 이름: '  뒤로 가면 건다', 글: 'hook', 식: /else \{[\s\S]{0,120}?scheduleRestAlarm\(deadline/ },
  { 절: '2. 뒤로 갈 때만 건다', 이름: '떠날 때도 지운다 (정리)', 글: 'hook', 식: /return \(\) => \{[\s\S]{0,160}?cancelRestAlarm\(\)/ },
  { 절: '2. 뒤로 갈 때만 건다', 이름: '소리·진동을 둘 다 끄면 안 건다', 글: 'bar', 식: /running && \(sound \|\| vibrate\) \? deadline : null/ },

  { 절: '3. 두 번 울리지 않는다', 이름: '띠는 알림이 울렸으면 조용하다', 글: 'bar', 식: /if \(!alarmFired\.current\) beepDone/ },
  { 절: '3. 두 번 울리지 않는다', 이름: '  울렸는지는 돌아온 시각으로 안다', 글: 'hook', 식: /if \(armed && Date\.now\(\) >= deadline\) fired\.current = true/ },
  { 절: '3. 두 번 울리지 않는다', 이름: '  새 휴식에서는 처음부터 센다', 글: 'hook', 식: /fired\.current = false/ },
  { 절: '3. 두 번 울리지 않는다', 이름: '예약 번호는 하나다 (덮어쓴다)', 글: 'alarm', 식: /const ID = \d+/ },

  { 절: '4. 설정 화면을 열지 않는다', 이름: '허락돼 있을 때만 정확히 건다', 글: 'alarm', 식: /isExactNotification: exactOk === true/ },
  { 절: '4. 설정 화면을 열지 않는다', 이름: '  먼저 물어본다', 글: 'alarm', 식: /checkExactNotificationSetting\(\)/ },
  { 절: '4. 설정 화면을 열지 않는다', 이름: '깊이 잠든 폰도 깨운다', 글: 'alarm', 식: /allowWhileIdle: true/ },
  {
    절: '4. 설정 화면을 열지 않는다', 이름: '잠금화면에 뜨는 채널', 글: 'alarm',
    식: /importance: 5/, 보기: (글) => /importance: 5/.test(글) && /visibility: 1/.test(글),
  },
  { 절: '4. 설정 화면을 열지 않는다', 이름: '권한은 한 번만 묻는다', 글: 'alarm', 식: /LS_ASKED/ },

  // ── 6. 조각이 지하에서도 와 있나 ── (2026-10-20)
  //
  // 플러그인은 「쓸 때 받는다」. 그런데 **쓰는 때가 하필 헬스장**이다 — 앱은 화면을
  // APK 에 싣지 않고 서버 주소를 열고(`capacitor.config.ts`), 서비스 워커가 미리
  // 담는 것은 껍데기 둘뿐이다. 조각은 한 번 받아본 것만 담기고 배포하면 바뀐다.
  // **신호 없는 지하에서 첫 휴식을 시작하면 조각이 안 오고 알림은 조용히 없어진다.**
  { 절: '6. 조각이 지하에서도 와 있나', 이름: '앱을 열 때 미리 받아둔다', 글: 'alarm', 식: /export function prefetchRestAlarm/ },
  { 절: '6. 조각이 지하에서도 와 있나', 이름: '  한가할 때 받는다 (첫 그림을 막지 않는다)', 글: 'alarm', 식: /prefetchRestAlarm[\s\S]{0,600}?requestIdleCallback/ },
  { 절: '6. 조각이 지하에서도 와 있나', 이름: '  브라우저는 안 받는다', 글: 'alarm', 식: /prefetchRestAlarm[\s\S]{0,200}?canRestAlarm\(\)/ },
  {
    절: '6. 조각이 지하에서도 와 있나', 이름: '  껍데기에 싣지 않는다 (앱인 자리에서 받는다)', 글: 'layout',
    식: /^import .*restAlarm/m, 바람: false,
    심기: "import { prefetchRestAlarm } from '../data/restAlarm';\n",
  },
  { 절: '6. 조각이 지하에서도 와 있나', 이름: '  앱일 때만 부른다', 글: 'layout', 식: /BlackIronApp\?\.saveWidget[\s\S]{0,2000}?prefetchRestAlarm\(\)/ },

  // 띠에 적는 줄과 알림에 적는 줄이 갈라지면 잠금화면과 띠가 다른 말을 한다
  // 셋 — 만드는 자리 하나, 쓰는 자리 둘(알림에 적는 줄 · 띠에 적는 줄)
  {
    절: '5. 한 줄을 두 벌로 만들지 않는다', 이름: '`nextLine` 한 곳에서 만든다', 글: 'bar',
    식: /nextLine\(view, label\)/g, 바람: 3,
    보기: (글) => (글.match(/nextLine\(view, label\)/g) || []).length,
  },
  {
    절: '5. 한 줄을 두 벌로 만들지 않는다', 이름: '  띠 안에 따로 적지 않는다', 글: 'bar',
    식: /다음 · \$\{view\.nextSet\}세트[\s\S]{0,80}?<\/span>/, 바람: false,
    심기: '<span>{`다음 · ${view.nextSet}세트`}</span>\n',
  },
];

/** 한 칸을 그 글에 대고 잰다 — **평소 바퀴와 되돌려가 같은 손을 쓴다** */
const 재기 = (칸, 글) => (칸.보기 ? 칸.보기(글) : 칸.식.test(글));
const 바람값 = (칸) => (칸.바람 === undefined ? true : 칸.바람);

let 지금절 = null;
for (const 칸 of 칸들) {
  if (칸.절 !== 지금절) {
    console.log(지금절 === null ? '── ' + 칸.절 + ' ──' : '\n── ' + 칸.절 + ' ──');
    지금절 = 칸.절;
  }
  ok(칸.이름, 재기(칸, 글들[칸.글]), 바람값(칸));
}

// ── ★ 되돌려 FAIL — **칸마다 그 글을 걷어** 그 칸이 우는지 본다 ──
if (process.argv.includes('--되돌려')) {
  console.log('');
  console.log('── 되돌려 FAIL — 칸마다 그 글을 걷는다 (안 울면 그 칸은 아무것도 안 지킨다) ──');
  const 못운칸 = [];
  const 못걷은칸 = [];
  for (const 칸 of 칸들) {
    const 원글 = 글들[칸.글];
    let 바꾼글;
    if (바람값(칸) === false) {
      // 거꾸로 — 그 글을 **심는다**
      바꾼글 = (칸.심기 || '') + 원글;
      if (!칸.심기) { 못걷은칸.push(칸.이름 + ' (심을 글이 없다)'); continue; }
    } else if (칸.식.global) {
      // 셈 칸 — **한 번만** 지운다 (3 → 2)
      바꾼글 = 원글.replace(new RegExp(칸.식.source), '');
      if (바꾼글 === 원글) { 못걷은칸.push(칸.이름 + ' (맞는 자리가 없다)'); continue; }
    } else {
      // ★ **전부 걷는다** — 첫 자리만 지우면 **같은 글이 또 있는 칸**이 안 운다.
      // 처음에 한 번만 지웠더니 「먼저 물어본다」(`checkExactNotificationSetting()`)와
      // 「권한은 한 번만 묻는다」(`LS_ASKED`) 둘이 **조용했다** — 그 두 글은 파일에
      // 여러 번 나온다. **되돌려가 제 손이 약한 것을 그 자리에서 잡아줬다**(12/4).
      // 이것은 「칸이 아무것도 안 지킨다」가 **아니었다** — 그 둘을 가려서 적어 둔다.
      바꾼글 = 원글.replace(new RegExp(칸.식.source, 칸.식.flags.includes('m') ? 'gm' : 'g'), '');
      if (바꾼글 === 원글) { 못걷은칸.push(칸.이름 + ' (맞는 자리가 없다)'); continue; }
    }
    const 울었나 = JSON.stringify(재기(칸, 바꾼글)) !== JSON.stringify(바람값(칸));
    if (!울었나) 못운칸.push(칸.이름);
  }
  ok('★ 모집단 — 칸 ' + 칸들.length + '개를 하나씩 되돌렸다', 칸들.length, 칸들.length);
  ok('★ 되돌리면 **그 칸이 반드시 운다** (안 우는 칸 = 아무것도 안 지키는 칸)', 못운칸, []);
  ok('  ★ 되돌릴 수 없던 칸이 없다 (글이 안 바뀌면 되돌려가 거짓이다)', 못걷은칸, []);
}

console.log('');
console.log(bad === 0 ? '모두 통과' : bad + '곳 어긋남');
process.exit(bad === 0 ? 0 : 1);
