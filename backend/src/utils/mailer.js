// SMTP 이메일 발송 — 환경변수 SMTP_USER/SMTP_PASS 설정 시에만 활성화.
// 미설정 시 dev에서는 콘솔 출력, prod에서는 에러를 던져 호출 측이 분기 가능.

const SMTP_CONFIGURED = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
let _transporter = null;

// ── 메일이 안 나간 것을 **오류 보고서로 보낸다** ── (2026-12-01 · 벼림)
//
// 여태 실패는 `console.error` 한 줄로만 남았다. 그 줄은 Render 의 로그 창에서 몇
// 시간이면 흘러가고, 부총재의 `npm run 오류`(DB 의 `server_error`)에는 **한 건도
// 안 온다.** 그런데 이 자리가 막히면 **가입 인증번호와 비밀번호 찾기가 둘 다
// 멎는다** — 사람이 앱에 못 들어온다. 가장 급한 꼴이 가장 안 보이는 자리였다.
//
// 삼키는 것은 그대로 둔다(알림 때문에 접수가 실패하면 본말전도다) — **적기만**
// 더한다. `recordError` 는 스스로 안 던진다(`errorLog.js` 머리글)
//
// ★ 「어디」 자리에 `MAIL <무엇>` 을 적는 까닭: `groupErrors` 가 묶을 때 **앞머리
// 갈래(`mail · `)를 떼어낸다**(「언제·누구」를 떼는 그 줄이 갈래도 같이 뗀다). 그러면
// 남는 글이 `Error: connect ECONNREFUSED …` 뿐이고, 부총재의 표에서 **「DB 에 못
// 닿았다」로 잘못 갈린다** — SMTP 로 못 닿은 것인데 Neon 을 보러 간다. 그래서 묶음
// 열쇠에 **남는 자리**인 「어디」에 표를 둔다 (`rules.js` 의 메일 줄이 이것을 본다)
const { recordError } = require('./errorLog');

function getTransporter() {
  if (!SMTP_CONFIGURED) return null;
  if (_transporter) return _transporter;
  const nodemailer = require('nodemailer');
  _transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return _transporter;
}

/**
 * 메일 꾸러미를 **미리 올려둔다.**
 *
 * `nodemailer` 를 불러오는 데 **46ms** 가 든다(재봤다 — 서버가 이미 올라온 자리에서).
 * 누군가는 치르는 값이라, **치러도 덜 아픈 자리**로 옮긴다 — 가입 화면이 열릴 때다
 * (`GET /auth/mail-status`). 그 사람이 메일 주소를 치는 동안 올라온다.
 *
 * 열쇠가 없으면 안 데운다 — 어차피 못 보내는 자리에서 그 값을 쓸 까닭이 없다.
 * 두 번째부터는 공짜다(`require` 캐시). 실패해도 그만이다 — 보낼 때 또 해본다.
 */
function warmMailer() {
  if (!SMTP_CONFIGURED || _transporter) return;
  try { getTransporter(); } catch { /* 보낼 때 또 해본다 */ }
}

// 인증번호 메일 발송. 성공 시 true, 실패/미설정 시 false.
const APP_NAME = 'BLACK IRON';
// 메일은 CSS 변수를 못 쓴다(메일 프로그램이 안 읽는다). 그래서 값을 적는데,
// **앱의 `--accent` 와 같은 값이어야 한다.** 8/28 에 앱은 검정+금으로 바꿨는데
// 메일만 옛 주황(#ff6b1a)으로 남아 있었다 — 앱을 쓰다 메일을 받으면 다른 서비스 같다.
// 여기 한 곳에만 적고 두 통이 같이 쓴다
const ACCENT = '#eeb77d';
const INK = '#1a1a1a';

