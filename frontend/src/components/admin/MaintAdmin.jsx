import { useState, useEffect, useRef } from 'react';
import { MAINT_VERSION_KEY } from '../../data/localKeys';
import NavIcon from '../NavIcon';
import { getSchedules, fetchSchedules, pushSchedules, runningNow } from '../MaintenanceScreen';
import { toast } from '../Toast';
import { confirmDialog } from '../ConfirmModal';
import { saveLS } from '../../data/safeStorage';
import { dateKey, longDayOf } from '../../data/dateKey';
// 줄의 모양을 맞추는 일은 값만 다루는 자리에 있다 (`npm run maint` 로 돌려본다) —
// 서버는 날짜짜리에 `days` 칸을 안 만드는데 폼은 그 칸이 늘 있다고 보고 그렸다
import { NEW_FORM, formOf, entryOf, repeats } from '../../data/maintForm';
import { MAINT_MAX, REASON_MAX } from '../../data/limits';

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

// 점검 종류 셋.
//
// 예전에는 **같은 폼을 세 번 복붙**해뒀다 (날짜 · 시작 시간 · 소요 · 사유 · 요약 · 버튼).
// 다른 것은 색과 아이콘과 기본값뿐인데 450줄 중 200줄 가까이가 그 복사본이었다.
// 한 곳에 적어두고 세 번 그린다.
const KINDS = [
  {
    type: 'regular', icon: 'wrench', label: '정기 점검', color: 'var(--accent)', btnText: 'var(--on-accent)',
    desc: '2~3개월 주기. DB 최적화, 보안 업데이트, 시스템 개선',
    defaultMin: 60, defaultReason: '정기 시스템 점검 (DB 최적화, 보안 업데이트)',
  },
  {
    type: 'server', icon: 'server', label: '서버 점검', color: 'var(--info)', btnText: 'var(--on-accent)',
    desc: '서버 재시작, 배포, 패치 적용 등',
    defaultMin: 30, defaultReason: '서버 점검 (서버 재시작, 배포, 패치 적용)',
  },
  {
    type: 'emergency', icon: 'siren', label: '긴급 점검', color: 'var(--danger)', btnText: 'var(--on-accent)',
    desc: '서버 장애, 보안 이슈 등 즉각 대응이 필요한 경우',
    defaultMin: 90, defaultReason: '긴급 시스템 점검',
  },
];

const kindOf = (type) => KINDS.find(k => k.type === type) || KINDS[0];

const hhmm = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

function endTimeOf(time, min) {
  const [h, m] = String(time).split(':').map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return '--:--';
  const end = h * 60 + m + Number(min || 0);
  return hhmm(Math.floor(end / 60) % 24, end % 60);
}

// 「2026년 11월 11일 수요일」은 `data/dateKey` 의 손을 쓴다 (2026-11-11) —
// 여기와 홈 머리가 같은 글을 따로 들고 있었다
const dateLabel = (dateStr) => longDayOf(dateStr);

