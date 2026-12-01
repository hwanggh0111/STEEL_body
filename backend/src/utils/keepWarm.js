// 서버가 **잠들지 않게 스스로 깨어 있는다** (2026-10-16)
//
// ── 왜 ──
//
// 무료 Render 는 **15분 동안 아무 요청이 없으면 잠든다.** 깨는 데 10/15 실측으로
// **22.3초**다. 그동안 들어온 사람이 보는 것은 빈 화면이거나(웹) 오프라인 화면(앱)이다.
//
// 10/15 에 **깨어난 다음**을 고쳤다 — 앱은 담아둔 화면을 먼저 보여주고(서비스 워커),
// 오프라인 화면은 「서버를 깨우고 있어요」로 기다린 초를 센다. 그런데 그건
// **기다리는 동안을 견디게 한 것**이고, 22초 자체는 그대로다.
//
// 그리고 이 22초를 가장 먼저 만나는 사람이 **플레이스토어 심사자**다. 출시 직후의
// 앱은 하루에 몇 번 열리지도 않으니 거의 늘 잠들어 있다.
//
// ── 어떻게 ──
//
// 제 주소의 `/api/health` 를 **14분마다 한 번** 두드린다. 밖에서 온 요청과 똑같이
// 엣지를 지나므로 Render 가 「쓰고 있다」고 본다. 바깥 서비스(크론 사이트 ·
// 깃허브 액션)를 끼지 않는다 — 열쇠도 계정도 더 안 만들고, 꺼질 때 조용히 꺼진다.
//
// ── 알고 두는 것 (공짜가 아니다) ──
//
// 무료 판은 **한 달 750 인스턴스 시간**이 공짜다. 하루 24시간 깨어 있으면 들어가기는
// 하는데, **달마다 여유가 다르다.**
//
// ── ★ **「약 730시간」은 틀린 수였다** ── (2026-12-01 · 정석 · 주인 「확실하게
//    전체적으로 수정해」)
//
// 여기 「약 730시간 — 아슬아슬하게 들어간다」로 적혀 있었다. 730 은 **어느 달도
// 아니다.** 진짜 수는 이렇다 —
//
//     날 수   깨어 있는 시간   750 에서 남는 것
//      28일      672시간          78시간
//      30일      720시간          30시간
//     **31일**   **744시간**      **6시간**   ← 12 · 1 · 3 · 5 · 7 · 8 · 10월
//
// **31일 달의 여유는 6시간이다.** 「약 730」이라 적어두면 남는 것이 20시간처럼
// 보이는데, 실제로는 **그 3분의 1 도 안 된다.** 재시작 한 번, 겹쳐 뜬 몇 분,
// 달 초의 몇 시간이면 **월말에 멈춘다** — 11/17 에 실제로 멈췄고(그때는 무료
// 서비스가 넷이었다) 12/1 에 리셋되며 풀렸다.
//
// ★★ **출시가 12/24 다. 12월은 31일 달이다.** 여유 6시간으로 출시 주를 지나는 것은
// 재는 자 없이 벼랑 끝을 걷는 것이다. 그래서 아래 `예산말하기` 가 **뜰 때마다 그 달의
// 수를 찍는다** — 보이지 않는 벼랑을 줄 하나로 바꾼다.
//
// 그래서 **무료 웹 서비스가 이것 하나일 때만 맞다.** 둘이 되면 둘 다 월말에 멈춘다.
//
// 그 줄이 싫으면 고를 것이 둘 있다 (둘 다 이 파일을 지우지 않는다) —
//   · 유료 $7 — 애초에 안 잠든다. 그러면 `KEEP_WARM=0` 으로 끄는 것이 맞다
//   · `KEEP_WARM_HOURS` 로 **사람이 쓰는 시간대만** 깨워 둔다 (아래)
//
// ── 끄는 법 ──
//
// `KEEP_WARM=0`. 그리고 **내 컴퓨터에서는 아예 안 돈다** — 주소가 localhost 면
// 깨울 것이 없고, 개발 중에 14분마다 찍히는 줄은 방해만 된다.

const TICK_MS = 14 * 60 * 1000;   // 15분 안에 한 번은 닿아야 한다 — 1분 여유
let timer = null;

