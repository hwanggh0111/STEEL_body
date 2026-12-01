// ── 알림 꾸러미도 **쓸 때 든다** ── (2026-10-09)
//
// `web-push` 는 31ms 다. 알림은 **보낼 때만** 필요한데 뜰 때마다 들고 있었다.
// 열쇠(VAPID)가 맞는지 보는 것(`setVapidDetails`)도 첫 발송으로 미룬다 —
// 열쇠가 틀렸으면 그때 `ready` 를 내리고 조용히 안 보낸다(전과 같다).
let _webpush;
const webpush = () => (_webpush || (_webpush = require('web-push')));
const db = require('../db');
const { isPushEndpoint } = require('./pushHost');
// 알림이 안 간 것도 **오류 보고서로 보낸다** (2026-12-01 · 벼림 — `mailer.js` 와 같은 결).
// 죽은 구독(404 · 410)은 **적지 않는다** — 그것은 고칠 일이 아니라 치울 일이고
// 아래에서 그 자리에서 지운다. 적는 것은 **고칠 거리가 있는 실패**뿐이다
const { recordError } = require('./errorLog');

// ─────────────────────────────────────────────────────────────
// 웹 푸시.
//
// VAPID 키가 없으면 **조용히 아무것도 하지 않는다.** 알림이 안 나가는 것과
// 앱이 죽는 것은 다른 이야기다 — 설정이 없다고 서버가 못 뜨면 안 된다.
//
// 키는 저장소에 두지 않는다. `node scripts/gen-vapid.js` 로 만들어
// VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY 로 넣는다.
// ─────────────────────────────────────────────────────────────

const PUBLIC = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE = process.env.VAPID_PRIVATE_KEY || '';
// 브라우저 푸시 서버가 문제가 생겼을 때 연락할 곳. mailto: 나 https: 여야 한다
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@blackiron.local';

// 열쇠가 있으면 **보낼 수 있다고 본다.** 진짜로 맞는지는 첫 발송 직전에 본다
let ready = !!(PUBLIC && PRIVATE);
let vapidSet = false;
if (!ready) {
  console.log('[push] VAPID 키가 없습니다. 운동 알림은 안 나갑니다 (앱은 그대로 돕니다)');
}

/** 첫 발송 직전에 한 번만. 열쇠가 틀렸으면 여기서 `ready` 가 내려간다 */
function ensureVapid() {
  if (vapidSet || !ready) return ready;
  try {
    webpush().setVapidDetails(SUBJECT, PUBLIC, PRIVATE);
    vapidSet = true;
  } catch (err) {
    console.error('[push] VAPID 설정 실패 — 알림은 안 나갑니다:', err.message);
    ready = false;
  }
  return ready;
}

function isReady() {
  return ready;
}

function publicKey() {
  return ready ? PUBLIC : null;
}

/**
 * 한 사람의 모든 기기로 보낸다.
 *
 * 죽은 구독(404 · 410)은 그 자리에서 지운다. 그대로 두면 매번 실패하고,
 * 실패 목록이 쌓이면 뒤에 오는 사람의 알림까지 늦어진다.
 *
 * 보낸 기기 수를 돌려준다. 실패해도 던지지 않는다 —
 * 알림 때문에 부른 쪽이 무너지면 본말이 전도된다.
 */
async function sendToUser(userId, payload) {
  if (!ensureVapid()) return 0;
  const subs = db.getPushSubs(userId);
  if (subs.length === 0) return 0;

  const body = JSON.stringify(payload);
  let sent = 0;

  await Promise.all(subs.map(async (s) => {
    try {
      // ── **담긴 주소도 나가기 전에 본다** ── (2026-11-24 · 정석 2차)
      //
      // 11/23 이 받는 문을 막았다. 그런데 **그 전에 담긴 줄**은 검사를 지난 적이
      // 없고, 알림을 보낼 때 서버가 그 주소로 **직접 POST** 한다 — 내부망
      // (`https://10.x.x.x/…`)을 적어둔 줄이 있으면 알림마다 그곳을 두드린다.
      // 문을 닫는 것과 **이미 안에 있는 것을 보는 것**은 다른 일이다(40d7824 의 교훈).
      // 지우지는 않는다 — 사람이 보고 판단할 거리다. 적어두고 건너뛴다
      if (!isPushEndpoint(s.endpoint)) {
        console.error('[push] 알림 서비스의 주소가 아니라 건너뜁니다:', String(s.endpoint).slice(0, 60));
        return;
      }
      await webpush().sendNotification({ endpoint: s.endpoint, keys: s.keys }, body);
      sent += 1;
    } catch (err) {
      const code = err?.statusCode;
      if (code === 404 || code === 410) {
        db.deletePushSubByEndpoint(s.endpoint);
      } else {
        console.error('[push] 보내기 실패', code || err.message);
        // 열쇠가 틀렸거나(VAPID) 제공자가 아픈 꼴이다 — 둘 다 **알림이 통째로**
        // 안 간다. 사람은 「알림이 안 와요」로만 겪어서 제보로도 거의 안 올라온다
        recordError('push', err, { method: 'PUSH', originalUrl: '/알림' });
      }
    }
  }));

  return sent;
}

module.exports = { isReady, publicKey, sendToUser };