// 종류 하나를 잡는 폼. 셋이 이걸 같이 쓴다
function MaintForm({ kind, onSchedule }) {
  const now = new Date();
  const [date, setDate] = useState(dateKey(now));
  const [time, setTime] = useState(hhmm(now.getHours(), now.getMinutes()));
  const [min, setMin] = useState(kind.defaultMin);
  const [reason, setReason] = useState(kind.defaultReason);

  const startsNow = (() => {
    const t = new Date(`${date}T${time}:00`).getTime();
    return !Number.isNaN(t) && t <= Date.now();
  })();

  return (
    <div className="card" style={{ padding: 16, marginBottom: 12, borderColor: kind.color }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span style={{ color: kind.color, display: 'flex' }} aria-hidden="true"><NavIcon name={kind.icon} size={20} /></span>
        <div>
          <div style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 16, letterSpacing: 1.5, color: kind.color }}>{kind.label}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{kind.desc}</div>
        </div>
      </div>

      {/* ── **이름표를 칸과 묶는다** ── (2026-11-16 · 정석)
          여기 아홉 자리가 `<label className="label" htmlFor="maint-date">날짜</label>` 를 칸 **옆에만**
          적어뒀다. 눈에는 이름표인데 묶인 것이 아니라서, 낭독기는 이 칸들을
          「편집 칸」이라고만 읽고 **이름표를 눌러도 칸으로 안 들어간다.**
          `htmlFor` + `id` 로 묶는다 — 묶는 길은 이것과 「품는 것」 둘뿐이다 */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <div>
          <label className="label" htmlFor="maint-date">날짜</label>
          <input className="input" id="maint-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 150 }} />
        </div>
        <div>
          <label className="label" htmlFor="maint-time">시작 시간</label>
          <input className="input" id="maint-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ width: 110 }} />
        </div>
        <div>
          <label className="label" htmlFor="maint-min">소요 (분)</label>
          <input className="input" id="maint-min" type="number" inputMode="numeric" min="1" max="480" value={min} onChange={(e) => setMin(e.target.value)} style={{ width: 70 }} />
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <label className="label" htmlFor="maint-reason">사유</label>
        {/* **서버가 말없이 자르던 자리** (2026-10-28). 이 글은 점검 안내 화면에
            그대로 떠서 **쓰는 사람 모두가 읽는다** — 잘리면 잘린 문장이 그대로 간다.
            수는 `data/limits.js` 에서 온다 */}
        <input
          className="input"
          id="maint-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={REASON_MAX}
          placeholder={`${kind.label} 사유`}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        {/* 긴급 점검 요약에 「· 강제 로그아웃」이라고 적혀 있었다.
            점검은 화면을 막을 뿐 **로그아웃시키지 않는다** (토큰을 그대로 둔다).
            화면이 안 하는 일을 한다고 적고 있었다 */}
        <div style={{
          // 칩 바탕(#282219) 위에서 흐린 글자는 4.11 이다 — 기준선 밑이고, 이 줄은
          // 「있다는 것만 알리는」 글자가 아니라 **읽는 설명**이다 (2026-11-26 · 맵시 · 시안 ② B안)
          fontSize: 11, color: 'var(--text-secondary)', padding: '6px 10px',
          background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)',
        }}>
          {dateLabel(date)} {time} ~ {endTimeOf(time, min)} ({min}분간)
        </div>
        <button
          onClick={() => onSchedule(kind.type, date, time, min, reason)}
          style={{
            background: kind.color, border: 'none', color: kind.btnText,
            padding: '10px 20px', fontSize: 13, fontWeight: 700,
            borderRadius: 'var(--radius)', cursor: 'pointer', whiteSpace: 'nowrap',
          }}
        >{kind.label} {startsNow ? '시작' : '예약'}</button>
      </div>
    </div>
  );
}