/**
 * `KEEP_WARM_HOURS` — 깨워 둘 시간대 (서울 시각, `6-24` 처럼 적는다).
 *
 * 비워두면 하루 내내. 끝 시각은 **그 시가 끝날 때까지**다 (`6-24` = 06:00~24:00).
 *
 * 하루 내내 깨우면 **31일 달에 744시간**이고 750 에서 남는 것이 **6시간**이다
 * (머리글의 표). 좁히면 그만큼 돌아온다 — `6-24` 는 하루 18시간이라 31일에
 * **558시간**(여유 192). 다만 **그 시간대 밖에서는 운동 알림이 안 나간다**
 * (아래 `start` 의 경고).
 */
function withinHours(now = new Date()) {
  const raw = String(process.env.KEEP_WARM_HOURS || '').trim();
  if (!raw) return true;
  const m = raw.match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
  if (!m) return true;                       // 못 읽을 값이면 늘 깨운다 (조용히 멈추지 않는다)
  const from = Number(m[1]);
  const to = Number(m[2]);
  // 서울 시각으로 본다 — 서버는 UTC 로 돌고, 적는 사람은 제 시계로 적는다
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false,
  }).format(now)) % 24;
  if (from === to) return true;
  // `22-6` 처럼 자정을 넘는 것도 받는다
  return from < to ? (hour >= from && hour < to) : (hour >= from || hour < to);
}

/**
 * 두드릴 주소. 없거나 내 컴퓨터면 `null` — 그때는 아예 안 돈다.
 *
 * ── ★ **Render 에서는 주소를 사람에게 묻지 않는다** ── (2026-12-01 · 정석 ·
 *    주인 「확실하게 고쳐」)
 *
 * 여태 `BACKEND_URL`·`FRONTEND_URL` **둘만** 봤다. 그 둘은 **사람이 손으로 넣는
 * 값**이고(`render.yaml` 에 적혀 있어도 대시보드에서 지울 수 있다), 빠지면 이 자는
 * 뜰 때 한 줄 찍고 **조용히 안 돈다.** 그 한 줄은 아무도 다시 안 읽는다 — 그러면
 * 서버가 15분마다 잠들고, 그것을 겪는 것은 **앱을 처음 여는 사람**이다(22초).
 *
 * Render 는 **제 주소를 스스로 알려준다**(`RENDER_EXTERNAL_URL` ·
 * `RENDER_EXTERNAL_HOSTNAME`). 이 집은 이미 그 값을 두 자리에서 쓴다
 * (`index.js:154` 의 CORS · `oauth.js:46` 의 돌아올 주소). 그러니 여기서도 받는다 —
 * **사람이 넣는 값이 빠져도 배포판에서는 멈추지 않는다.** 그리고 배포 이름을 바꿔도
 * 따라간다(`BACKEND_URL` 은 `steel-body` 로 **박혀 있어서** 이름이 바뀌면 죽은 주소를
 * 두드린다).
 *
 * 차례는 **사람이 적은 것 먼저**다 — 일부러 다른 주소를 두드리게 해 둔 자리를
 * 빼앗지 않는다.
 */
