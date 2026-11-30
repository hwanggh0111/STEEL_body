import { useRefreshTick } from '../store/refreshStore';
import { useState, useEffect, useCallback } from 'react';
import client from '../api/client';
import { toast } from '../components/Toast';
import { AM, PM, HOURS12, parse24, to24, label24, minuteOptions } from '../data/timeOfDay';
import { reminderSummary } from '../data/reminderLabel';
import { canNotify as can, notifyPermission } from '../data/pushSupport';

// 운동 알림.
//
// 연속 기록이 있는데 앱을 열어야만 알 수 있었다. 안 열면 그냥 끊겼다.
//
// **못 하는 것을 누를 수 있게 두지 않는다.** 서버에 키가 없으면 켜기 단추를 아예 안 그리고,
// 브라우저가 알림을 아예 못 하면 그렇다고 적는다 — 눌러보고 안 되는 것보다 낫다.
//
// ── 그 원칙을 자기한테는 안 쓰고 있었다 ── (2026-10-06 에 다시 짰다)
//
// 화면이 자기 원칙을 두 자리에서 어기고 있었다.
//
// **1. 알림을 꺼도 아래가 전부 live 로 보였다.** 서버는 `enabled` 가 거짓이면
// 그 자리에서 돌아선다(`reminderSchedule.js`: `if (!reminder?.enabled) return no('off')`).
// 즉 꺼두면 **요일 · 시간 · 「오래 쉬면」 · 「무엇이 식었는지」가 전부 아무 일도
// 안 한다.** 그런데 화면에서는 켜져 있을 때와 똑같이 보여서, 요일을 고르고
// 시간을 맞춘 사람은 **알림이 올 줄 안다.** 아무것도 안 온다.
//
// 그래서 **주 스위치를 혼자 위로 올리고**, 딸린 것은 한 묶음으로 내려 꺼져 있으면
// 흐리게 하고 못 누르게 한다. 숨기지는 않는다 — 켜면 무엇을 정할 수 있는지는
// 보여야 한다.
//
// **2. 마지막 요일을 끌 수 있게 보였다.** 서버는 「켜져 있고 · 요일 0개 ·
// 오래 쉬면 꺼짐」을 400 으로 막는다(`routes/reminders.js`) — 그러면 정한 요일
// 알림이 영영 안 오기 때문이다. 그런데 화면은 그 마지막 단추를 **눌러보게 두고**
// 서버 오류 토스트로 알려줬다. 막힌 줄 **누르기 전에** 말해야 한다.

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

// 흔한 조합. 일곱 개를 하나씩 누르게 두지 않는다
const DAY_PRESETS = [
  { label: '매일', days: [0, 1, 2, 3, 4, 5, 6] },
  { label: '평일', days: [1, 2, 3, 4, 5] },
  { label: '월·수·금', days: [1, 3, 5] },
  { label: '주말', days: [0, 6] },
];

const sameDays = (a, b) => Array.isArray(a) && a.length === b.length && b.every(d => a.includes(d));

// 서버가 준 base64url 공개키를 브라우저가 요구하는 바이트 배열로.
// atob 는 표준 base64 만 받는다 — '-' 와 '_' 를 되돌리고 '=' 를 채워야 한다
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normal = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normal);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

// **판단은 `data/pushSupport.js` 에 한 벌로 있다** (2026-09-30 에 옮겼다) —
// 설정함의 「운동 알림」 줄도 같은 것을 알아야 해서, 여기 두면 두 벌이 된다
const canNotify = can();