async function sendVerificationCode(email, code) {
  const t = getTransporter();
  if (!t) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[MAIL:DEV] To: ${email} | Code: ${code}`);
    }
    return false;
  }
  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: `[${APP_NAME}] 인증번호`,
      text: `인증번호: ${code}\n\n5분 안에 입력해주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #fafafa;">
          <h2 style="color: ${ACCENT}; letter-spacing: 4px; margin: 0 0 16px;">${APP_NAME}</h2>
          <p style="color: #333; font-size: 14px; line-height: 1.6;">인증번호를 안내드립니다. 5분 이내에 입력해주세요.</p>
          <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 20px; background: #fff; border: 2px solid ${ACCENT}; border-radius: 8px; color: ${INK}; margin: 16px 0;">${code}</div>
          <p style="color: #999; font-size: 12px;">본인이 요청하지 않았다면 이 메일을 무시하세요.</p>
        </div>
      `,
    });
    return true;
  } catch (err) {
    console.error('[MAIL] 발송 실패:', err.message);
    // **인증번호가 안 나갔다** — 이 길이 막히면 사람이 가입도 비번 찾기도 못 한다
    recordError('mail', err, { method: 'MAIL', originalUrl: '/인증번호' });
    return false;
  }
}

// ── 관리자에게 알림 ──
//
// 제보나 욕설 기록은 사람이 봐야 하는 것인데, 지금까지는 관리자가 화면을 열어봐야만
// 알 수 있었다. 며칠 안 들어가면 며칠 동안 아무도 답을 안 단다.
//
// 메일이 안 나가도 앱은 아무 영향이 없어야 한다 — SMTP 가 없으면 조용히 건너뛰고,
// 실패해도 삼킨다. 알림 때문에 제보 접수가 실패하면 본말이 전도된다.
//
// 너무 자주 보내지 않는다. 제보가 몰리면 메일함이 터진다 — 같은 종류는 최소 간격을 둔다.
const NOTICE_GAP_MS = 10 * 60 * 1000;
const _lastNotice = new Map();

function shouldSend(kind) {
  const now = Date.now();
  const last = _lastNotice.get(kind) || 0;
  if (now - last < NOTICE_GAP_MS) return false;
  _lastNotice.set(kind, now);
  return true;
}

/**
 * 관리자에게 한 통 보낸다. 기다리지 않는다 (호출부는 await 하지 않는다).
 *
 * @param {string} kind    같은 종류를 묶는 이름 ('report' · 'abuse')
 * @param {string} subject 제목
 * @param {string[]} lines 본문 줄들
 * @param {boolean} always 간격을 무시하고 꼭 보낼지 (비하·정지처럼 놓치면 안 되는 것)
 */
function notifyAdmin(kind, subject, lines, always = false) {
  const to = process.env.ADMIN_EMAIL;
  if (!to || !SMTP_CONFIGURED) return;
  if (!always && !shouldSend(kind)) return;

  const t = getTransporter();
  if (!t) return;

  const text = lines.join(String.fromCharCode(10));
  t.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: `[${APP_NAME}] ${subject}`,
    text,
    html: `
      <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #fafafa;">
        <h2 style="color: ${ACCENT}; letter-spacing: 4px; margin: 0 0 4px;">${APP_NAME}</h2>
        <p style="color: #666; font-size: 12px; margin: 0 0 16px;">${subject}</p>
        <div style="background: #fff; border: 1px solid #eee; border-radius: 8px; padding: 16px; color: #333; font-size: 14px; line-height: 1.8; white-space: pre-wrap;">${
          lines.map(l => String(l).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))).join('<br>')
        }</div>
        <p style="color: #999; font-size: 12px; margin-top: 14px;">관리자 화면의 <b>제보 관리</b> 탭에서 확인하고 답을 달 수 있습니다.</p>
      </div>
    `,
  }).catch((err) => {
    console.error('[MAIL] 관리자 알림 실패:', err.message);
    // 관리자 알림은 곁일이지만, **같은 SMTP** 가 인증번호도 보낸다 — 여기서 나는
    // 실패가 「인증번호도 곧 막힌다」는 먼저 오는 신호다
    recordError('mail', err, { method: 'MAIL', originalUrl: '/관리자알림' });
  });
}

module.exports = { sendVerificationCode, notifyAdmin, SMTP_CONFIGURED, warmMailer };