export default function MaintAdmin() {
  const [schedules, setSchedules] = useState(() => getSchedules());
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(NEW_FORM);

  // 열 때 서버에서 최신 목록을 받아온다 — 다른 기기에서 잡아둔 것도 보여야 한다
  useEffect(() => { fetchSchedules().then(list => setSchedules(list)); }, []);

  // 서버에 올린다. 실패하면 화면을 되돌린다 —
  // 저장한 줄 알았는데 다른 사람에게 안 걸려 있는 것이 제일 나쁘다
  // 성공했는지 돌려준다.
  //
  // 부르는 쪽이 `save(...)` 를 **await 없이** 부르고 바로 「추가됐습니다」를 띄우고
  // 있었다. 서버가 거절해도 성공 문구가 먼저 번쩍이고 목록도 되돌아간다 —
  // 사람은 걸린 줄 알고 나간다. 점검은 **모든 사용자를 막는 것**이라 특히 나쁘다.
  // ── ★ **늦게 온 실패가 새 목록을 덮었다** ── (2026-11-20 · 정석 1차)
  //
  // 사진 바꾸기에서 고친 것과 **같은 류**다(`Layout` 의 `photoSeqRef`). 여기는 저장·
  // 삭제를 누르는 손을 **막는 것이 없다** — `disabled` 가 걸린 자리는 「개수 상한」
  // 하나뿐이다. 그래서 두 번 누르면 요청이 둘 뜨고, **첫 요청이 늦게 실패하면**
  // 그때 뜬 `prev`(두 번째 누르기 **전**의 목록)로 화면을 되돌린다 — **두 번째가
  // 성공해 있어도** 덮는다.
  //
  // 그러면 화면과 서버가 **조용히 갈린다.** 이 화면이 정하는 것은 **모든 사용자를
  // 막는 점검**이라, 머리글이 적어둔 「저장한 줄 알았는데 안 걸려 있는 것이 제일
  // 나쁘다」가 **거꾸로**도 성립한다 — 걸렸는데 안 걸린 줄 아는 것.
  //
  // 순번을 매겨 **마지막으로 누른 것만** 화면을 되돌리거나 고친다. 올라간 것은 서버가
  // 받은 차례대로이고, 되돌릴 자격은 **지금 보고 있는 그것**에만 있다
  const 저장순번 = useRef(0);
  const save = async (updated) => {
    const 내순번 = (저장순번.current += 1);
    const prev = schedules;
    setSchedules(updated);
    try {
      const saved = await pushSchedules(updated);
      // 뒤엣것이 주인이다 — 올라간 것은 올라갔으니 **참**을 돌려주고 화면만 안 건드린다
      if (내순번 !== 저장순번.current) return true;
      setSchedules(saved);
      return true;
    } catch (e) {
      if (내순번 !== 저장순번.current) return false;
      setSchedules(prev);
      toast(e?.response?.data?.error || '점검 설정을 저장하지 못했어요', 'error');
      return false;
    }
  };

  const startNew = () => {
    setForm(NEW_FORM);
    setEditing('new');
  };

  // **서버가 돌려준 줄을 그대로 폼에 올리면 터졌다** — 날짜짜리에는 `days` 칸이
  // 없는데 요일 단추가 `form.days.includes(i)` 를 읽었다. 모양은 `formOf` 가 맞춘다
  const startEdit = (idx) => {
    setForm(formOf(schedules[idx]));
    setEditing(idx);
  };

  const handleSave = async () => {
    if (!form.reason.trim()) {
      toast('점검 사유를 입력하세요');
      return;
    }
    // 수정 폼은 시각·요일·사유만 다룬다. 원래 항목의 date·type 은 그대로 들고 간다 —
    // 안 그러면 '8월 25일 하루' 짜리가 수정 한 번에 '매일' 로 바뀐다.
    // 날짜짜리에는 요일을 안 적는다(`entryOf`) — 서버가 만드는 모양과 같아야 한다
    const base = editing === 'new' ? {} : (schedules[editing] || {});
    const entry = entryOf(base, form);
    // 서버가 받아준 뒤에 알린다. 실패하면 save 가 알리고 폼도 안 닫는다
    const isNew = editing === 'new';
    const updated = isNew ? [...schedules, entry] : schedules.map((x, i) => (i === editing ? entry : x));
    const ok = await save(updated);
    if (!ok) return;
    toast(isNew ? '점검 스케줄이 추가됐습니다' : '점검 스케줄이 수정됐습니다');
    setEditing(null);
  };

  // 지우기도 한 번 묻는다. 돌고 있는 점검을 지우면 그 자리에서 앱이 열리고,
  // 예약된 것을 잘못 지우면 아무 일도 안 일어난다 — 둘 다 조용히 벌어진다
  const handleDelete = async (idx) => {
    const s = schedules[idx];
    const when = s?.date ? `${s.date} ` : (s?.days?.length ? `매주 ${s.days.map(d => DAY_LABELS[d]).join('·')} ` : '매일 ');
    const ok = await confirmDialog(
      `${when}${hhmm(s?.startHour ?? 0, s?.startMin ?? 0)} 점검을 지웁니다.\n\n${s?.reason || ''}`,
      { title: '점검 스케줄을 지울까요', confirmText: '지우기' },
    );
    if (!ok) return;
    if (await save(schedules.filter((_, i) => i !== idx))) toast('점검 스케줄이 삭제됐습니다');
  };

  const TYPE_LABEL = { regular: '정기', server: '서버', emergency: '긴급' };

  // 관리자가 고른 날짜와 시작 시간에 점검을 잡는다.
  //
  // 전에는 이 함수가 입력을 통째로 무시하고 now 로 시작했다. 화면에는
  // '8월 25일 03:00 ~ 04:00' 이라고 적혀 있는데 버튼을 누르는 순간 사이트가 닫혔다.
  // 날짜·시간 칸과 요약 줄이 전부 거짓말을 하고 있었다.
  //
  // 날짜를 함께 저장하는 것도 중요하다 — 예전 항목은 date 없이 days: [] 라
  // '매일' 로 읽혀서, 5분짜리 긴급 점검이 다음 날 같은 시각에 또 걸렸다.
  const scheduleMaint = async (type, dateStr, timeStr, durationMin, reason) => {
    const dur = Number(durationMin) || 5;
    const [h, m] = String(timeStr).split(':').map(Number);
    // 이 식에서 역슬래시가 빠져 있었다 — `/^d{4}-d{2}-d{2}$/` 는 숫자가 아니라
    // **글자 d 를 네 개** 찾는다. 그래서 `2026-08-27` 같은 진짜 날짜는 전부 걸러지고,
    // 통과하는 문자열은 `dddd-dd-dd` 뿐이었다.
    //
    // 결과: **서버 점검과 긴급 점검을 날짜로 잡는 것이 아예 안 됐다.** 무엇을 넣어도
    // 「날짜와 시작 시간을 확인해 주세요」만 떴다. 에러도 안 나고 빌드도 통과한다
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !Number.isInteger(h) || !Number.isInteger(m)) {
      toast('날짜와 시작 시간을 확인해 주세요');
      return;
    }
    const start = new Date(`${dateStr}T${timeStr}:00`);
    if (isNaN(start.getTime())) {
      toast('날짜와 시작 시간을 확인해 주세요');
      return;
    }
    // 이미 끝난 시각으로 잡으면 아무 일도 안 일어난다. 걸린 줄 알고 기다리게 두지 않는다
    if (start.getTime() + dur * 60000 <= Date.now()) {
      toast('이미 지난 시각이에요');
      return;
    }
    // **사용자 전부를 막는 동작인데 확인이 없었다.** 게다가 세 폼의 기본 시각이
    // 「지금」이라 화면을 열자마자 누르면 그 자리에서 앱이 닫힌다
    const soon = start.getTime() <= Date.now();
    const ok = await confirmDialog(
      `${dateLabel(dateStr)} ${timeStr} 부터 ${dur}분간\n\n` +
      `이 시간 동안 **관리자를 뺀 모든 사람**이 앱을 못 씁니다.\n` +
      `적어둔 기록은 그대로 있고, 끝나면 저절로 열립니다.`,
      {
        title: soon ? `${TYPE_LABEL[type]} 점검을 지금 시작할까요` : `${TYPE_LABEL[type]} 점검을 예약할까요`,
        confirmText: soon ? '지금 시작' : '예약',
      },
    );
    if (!ok) return;

    const entry = {
      date: dateStr,
      startHour: h, startMin: m,
      durationMin: dur,
      days: [],
      reason: reason || `${TYPE_LABEL[type] || '정기'} 시스템 점검`,
      type,
    };
    const updated = [...schedules, entry];
    // 서버가 받아준 뒤에 알린다. 여기가 특히 중요하다 —
    // 「점검 시작!」을 보고 나갔는데 실제로는 안 걸려 있으면 아무도 모른다
    if (!(await save(updated))) return;
    saveLS(MAINT_VERSION_KEY, JSON.stringify(updated));
    toast(soon
      ? `${TYPE_LABEL[type]} 점검 시작! (${dur}분간)`
      : `${TYPE_LABEL[type]} 점검 예약됨 — ${dateStr} ${timeStr} 부터 ${dur}분간`);
  };

  const toggleDay = (d) => {
    setForm(f => ({
      ...f,
      days: (f.days || []).includes(d) ? f.days.filter(x => x !== d) : [...(f.days || []), d].sort(),
    }));
  };

  // 자정을 넘기면 시가 24 를 넘는다. 그대로 찍으면 '24:50' 이 뜬다
  const endHour = (s) => {
    const end = s.startHour * 60 + s.startMin + s.durationMin;
    return `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  };

  return (
    <div>
      {KINDS.map(k => <MaintForm key={k.type} kind={k} onSchedule={scheduleMaint} />)}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div className="section-title" style={{ margin: 0 }}>
          <div className="accent-bar" />
          {/* **차면 미리 말한다** (2026-10-28) — 사이트 사진 화면이 쓰는 그 꼴 그대로.
              수는 `data/limits.js` 에서 온다 */}
          점검 스케줄 ({schedules.length} / {MAINT_MAX}개){schedules.length >= MAINT_MAX ? ' · 지워야 더 걸 수 있어요' : ''}
        </div>
        <button
          onClick={startNew}
          disabled={schedules.length >= MAINT_MAX}
          style={{
            background: 'var(--accent)', border: 'none', color: 'var(--on-accent)',
            padding: '6px 14px', fontSize: 12, fontWeight: 700,
            borderRadius: 'var(--radius)', cursor: 'pointer',
          }}
        >+ 새 스케줄</button>
      </div>

      {/* 작성/수정 폼 */}
      {editing !== null && (
        <div className="card" style={{ marginBottom: 16, padding: 16 }}>
          <div style={{
            fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 14, letterSpacing: 1.5,
            color: 'var(--accent)', marginBottom: 12,
          }}>
            {editing === 'new' ? '새 점검 스케줄' : '스케줄 수정'}
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <div style={{ flex: 1 }}>
              <label className="label" htmlFor="maint-sched-hour">시작 시간 (시)</label>
              <input
                className="input" id="maint-sched-hour" type="number" inputMode="numeric" min="0" max="23"
                value={form.startHour}
                onChange={(e) => setForm({ ...form, startHour: e.target.value })}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="label" htmlFor="maint-sched-min">시작 분</label>
              <input
                className="input" id="maint-sched-min" type="number" inputMode="numeric" min="0" max="59"
                value={form.startMin}
                onChange={(e) => setForm({ ...form, startMin: e.target.value })}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="label" htmlFor="maint-sched-dur">소요 시간 (분)</label>
              <input
                className="input" id="maint-sched-dur" type="number" inputMode="numeric" min="1" max="480"
                value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
              />
            </div>
          </div>

          {/* **날짜로 잡은 점검에는 요일을 안 보여준다** (2026-10-24).
              `runsOn`(MaintenanceScreen)은 날짜가 있으면 요일을 아예 안 읽는다 —
              그런데 여기 요일 일곱 개가 떠 있어서, 「월·수·금」으로 고쳐놓고 나가도
              그 점검은 여전히 그 하루만 돌았다. 화면이 안 하는 일을 말하고 있었다 */}
          {!repeats(form) ? (
            <div style={{
              fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12,
              background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)', padding: '8px 12px',
            }}>
              {form.date} 하루짜리 점검입니다 — 요일 반복이 아니에요.
              <br />다른 날로 옮기려면 지우고 위에서 다시 잡아주세요.
            </div>
          ) : (<>
          {/* **단추 묶음 제목이다** — 가리킬 칸이 없으니 `<label>` 이 아니다 */}
          <div className="label">요일 선택</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {DAY_LABELS.map((label, i) => (
              <button
                key={i}
                type="button"
                className="tap-round"
                aria-pressed={form.days.includes(i)}
                onClick={() => toggleDay(i)}
                style={{
                  flexShrink: 0, width: 36, height: 36, borderRadius: '50%',
                  border: '1px solid',
                  borderColor: form.days.includes(i) ? 'var(--accent)' : 'var(--border)',
                  background: form.days.includes(i) ? 'var(--accent)' : 'transparent',
                  color: form.days.includes(i) ? 'var(--on-accent)' : 'var(--text-muted)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >{label}</button>
            ))}
          </div>
          </>)}

          <label className="label" htmlFor="maint-sched-reason">점검 사유</label>
          <input
            className="input"
            id="maint-sched-reason"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="예: 정기 시스템 점검, DB 마이그레이션 등"
            style={{ marginBottom: 12 }}
          />

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleSave}
              style={{
                background: 'var(--accent)', border: 'none', color: 'var(--on-accent)',
                padding: '8px 20px', fontSize: 13, fontWeight: 700,
                borderRadius: 'var(--radius)', cursor: 'pointer',
              }}
            >저장</button>
            <button
              onClick={() => setEditing(null)}
              style={{
                background: 'none', border: '1px solid var(--border)',
                color: 'var(--text-muted)', padding: '8px 16px', fontSize: 13,
                borderRadius: 'var(--radius)', cursor: 'pointer',
              }}
            >취소</button>
          </div>
        </div>
      )}

      {/* 스케줄 목록 */}
      {schedules.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
          등록된 점검 스케줄이 없습니다
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {schedules.map((s, i) => {
            // 목록의 아이콘이 **언제나 렌치** 였다. 긴급(사이렌)으로 잡은 것도 목록에서는
            // 정기와 똑같이 보여서, 무엇을 걸어뒀는지 알 수 없었다
            const kind = kindOf(s.type);
            const live = runningNow(s);
            return (
            <div key={i} className="card" style={{ padding: '14px 16px', borderColor: live ? kind.color : 'var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span style={{ color: kind.color, display: 'flex' }} aria-hidden="true"><NavIcon name={kind.icon} size={20} /></span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 18, letterSpacing: 1.5,
                      color: 'var(--text-primary)',
                      display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                    }}>
                      {String(s.startHour).padStart(2, '0')}:{String(s.startMin).padStart(2, '0')} ~ {endHour(s)}
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>({s.durationMin}분)</span>
                      {/* 지금 걸려 있는 것을 표시한다 — 어느 것 때문에 앱이 막혔는지
                          목록만 보고는 알 수 없었다 */}
                      {live && (
                        <span style={{
                          fontFamily: "'Barlow', 'BI Sans KR', sans-serif", fontSize: 11, fontWeight: 700,
                          letterSpacing: 0, padding: '2px 8px', borderRadius: 'var(--radius)',
                          background: kind.color, color: kind.btnText,
                        }}>지금 도는 중</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {s.date
                        ? `${s.date} 하루`
                        : s.days && s.days.length > 0 && s.days.length < 7
                          ? `매주 ${s.days.map(d => DAY_LABELS[d]).join(', ')}`
                          : '매일'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={() => startEdit(i)}
                    style={{
                      background: 'none', border: '1px solid var(--border)',
                      color: 'var(--text-muted)', padding: '4px 10px', fontSize: 11,
                      borderRadius: 'var(--radius)', cursor: 'pointer',
                    }}
                  >수정</button>
                  <button
                    onClick={() => handleDelete(i)}
                    style={{
                      background: 'none', border: '1px solid var(--border)',
                      color: 'var(--danger)', padding: '4px 10px', fontSize: 11,
                      borderRadius: 'var(--radius)', cursor: 'pointer',
                    }}
                  >삭제</button>
                </div>
              </div>
              <div style={{
                fontSize: 13, color: 'var(--accent)',
                background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)',
                padding: '6px 12px',
              }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 6 }}>사유:</span>
                {s.reason || '-'}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