// ── 서비스 워커를 기다린다. 단, 영영은 아니다 ──
//
// **`navigator.serviceWorker.ready` 는 등록이 없으면 끝나지 않는다.** 거절도 안 한다 —
// 그냥 멈춘다. 그것을 그대로 `await` 하면 `finally` 도 안 돌아서 `busy` 가 영영
// 안 풀리고, **화면의 단추가 전부 잠긴 채 아무 말도 안 한다.**
//
// 이건 개발 중에 늘 일어나는 일이다 — `main.jsx` 가 **개발에서는 서비스 워커를
// 일부러 안 붙인다**(캐시 먼저 주는 성질 때문에 고친 화면이 안 보여서). 운영에서도
// 등록이 실패하면(`register(...).catch(() => {})`) 똑같이 멈춘다.
//
// 그래서 시간 제한을 둔다. 못 기다리면 **없다고 답한다** — 부른 쪽이 사람에게
// 무슨 일인지 말할 수 있어야 한다.
const SW_WAIT_MS = 5000;

function swReady(ms = SW_WAIT_MS) {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), ms); });
  return Promise.race([navigator.serviceWorker.ready, timeout])
    .then((reg) => reg || null)
    .catch(() => null)
    .finally(() => clearTimeout(timer));
}

// 홈 화면에 추가해서 연 앱인가 (아이폰은 이때만 알림이 온다)
const isStandalone = typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

const isIOS = typeof navigator !== 'undefined'
  && /iPad|iPhone|iPod/.test(navigator.userAgent);