function target() {
  const 렌더주소 = String(process.env.RENDER_EXTERNAL_URL || '').trim()
    || (String(process.env.RENDER_EXTERNAL_HOSTNAME || '').trim()
      ? 'https://' + String(process.env.RENDER_EXTERNAL_HOSTNAME).trim() : '');
  const base = String(
    process.env.BACKEND_URL || process.env.FRONTEND_URL || 렌더주소 || '',
  ).trim();
  if (!base) return null;
  if (!/^https?:\/\//.test(base)) return null;
  if (/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(base)) return null;
  return base.replace(/\/+$/, '') + '/api/health';
}

async function ping(url) {
  // **10초에 끊는다.** 깨우는 중이라 늦는 것은 괜찮지만, 답을 영원히 기다리는
  // 연결이 쌓이면 그게 서버를 누른다
  const stop = AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined;
  const res = await fetch(url, { signal: stop, headers: { 'user-agent': 'blackiron-keepwarm' } });
  return res.status;
}

function start() {
  if (timer) return;
  if (process.env.KEEP_WARM === '0') {
    console.log('[warm] 깨워두기 꺼짐 (KEEP_WARM=0)');
    return;
  }
  const url = target();
  if (!url) {
    // ── ★ **내 컴퓨터와 배포판을 가른다** ── (2026-12-01 · 정석)
    //
    // 여태 둘을 **같은 한 줄**로 넘겼다. 내 컴퓨터에서는 맞는 말이다 — 깨울 것이
    // 없다. 그런데 **배포판에서 이 줄이 찍히는 것은 사고다**: 서버가 15분마다
    // 잠들고, 그것을 겪는 것은 앱을 처음 여는 사람이다(22초). 그리고 그 한 줄은
    // 아무도 다시 안 읽는다 — **조용히 멈추는 꼴**이다.
    //
    // 이제 배포판(`RENDER`)에서는 **까닭과 고칠 자리까지** 말한다. 위 `target()` 이
    // Render 주소까지 받으므로, 여기까지 오는 것은 **정말로 이상한 때**다.
    if (process.env.RENDER) {
      console.error('[warm] ★★ 배포판인데 깨워둘 주소를 못 찾았다 —'
        + ' BACKEND_URL · FRONTEND_URL · RENDER_EXTERNAL_URL 이 **모두** 비었거나 localhost 다.'
        + ' 이대로면 서버가 15분마다 잠들고, 앱을 처음 여는 사람이 그만큼 기다린다');
    } else {
      // 내 컴퓨터에서 흔한 자리다 — 「틀렸다」가 아니라 「여기선 할 일이 없다」다
      console.log('[warm] 깨워둘 주소가 없어 띄우지 않습니다 (BACKEND_URL 이 없거나 localhost)');
    }
    return;
  }
  if (typeof fetch !== 'function') {
    console.log('[warm] 이 노드에는 fetch 가 없어 띄우지 않습니다');
    return;
  }

  // ── ★ **두드려도 못 닿는데 아무 말도 안 했다** ── (2026-12-01 · 정석)
  //
  // 여기 `.catch(() => {})` 로 **통째로 삼키고** 있었다. 「한 번 못 닿은 것으로 할 일은
  // 없다」는 맞다 — 그런데 **늘 못 닿는 것**은 전혀 다른 일이다. 주소가 죽었거나
  // (`BACKEND_URL` 이 옛 배포 이름으로 박혀 있다) 길이 막혔으면 이 자는 14분마다
  // 헛손질을 하고 **서버는 그대로 잠든다.** 그리고 그 사실이 **아무 줄에도 안 남는다.**
  //
  // 그래서 **잇달아 못 닿은 횟수**를 센다. 세 번(= 42분) 연달아 못 닿으면 말한다 —
  // 한 번·두 번은 흔한 일이라(깨우는 중이거나 잠깐 끊긴 것) 말하지 않는다.
  // 닿으면 셈을 0 으로 돌리고, **되살아난 것도 말한다**(안 말하면 사람이 아직
  // 끊긴 줄 안다).
  let 못닿음 = 0;
  timer = setInterval(() => {
    if (!withinHours()) return;
    ping(url).then(() => {
      if (못닿음 >= 3) console.log(`[warm] 다시 닿는다 (${못닿음}번 못 닿은 뒤) — ${url}`);
      못닿음 = 0;
    }).catch((e) => {
      못닿음 += 1;
      if (못닿음 === 3 || 못닿음 % 10 === 0) {
        console.error(`[warm] ★ ${못닿음}번 잇달아 못 닿았다 — ${url}`
          + ` (${(e && e.message) || e}).`
          + ' 주소가 죽었거나 길이 막혔다. **서버는 그대로 잠든다** —'
          + ' Render 의 BACKEND_URL 과 배포 이름을 견주어 보라');
      }
    });
  }, TICK_MS);
  // **서버가 이것 때문에 안 꺼지면 안 된다** (운동 알림 스케줄러와 같은 규칙)
  if (timer.unref) timer.unref();

  const when = process.env.KEEP_WARM_HOURS ? ` · ${process.env.KEEP_WARM_HOURS}시 (서울)` : ' · 하루 내내';
  예산말하기();   // ★ 보이지 않는 벼랑을 줄 하나로 바꾼다 (2026-12-01 · 정석)
  console.log(`[warm] 깨워두기 시작 — 14분마다 ${url}${when}`);
  // ── **좁혀두면 그 시간대 알림이 안 간다** ── (2026-11-03)
  //
  // 이 값은 **월 750시간**을 아끼려고 두는 손잡이다(머리글). 그런데 **운동 알림은
  // 서버가 깨어 있어야 나간다**(`utils/reminderRunner.js` 가 1분마다 본다) —
  // 잠든 시간대에 알림을 켠 사람은 **한 통도 못 받는다.**
  //
  // 그 둘이 이어져 있다는 것을 **아무 데도 안 적어뒀다.** 이 값을 좁히는 사람은
  // 「돈을 아끼는 손잡이」로만 보고, 알림이 안 가는 것은 **쓰는 사람만 겪는다**.
  // 그래서 뜰 때 한 줄로 말해준다 — 고르는 자리에서 보이게.
  if (process.env.KEEP_WARM_HOURS) {
    console.log('[warm] **그 시간대 밖에서는 잠든다 — 잠든 동안 운동 알림이 안 나간다.**'
      + ' 새벽 알림을 켠 사람이 있으면 그 사람은 못 받는다 (KEEP_WARM_HOURS 를 비우면 하루 내내)');
  }
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** 지금 두드리고 있나. **검사가 밖에서 볼 수 있어야 한다** (`npm run warm`). */
function isRunning() {
  return timer != null;
}

/**
 * ── **이 달에 얼마를 쓰게 되는가** ── (2026-12-01 · 정석)
 *
 * 무료 750시간은 **조용히** 떨어진다. 떨어지면 서비스가 `suspend` 되고, 그러면
 * 사람이 보는 것은 「This service has been suspended」다 — 앱이 아니라 그 글이다.
 * 11/17 에 그렇게 멈췄고 **12/1 까지 보름을 그대로 있었다**(그 사이 올린 커밋
 * 350개가 한 건도 라이브에 안 닿았다).
 *
 * 그 벼랑이 **아무 줄에도 안 보였다.** 그래서 뜰 때마다 적는다 — 이 달이 며칠이고,
 * 깨워두는 꼴로 몇 시간을 쓰게 되고, 750 에서 얼마가 남는가. 남는 것이 하루(24시간)
 * 아래면 **★ 를 붙여** 눈에 걸리게 한다.
 *
 * **재지 않고 셈한다** — Render 가 쓴 시간을 알려주는 길이 없어서, 「이 꼴로 한 달을
 * 가면」을 셈한다. 즉 **상한에 닿을지**를 말하는 수고, 지금까지 쓴 양이 아니다.
 */
function 예산(now = new Date()) {
  const 날수 = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const raw = String(process.env.KEEP_WARM_HOURS || '').trim();
  const m = raw.match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
  // 하루에 깨어 있는 시간 — 좁혀뒀으면 그만큼, 아니면 24
  let 하루 = 24;
  if (m) {
    const from = Number(m[1]); const to = Number(m[2]);
    하루 = to > from ? to - from : 24 - from + to;   // `22-6` 처럼 자정을 넘는 꼴
    if (!(하루 > 0 && 하루 <= 24)) 하루 = 24;
  }
  const 쓸것 = 날수 * 하루;
  return { 날수, 하루, 쓸것, 남는것: 750 - 쓸것, 빠듯한가: 750 - 쓸것 < 24 };
}

function 예산말하기(now = new Date()) {
  const b = 예산(now);
  console.log(`[warm] 이 달 ${b.날수}일 · 하루 ${b.하루}시간 깨워두면 **${b.쓸것}시간**`
    + ` · 무료 750 에서 남는 것 **${b.남는것}시간**`
    + (b.빠듯한가 ? '  ★ 하루치도 안 남는다 — 멈추면 앱이 아니라 「suspended」 글이 보인다'
      + (b.하루 === 24 ? ' (`KEEP_WARM_HOURS=6-24` 로 좁히면 돌아온다 — 다만 그 시간대 밖 운동 알림이 안 나간다)' : '')
      : ''));
  return b;
}

module.exports = { start, stop, isRunning, ping, target, withinHours, 예산, 예산말하기, TICK_MS };