// 스위치 한 줄.
//
// **카드를 두 장 겹쳐 두지 않는다.** 켜고 끄는 것 둘은 한 이야기라서, 테두리가
// 두 번 그어지면 서로 상관없는 설정처럼 보인다. 한 카드 안에 줄을 나눠 담고
// 사이에 실선 하나만 긋는다.
//
// 설명(`desc`)은 **적을 것이 있을 때만** 적는다. 「꺼져 있습니다」는 스위치가
// 이미 하고 있는 말이다.
function Toggle({ on, onClick, label, desc, warn, disabled, divider }) {
  return (
    <div
      role="switch"
      aria-checked={on}
      aria-label={label}
      tabIndex={disabled ? -1 : 0}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '13px 2px',
        borderTop: divider ? '1px solid var(--border)' : 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <div style={{ flexGrow: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>{label}</div>
        {desc && (
          <div style={{
            fontSize: 12, marginTop: 2, lineHeight: 1.6,
            color: warn ? 'var(--danger)' : 'var(--text-muted)',
          }}>{desc}</div>
        )}
      </div>
      <div style={{
        width: 40, height: 22, borderRadius: 11, padding: 3, flexShrink: 0,
        background: on ? 'var(--accent)' : 'var(--bg-tertiary)',
        border: on ? 'none' : '1px solid var(--border-hover)',
        display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start',
        transition: 'background 0.15s',
      }}>
        <div style={{
          width: on ? 16 : 14, height: on ? 16 : 14, borderRadius: 8,
          background: on ? 'var(--on-accent)' : 'var(--text-muted)',
        }} />
      </div>
    </div>
  );
}

// ── 마지막으로 **나간** 알림 ── (2026-11-25 · 벼림, 시안 1125 ② · 근호 검사)
//
// 「알림이 안 와요」에서 **서버가 안 보낸 것**과 **폰이 안 띄운 것**을 가를 길이 없었다.
// 서버가 나간 날을 하나 적어두고(`last_delivered_date` · `reminderRunner.js`), 여기서 그 날만 말한다.
//
//   · **「이 폰」이라고 단정하지 않는다** — 그 날짜는 사람 단위다. 두 대 중 다른 기기에만
//     나가도 적힌다. 그래서 「받는 기기 중 한 대 이상」이라고만 한다
//   · **나간 적이 없으면 줄을 안 그린다** — 「없음」을 고장처럼 보이게 하지 않는다
//   · **시험 알림은 이 날짜를 안 바꾼다** — 정한 시각에 나간 것만 적는다
//   · 날짜는 **그 사람 날짜**('YYYY-MM-DD')다. `new Date('2026-11-24')` 로 풀면 UTC 자정이라
//     서쪽 시간대에서 하루 앞 요일이 나온다 — 쪼개서 **이 기기 달력의 그 날**로 세운다
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
function deliveredLabel(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof date === 'string' ? date : '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getMonth() !== Number(m[2]) - 1) return null; // 2월 31일 같은 것
  return `${Number(m[2])}월 ${Number(m[3])}일 (${WEEKDAY[d.getDay()]})`;
}
function LastDelivered({ date }) {
  const label = deliveredLabel(date);
  if (!label) return null;
  return (
    <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
      마지막으로 나간 알림 — <span style={{ color: 'var(--text-primary)' }}>{label}</span>
      <br />받는 기기 중 한 대 이상에 나갔어요
    </div>
  );
}

export default function RemindersPage() {
  const [settings, setSettings] = useState(null);
  const [vapid, setVapid] = useState(null);
  const [devices, setDevices] = useState(0);
  // **이 기기가 받는가**는 계정의 기기 수로 알 수 없다. 폰에서 켜두고 PC 에서 열면
  // `devices` 는 1 이지만 이 PC 는 안 받는다 — 그런데 화면은 「이 기기는 알림을
  // 받습니다」라고 했다. 브라우저에 실제로 구독이 있는지를 본다
  const [thisDevice, setThisDevice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [permission, setPermission] = useState(notifyPermission);

  // 머리의 새로고침이 올리는 값. deps 에 넣는 것만으로 다시 받는다
  const refreshTick = useRefreshTick();

  // ── 한 번 못 받으면 **영영 막혀 있었다** ── (2026-10-28)
  //
  // 못 받으면 `error` 를 세우고, 아래에서 `if (error || !settings)` 로 화면을 통째로
  // 「불러오지 못함」으로 바꾼다. 그런데 **성공하는 쪽이 그 값을 내려놓지 않았다** —
  // 거는 자리 1 : 푸는 자리 0. 머리의 새로고침으로 다시 받아 **잘 받아와도** 그
  // 화면이 그대로여서, 알림 설정은 **앱을 다시 띄워야** 쓸 수 있었다.
  // 신호가 한 번 끊긴 것 치고는 값이 너무 크다.
  const load = useCallback(() => {
    setLoading(true);
    client.get('/reminders')
      .then(({ data }) => {
        setSettings(data.settings);
        setVapid(data.vapidPublicKey);
        setDevices(data.devices || 0);
        setError('');          // **받아왔으면 그 말을 내려놓는다**
      })
      .catch(() => setError('설정을 불러오지 못했어요'))
      .finally(() => setLoading(false));
  }, []);

  // 다른 기기에서 알림을 켜거나 끄면 여기 「기기 n대」가 바뀐다
  useEffect(() => { load(); }, [refreshTick, load]);

  // 이 브라우저에 구독이 있는지. **`getRegistration()` 을 쓴다** — `ready` 와 달리
  // 등록이 없으면 곧바로 `undefined` 로 끝난다
  useEffect(() => {
    if (!canNotify) return undefined;
    let dropped = false;
    navigator.serviceWorker.getRegistration()
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((sub) => { if (!dropped) setThisDevice(!!sub); })
      .catch(() => {});
    return () => { dropped = true; };
  }, []);

  // 바뀐 것만 보낸다. 서버가 나머지는 그대로 둔다
  const patch = useCallback(async (next) => {
    setBusy(true);
    const prev = settings;
    setSettings(s => ({ ...s, ...next }));
    try {
      const { data } = await client.put('/reminders', {
        ...next,
        tzOffset: new Date().getTimezoneOffset(),
      });
      setSettings(s => ({ ...s, ...data }));
    } catch (err) {
      setSettings(prev);   // 저장 못 했으면 화면도 되돌린다
      toast(err.response?.data?.error || '저장하지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  }, [settings]);

  // 이 기기를 등록한다. 권한 → 구독 → 서버 저장 순서다
  const enableHere = async () => {
    if (!canNotify || !vapid) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        toast('알림을 허락하지 않으셨어요', 'error');
        return;
      }
      const reg = await swReady();
      if (!reg) {
        toast('알림을 켤 준비가 안 됐어요. 새로고침한 뒤 다시 눌러주세요', 'error');
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid),
      });
      const { data } = await client.post('/reminders/subscribe', { subscription: sub.toJSON() });
      setDevices(data.devices);
      setThisDevice(true);
      toast('이 기기에 알림을 켰어요');
    } catch (err) {
      // ── **서버가 까닭을 적어 보내는데 버리고 있었다** ── (2026-11-04)
      //
      // 이 길의 답에는 「이 서버는 아직 알림을 보낼 수 없어요 (키 설정 전)」 ·
      // 「구독 주소가 올바르지 않아요」처럼 **무엇이 막는지**가 적혀 있다. 그것을
      // 「알림을 켜지 못했어요」로 덮으면 사람은 제 폰을 의심하며 계속 다시 누른다.
      // **바로 위 `patch` 는 그 말을 쓰고 있었다** — 한 파일 안에서 갈렸다.
      //
      // 서버가 아니라 **브라우저가** 던진 것(권한 · 구독 만들기)은 답이 없으니
      // 여태 쓰던 말로 간다
      toast(err.response?.data?.error || '알림을 켜지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  // 이 기기를 뺀다.
  //
  // 서버에는 `DELETE /reminders/subscribe` 가 처음부터 있었는데 **화면이 한 번도
  // 부르지 않았다.** 켤 수는 있고 끌 수는 없는 상태였다 — 기기를 바꾸거나 잘못 켠
  // 사람은 브라우저 설정까지 들어가서 권한을 막는 수밖에 없었다.
  const disableHere = async () => {
    if (!canNotify) return;
    setBusy(true);
    try {
      const reg = await swReady();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (!sub) { setThisDevice(false); toast('이 기기는 이미 꺼져 있어요'); return; }
      const endpoint = sub.endpoint;
      // 브라우저에서 먼저 끊고 서버에 알린다. 순서가 반대면 서버에서 지운 뒤
      // 브라우저 구독이 남아 「알 수 없는 기기」로 계속 붙어 있는다
      await sub.unsubscribe();
      const { data } = await client.delete('/reminders/subscribe', { data: { endpoint } });
      setDevices(data.devices);
      setThisDevice(false);
      toast('이 기기의 알림을 껐어요');
    } catch (err) {
      // 서버가 적어 보낸 까닭을 그대로 전한다 (2026-11-04)
      toast(err.response?.data?.error || '끄지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    try {
      await client.post('/reminders/test');
      toast('보냈어요. 잠시 뒤에 옵니다');
    } catch (err) {
      toast(err.response?.data?.error || '보내지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>불러오는 중…</div>;
  }
  if (error || !settings) {
    return (
      <div className="empty-state">
        {/* **다시 받는 길을 준다** (2026-10-28). 여기 떨어지면 나갔다 들어오는
            수밖에 없었다 — 다른 화면에서 쓰는 「다시 받기」와 같은 모양으로 둔다 */}
        <div className="empty-state-desc">{error || '알림 설정을 불러오지 못했어요'}</div>
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
          신호가 끊겼거나 서버가 잠깐 쉬는 중일 수 있어요. 켜둔 알림은 그대로입니다.
        </div>
        <button
          className="btn-primary"
          style={{ marginTop: 14, fontSize: 13 }}
          onClick={load}
        >다시 받기</button>
      </div>
    );
  }

  const toggleDay = (d) => {
    const days = settings.days.includes(d)
      ? settings.days.filter(x => x !== d)
      : [...settings.days, d].sort((a, b) => a - b);
    patch({ days });
  };

  const serverReady = !!vapid;
  // **이 기기**에 구독이 있고, 이 브라우저가 알림을 허락했을 때만 「받습니다」다
  const registered = thisDevice && permission === 'granted';
  // 스위치 아래 한 줄. 「꺼져 있습니다」가 아니라 **언제 오는지**를 적는다.
  // 켜져 있는데 고른 요일이 없으면 그것도 여기서 사실대로 말한다 —
  // 서버는 그 상태를 막지 않는다(오래 쉴 때 알림만으로도 쓸 수 있어서)
  const summary = reminderSummary(settings);

  // 담긴 값(24시간)을 고르는 모양으로 편다. 못 읽는 값이 담겨 있어도 화면은 돌아야
  // 한다 — 그때는 저녁 7시를 보여주고, 사람이 만지면 그때 제대로 저장된다
  const clock = parse24(settings.time) || { ampm: PM, hour12: 7, minute: 0 };

  // 알림이 꺼져 있나. **딸린 것이 전부 아무 일도 안 하는 상태**다 —
  // 서버가 `enabled` 를 보고 그 자리에서 돌아선다(`reminderSchedule.js`)
  const off = !settings.enabled;

  // ── 마지막 요일은 못 끈다 ── (2026-10-06)
  //
  // 서버는 「켜져 있고 · 요일 0개 · 오래 쉬면 꺼짐」을 400 으로 막는다 —
  // 그러면 정한 요일 알림이 영영 안 오기 때문이다. 그런데 화면은 그 마지막 단추를
  // **눌러보게 두고** 서버 오류 토스트로 알려줬다.
  //
  // **막힌 줄 누르기 전에 말한다.** 끌 수 없는 까닭은 그 요일이 특별해서가 아니라
  // **그것이 마지막이어서**다 — 그래서 그때만 못 누른다. 「오래 쉬면」을 켜면
  // 풀린다(그쪽만으로도 알림이 쓸모가 있다).
  const lastDayLocked = settings.enabled && !settings.streakGuard && settings.days.length === 1;

  const setTime = (ampm, hour12, minute) => {
    const next = to24(ampm, hour12, minute);
    // 만들 수 없는 시각이면 보내지 않는다. 서버가 거절해봐야 사람은 이유를 모른다
    if (!next || next === settings.time) return;
    patch({ time: next });
  };

  return (
    <div>
      <div className="section-title">
        <div className="accent-bar" />
        운동 알림
      </div>

      {/* 이렇게 옵니다 — 켜기 전에 무엇이 오는지 먼저 보여준다.
          **꺼져 있으면 그렇다고 적는다** (2026-10-06). 이 화면의 원칙이
          「미리보기는 설정을 따라가야 한다」인데, 꺼둔 사람에게도 알림 한 장을
          그대로 보여주고 있었다 — 오지도 않는 것을 오는 것처럼 둔 셈이다.
          **그림은 지운다.** 「켜면 이렇게 옵니다」는 켜기 전에 봐야 하는 것이다 */}
      {off && (
        <div style={{
          fontSize: 11, color: 'var(--text-muted)', letterSpacing: 1.2,
          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
          marginBottom: 7, padding: '0 2px',
        }}>켜면 이렇게 옵니다</div>
      )}
      <div className="card" style={{
        marginBottom: 18, display: 'flex', gap: 12, alignItems: 'flex-start',
        opacity: off ? 0.55 : 1, transition: 'opacity .15s',
      }}>
        <div style={{
          width: 34, height: 34, flexShrink: 0, borderRadius: 'var(--radius)',
          background: 'var(--accent-dim)', border: '1px solid var(--accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6.5 9.5h11M4 9.5v5M20 9.5v5M2 12h2M20 12h2M6.5 7v10M17.5 7v10" />
          </svg>
        </div>
        <div style={{ flexGrow: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
            <span style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 14, letterSpacing: 1.5 }}>BLACK IRON</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label24(settings.time)}</span>
          </div>
          {/* **미리보기는 설정을 따라가야 한다** (2026-09-17 에 캡처로 잡았다).
              「무엇이 식었는지 같이 알리기」를 켜뒀는데 미리보기가 옛 문구를 그대로
              보여주고 있었다 — 스위치와 미리보기가 서로 다른 말을 하면,
              **둘 중 어느 쪽이 진짜인지 눌러보기 전에는 알 수 없다.**
              그건 있지도 않은 것을 있다고 읽게 두는 것과 같은 종류의 거짓말이다.

              부위와 날 수는 그때그때 다르므로 **한 예로 적고 그렇다고 밝힌다** —
              지어내지 않으려면 「예를 들면」이라고 말해야 한다 */}
          {settings.coldPart !== false ? (
            <>
              <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>등이 9일째 식었어요</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>몸 지도에서 어디가 식었는지 볼 수 있어요.</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.65 }}>
                예를 들면 이렇게 옵니다 · 고루 하고 계시면 「오늘 운동하는 날이에요」로 옵니다
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>오늘 운동하는 날이에요</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>기록까지 남기면 이번 주 한 칸이 채워집니다.</div>
            </>
          )}
        </div>
      </div>

      {/* 못 하는 자리를 먼저 밝힌다 */}
      {!canNotify && (
        <div className="card" style={{ marginBottom: 18, borderLeft: '3px solid var(--warning)' }}>
          <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>이 브라우저는 알림을 받을 수 없어요</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            설정은 저장해두셔도 됩니다. 알림을 받을 수 있는 기기에서 켜면 그대로 적용됩니다.
          </div>
        </div>
      )}
      {canNotify && !serverReady && (
        <div className="card" style={{ marginBottom: 18, borderLeft: '3px solid var(--warning)' }}>
          <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>서버가 아직 알림을 보낼 준비가 안 됐어요</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            설정은 지금 저장해두셔도 됩니다. 준비가 끝나면 정한 시각에 옵니다.
          </div>
        </div>
      )}
      {canNotify && isIOS && !isStandalone && (
        <div className="card" style={{ marginBottom: 18, borderLeft: '3px solid var(--warning)' }}>
          <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>아이폰은 홈 화면에 추가해야 알림이 옵니다</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            공유 → 홈 화면에 추가 를 한 다음, 그렇게 만든 앱에서 이 화면을 다시 열어주세요.
          </div>
        </div>
      )}

      {/* 이 기기 — 맨 위로 올렸다.
          예전에는 요일과 시간을 다 만진 다음에야 「이 기기에서 알림 켜기」가 나왔다.
          **켜지 않으면 나머지를 아무리 정해도 아무 일도 안 일어난다** — 켜는 것이 먼저다 */}
      {canNotify && serverReady && (
        <div className="card" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!registered ? (
            <>
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>이 기기는 아직 알림을 안 받습니다</div>
              {devices > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  다른 기기 {devices}대에서는 받고 있어요
                </div>
              )}
              {devices > 0 && <LastDelivered date={settings.last_delivered_date} />}
              <button className="btn-primary" disabled={busy} onClick={enableHere}>
                이 기기에서 알림 켜기
              </button>
            </>
          ) : (
            <>
              <div style={{ fontSize: 13, color: 'var(--success)' }}>
                이 기기는 알림을 받습니다{devices > 1 ? ` · 이 계정에 켠 기기 ${devices}대` : ''}
              </div>
              <LastDelivered date={settings.last_delivered_date} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-secondary" disabled={busy} onClick={sendTest} style={{ flexGrow: 1 }}>
                  지금 한 통 보내보기
                </button>
                <button className="btn-secondary" disabled={busy} onClick={disableHere} style={{ flexGrow: 1 }}>
                  이 기기 끄기
                </button>
              </div>
            </>
          )}
          {permission === 'denied' && (
            <div style={{ fontSize: 12, color: 'var(--danger)', lineHeight: 1.7 }}>
              이 브라우저에서 알림을 막아두셨어요. 주소창 왼쪽의 자물쇠에서 다시 허락해주셔야 합니다 —
              한 번 막으면 앱이 다시 물어볼 수 없습니다.
            </div>
          )}
        </div>
      )}

      {/* ── 주 스위치는 **혼자 둔다** ── (2026-10-06)
          앞서는 이것과 딸린 스위치 둘이 한 카드에 같은 무게로 놓여 있었다.
          그런데 이 하나가 꺼지면 **나머지 전부가 아무 일도 안 한다** —
          같은 무게로 두면 그것이 안 보인다.
          설명 자리에는 「꺼져 있습니다」 대신 **언제 오는지**를 적는다
          (`data/reminderLabel.js`) */}
      <div className="card" style={{ padding: '3px 16px', marginBottom: off ? 10 : 18 }}>
        <Toggle
          on={settings.enabled}
          disabled={busy}
          onClick={() => patch({ enabled: !settings.enabled })}
          label="운동 알림 받기"
          desc={summary.text}
          warn={summary.warn}
        />
      </div>

      {/* ── 딸린 것들 ──
          꺼져 있으면 **흐리게 하고 못 누르게** 한다. 숨기지는 않는다 —
          켜면 무엇을 정할 수 있는지는 보여야 하고, 전에 정해둔 값도 그대로 있다.
          `aria-disabled` 와 `inert` 로 **읽어주는 도구와 자판에도** 같은 말을 한다 */}
      {off && (
        <div style={{
          fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.75,
          marginBottom: 10, padding: '0 2px',
        }}>
          아래는 <strong style={{ color: 'var(--text-secondary)' }}>알림을 켜야 쓰입니다.</strong>
          지금은 정해두셔도 아무것도 오지 않아요 — 켜면 그대로 적용됩니다.
        </div>
      )}
      <div
        aria-disabled={off || undefined}
        style={{ opacity: off ? 0.45 : 1, transition: 'opacity .15s' }}
      >
        <div className="card" style={{ padding: '3px 16px', marginBottom: 18 }}>
          <Toggle
            on={settings.streakGuard}
            disabled={busy || off}
            onClick={() => patch({ streakGuard: !settings.streakGuard })}
            label="오래 쉬면 한 번 알리기"
            desc="사흘 넘게 쉬면 요일과 상관없이 한 번"
          />
          {/* ── 식은 부위를 알림에 싣는다 ── (2026-09-17)
              여태 이 앱이 보내던 말은 **기록을 안 봐도 보낼 수 있는 말**이었다 —
              「오늘 운동하는 날이에요」는 어느 앱이나 보낸다. 무엇을 해야 하는지는
              부위별 마지막 자극일을 알아야 말할 수 있고, 그건 이 앱에 이미 있다.
              **못 찾으면 원래 하던 말을 한다** — 켜둬서 손해 보는 사람이 없다 */}
          <Toggle
            divider
            on={settings.coldPart !== false}
            disabled={busy || off}
            onClick={() => patch({ coldPart: settings.coldPart === false })}
            label="무엇이 식었는지 같이 알리기"
            desc="「등이 9일째 식었어요」 · 고루 하고 있으면 안 붙습니다"
          />
        </div>

        <div className="label">요일</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          {DAY_LABELS.map((label, d) => {
            const on = settings.days.includes(d);
            // 켜져 있는 마지막 하나는 못 끈다 (위 `lastDayLocked` 참고)
            const locked = on && lastDayLocked;
            return (
              <button
                key={d}
                aria-pressed={on}
                className={`btn-secondary${on ? ' active' : ''}`}
                style={{ flexGrow: 1, padding: '10px 0', cursor: locked ? 'not-allowed' : undefined }}
                disabled={busy || off || locked}
                onClick={() => toggleDay(d)}
              >{label}</button>
            );
          })}
        </div>
        {/* **왜 안 눌리는지 그 자리에서 적는다.** 죽어 있는 단추만 보고
            까닭을 짐작하게 두지 않는다 — 이 화면이 지키는 것이 그것이다 */}
        {lastDayLocked && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 8 }}>
            마지막 요일은 끌 수 없어요 — 요일이 없으면 알림이 영영 안 옵니다.
            「오래 쉬면 한 번 알리기」를 켜면 요일 없이도 쓸 수 있습니다.
          </div>
        )}
        {/* 흔한 조합은 한 번에. 일곱 개를 하나씩 누르게 두지 않는다.
            **묶음은 마지막 요일 잠금에 안 걸린다** — 어느 묶음이든 요일이
            하나 이상이라 서버가 막는 조합이 안 된다 */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 18, flexWrap: 'wrap' }}>
          {DAY_PRESETS.map(p => {
            const on = sameDays(settings.days, p.days);
            return (
              <button
                key={p.label}
                className="btn-secondary"
                aria-pressed={on}
                disabled={busy || off}
                onClick={() => patch({ days: p.days })}
                style={{
                  width: 'auto', padding: '5px 12px', fontSize: 11,
                  ...(on ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : null),
                }}
              >{p.label}</button>
            );
          })}
        </div>

      {/* ── 시각 ──
          `<input type="time">` 를 걷었다. 브라우저마다 생김새가 다르고, 폰에서는
          굴림판이 뜨고, **비우면 빈 값이 서버로 간다**(그러면 저장이 실패한다).
          무엇보다 「저녁 7시」라고 생각하는 사람에게 19 를 찾게 하는 자리였다.

          **고르개 셋을 한 줄에 나란히 둔다.** 처음에는 오전/오후만 단추 두 개로
          만들었는데, 단추와 고르개가 한 줄에 섞이니 높이도 생김새도 제각각이라
          어수선했다. 셋 다 같은 것으로 만들면 줄이 한 덩어리로 읽힌다.

          아래에 「오후 7:00에 옵니다」를 한 줄 더 적었던 것은 **뺐다** —
          바로 위 미리보기 카드가 이미 그 시각을 보여준다. 같은 말을 두 번 하면
          어느 쪽이 진짜인지 보는 사람이 한 번 더 생각해야 한다.

          담기는 값(24시간)은 그대로다 */}
        <div className="label">시간</div>
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 18,
        }}>
        <select
          className="input"
          value={clock.ampm}
          disabled={busy || off}
          onChange={(e) => setTime(e.target.value, clock.hour12, clock.minute)}
          aria-label="오전 오후"
        >
          <option value={AM}>오전</option>
          <option value={PM}>오후</option>
        </select>
        <select
          className="input"
          value={clock.hour12}
          disabled={busy || off}
          onChange={(e) => setTime(clock.ampm, Number(e.target.value), clock.minute)}
          aria-label="시"
        >
          {HOURS12.map(h => <option key={h} value={h}>{h}시</option>)}
        </select>
        <select
          className="input"
          value={clock.minute}
          disabled={busy || off}
          onChange={(e) => setTime(clock.ampm, clock.hour12, Number(e.target.value))}
          aria-label="분"
        >
          {minuteOptions(clock.minute).map(m => (
            <option key={m} value={m}>{String(m).padStart(2, '0')}분</option>
          ))}
        </select>
      </div>

        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.8 }}>
          정한 시각에 서버가 보냅니다. 그 시각에 서버가 쉬고 있었다면 그날은 건너뜁니다 —
          밤늦게 「오늘 운동하는 날이에요」가 오는 것보다 안 오는 게 낫다고 봤습니다.
          <br />
          그날 이미 운동을 적으셨으면 보내지 않습니다.
          {/* 「오래 쉬면」은 요일을 안 보지만 **시각은 본다** — 같은 한 줄로
              1분마다 재는 자리를 지나기 때문이다(`reminderSchedule.js`).
              적어두지 않으면 「요일과 상관없이」를 「시각과도 상관없이」로 읽는다 */}
          <br />
          「오래 쉬면 한 번」도 <strong style={{ color: 'var(--text-secondary)' }}>같은 시각</strong>에 옵니다 —
          요일만 안 봅니다.
        </div>
      </div>
    </div>
  );
}
