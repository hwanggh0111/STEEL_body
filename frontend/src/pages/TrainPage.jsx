import { warmupSets, percentOf1RM, zoneOf, dropSets } from '../data/setPlan';
import { BAR_KEY } from '../data/localKeys';
import { REPS_MAX, SETS_MAX, WEIGHT_KG_MAX, WORKOUT_NOTE_MAX, RIR_VALUES } from '../data/limits';
// 지난 판을 읽는 셈 — 「다음 한 걸음」과 「지난 판」 (2026-11-05, `npm run nextstep`)
import {
  nextStep, lastSession, stepReason, stepExcluded, shortDate, lastRecordOf, plannedSetsOf, lastNoteOf,
} from '../data/lastSets';
// 적어둔 여유를 세어 사실로 한 줄 (2026-11-25, `npm run rirroom`) — 권하지 않는다
import { rirRoom, rirRoomText } from '../data/rirRoom';
// 유산소는 **시간 · 거리로** 적는다 (2026-11-05, `npm run cardio`)
import {
  isCardioName, isCardioRow, cardioText, cardioOf, paceLabel,
  MINUTES_MAX, DISTANCE_KM_MAX,
} from '../data/cardio';
import { readLS, saveLS } from '../data/safeStorage';
import { plateText, BARS, barFor, equipOf } from '../data/plateMath';
import { useRefreshTick } from '../store/refreshStore';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import client from '../api/client';
import { useWorkoutStore } from '../store/workoutStore';
import { useRoutineSessionStore } from '../store/routineSessionStore';
import { useRestTimerStore, formatLeft } from '../store/restTimerStore';
import RestTimer from '../components/RestTimer';
import ExerciseFinder from '../components/ExerciseFinder';
import VoiceSet from '../components/VoiceSet';
import NumberStep, { stepFloor, plainFloor, 담을자릿수 } from '../components/NumberStep';
// 없다고 적어둔 기구 · 같은 부위의 다른 운동 (2026-11-19 · 시안 ③)
import { 없다고적혔나, 대체후보 } from '../data/altExercise';
// 조사는 한 자리에서 붙인다 (「런닝머신은」 · 「사이클은」)
import { eun, particle, euroJosa } from '../data/particle';
import RepCounter from '../components/RepCounter';
import PersonalRecordBanner from '../components/PersonalRecordBanner';
import SameWeightBanner from '../components/SameWeightBanner';
import { toast } from '../components/Toast';
import { showFinish } from '../components/SessionFinish';
import { buildSummary } from '../data/sessionSummary';
import { confirmDialog } from '../components/ConfirmModal';
import { primeAudio } from '../data/alertSound';
import { useToday } from '../data/useToday';
import { MIN_RECORD_DAY } from '../data/useRecordDate';
import { dateKey, atDay } from '../data/dateKey';
import { bestRecords, bestKey, checkRecord, parseWeight } from '../data/personalRecord';
import { sameWeightBest } from '../data/sameWeight';
import { cannotCount } from '../data/repCount';
import { liftNames } from '../data/liftTrend';
import { rowPayload, rowById, changed, UNDO_MS } from '../data/undoRow';
import { useWakeLock } from '../data/useWakeLock';
// ── 적는 자리가 **아픈 곳과 식은 날**을 몰랐다 ── (2026-11-16)
// 셈은 하나도 새로 만들지 않는다 — 부위 화면이 쓰는 그 손을 그대로 쓴다
import { buildHeat } from '../data/bodyHeat';
import { previewPart, previewLine, soreWarn, elsewhereLine } from '../data/partPreview';
import { readSore } from '../data/soreLocal';
import GymSetting from '../components/GymSetting';
import { useGymStore } from '../store/gymStore';
import { useSettingsStore } from '../store/settingsStore';
import { sameName } from '../data/flatName';

// 운동 — 5차 리모델링(2026-09-04).
//
// **한 번 운동하는 데 화면 넷을 오갔다.** 루틴에서 고르고, 기록에서 적고, 이름이
// 생각 안 나면 운동 검색으로 나갔다 오고, 장비 없이 할 때는 기능성운동으로 갔다.
// 그래서 화면들이 서로를 흉내내며 메우고 있었다 — 기록 화면에 운동 사전을 한 벌 더
// 들이고(「적으려던 것을 도중에 끊는 셈이다」), 기능성운동은 결과를 기록 화면의
// 필수 칸에 맞춰 넘기고(「세트와 횟수를 지어내야 했다」), 히스토리는 날짜를 넘겼다.
//
// 1~4차는 그때마다 옳게 고쳤다. 그런데 **네 번 모두 경계는 그대로 두고 안쪽을
// 늘렸다.** 그래서 기록 화면이 823줄이 됐다. 5차는 경계를 다시 긋는다 —
// 「고르고 · 찾고 · 적는다」를 한 화면에 둔다.
//
// **적는 단위는 앱의 것을 그대로 쓴다.** 시안에는 세트를 하나씩 적는 것으로 그렸는데,
// 이 앱은 한 줄이 「운동 + 무게 + 세트수 + 횟수」다. 적는 단위를 바꾸면 지난 기록 ·
// 최고 기록 · 볼륨 · 그래프가 전부 딸려 온다. **화면을 다시 짜는 일과 데이터를 다시
// 짜는 일은 다른 일이다.** 오늘은 화면만 한다.

const isBodyweight = (v) => v === '맨몸' || v === 'Bodyweight';

/**
 * **한쪽씩 적은 줄의 오른쪽 값을 글로.** 없으면 `''`.
 *
 * 오른쪽 칸은 **왼쪽과 다를 때만** 담기므로(서버가 같으면 안 만든다) 이 글이 뜨는
 * 것 자체가 「좌우가 달랐다」는 뜻이다. 그런데 그것을 **값 칸에 같이 넣으면 안 된다** —
 * 320px 폰에서 `22.5/20 × 3×10/8 왼/우` 가 그 칸에서 124px 을 가져가고, 고치기·지우기
 * 단추 둘(60)과 틈(24)을 빼면 **이름에 46px** 만 남아 「벤치프레스」(65px)가 두 줄로
 * 접힌다(2026-11-19 · 맵시가 폭을 재고 옮겼다). 그래서 **이름 아래 줄**에 적고,
 * 자리가 넉넉하니 `왼/우` 같은 축약 없이 **사람 말로** 적는다.
 *
 * 한쪽만 다른 경우를 가른다 — 무게만 다르면 횟수를 또 적지 않는다(같은 수를 두 번
 * 보면 다른 뜻인 줄 읽는다).
 */
function 오른쪽글(w) {
  const 무게 = w.weight_r != null && String(w.weight_r) !== '';
  const 횟수 = w.reps_r != null && String(w.reps_r) !== '';
  if (!무게 && !횟수) return '';
  const 쪽 = [];
  if (무게) 쪽.push(isBodyweight(w.weight_r) ? '맨몸' : `${w.weight_r}kg`);
  if (횟수) 쪽.push(`${w.reps_r}회`);
  return '오른쪽 ' + 쪽.join(' × ');
}

// 머리 휴식 단추의 남은 시간. **이 숫자만 따로 구독한다** (2026-11-12).
// 여태 화면 맨 위에서 `leftMs` 를 구독해 쉬는 동안 **운동 화면 전체가 1초마다
// 다시 그려졌다** — 바뀌는 것은 이 글자 넉 자뿐이다. 운동하는 시간의 대부분이
// 쉬는 시간이라, 그 동안 목록을 내리거나 칸에 적으면 매초 한 번씩 걸렸다
function RestLeft() {
  const left = useRestTimerStore((s) => s.leftMs);
  return formatLeft(left);
}

// ── 세트 칸 ── (2026-09-14 에 만들었고 9/19 에 화면과 함께 묻혔다. 10/21 에 되살렸다)
//
// 몇 세트인지 알면(루틴에 적혀 있거나 지난 기록이 있으면) 그만큼 그린다. 모르면 한
// 세트를 할 때마다 칸이 하나씩 늘어난다 — 그때는 「여기까지 기록」으로 끝낸다.
//
// **누르는 규칙은 하나다** — 빈 칸을 누르면 거기까지 체크, 체크된 칸을 누르면
// 거기부터 푼다. 세트 사이에는 폰을 대충 누른다. 한 칸 건너 누르거나 잘못 누른 것을
// 바로 되돌릴 수 있어야 한다. 손가락 자리는 42px 를 지킨다
// 세트 단추. **그릴 수를 여기서 한 번 더 막는다** (2026-10-31)
//
// `planned` 는 지난 기록이나 루틴에 적힌 세트 수다. 둘 다 이제 서버가 100 까지로
// 막지만(`utils/setRange.js`), **그 전에 담긴 루틴에는 「999999세트」가 있을 수 있다.**
// `Array.from({ length: 999999 })` 는 단추를 구십구만 개 그린다 — 폰이 멈춘다.
// 막는 자리가 셋이라 번거롭지만, **멈추는 것은 되돌릴 수가 없다**
function SetChecks({ done, planned, onTap, disabled }) {
  const count = Math.min(planned ? Math.max(planned, done) : done + 1, SETS_MAX);
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {Array.from({ length: count }, (_, i) => {
        const n = i + 1;
        const on = n <= done;
        return (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onTap(on ? n - 1 : n)}
            aria-pressed={on}
            aria-label={on ? `${n}세트 체크 풀기` : `${n}세트 했음`}
            // `tap-box` — 폰에서 높이만 44 로 자라 42×44 가 되던 것을 42×42 로 두고
            // 닿는 자리만 넓힌다 (globals.css · 2026-11-19 · 맵시)
            className="tap-box"
            style={{
              width: 42, height: 42, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              borderRadius: 'var(--radius)', cursor: disabled ? 'default' : 'pointer',
              border: `1px solid ${on ? 'var(--accent)' : 'var(--border-hover)'}`,
              background: on ? 'var(--accent)' : 'transparent',
              color: on ? 'var(--on-accent)' : 'var(--text-secondary)',
              fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 18, letterSpacing: 1,
            }}
          >
            {on ? (
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 8.5l3.5 3.5L13 4.5" />
              </svg>
            ) : n}
          </button>
        );
      })}
    </div>
  );
}

// 시작하는 자리에 그리는 루틴 수. **다 그리면 적는 폼이 화면 밖으로 밀린다** —
// 이 화면의 일은 「적는 것」이고 루틴 고르기는 그 앞의 한 걸음이다.
// 더 있으면 **그렇다고 적는다**(아래) — 말없이 자르지 않는다
const SHOWN_ROUTINES = 4;

// 무게 칸은 비워도 된다 — 맨몸 운동이다
const asWeight = (v) => (String(v).trim() ? String(v).trim() : '맨몸');

/**
 * 세트 칸으로 적을 때 **무게를 어디서 가져오나** (2026-10-27).
 *
 * ── 왜 이 자가 따로 있나 ──
 *
 * 세트 칸은 **폼을 안 보고 누르는 자리**다(그게 이 기능의 뜻이다). 그래서 적을 때
 * 무게가 어디서 오는지가 흐릿했고, **모르면 「맨몸」으로 지어내고 있었다** —
 * 빈 값은 `asWeight` 가 「맨몸」으로 바꾼다.
 *
 * 바로 옆의 횟수는 **지어내지 않는다**(「몇 회 했는지는 지어낼 수 없어요」).
 * 무게만 그 자를 안 쓰고 있었다.
 *
 * 가져올 자리는 둘이다 —
 *   · **폼이 그 운동을 적고 있으면** 폼의 값. 비어 있으면 그것이 **사람의 답**이다
 *     (이 앱에서 빈 무게 칸은 맨몸이라고 화면에 적어둔다)
 *   · 아니면 **지난 기록**. 맨몸으로 적힌 지난 기록은 무게가 아니라 안 쓴다
 *
 * 둘 다 없으면 **모르는 것**이다. 루틴 칸에는 무게가 안 적히므로(세트·횟수뿐)
 * 지어낼 재료가 아예 없다 — 그때는 멈추고 묻는다.
 */
export function setsWeight({ sameForm, formWeight, lastWeight }) {
  if (sameForm) return { ok: true, weight: String(formWeight ?? '').trim() };
  const last = String(lastWeight ?? '').trim();
  if (last && !isBodyweight(last)) return { ok: true, weight: last };
  return { ok: false, weight: '' };
}

// ± 가 붙는 숫자 칸(무게 · 횟수)이 **같이 쓰는 바닥의 자릿수.**
//
// 무게는 「999.5」 다섯 자(2.5 단위라 소수점이 붙는다) · 횟수는 「1000」 네 자다.
// 둘을 따로 재면 **같은 종류 칸이 다른 폭**이 되고, 좁은 폰에서 횟수만 조금 더
// 버텨 **한 줄에 어정쩡하게 남는 폭 구간**이 생긴다. 그래서 넓은 쪽으로 맞춘다
// (2026-11-19 · 정석 제안). 상한을 올리는 날 이 수도 따라 움직인다.
const 숫자칸자릿수 = Math.max(담을자릿수(WEIGHT_KG_MAX, 1), 담을자릿수(REPS_MAX));

export default function TrainPage() {
  const navigate = useNavigate();
  const today = useToday();

  const workouts = useWorkoutStore((s) => s.workouts);
  const fetchAll = useWorkoutStore((s) => s.fetchAll);
  const addWorkout = useWorkoutStore((s) => s.addWorkout);
  const updateWorkout = useWorkoutStore((s) => s.updateWorkout);
  const deleteWorkout = useWorkoutStore((s) => s.deleteWorkout);

  const session = useRoutineSessionStore((s) => s.session);
  const sessionLoaded = useRoutineSessionStore((s) => s.loaded);
  const fetchSession = useRoutineSessionStore((s) => s.fetch);
  const startSession = useRoutineSessionStore((s) => s.start);
  const markItem = useRoutineSessionStore((s) => s.mark);
  const stopSession = useRoutineSessionStore((s) => s.stop);
  // 세트마다 체크 (2026-09-14 에 만들고 9/19 에 묻혔다 — 아래 `tapSet` 머리글)
  const checkSet = useRoutineSessionStore((s) => s.checkSet);

  // 남은 시간(`leftMs`)은 여기서 구독하지 않는다 — 아래 `RestLeft` 머리글
  const restDeadline = useRestTimerStore((s) => s.deadline);
  const restPaused = useRestTimerStore((s) => s.pausedLeft);

  const [routines, setRoutines] = useState([]);
  const [routinesFailed, setRoutinesFailed] = useState(false);
  // 몸 지도에서 「등 운동 찾기」로 들어오면 그 부위를 찾아둔 채로 연다.
  // **한 번만 연다** — 뒤로 갔다 오면 state 가 남아 있어, 매번 열면 사람이 닫아도 다시 열린다
  const navState = useLocation().state;
  const enteredState = navState?.part || '';
  // 진행표를 벗어나 직접 고른 운동. 루틴을 하다가 하나 끼워 넣을 때도 이 자리다.
  //
  // **이름을 들고 오는 길도 있다** (`state.exercise`) — 홈의 「이 운동 적기」 ·
  // 운동 검색 · 기능성운동이 그렇게 보낸다. 여태 그 길들은 옛 기록 화면으로 갔는데,
  // 거기가 걷히므로 여기가 받는다. 부위(`part`)는 찾는 자리를 펴는 것이고
  // 이름은 **이미 고른 것**이다 — 한 번 더 고르게 하면 안 된다
  const [picked, setPicked] = useState(
    navState?.exercise ? String(navState.exercise).trim() : null,
  );
  const [searchParams] = useSearchParams();

  // ── 주소로도 들고 올 수 있다 (`/train?q=벤치프레스`) ── (2026-09-17)
  //
  // 홈페이지(`/site`)에서 운동을 찾아 「기록 ›」을 누르면 여기로 온다. 그런데
  // **그 사람은 대개 아직 로그인 전**이다 — 로그인 화면을 거쳐 돌아오는데,
  // `state` 로 실어 보내면 그 사이에 **사라진다**(`PrivateRoute` 가 들려 보내는 것은
  // 주소뿐이다). 주소에 실으면 로그인을 거쳐도 그대로 온다.
  //
  // 길이를 자른다 — 주소창은 아무나 무엇이든 적는 자리다.
  const qParam = (searchParams.get('q') || '').slice(0, 40).trim();
  const enteredPart = enteredState || qParam;
  const [finding, setFinding] = useState(Boolean(enteredPart));
  // **세트·횟수까지 들고 오는 길도 있다** — 기능성운동이 「이 판을 기록하기」로
  // 보낼 때 그렇다(한 운동 = 한 세트, 횟수 1). 이름만 받으면 사람이 세트와 횟수를
  // 지어내야 했다. 들고 온 값은 아래 미리 채우기가 **덮지 않는다**
  const brought = navState?.exercise ? navState : null;
  const [weight, setWeight] = useState(brought?.weight != null ? String(brought.weight) : '');
  const [sets, setSets] = useState(brought?.sets != null ? String(brought.sets) : '');
  const [reps, setReps] = useState(brought?.reps != null ? String(brought.reps) : '');
  // ── 유산소 칸 ── (2026-11-05)
  //
  // 런닝머신 30분을 적을 칸이 없어서 **「1세트 1회」를 지어내야** 했다 — 이 파일
  // 머리글에 그렇게 적혀 있고(「세트와 횟수를 지어내야 했다」), 지어낸 줄은
  // 볼륨 · 몸 지도 · 결산 어느 셈에도 안 든다. 어느 운동이 시간·거리로 적는
  // 것인지는 **사전이 든다**(`cardio: true`)
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  // ── 한 줄 메모 · 여유 횟수 ── (2026-11-18 · 시안 1118b ⑧ ①)
  // **고르지 않아도 된다** — 비우면 서버가 칸을 안 만든다. 한 줄을 적으면 비운다(세트마다 다른 말이다).
  // 칸은 접어 둔다: 매 세트 묻는 칸이 늘면 적는 손이 느려진다 — 쓰는 사람만 연다
  const [rowNote, setRowNote] = useState('');
  const [rir, setRir] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  // ── 한쪽씩 하는 운동 ── (2026-11-19 · 시안 1119 ① · 서버 칸은 `weight_r`·`reps_r`)
  //
  // 11/17 에 「원팔 덤벨로우 L<R」 같은 이름을 **거절**하게 만들었는데 **받을 칸을 안 줬다.**
  // 몸 치수는 이미 왼팔·오른팔을 따로 받는다(`measure/BodySizeSection.jsx`) — 적는 자리만
  // 한 칸이었다.
  //
  // **없는 것이 기본이다.** 접어두는 것이 아니라 **안 적으면 없는 것**이다 — 비우면 담기는
  // 줄이 지금과 한 글자도 다르지 않다(서버가 좌우가 같으면 칸을 안 만든다). 화면과 서버가
  // 같은 말을 해야 한다.
  const [sideOpen, setSideOpen] = useState(false);
  const [weightR, setWeightR] = useState('');
  const [repsR, setRepsR] = useState('');
  // 횟수를 세어주는 카메라 (2026-09-30). **고른 운동이 있을 때만 열린다** —
  // 어느 관절을 볼지는 이름으로 정한다(`data/repCount.js`)
  const [countOpen, setCountOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState(null);
  // 같은 무게 최다 횟수 (2026-11-12, `data/sameWeight.js`) — 최고 기록 띠가 안 뜰 때만
  const [sameBest, setSameBest] = useState(null);
  // ── 슈퍼세트 · 드롭세트 ── (2026-10-05)
  //
  // 둘 다 **쉬지 않고 이어서** 하는 것이다 — 슈퍼세트는 다른 운동으로, 드롭세트는
  // 무게만 내려서. 줄은 따로 적되 「앞 줄과 이어진 것」이라는 표시(`link`)를 단다.
  // 한 줄 안에 세트별 무게를 담는 모양으로 바꾸면 5년치 기록을 전부 옮겨야 한다.
  //
  // 다음에 적을 줄에 달 표시. 저장하면 비운다 — 한 번만 붙는다
  const [nextLink, setNextLink] = useState(null);
  // 방금 적은 것 (이어가기 단추를 그릴지, 드롭 무게를 얼마로 할지)
  const [justSaved, setJustSaved] = useState(null);

  // ── 바 무게 ── (2026-10-05)
  //
  // 원판 계산에 쓴다. **기기에 남긴다** — 그 사람이 누구냐가 아니라 그 헬스장에
  // 어떤 바가 있느냐이기 때문이다. 20(올림픽) · 15(짧은 바) · 0(덤벨 · 머신)
  const [barKg, setBarKg] = useState(() => {
    const v = Number(readLS(BAR_KEY));
    return BARS.some((b) => b.kg === v) ? v : 20;
  });
  const changeBar = (kg) => { setBarKg(kg); saveLS(BAR_KEY, String(kg)); };
  const [showTimer, setShowTimer] = useState(false);

  // ── 어느 날에 적는가 ── (2026-09-18)
  //
  // **어제 것을 오늘 적는 일이 실제로 잦다.** 여태 이 화면은 `today` 를 박아 넣고
  // 「고치고 지우고 지난 날짜에 적는 것은 옛 기록 화면에서」라고 적어 뒀다 —
  // 그래서 같은 일을 하는 길이 두 벌이었다. 오늘 그 둘을 하나로 만든다.
  //
  // 대부분은 오늘을 적으므로 **접어 둔다** — 오늘이 아닐 때만 펴진다.
  const [date, setDate] = useState(today);
  const [pickDay, setPickDay] = useState(false);

  // ── 고치는 중인 기록 ── (2026-09-18)
  //
  // 고치기는 **적는 폼을 그대로 쓴다.** 고치는 폼을 따로 그리면 칸 여섯이 두 벌이
  // 되고, 두 벌이 되면 한쪽만 고쳐지는 날이 온다 (기구 세팅에서 같은 이유로
  // 「여기서는 안 고친다」를 골랐다). 대신 **고치는 중임을 화면에 크게 적는다** —
  // 폼이 같으니 그 말이 없으면 새로 적는 것과 구분이 안 된다
  const [editingId, setEditingId] = useState(null);
  const [editingWas, setEditingWas] = useState(null);   // 원래 날짜 (옮겼는지 보려고)

  // 사람이 날짜를 골랐으면 자정을 넘겨도 건드리지 않는다. 안 그러면 어제 것을
  // 적는 중에 날짜가 오늘로 튄다 (`useToday` 는 1분마다 날짜를 다시 본다).
  // 고치는 중일 때도 마찬가지다 — 그 기록의 날짜를 들고 있는 칸이다
  const datePicked = useRef(false);
  useEffect(() => {
    if (datePicked.current || editingId) return;
    setDate((prev) => (prev === today ? prev : today));
  }, [today, editingId]);

  // **「어제」도 이 화면이 보는 오늘에서 센다** (2026-11-17). 여기는 `new Date()` 로
  // **또 다른 시계**를 읽었다 — `today` 는 `useToday` 가 들고 있고 화면 가림 중에는
  // 멈춰 있을 수 있으니, 둘이 어긋나면 **단추에 적힌 「어제」가 실제 어제가 아니다**
  // (그 단추를 누르면 그 날짜로 기록이 들어간다 — 틀리면 기록이 틀린 날에 꽂힌다).
  // 날짜 키를 Date 로 되돌리는 손은 한 벌이다 (`dateKey.atDay`)
  const yesterday = useMemo(() => {
    const d = atDay(today) || new Date();
    d.setDate(d.getDate() - 1);
    return dateKey(d);
  }, [today]);   // 자정을 넘기면 어제도 하루 밀린다

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => { fetchSession(); }, [fetchSession]);

  // 머리의 새로고침이 올리는 값. deps 에 넣는 것만으로 다시 받는다
  const refreshTick = useRefreshTick();

  useEffect(() => {
    client.get('/my-routines')
      .then(({ data }) => setRoutines(Array.isArray(data) ? data : []))
      // **못 불러온 것과 없는 것은 다르다.** 없다고 하면 「루틴을 만드세요」가 뜨는데,
      // 만들어 둔 사람에게 그 말은 틀린 말이다
      .catch(() => setRoutinesFailed(true));
    // 기구 세팅도 같이 받는다. 못 받아와도 조용히 넘어간다 — 카드가 안 그려질 뿐이다
    useGymStore.getState().fetch();
  }, [refreshTick]);

  // ── 지금 할 운동 ──
  //
  // 진행표가 가리키는 칸이 기본이고, 사람이 직접 고르면 그것이 이긴다.
  const current = session && session.current >= 0 ? session.items[session.current] : null;

  // 루틴을 도는 동안 화면을 안 재운다 (2026-09-17).
  //
  // **이 화면에 있을 때만이다.** 진행 중인 루틴은 서버에 남아 있어서 끝내기를 안
  // 누르면 밤새 「진행 중」이다 — 그것만 보고 잠그면 폰을 놔둔 채 자도 화면이 켜져
  // 있다. 이 화면을 벗어나면 놓고, 쉬는 동안은 아래 띠(`RestBar`)가 이어받는다
  // 설정함에서 끌 수 있다 (2026-09-22). 여태 코드에만 있어서, 배터리가 걱정되는
  // 사람에게는 끌 길이 없었다
  const keepAwake = useSettingsStore((st) => st.keepAwake);
  const prBanner = useSettingsStore((st) => st.prBanner);
  const finishCard = useSettingsStore((st) => st.finishCard);
  const voiceLog = useSettingsStore((st) => st.voiceLog);
  useWakeLock(Boolean(session) && keepAwake);
  const exercise = picked ?? current?.name ?? '';
  // **이름으로** 판단한다 — 담긴 줄을 그릴 때는 그 줄에 시간·거리가 적혀
  // 있는가로 본다(`isCardioRow`). 둘을 섞으면 지어내 적어둔 옛 줄이 갑자기
  // 「유산소 줄」로 읽혀 **없는 시간을 0분으로** 그린다
  const cardio = isCardioName(exercise);
  // ── ★ **한 깃발이 두 질문에 쓰이고 있었다** ── (2026-11-26 · 정석, 근호 첫 판 의심 목록)
  //
  // 위 `cardio` 가 답하는 것은 **「지금 폼이 적는 운동이 유산소인가」**다(`picked` 를
  // 먼저 본다). 그런데 아래 진행표 칸이 그 깃발로 **「지금 하는 루틴 칸이 유산소인가」**를
  // 물었다 — 둘은 다른 질문이고, 루틴을 하다 **다른 운동 하나를 끼워 넣으면 갈린다.**
  //
  //   루틴의 지금 칸이 런닝머신인데 폼에서 벤치프레스를 고른다
  //   → `cardio` 가 false 가 되어 **세트 단추가 뜨고**
  //   → 누르면 `saveRoutineSets(item)` 이 **`item.name`(런닝머신)** 으로 저장한다
  //   → **「런닝머신 3세트 × 10회」** — 유산소 칸을 만든 까닭인 바로 그 거짓이다
  //     (횟수는 옛 런닝머신 줄이나 루틴 글에서 끌어온다 — 11/05 전에 그렇게 적어둔
  //      사람에게는 값이 있다)
  //
  // 그래서 **칸의 질문은 칸의 이름으로** 묻는다. 폼의 질문은 위 깃발 그대로다
  const itemCardio = isCardioName(current?.name || '');

  // ── 없다고 적어둔 기구인가 (2026-11-19 · 시안 ③) ──
  //
  // 표는 **헬스장마다** 다르다(`altExercise` 가 그 열쇠로 담는다) — 집에서는 없는
  // 것이 짐에서는 있다. 그래서 **지금 고른 헬스장**으로 묻는다. 헬스장을 안 고른
  // 사람에게는 물을 것이 없다(`gym` 이 비면 `없다고적혔나` 가 false 다)
  const gym = useGymStore((s) => s.gym);
  const 없는기구다 = useMemo(
    () => !!exercise && !cardio && 없다고적혔나(gym, exercise),
    [gym, exercise, cardio],
  );
  // 후보 셈은 **그 줄을 그릴 때만** 돈다 — 사전 전체를 훑는 일이라 매 글자마다 돌리지 않는다
  const 바꿀것 = useMemo(
    () => (없는기구다 ? 대체후보(exercise, { gym, workouts, today }) : []),
    [없는기구다, exercise, gym, workouts, today],
  );

  // 이 운동을 마지막으로 한 기록. 미리 채울 값이고 화면에도 적는다.
  //
  // **셈은 `data/lastSets.js` 가 한다** (2026-11-09). 여기 박혀 있을 때 **날짜를
  // 안 가리고 있었다** — 앞날에 적어둔 줄이 「지난번」이 되어 칸까지 채웠다.
  // 바로 아래 두 줄(`nextStep` · `lastSession`)은 11/05 부터 날짜를 가려 받는데
  // 이 줄만 안 가려서, **같은 화면에서 셋이 서로 다른 날을 보고 있었다.**
  // 드롭세트를 건너뛰는 까닭도 그 파일에 옮겨 적었다 — `npm run nextstep` 이 값으로 본다
  // 지난번 이 운동에 적어둔 한 줄 (그 날 것은 뺀다 — `lastNoteOf` 머리글)
  const lastNote = useMemo(() => lastNoteOf(workouts, exercise, today, date), [workouts, exercise, today, date]);
  const lastRecord = useMemo(
    () => lastRecordOf(workouts, exercise, today, date),
    [workouts, exercise, today, date],
  );

  // ── 다음 한 걸음 · 지난 판 ── (2026-11-05)
  //
  // 지난번 값을 칸에 채워주고 **거기서 멈추고 있었다.** 80kg 8회를 세 판 내내
  // 채웠는지, 아니면 지난번에 6회에서 멈췄는지는 화면에 없었다 — 올릴지 말지를
  // 고르는 데 꼭 필요한 바로 그것이다. 셈은 `data/lastSets.js` 에 있다
  // (화면에서는 확인할 수 없는 셈이다 — 「세 판 연속」을 눈으로 보려면 기록을
  // 세 판 만들어야 한다. `npm run nextstep` 이 값으로 본다)
  // **적고 있는 날**(`date`)을 같이 넘긴다 — 그 날은 셈에서 뺀다. 안 빼면 오늘
  // 한 세트를 적자마자 「3판 채웠어요 · 올려볼 자리예요」가 뜨고(오늘은 아직 안
  // 끝났다) 「지난 판」에 **오늘**이 뜬다. 지난 날짜에 적을 때도 그 날 앞까지 본다
  // ── **자주 하는 것** ── (2026-11-11)
  //
  // 적을 때마다 **이름을 처음부터 찾았다.** 「즐겨찾기」도 「최근 고른 운동」도 코드에
  // 한 자도 없었는데, 그 사람의 기록에는 **이미 답이 있다** — 많이 한 순으로 주는 손
  // (`liftTrend.liftNames`)을 통계가 쓰고 있었다. 셈을 새로 만들지 않고 그것을 쓴다.
  //
  // `metric: 'any'` 는 **맨몸까지** 센다(기본값은 무게 운동만이다 — 통계의 선 그리는
  // 자리가 그래서 그렇다). 여기서 풀업·플랭크를 빼면 그 사람은 이 칸을 영영 못 쓴다.
  //
  // **서로 다른 날이 둘 이상**인 것만 온다(`MIN_POINTS`) — 한 번 해본 것은 「자주」가
  // 아니다. 그래서 처음 온 사람에게는 **빈 배열**이고, 화면은 그 칸을 안 그린다
  // (「기록이 쌓이면 저절로 나타난다」가 이 앱의 결이다).
  const often = useMemo(() => liftNames(workouts, today, 8, { metric: 'any' }), [workouts, today]);

  // ── **아픈 곳과 식은 날이 적는 자리에는 없었다** ── (2026-11-16)
  //
  // 11/03 에 같은 구멍을 홈에서 한 번 메웠다(`HomePage.jsx` — 「홈은 그 말을 몰라서
  // 아픈 어깨를 식었다고 권했다」). 그런데 **정작 적는 자리**는 아직 몰랐다 —
  // `sorePart` 를 읽는 화면이 홈과 부위 둘뿐이었다. 권하는 자리는 메웠는데
  // **하기 직전**은 안 메운 셈이다.
  //
  // **셈을 하나도 새로 만들지 않는다.** 부위는 사전에 있고(`exercisePart`),
  // 식은 날수는 몸 지도가 센다(`bodyHeat`), 둘을 잇는 손은 `partPreview` 가
  // 이미 들고 있다 — 여태 `PartsPage` 한 곳에서만 쓰고 있었다.
  //
  // 말은 **부위 화면이 하는 그 말 그대로** 쓴다(`previewLine` · `soreWarn`).
  // 여기서 새로 지어 적으면 같은 사실을 두 화면이 다르게 말하게 된다.
  const heat = useMemo(() => buildHeat(workouts, today), [workouts, today]);
  // 아픈 곳은 **그 기기에만** 담긴다. 읽는 손은 한 벌이다 (`data/soreLocal.js`)
  const sore = useMemo(readSore, [refreshTick]);
  // **고르기 전에는 아무 말도 안 한다** — 빈 화면에 「무엇을 달굴지 몰라요」를
  // 띄우면 적기 전에 잔소리부터 읽는다.
  //
  // ── 그리지 않는 자리 ──
  //
  // 1. **유산소 · 사전이 모르는 이름** — `known: false` 다. 부위가 없으니 식은
  //    날수도 아픔도 말할 것이 없다(「런닝머신은 어디를 달굴지 몰라요」는 틀린
  //    말이 아니라 **쓸모 없는 말**이다). 부위 화면은 고르러 간 자리라 그 말을
  //    하지만, 여기는 적으러 온 자리다
  // 2. **지난 날에 적을 때** — 셈은 오늘을 기준으로 센다. 어제 것을 적는 중에
  //    「오늘 이미 했어요」가 뜨면 **그 「오늘」이 어느 날인지** 알 수 없는 말이 된다
  // 3. **고치는 중** — 그 자리는 지난 기록을 다루는 자리다(바로 아래 둘과 같은 선)
  const view = useMemo(
    () => (date === today && !editingId ? previewPart(exercise, heat, sore) : null),
    [exercise, heat, sore, date, today, editingId],
  );
  const soreSay = view ? soreWarn(view) : null;
  const elsewhere = view ? elsewhereLine(view, heat, sore) : null;

  const step = useMemo(() => nextStep(workouts, exercise, today, date), [workouts, exercise, today, date]);
  const lastPlay = useMemo(() => lastSession(workouts, exercise, today, date), [workouts, exercise, today, date]);
  const room = useMemo(() => rirRoom(workouts, exercise, today, date), [workouts, exercise, today, date]);
  // 지난 판은 **접은 채로** 시작한다 — 펼쳐 두면 적는 칸이 아래로 밀린다.
  // **운동을 바꾸면 다시 접는다** — 안 접으면 다음 운동의 지난 판이 펼쳐진 채
  // 뜬다(한 번 펼친 것이 그 뒤 모든 운동에 따라붙는다)
  const [openLast, setOpenLast] = useState(false);
  useEffect(() => { setOpenLast(false); }, [exercise]);

  /** 권한 값을 칸에 넣는다. **단추를 눌렀을 때만** 움직인다 (미리 채우기와 다투지 않는다) */
  const fillStep = () => {
    if (!step) return;
    setWeight(step.body ? '' : String(step.kg));
    setReps(String(step.reps));
    if (step.sets) setSets(String(step.sets));
    setError('');
  };
  const fillSame = () => {
    if (!step) return;
    setWeight(step.body ? '' : String(step.from.kg));
    setReps(String(step.from.reps));
    setError('');
  };

  // 최고 기록. **`bestRecords` 는 Map 이고 열쇠가 `눕힌이름::갈래`다** — 같은 운동이라도
  // 무게로 든 것과 맨몸으로 한 것을 따로 센다. 무게 쪽만 화면에 적는다.
  //
  // ── 표는 기록이 바뀔 때만 만든다 ── (2026-09-18)
  //
  // 여태 `[workouts, exercise]` 로 걸려 있어서 **운동을 고를 때마다 기록 전체를
  // 다시 훑었다.** 표는 운동과 아무 상관이 없다 — 다 만든 표에서 한 칸을 꺼낼 뿐이다.
  //
  // 재보면 5년치(29,200줄)에서 한 번에 **17.4ms** 다. PC 에서 그렇고 폰은 더 걸린다.
  // 루틴을 돌면 운동을 고르는 일이 판마다 일어나고, 그때마다 한 프레임이 버려졌다.
  // 저장할 때도 같은 표를 한 번 더 만들고 있었다(아래 `save`) — 그것도 이걸 쓴다.
  // **앞날은 안 센다** (2026-09-30) — 안 한 운동이 넘어야 할 기록이 되면 안 된다
  const bestMap = useMemo(() => bestRecords(workouts, today), [workouts, today]);
  const best = useMemo(() => {
    if (!exercise) return null;
    // **열쇠를 손으로 짜지 않는다** (2026-11-27) — 표를 만드는 쪽과 찾는 쪽이
    // 갈리면 최고 기록이 조용히 사라진다 (`bestKey` 머리글)
    return bestMap.get(bestKey(exercise, 'weighted')) || null;
  }, [bestMap, exercise]);

  // ── 오늘 무게를 1RM 으로 읽는다 ── (2026-10-05)
  //
  // 1RM 을 **계산만 하고 쓰는 데가 없었다.** 측정 화면에 계산기가 있고 최고 기록
  // 판정이 속으로 쓰지만, 정작 **적는 자리에서는 안 보인다.** 번핏은 세트별 강도(%)를
  // 적어주고 라이즈는 1RM 으로 워밍업을 자동 구성한다 — 우리는 재료를 다 갖고 있었다.
  //
  // `best.score` 가 그 운동의 최고 1RM 환산값이다(`data/personalRecord.js`).
  // ── ★ **무게를 읽는 손이 또 한 벌이었다** ── (2026-11-10)
  //
  // 이 줄이 `parseWeight` 를 안 쓰고 **제 정규식**을 들고 있었다. 그래서 그 자가
  // 고쳐질 때마다 여기만 옛 자로 남았다 —
  //
  //     적은 값     parseWeight   여기(원판 · 1RM % · 워밍업)
  //     "-50"      null          **50**     ← 10/28 에 고친 「음수 부호」가 여기엔 없었다
  //     "1,000"    1000          **1**      ← 11/10 에 고친 「쉼표」가 여기엔 없었다
  //
  // 「-50」을 적으면 원판 줄이 **「양쪽 15」**라고 말했다. 서버는 그 줄을 거부하는데
  // 화면은 꽂을 것을 알려주고 있었던 것이다. 들지도 않을 무게다.
  //
  // **읽는 자는 하나여야 한다.** 서버(`workoutFields.js:65`)와 `parseWeight` 는
  // `npm run weightread` 가 견주지만, 그 자는 **이 세 번째 손을 못 본다** —
  // 함수 둘을 불러 견주는 자라서 화면 안에 박힌 정규식은 보이지 않는다.
  const todayKg = useMemo(() => parseWeight(weight), [weight]);

  const pct = percentOf1RM(todayKg, best?.score);
  const zone = zoneOf(pct);
  // 워밍업은 **아직 한 세트도 안 한 운동에만** 보여준다. 세트를 하고 있는데
  // 「빈 바부터 올라가세요」가 떠 있으면 다 한 일을 다시 하라는 말이 된다
  const doneToday = (workouts[date] || []).some(w => sameName(w.exercise, exercise));
  // ── **꽂을 원판이 있느냐는 운동이 정한다** ── (2026-10-22)
  //
  // 고른 바(`barKg`)는 기기에 남는다 — 「그 헬스장에 어떤 바가 있나」라서다.
  // 그런데 그 값을 **운동과 상관없이** 그대로 썼다. 그래서 덤벨컬을 적다
  // 「덤벨 · 머신」을 고른 사람은 그 뒤로 **벤치프레스에서도 원판 안내를 못 봤고**
  // (워밍업의 빈 바 줄까지 통째로 사라진다), 바를 20 으로 둔 사람은 **덤벨컬에서
  // 「양쪽 2.5 + 1.25」**를 봤다. 둘 다 바 앞에서 못 쓰는 말이다.
  //
  // 이름으로 읽는다(`barFor`). 아는 것만 고치고 모르는 것은 고른 값을 그대로 쓴다
  const useBar = useMemo(() => barFor(exercise, barKg), [exercise, barKg]);
  // 운동이 정했나, 사람이 고른 것인가 — 화면이 **까닭을 말해야** 한다
  const barByName = equipOf(exercise);

  // 원판 글귀까지 **여기서 한 번에** 만든다. 그리는 쪽에서 부르면 무게 칸을
  // 한 글자 칠 때마다 줄 수만큼 다시 센다
  const warmup = useMemo(
    () => (doneToday ? [] : warmupSets(todayKg, { bar: useBar })
      .map((w) => ({ ...w, plates: w.bar ? '' : plateText(w.kg, useBar).replace('양쪽 ', '') }))),
    [todayKg, doneToday, useBar],
  );

  // 같은 칸은 한 번만 채운다. 안 그러면 사람이 고쳐놓은 값을 다시 덮어쓴다
  const filledFor = useRef(null);
  // 들고 온 세트·횟수가 아직 칸에 있는가 (한 번만 비켜주려고 든다)
  const broughtValues = useRef(brought?.sets != null || brought?.reps != null);
  // 드롭세트가 채워준 무게를 지난 기록이 덮지 않게 한 번 비켜주는 표시
  const linkValues = useRef(false);
  useEffect(() => {
    // **고치는 중에는 손대지 않는다.** 고치기는 그 기록의 값을 칸에 얹어 두는 것인데,
    // 여기서 미리 채우기가 한 번 더 돌면 사람이 고치려던 값이 지난 기록으로 덮인다
    if (editingId) { filledFor.current = null; return; }
    if (!exercise) { filledFor.current = null; return; }
    const key = `${session?.startedAt ?? 'free'}#${exercise}#${picked ? 'p' : session?.current}`;
    if (filledFor.current === key) return;
    filledFor.current = key;


    // 들고 온 값이 있으면 **그것이 이긴다.** 한 번만 비켜준다 — 다음에 다른 운동을
    // 고르면 평소처럼 지난 기록으로 채운다
    if (broughtValues.current) { broughtValues.current = false; return; }

    // **드롭세트로 넣어준 무게도 이긴다** (2026-10-05).
    // 「드롭세트」를 누르면 같은 운동을 다시 고르는 꼴이라 이 effect 가 한 번 더 도는데,
    // 그대로 두면 방금 내려준 65kg 이 **지난 기록 80kg 으로 덮인다** — 누른 일이
    // 아무 일도 안 한 것처럼 보인다. 한 번만 비켜준다
    if (linkValues.current) { linkValues.current = false; return; }

    // **지난 기록이 먼저다.** 루틴에 적힌 「4세트 10~12회」보다 지난번에 실제로 든
    // 무게가 오늘 쓸모 있다. 지난 기록이 없으면 루틴 값을 쓴다
    if (lastRecord) {
      setWeight(isBodyweight(lastRecord.weight) ? '' : String(lastRecord.weight ?? ''));
      setSets(String(lastRecord.sets ?? ''));
      setReps(String(lastRecord.reps ?? ''));
      // 유산소 줄이면 **시간 · 거리**를 채운다. 지난번 30분을 탄 사람은 대개 또
      // 30분을 탄다 — 근력의 무게를 채워주는 것과 같은 까닭이다.
      // **지어내지 않는다**: 지난 줄에 없는 칸은 비워 둔다
      const last = cardioOf(lastRecord);
      setMinutes(last.minutes != null ? String(last.minutes) : '');
      setDistance(last.km != null ? String(last.km) : '');
    } else {
      setWeight('');
      setSets(current?.sets != null ? String(current.sets) : '');
      setReps(current?.reps != null ? String(current.reps) : '');
      setMinutes('');
      setDistance('');
    }
    // 다른 운동으로 넘어가면 메모 · 여유도 비운다 — 앞 운동에 하려던 말이 다음 운동에 붙으면 안 된다
    setRowNote('');
    setRir('');
    setError('');
  }, [exercise, lastRecord, current, session, picked, editingId]);

  // 아래 목록은 **적고 있는 날**을 따라간다. 어제로 옮겨 적는 사람에게 오늘 목록을
  // 보여주면 방금 적은 것이 어디로 갔는지 알 수 없다
  const dayList = workouts[date] || [];
  const isToday = date === today;

  // ── 어느 줄과 어느 줄을 한 덩어리로 그릴까 ── (2026-10-05)
  //
  // `link` 는 「앞 줄과 이어진 것」이라는 표시뿐이고 **묶음 번호가 없다.**
  // 처음에는 자리로만 판단했다 — 「최신이 위니까 짝은 바로 아래 줄」. 세 군데서 틀렸다:
  //
  //   · **아직 못 올린 줄**(오프라인)은 날짜 뒤에 붙는다(`mergeQueue`) — 헬스장
  //     지하에서 적으면 드롭세트가 **맨 아래**로 가서 붙을 데가 없다
  //   · **CSV 로 내보냈다 다시 올리면** 차례가 뒤집힌다
  //   · **본세트를 지우면** 남은 드롭세트가 **엉뚱한 운동**에 가서 붙는다
  //     (벤치 드롭세트에 스쿼트가 묶인다)
  //
  // 그래서 **줄 사이마다 묶을지를 따로 정한다.** `boundary[i]` 는 i 번 줄과 i+1 번
  // 줄을 붙일지다. 어느 쪽이 묶인 줄이든(위든 아래든) 짝이 맞으면 붙인다.
  //
  // **드롭세트는 같은 운동이어야 한다.** 슈퍼세트는 일부러 다른 운동이라 가릴 수
  // 없으니 자리만 본다. **못 찾으면 안 묶는다** — 틀린 묶음을 그리느니 딱지만 남긴다.
  const linkBoundary = useMemo(() => {
    const nm = (r) => (r?.exercise || '').trim();
    // a(묶인 줄)가 b(앞 줄)에 붙을 수 있는가.
    //
    // **드롭세트는 줄줄이 이어진다** — 80 → 65 → 52 면 가운데 줄의 앞 줄도 드롭세트다.
    // 그래서 드롭세트끼리도 붙는다(같은 운동이면). 슈퍼세트는 일부러 다른 운동이라
    // 이름으로 못 가리니, 앞 줄이 **묶이지 않은 줄**일 때만 붙인다
    const fits = (a, b) => !!a?.link && !!b
      && (a.link === 'drop' ? nm(a) === nm(b) : !b.link);
    return dayList.map((_, i) => {
      const cur = dayList[i];
      const next = dayList[i + 1];
      if (!next) return false;
      return fits(cur, next) || fits(next, cur);
    });
  }, [dayList]);

  // 「9/17」처럼 짧게. 오늘·어제는 이름으로 부른다 — 날짜를 읽어 헤아리게 하지 않는다
  const dayLabel = (d) =>
    d === today ? '오늘' : d === yesterday ? '어제' : d.slice(5).replace('-', '/');

  // ── 적는다 ──
  //
  // `over` 가 있으면 폼 대신 그 값으로 적는다 — **세트 칸의 마지막 체크**가 쓴다
  // (2026-10-21에 되살렸다, 아래 `tapSet` 머리글). **같은 길을 쓴다**: 따로 두면
  // 최고 기록 · 휴식 타이머 · 진행표 넘기기 중 하나가 한쪽에서만 도는 날이 온다.
  // 9/14 의 원래 판에도 그 말이 적혀 있었다
  const save = async (over = null) => {
    if (saving) return;
    const name = String(over ? over.exercise : exercise).trim();
    const useSets = over ? String(over.sets) : sets;
    const useReps = over ? String(over.reps) : reps;
    const useWeight = over ? over.weight : weight;
    if (!name) { setError('무슨 운동인지 골라주세요'); return; }

    // ── 유산소 줄 ── (2026-11-05)
    //
    // **세트 칸에서 온 것(`over`)은 유산소가 아니다** — 세트를 누르는 길은 근력
    // 줄에만 있다. 그래서 폼으로 적을 때만 유산소로 본다
    const asCardio = cardio && !over;
    if (asCardio) {
      const hasMin = String(minutes).trim() !== '';
      const hasKm = String(distance).trim() !== '';
      if (!hasMin && !hasKm) { setError('시간이나 거리를 적어주세요'); return; }
      const nm = Number(minutes);
      const nk = Number(distance);
      // **어디까지 되는지 말해준다** — 「숫자가 너무 큽니다」로 끝내면 사람은
      // 몇 분까지 되는지 모른 채로 고쳐 적는다 (10/31 의 교훈)
      if (hasMin && (!Number.isInteger(nm) || nm < 1)) {
        setError('시간은 1 이상의 정수(분)로 적어주세요'); return;
      }
      if (hasMin && nm > MINUTES_MAX) {
        setError(`시간은 ${MINUTES_MAX}분 이하로 적어주세요`); return;
      }
      if (hasKm && (!Number.isFinite(nk) || nk <= 0)) {
        setError('거리는 0보다 큰 수(km)로 적어주세요'); return;
      }
      if (hasKm && nk > DISTANCE_KM_MAX) {
        setError(`거리는 ${DISTANCE_KM_MAX}km 이하로 적어주세요`); return;
      }
    } else if (!useSets || !useReps) { setError('세트와 횟수를 적어주세요'); return; }
    // ── **테두리는 한 자리에서 온다** ── (2026-10-31)
    //
    // 여태 이 줄이 `100`·`1000` 을 생글자로 들고 「숫자가 너무 큽니다」로만 말했다 —
    // **어디까지 되는지 안 알려준다.** 그리고 작은 쪽(0 · 음수 · 2.5세트)은 아예
    // 안 보고 서버에 보내 「1 이상의 정수여야 해요」를 받아왔다.
    // 달력의 「이 날에 적기」에도 같은 줄이 있었다(같은 날 같이 고쳤다)
    const ns = Number(useSets);
    const nr = Number(useReps);
    if (!asCardio) {
      if (!Number.isInteger(ns) || !Number.isInteger(nr) || ns < 1 || nr < 1) {
        setError('세트와 횟수는 1 이상의 정수로 적어주세요'); return;
      }
      if (ns > SETS_MAX || nr > REPS_MAX) {
        setError(`세트는 ${SETS_MAX} 이하, 횟수는 ${REPS_MAX} 이하로 적어주세요`); return;
      }
    }

    setSaving(true);
    setError('');
    try {
      // **두 모양을 섞어 보내지 않는다.** 유산소 줄에 세트·횟수를 같이 담으면
      // 읽는 쪽마다 다른 것을 보고 다른 말을 한다 (서버도 같은 자로 막는다).
      // 칸 이름은 **서버와 같은 `distance_km`** 으로 보낸다 — 지하에 세워둔 줄이
      // 목록에 섞여 그려지는데(`offline.mergeQueue`), 이름이 다르면 그 줄만
      // 시간·거리가 안 보인다
      const payload = asCardio
        ? {
          date, exercise: name,
          minutes: String(minutes).trim() === '' ? null : Number(minutes),
          distance_km: String(distance).trim() === '' ? null : Number(distance),
        }
        : { date, exercise: name, weight: asWeight(useWeight), sets: Number(useSets), reps: Number(useReps) };
      // 이어가기로 들어온 줄이면 표시를 단다. 고치는 중에는 안 단다 —
      // 고치는 것은 새로 이어 한 세트가 아니다
      if (nextLink && !editingId) payload.link = nextLink;
      // 한 줄 메모 · 여유 횟수. **세트 칸에서 온 것(`over`)에는 안 싣는다** — 그 줄은 폼이 아니라
      // 진행표에서 왔고, 폼에 남은 말은 다른 세트 것일 수 있다.
      // 고칠 때는 **비운 것도 보낸다**(`null`) — 안 보내면 서버가 옛 메모를 그대로 둔다
      // 한쪽씩 적은 것 (2026-11-19). **세트는 하나다** — 좌우로 쪼개지 않는다(한 세트에
      // 양쪽을 다 하므로 쪼개면 세트 수가 두 배로 세어진다). 그래서 오른쪽은 **무게·횟수만**이다.
      // 고칠 때는 **비운 것도 보낸다**(`null`) — 안 보내면 서버가 옛 값을 그대로 둔다.
      // 유산소 줄에는 안 싣는다(런닝머신에 왼쪽 오른쪽이 없다 — 서버도 같은 자로 막는다)
      if (!over && !asCardio) {
        const wr = String(weightR).trim();
        const rr2 = String(repsR).trim();
        if (editingId) { payload.weightR = wr || null; payload.repsR = rr2 || null; }
        else { if (wr) payload.weightR = wr; if (rr2) payload.repsR = rr2; }
      }
      if (!over) {
        const n = rowNote.trim();
        const rv = !asCardio && rir ? rir : '';
        if (editingId) { payload.note = n || null; payload.rir = rv || null; }
        else { if (n) payload.note = n; if (rv) payload.rir = rv; }
      }

      // ── 고치는 중이면 그 줄을 고친다 ──
      //
      // 최고 기록 배너 · 휴식 타이머 · 진행표 넘기기는 **여기서 하지 않는다.**
      // 고치는 것은 새로 한 세트가 아니다 — 고쳤다고 쉬라고 하면 틀린 말이고,
      // 진행표가 한 칸 넘어가면 안 한 운동이 끝난 것이 된다
      // **세트 칸에서 온 것은 새 줄이다** — 쉬는 사이에 옛 줄을 고치던 중일 수 있다
      if (editingId && !over) {
        // ★ **고치기 전 줄을 들고 있는다** (2026-11-11) — 90 을 910 으로 잘못 치고
        // 저장하면 옛 값이 사라졌다. 서버 칸을 안 늘리고 **옛 몸통으로 다시 PUT** 한다
        const before = rowById(workouts, editingId);
        await updateWorkout(editingId, payload);
        const undo = before && changed(before, payload) ? {
          label: '되돌리기', ms: UNDO_MS,
          run: async () => {
            const body = rowPayload(before);
            if (!body) return;
            try { await updateWorkout(editingId, body); toast('되돌렸어요'); }
            catch (e) { toast(e.response?.data?.error || '되돌리지 못했어요', 'error'); }
          },
        } : null;
        toast('고쳤어요', 'success', undo);
        setRecord(null);
        setSameBest(null);
        // **고친 날에 그대로 서 있는다** — 어제 것을 고치고 오늘로 돌아가면
        // 방금 고친 줄이 화면에서 사라져서 고쳐졌는지 확인할 자리가 없다
        stopEditing({ keepDay: true });
        return;
      }

      // 최고 기록은 **넣기 전** 것과 견준다. 저장한 뒤에 세면 방금 넣은 것이 이미
      // 목록에 있어서 무엇을 넣어도 경신이 아니게 된다.
      //
      // **위에서 만들어 둔 표가 곧 「넣기 전」이다** — 이 함수가 도는 동안에는
      // `workouts` 가 아직 안 바뀌었다(바뀌면 리렌더가 새 표를 만든다).
      // 여기서 또 만들면 5년치에서 17ms 를 저장 단추 누르는 순간에 쓴다
      const before = bestMap;
      const saved = await addWorkout(payload);
      // **담지 못했으면 그렇다고 말한다** (2026-10-24). 자리가 없거나(사진과 사본으로
      // 5MB 가 찬다) 저장소를 막아둔 브라우저에서는 이 줄이 **램에만** 남는다 —
      // 앱을 닫으면 사라지는데 「이 기기에 적어뒀어요」라고 말하고 있었다
      toast(saved?.queued
        ? (saved.unsaved
          ? '신호가 없고 이 기기에도 담지 못했어요. 앱을 닫으면 사라집니다 — 신호가 오면 바로 올려주세요'
          : '신호가 없어 이 기기에 적어뒀어요. 연결되면 저절로 올라가요')
        : isToday ? '적었어요' : `${dayLabel(date)} 자리에 적었어요`,
      saved?.unsaved ? 'error' : undefined);
      // 최고 기록 알림을 꺼둔 사람에게는 안 띄운다 — 견주는 일은 그대로 한다
      const pr = prBanner ? checkRecord(before, payload) : null;
      setRecord(pr);
      // ── 같은 무게 최다 횟수 ── 최고 기록 띠가 **안 뜰 때만**, 오늘 적을 때만.
      // 지난 날짜를 적어 넣는 것은 「오늘 늘었다」가 아니다. 알림을 꺼둔 사람에게도 안 띄운다
      // (그 손잡이의 이름이 「최고 기록 알림」이다 — 같은 성격의 말이다)
      setSameBest(prBanner && !pr?.prev && isToday && !asCardio
        ? sameWeightBest(workouts, payload, today) : null);

      // **지난 날짜에 적을 때는 쉬라고 하지 않고 진행표도 안 넘긴다.**
      // 어제 한 운동을 오늘 적어 넣는 중인데 휴식 타이머가 돌면 틀린 말이고,
      // 지금 하고 있는 루틴의 칸이 어제 기록으로 넘어가면 안 한 운동이 끝난 것이 된다
      // 이어가기 단추를 그리려고 방금 적은 것을 든다. 표시는 한 번만 붙으므로 비운다
      setJustSaved({
        exercise: name,
        // 같은 손의 **네 번째 벌**이었다 (2026-11-10, 위 `todayKg` 머리글).
        // 저장 직후 카드에 적히는 수라 「-50」이 **50** 으로, 「1,000」이 **1** 로 떴다
        kg: over ? parseWeight(over.weight) : todayKg,
        reps: Number(useReps),
        sets: Number(useSets),
      });
      setNextLink(null);
      if (!over) { setRowNote(''); setRir(''); }

      if (isToday) {
        // 세트를 저장했으니 휴식이 시작된다. 타이머를 안 쓰는 제일 큰 이유는 부정확해서가
        // 아니라 **누르는 걸 잊어서**다 — 저장은 어차피 누른다.
        // 소리는 사람이 누른 이 순간에 준비해야 브라우저가 막지 않는다
        //
        // **어느 줄에서든 켠다** (2026-10-05, 리뷰에서 바로잡았다).
        // 처음에는 「드롭세트 줄에서는 안 켠다」로 두었는데 **반대로 걸려 있었다** —
        // `wasLinked` 는 지금 적는 줄의 표시라, 본세트를 적을 때는 null 이라 켜지고
        // 드롭세트를 적을 때는 꺼졌다. 즉 **쉬면 안 되는 사이에 돌고, 쉬어야 할 때
        // 안 돌았다.** 쉬지 않는 것은 「드롭세트」를 누른 그 순간이므로
        // **거기서 멈춘다**(아래 단추). 적는 쪽은 늘 켠다
        primeAudio();
        // **유산소 뒤에는 쉬라고 하지 않는다** (2026-11-05). 휴식 타이머는
        // 「세트 사이」를 위한 것이다 — 30분을 뛰고 나온 사람에게 90초를 세는 것은
        // 틀린 말이고, 그 타이머가 아래 띠를 차지한다
        const started = asCardio
          ? false
          : useRestTimerStore.getState().autoStartAfterSet(`${name} ${payload.sets}세트`, name);
        if (started) setShowTimer(true);

        await advance('done', name);
      }
      // **폼이 그 운동이 아니면 폼을 비우지 않는다** — 쉬는 사이에 다른 운동을
      // 적던 중일 수 있다 (세트 칸에서 온 경우)
      if (!over || sameName(exercise, name)) setPicked(null);
    } catch (err) {
      setError(err.response?.data?.error || '저장하지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  // ── 세트마다 체크한다 ── (2026-09-14 에 만들었고, **2026-09-19 에 묻혔다**)
  //
  // 9/14 에 붙인 기능이다(공지까지 나갔다) — 「진행표의 지금 운동 아래에 세트 칸.
  // 누를 때마다 휴식 타이머가 돈다. 마지막 세트를 누르면 기록하고 다음 운동으로.
  // 체크는 서버에 담는다 — 새로고침 · 다른 기기에서도 남는다」.
  //
  // 그런데 그것을 그리는 자리가 **옛 기록 화면의 `RoutineRun`** 하나였고, 9/19 에
  // 「같은 일을 하는 두 벌째 구현」이라며 그 화면을 지울 때 **같이 묻혔다.** 그 커밋이
  // 바로 「화면을 걷을 때 같이 묻힌 것」을 잡으려고 `npm run reach` 를 붙인 커밋인데,
  // 그 검사가 보는 것은 **부품**뿐이라 **스토어의 손과 서버의 길**은 안 봤다.
  //
  // 그래서 10/21 까지 이랬다 —
  //   서버   `PATCH /routine-session {index, setsDone}` 살아 있고 검증까지 있다
  //   스토어 `checkSet` 이 낙관적 갱신 · 순번 · 409 복구까지 다 돼 있다
  //   칸마다 `setsDone: 0` 을 담아 보내고 있었다
  //   화면   **아무도 안 불렀다.** 진행표는 「4세트」라고만 적었다
  //
  // 최고 기록을 「기록 → 통계」로 옮긴 것과 같은 결로, **살아 있는 화면으로 옮긴다.**
  //
  // 몇 세트인지는 폼을 채울 때와 **같은 순서**로 안다 — 지난 기록이 먼저, 없으면
  // 루틴에 적힌 것. 둘 다 없으면 모르는 것이고, 그때는 「여기까지 기록」으로 끝낸다
  const plannedSets = useMemo(
    // **이 자리도 날짜를 안 가리고 있었다** (2026-11-09) — 앞날에 「5세트」를
    // 적어두면 오늘 판이 5세트짜리로 세워졌다
    () => (current ? plannedSetsOf(workouts, current.name, today, date, current.sets) : null),
    [current, workouts, today, date],
  );

  const setsDone = current?.setsDone || 0;
  // 세트를 몇 개 했는데 다 안 했다 — 그때만 「여기까지 기록」을 준다.
  // 다 했으면 마지막 세트를 누르는 순간 저장되므로 필요 없다
  const canFinishEarly = !!current && setsDone > 0 && (!plannedSets || setsDone < plannedSets);

  /** 지금 칸을 그 세트 수로 적는다. 폼의 무게 · 횟수를 쓴다 (없으면 지난 기록) */
  const saveRoutineSets = async (item, count) => {
    const last = lastRecord && sameName(lastRecord.exercise, item.name) ? lastRecord : null;
    const sameForm = sameName(exercise, item.name);
    // **무게도 지어내지 않는다** (2026-10-27) — 바로 아래 횟수와 같은 자다.
    // 폼이 **다른 운동**을 적고 있고 지난 기록도 없으면 몇 kg 인지 알 길이 없는데,
    // 빈 값은 `asWeight` 가 **「맨몸」**으로 바꿔 적었다 — 벤치프레스가 맨몸이 된다
    const wv = setsWeight({ sameForm, formWeight: weight, lastWeight: last?.weight });
    if (!wv.ok) {
      setError(`${item.name} 무게를 모르겠어요 — 위에서 그 운동을 고르고 적어주세요 (맨몸이면 비워두세요)`);
      return;
    }
    const w = wv.weight;
    const r = (sameForm && String(reps).trim()) || (item.reps ? String(item.reps) : '') || (last ? String(last.reps) : '');
    if (!r) {
      // 횟수를 모르면 지어내지 않는다 — 폼에 적어달라고 말한다
      setError('횟수를 적어주세요 — 몇 회 했는지는 지어낼 수 없어요');
      return;
    }
    // ★ **유산소 칸을 세트로 적지 않는다** (2026-11-26) — 위 `itemCardio` 머리글의
    // 그 자리다. 화면을 고쳤어도 **저장하는 손에 문을 하나 둔다**: 이 길로 들어오면
    // 「런닝머신 3세트 × 10회」가 담기고, 그 줄은 아무 자도 거짓이라고 말해주지 않는다
    if (isCardioName(item.name)) {
      // 조사는 **한 자리에서** 붙인다 (`data/particle.js`) — 「런닝머신은」 · 「사이클은」
      setError(`${eun(item.name)} 세트로 세지 않아요 — 아래 시간 · 거리 칸에 적어주세요`);
      return;
    }
    await save({ exercise: item.name, weight: w, sets: String(count), reps: r });
  };

  // 세트 칸을 눌렀다. `next` 는 체크된 세트 수가 **될** 값이다 (풀면 줄어든다).
  //
  // **누르는 규칙은 하나다** — 빈 칸을 누르면 거기까지 체크, 체크된 칸을 누르면
  // 거기부터 푼다. 세트 사이에는 폰을 대충 누른다. 잘못 누른 것을 바로 되돌릴 수
  // 있어야 한다 (9/14 의 원래 판에 적혀 있던 말이다)
  const tapSet = async (next) => {
    const s = useRoutineSessionStore.getState().session;
    if (!s || s.current < 0) return;
    const idx = s.current;
    const item = s.items[idx];
    if (!item) return;
    const before = item.setsDone || 0;

    // 소리는 사람이 누른 이 순간에 준비해야 브라우저가 막지 않는다
    if (next > before) primeAudio();
    try {
      // ── **지하에서 기록이 하나도 안 적혔다** ── (2026-11-04)
      //
      // 여기서 돌아서면 아래 `saveRoutineSets` 까지 **안 간다.** 그런데 마지막 세트를
      // 체크하는 그 누름이 **기록을 저장하는 길**이다 — 즉 신호가 없으면 루틴으로
      // 운동한 사람의 기록이 **한 줄도 안 적혔다.**
      //
      // 이제 스토어가 못 올린 누름을 **줄에 세우고**(`data/offlineSession.js`) 신호가
      // 오면 올린다. 그래서 신호가 없어도 멈추지 않는다 — 담지 못한 때만 말한다
      const res = await checkSet(idx, next);
      if (res?.unsaved) {
        toast('신호도 없고 이 기기에도 담지 못했어요 — 앱을 닫으면 체크가 사라집니다', 'error');
      }
    } catch (err) {
      // 서버가 「안 된다」고 말한 것(400·409)은 다시 눌러야 한다
      toast(err.response?.data?.error || '체크하지 못했어요. 다시 눌러주세요', 'error');
      return;
    }

    // 폼이 이 운동을 적고 있으면 세트 칸도 맞춰둔다 — 폼으로 저장해도 한 세트 수만큼 들어가게
    if (!editingId && sameName(exercise, item.name)) {
      setSets(next > 0 ? String(next) : (plannedSets ? String(plannedSets) : ''));
    }
    if (next <= before) return;   // 푼 것이다

    if (plannedSets && next >= plannedSets) {
      await saveRoutineSets(item, next);   // 저장이 휴식 타이머도 돌리고 칸도 넘긴다
      return;
    }
    primeAudio();
    const started = useRestTimerStore.getState().autoStartAfterSet(`${item.name} ${next}세트`, item.name);
    if (started) setShowTimer(true);
  };

  const finishSets = async () => {
    const s = useRoutineSessionStore.getState().session;
    const item = s && s.current >= 0 ? s.items[s.current] : null;
    if (!item || !(item.setsDone > 0)) return;
    await saveRoutineSets(item, item.setsDone);
  };

  /**
   * 진행표의 지금 칸을 넘긴다.
   *
   * 저장한 운동 이름이 그 칸과 **다르면 넘기지 않는다.** 루틴을 하다가 중간에 다른
   * 운동을 하나 적을 수 있는데, 그걸로 칸이 넘어가면 안 한 운동이 끝난 것이 된다.
   *
   * 실패해도 조용히 넘어간다 — 기록은 이미 저장됐다. 진행표가 한 칸 안 넘어간 것
   * 때문에 「저장 실패」라고 하면 거짓말이다.
   */
  const advance = async (state, savedExercise) => {
    const s = useRoutineSessionStore.getState().session;
    if (!s || s.current < 0) return;
    const item = s.items[s.current];
    if (!item) return;
    if (savedExercise != null && !sameName(item.name, savedExercise)) return;
    try {
      const res = await markItem(s.current, state);
      if (res?.unsaved) {
        toast('신호도 없고 이 기기에도 담지 못했어요 — 앱을 닫으면 진행표가 되돌아갑니다', 'error');
      }
      if (res?.finished) {
        // **마친 자리에서 하루치를 한 장으로 보여준다** (2026-09-16).
        // 여태 토스트 한 줄이 4초 지나가고 끝이었다 — 하루 중 제일 뿌듯한 순간이
        // 제일 조용했다. 기록은 이 위에서 이미 저장됐으므로 스토어에서 바로 꺼낸다
        if (finishCard) showFinish(buildSummary(useWorkoutStore.getState().workouts, today, res.name));
      }
    } catch (err) {
      // 진행표만 못 넘겼다. 기록은 위에서 이미 저장됐다 — 진행표가 한 칸 안 넘어간
      // 것 때문에 「저장 실패」라고 하면 거짓말이다.
      //
      // **신호가 없는 것은 이제 여기로 안 온다** (2026-11-04, D안) — 스토어가 줄에
      // 세우고 칸을 넘겨준다. 여기 오는 것은 서버가 거절한 것(409 — 다른 기기가
      // 다른 루틴을 시작했다)과 담지 못한 것뿐이다
      if (err?.response?.status === 409) {
        toast('다른 기기에서 다른 루틴을 시작했어요 — 진행표를 새로 불러왔습니다', 'error');
      }
    }
  };

  const skip = async () => {
    if (picked) { setPicked(null); return; }   // 끼워 넣은 운동은 그냥 물린다
    await advance('skip', null);
  };

  const begin = async (routineId) => {
    try {
      await startSession(routineId);
      setPicked(null);
      toast('시작했어요');
    } catch (err) {
      toast(err.response?.data?.error || '시작하지 못했어요', 'error');
    }
  };

  const end = async () => {
    const ok = await confirmDialog('하던 루틴을 끝낼까요? 적어둔 기록은 그대로 남습니다.',
      { title: '루틴 끝내기', confirmText: '끝냅니다' });
    if (!ok) return;
    try { await stopSession(); toast('끝냈어요'); } catch { toast('끝내지 못했어요', 'error'); }
  };

  const pick = useCallback((name) => {
    setPicked(String(name || '').trim());
    setFinding(false);
  }, []);

  // ── 고치기 · 지우기 ── (2026-09-18)
  //
  // 옛 기록 화면이 하던 일을 여기로 들여온다. 서버에는 `PUT`·`DELETE` 가 이미 있고
  // 스토어에도 `updateWorkout`·`deleteWorkout` 이 있다 — **화면만 없었다.**
  const startEditing = (w) => {
    setEditingId(w.id);
    setEditingWas(w.date);
    datePicked.current = true;   // 그 기록의 날짜를 지킨다 (자정을 넘겨도)
    setDate(w.date);
    setPicked(w.exercise);
    setWeight(isBodyweight(w.weight) ? '' : String(w.weight ?? ''));
    setSets(String(w.sets ?? ''));
    setReps(String(w.reps ?? ''));
    setRowNote(w.note ? String(w.note) : '');
    setRir(w.rir ? String(w.rir) : '');
    // 적힌 것이 있으면 **펼쳐서** 보인다 — 접혀 있으면 고치는 사람이 그 칸이 있는 줄 모르고,
    // 모른 채 저장하면 위의 `null` 이 그 값을 지운다
    setWeightR(w.weight_r != null ? String(w.weight_r) : '');
    setRepsR(w.reps_r != null ? String(w.reps_r) : '');
    setSideOpen(!!(w.weight_r != null || w.reps_r != null));
    // 적힌 것이 있으면 펼쳐서 보인다 — 접혀 있으면 고치는 사람이 그 칸이 있는 줄 모른다
    setMoreOpen(!!(w.note || w.rir));
    // **유산소 줄도 고칠 수 있어야 한다** (2026-11-05). 이 줄이 없으면 고치려고
    // 열었을 때 시간 · 거리가 비어 있고, 그대로 저장하면 「시간이나 거리를
    // 적어주세요」가 뜬다 — 사람은 **고치지도 못하고 왜인지도 모른다**
    {
      const c = cardioOf(w);
      setMinutes(c.minutes != null ? String(c.minutes) : '');
      setDistance(c.km != null ? String(c.km) : '');
    }
    setFinding(false);
    setError('');
    setRecord(null);
    setSameBest(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * 고치기를 끝낸다.
   *
   * `keepDay` — 고친 날에 그대로 서 있는다 (2026-09-18 리뷰에서 잡았다).
   * 어제 것을 고치고 나서 오늘로 돌아가 버리면 **방금 고친 줄이 화면에서 사라진다** —
   * 고쳐졌는지 눈으로 확인할 자리가 없어진다. 「그만두기」로 물릴 때는 오늘로 돌아간다
   * (고치려던 것을 안 고쳤으니 적는 자리로 돌아오는 것이 맞다).
   */
  const stopEditing = ({ keepDay = false } = {}) => {
    setEditingId(null);
    setEditingWas(null);
    if (keepDay) {
      // 고친 날에 서 있는다. 오늘이면 자정 넘김을 다시 따라가게 풀어둔다
      datePicked.current = date !== today;
      setPicked(null);
      setWeight('');
      setSets('');
      setReps('');
      setRowNote('');
      setRir('');
      setWeightR(''); setRepsR(''); setSideOpen(false);
      setError('');
      return;
    }
    datePicked.current = false;
    setDate(today);
    setPicked(null);
    setWeight('');
    setSets('');
    setReps('');
    setMinutes('');
    setDistance('');
    setRowNote('');
    setRir('');
    setWeightR(''); setRepsR(''); setSideOpen(false);
    setError('');
  };

  // **한 번 묻는다.** 지운 기록은 되돌릴 데가 없다 (서버에도 휴지통이 없다)
  const removeRecord = async (w) => {
    const ok = await confirmDialog(
      `「${w.exercise} ${isCardioRow(w)
        ? cardioText(w)
        : `${isBodyweight(w.weight) ? '맨몸' : w.weight + 'kg'} × ${w.sets}×${w.reps}`}」 를 지울까요?

지운 바로 뒤 몇 초 동안만 되돌릴 수 있어요.`,
      { title: '이 줄을 지울까요', confirmText: '지웁니다', danger: true },
    );
    if (!ok) return;
    try {
      await deleteWorkout(w.id);
      if (editingId === w.id) stopEditing();
      // ★ **지운 줄을 그대로 다시 올린다** (2026-11-11). `id` 와 적은 시각은
      // 새것이 된다 — 그래서 몇 초짜리 되돌리기이고, 「보관함」이라고 말하지 않는다
      const body = rowPayload(w);
      toast('지웠어요', 'success', body ? {
        label: '되돌리기', ms: UNDO_MS,
        run: async () => {
          try { await addWorkout(body); toast('되살렸어요'); }
          catch (e) { toast(e.response?.data?.error || '되살리지 못했어요', 'error'); }
        },
      } : null);
    } catch (err) {
      // **서버가 적어 보낸 까닭을 그대로 전한다** (2026-11-13) — 저장소가 그것을
      // 버리고 있어서 계정 막힘 · 429 · 날짜 거부가 전부 이 한 마디로 덮였다
      toast(err.response?.data?.error || '지우지 못했어요', 'error');
    }
  };

  const restRunning = restDeadline != null || restPaused != null;

  return (
    <div>
      {/* ── 머리 ── 쉬는 중이면 남은 시간이 여기 붙는다. 화면을 내려도 안 사라진다 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div className="section-title" style={{ marginBottom: 0, flexGrow: 1 }}>
          <div className="accent-bar" />
          운동
        </div>
        <button
          aria-expanded={showTimer}
          onClick={() => { primeAudio(); setShowTimer((v) => !v); }}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            background: restRunning ? 'var(--accent-dim)' : 'none',
            border: `1px solid ${restRunning ? 'var(--accent)' : 'var(--border-hover)'}`,
            borderRadius: 'var(--radius)', padding: '5px 11px', cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"
            stroke={restRunning ? 'var(--accent)' : 'var(--text-muted)'} strokeWidth="1.8" strokeLinecap="round">
            <circle cx="12" cy="13" r="8" /><path d="M12 9.5V13l2.3 1.6M9 2h6" />
          </svg>
          <span style={{
            fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 14, letterSpacing: 1.5,
            color: restRunning ? 'var(--accent)' : 'var(--text-muted)',
          }}>{restRunning ? <RestLeft /> : '휴식'}</span>
        </button>
      </div>

      {showTimer && <RestTimer />}

      {/* ── 하는 중 ── */}
      {session ? (
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: 1 }}>하는 중</span>
            <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>{session.name}</span>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--accent)' }}>
              {session.done} / {session.total}
            </span>
          </div>

          <div style={{ height: 3, background: 'var(--bg-primary)', marginBottom: 12 }}>
            <div style={{
              width: `${session.total ? (session.done / session.total) * 100 : 0}%`,
              height: 3, background: 'var(--accent)', transition: 'width 0.2s',
            }} />
          </div>

          {/* ── 지금 운동의 세트 칸 ── (2026-09-14 에 만들고 9/19 에 묻힌 것을 되살렸다)
              **목록 위에 둔다** — 세트 사이에 제일 자주 누르는 자리다.
              까닭은 위의 `tapSet` 머리글에 적었다 */}
          {current && (
            <div style={{
              marginBottom: 12, padding: '12px 12px 11px',
              background: 'var(--accent-dim)', border: '1px solid var(--accent)',
              borderRadius: 'var(--radius)',
              display: 'flex', flexDirection: 'column', gap: 9,
            }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{
                  fontSize: 14, color: 'var(--accent)', fontWeight: 600, minWidth: 0,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{current.name}</span>
                {/* 유산소에는 세트가 없다 (2026-11-05) — 세트 단추를 안 그리면서
                    이 머리만 「0 / 4세트」로 남아 있으면 그 자리가 거짓이 된다 */}
                {!itemCardio && (
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)', flexShrink: 0 }}>
                    {setsDone}{plannedSets ? ` / ${plannedSets}` : ''}세트
                  </span>
                )}
              </div>
              {/* ── 유산소에는 세트가 없다 ── (2026-11-05)
                  루틴에 런닝머신이 들어 있으면 이 자리에 **세트 단추**가 떴다 —
                  누르면 「1세트 1회」로 적힌다. 그것이 유산소 칸을 만든 까닭인
                  바로 그 거짓이다. 유산소에는 아래 칸으로 적게 한다 */}
              {itemCardio ? (
                /* ── **그 안내가 거짓이 되는 갈래가 하나 남아 있었다** ── (2026-11-26 · 맵시)
                   깃발을 둘로 가른 것(위 `itemCardio`)으로 세트 단추는 안 뜨는데, 이 줄은
                   「**아래에서** 시간 · 거리로 적습니다」라고 말한다. 그런데 아래 칸은
                   **폼의 깃발**(`cardio`)을 보고 그려진다 — 루틴을 하다 다른 운동을 끼워
                   넣으면 아래는 **세트 칸**이고, 그때 이 줄은 **없는 칸을 가리킨다.**
                   꼴·손·안내 셋이 같은 말을 해야 한다(11/20 의 그 선). 그래서 폼이 그 칸을
                   들고 있을 때만 「아래에서」라고 말하고, 아니면 **무엇을 적고 있는지**를
                   말한다 — 사람이 끼워 넣기를 한 것 자체는 막지 않는다. */
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7 }}>
                  {cardio ? (
                    <>
                      유산소는 세트로 세지 않아요 — 아래에서 <b style={{ color: 'var(--text-secondary)' }}>시간 · 거리</b>로
                      적습니다. 적으면 다음 운동으로 넘어가요.
                    </>
                  ) : (
                    <>
                      <b style={{ color: 'var(--text-secondary)' }}>{current.name}</b>
                      {particle(current.name, '은', '는')} 세트로 세지 않아요.
                      {exercise
                        ? <> 아래 칸은 지금 <b style={{ color: 'var(--text-secondary)' }}>{exercise}</b>
                          {particle(exercise, '을', '를')} 적는 중이에요 — 그것도 그대로 적힙니다.</>
                        : <> 아래 칸이 비어 있어요.</>}
                      {' '}이름을 <b style={{ color: 'var(--text-secondary)' }}>{current.name}</b>
                      {euroJosa(current.name)} 되돌리면 시간 · 거리 칸이 나와요.
                    </>
                  )}
                </div>
              ) : (
                <>
                  <SetChecks done={setsDone} planned={plannedSets} onTap={tapSet} disabled={saving} />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    {plannedSets
                      ? '한 세트 끝낼 때마다 누르세요. 마지막 세트를 누르면 기록하고 다음 운동으로 갑니다.'
                      : '한 세트 끝낼 때마다 누르세요. 다 하면 「여기까지 기록」을 누릅니다.'}
                  </div>
                </>
              )}
              {canFinishEarly && !itemCardio && (
                <button className="btn-primary" disabled={saving} onClick={finishSets}>
                  여기까지 기록 · {setsDone}세트
                </button>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {session.items.map((item, i) => {
              const isNow = i === session.current;
              const done = item.state === 'done';
              const skipped = item.state === 'skip';
              return (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 9,
                  padding: isNow ? '9px 10px' : '7px 10px',
                  background: isNow ? 'var(--accent-dim)' : 'var(--bg-secondary)',
                  border: `1px solid ${isNow ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius)',
                }}>
                  {done ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--success)"
                      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12.5 9.5 18 20 6.5" />
                    </svg>
                  ) : (
                    <span style={{
                      width: 6, height: 6, flexShrink: 0,
                      background: isNow ? 'var(--accent)' : 'none',
                      border: isNow ? 'none' : '1px solid var(--border-hover)',
                    }} />
                  )}
                  <span style={{
                    fontSize: isNow ? 13.5 : 13, flexGrow: 1,
                    color: done || skipped ? 'var(--text-muted)' : isNow ? 'var(--text-primary)' : 'var(--text-secondary)',
                    textDecoration: skipped ? 'line-through' : 'none',
                  }}>{item.name}</span>
                  <span style={{ fontSize: 11, color: isNow ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {done ? '완료' : skipped ? '건너뜀' : item.sets ? `${item.sets}세트` : ''}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            onClick={end}
            className="btn-secondary"
            style={{ width: 'auto', marginTop: 11, padding: '5px 14px', fontSize: 12 }}
          >루틴 끝내기</button>
        </div>
      ) : sessionLoaded && (
        /* ── 시작하는 자리 ──
           예전에는 루틴 화면에서 시작하고 기록 화면으로 건너와야 했다.
           고르는 것도 적는 것도 여기다 */
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="label">무엇을 하시겠어요</div>
          {routines.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10 }}>
              {/* 줄 하나에 **시작**과 **고치기**가 같이 있다. 단추 안에 단추를 넣을 수
                  없어서 줄을 div 로 두고 둘을 나란히 놓는다.
                  고치는 자리는 루틴 화면이다 — 폼을 여기 한 벌 더 그리면 두 벌이 된다 */}
              {routines.slice(0, SHOWN_ROUTINES).map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 9,
                    padding: '4px 4px 4px 12px', background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                  }}
                >
                  <button
                    onClick={() => begin(r.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 9, textAlign: 'left',
                      flexGrow: 1, padding: '6px 0', background: 'none', border: 'none',
                      cursor: 'pointer', fontFamily: 'inherit',
                    }}
                  >
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', flexGrow: 1 }}>{r.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {(r.exercises || []).length}개
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--accent)' }}>시작</span>
                  </button>
                  <button
                    onClick={() => navigate('/routine', { state: { editId: r.id } })}
                    aria-label={`${r.name} 루틴 고치기`}
                    title="루틴 고치기"
                    // 바로 왼쪽이 줄 전체를 덮는 「시작」 단추다 — 과녁이 32 로 좁으면
                    // **고치려다 운동이 시작된다.** 꼴은 32 로 두고 닿는 자리만 44 로
                    // 넓힌다 (`tap-box` · 2026-11-19 · 맵시)
                    className="tap-box"
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      width: 32, height: 32, flexShrink: 0,
                      background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"
                      stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20h4L20 8l-4-4L4 16v4Z" /><path d="M14.5 5.5 18.5 9.5" />
                    </svg>
                  </button>
                </div>
              ))}
              {/* ── **안 보이는 것이 있으면 그렇다고 말한다** ── (2026-10-27)
                  넷만 그리면서 **아무 말도 없었다.** 루틴이 다섯 개 이상인 사람은
                  방금 짠 것이 여기 없으면 사라진 줄 안다. 홈트의 거르개에 적어둔
                  그 자와 같다 — 「좁혀서 안 보이는 것이 있으면 그렇다고 말한다.
                  안 적으면 프로그램이 줄어든 줄 안다」 */}
              {routines.length > SHOWN_ROUTINES && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginTop: 2 }}>
                  짜둔 루틴 {routines.length}개 중 {SHOWN_ROUTINES}개만 보여요 —
                  아래 <b style={{ color: 'var(--text-secondary)' }}>「루틴 짜기」</b>에서 다 볼 수 있어요.
                </div>
              )}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.7 }}>
              {routinesFailed
                ? '루틴을 못 불러왔어요. 아래에서 바로 적으실 수 있습니다.'
                : '짜둔 루틴이 없어요. 아래에서 운동을 골라 바로 적으셔도 됩니다.'}
            </div>
          )}
          <div style={{ display: 'flex', gap: 7 }}>
            <button className="btn-secondary" style={{ flexGrow: 1, fontSize: 12, padding: '9px 0' }}
              onClick={() => navigate('/routine')}>루틴 짜기</button>
            <button className="btn-secondary" style={{ flexGrow: 1, fontSize: 12, padding: '9px 0' }}
              onClick={() => navigate('/homeworkout')}>기능성운동</button>
          </div>
        </div>
      )}

      {/* ── 지금 적는 자리 ── */}
      <div className="card" style={{
        marginBottom: 14,
        borderColor: editingId ? 'var(--warning)' : exercise ? 'var(--accent)' : 'var(--border)',
      }}>
        {/* **고치는 중임을 맨 위에 적는다.** 폼이 새로 적는 것과 같으므로,
            이 말이 없으면 「이 운동 적기」를 눌렀을 때 한 줄이 더 생기는지
            고쳐지는지 알 수 없다. 그만둘 길도 같은 줄에 둔다 */}
        {editingId && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10,
            padding: '8px 10px', background: 'var(--bg-secondary)',
            border: '1px solid var(--border-hover)', borderRadius: 'var(--radius)',
          }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', flexGrow: 1 }}>
              적어둔 줄을 고치는 중
              {editingWas && editingWas !== date && (
                <span style={{ color: 'var(--danger)' }}> · {dayLabel(editingWas)} → {dayLabel(date)} 로 옮깁니다</span>
              )}
            </span>
            <button
              onClick={stopEditing}
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
            >그만두기</button>
          </div>
        )}

        {exercise ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
              <span className="display-sm" style={{ color: 'var(--text-primary)' }}>{exercise}</span>
              {picked && !editingId && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>끼워 넣은 운동</span>
              )}
            </div>

            {/* 지난 기록은 **미리 채우기만 하고 끝내지 않는다.** 무엇을 보고 채웠는지
                적어줘야 오늘 올릴지 말지를 사람이 정한다 */}
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.7 }}>
              {lastRecord ? (
                <>지난번 <span style={{ color: 'var(--text-primary)' }}>
                  {/* 유산소 줄은 **그 줄에 적힌 것**으로 말한다 — 지어내 적어둔 옛
                      줄(1세트 1회)은 옛 모양 그대로 보여준다 */}
                  {isCardioRow(lastRecord)
                    ? cardioText(lastRecord)
                    : <>{isBodyweight(lastRecord.weight) ? '맨몸' : `${lastRecord.weight} kg`} &times; {lastRecord.reps}회</>}
                </span> ({shortDate(lastRecord.date)})</>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>처음 하는 운동이에요</span>
              )}
              {/* ── **무엇의 최고인지 적는다** ── (2026-11-05)
                  최고 기록은 **1RM 으로 환산해서** 고른다(`personalRecord.strengthOf`) —
                  100kg 1회(1RM 100)보다 **80kg 10회(1RM 107)**가 위다. 그런데 이 줄은
                  **「최고 80 kg」**이라고만 적었다 — 100kg 을 들어본 사람이 읽으면
                  거짓이다. **횟수를 같이 적으면** 그것이 환산해 고른 줄임이 보인다
                  (최고 기록 목록 `BestRecords` 는 처음부터 「80kg × 10회」로 적는다) */}
              {best?.weight != null && (
                <> &nbsp;&middot;&nbsp; 최고 기록 <span style={{ color: 'var(--text-primary)' }}>
                  {best.weight} kg &times; {best.reps}회
                </span></>
              )}
            </div>

            {/* ── 이 부위를 마지막으로 언제 했나 · 아프다고 적어둔 곳인가 ── (2026-11-16)

                **축하가 아니라 사실이다.** 그래서 최고 기록 띠가 입는 옷
                (`--accent-dim` 바탕 + `--accent` 네 변 — `PersonalRecordBanner`)을
                입히지 않는다. 운동하다 금색 칸이 뜨면 사람은 **잘했다는 줄 알고
                넘긴다.** 중립 바탕에 **왼쪽 금실 한 줄**만 둔다 — 눈에는 걸리되
                축하로는 안 읽힌다 (11/13 에 맵시가 시안에서 그은 선이다).

                아픈 곳은 **막지 않는다.** 아픈데도 가볍게 하는 날이 있고 이 앱은
                진단하지 않는다(`sorePart.js` 의 「안 하는 것」 넷). 적어둔 것을
                알려줄 뿐이고, 「이 운동 적기」는 그 자리에 그대로 있다 */}
            {view && view.known && (
              <div style={{
                marginBottom: 12, padding: '10px 12px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border)', borderLeft: '2px solid var(--accent-low)',
              }} role="status">
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  {previewLine(view)}
                </div>
                {/* 「그럼 뭘 하지」의 답을 **같은 화면에** 둔다 — 아직 달아 있을 때만 */}
                {elsewhere && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.6 }}>
                    {elsewhere}
                  </div>
                )}
                {soreSay && (
                  <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6, lineHeight: 1.65 }}>
                    {soreSay}
                  </div>
                )}
              </div>
            )}

            {/* ── 다음 한 걸음 ── (2026-11-05)
                **권하는 것일 뿐이다.** 등급도 점수도 아니다 — 이 앱은 몸에 등급을
                안 매긴다(8/25). 그래서 묻는 말투로 적고, 단추를 누르지 않으면
                아무것도 안 바뀐다. 고치는 중에는 안 그린다 — 그 자리는 지난 판이
                아니라 **그 기록**을 다루는 자리다 */}
            {step && !editingId && (
              <div style={{
                marginBottom: 12, padding: '11px 12px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)', border: '1px solid var(--accent-low)',
              }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: 0.5 }}>다음 한 걸음</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 3 }}>
                  <span style={{
                    fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", letterSpacing: 1,
                    fontSize: 25, lineHeight: 1.1, color: 'var(--accent)',
                  }}>{step.body ? step.reps : step.kg}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {step.body
                      ? `회${step.sets ? ` · ${step.sets}세트` : ''}`
                      : `kg × ${step.reps}회${step.sets ? ` · ${step.sets}세트` : ''}`}
                  </span>
                </div>
                {/* ── **권하는 말이 먼저, 뺀 판은 그 뒤** ── (2026-11-11)

                    「왜 그 판을 안 봤나」(지난 일)와 「무엇을 권하나」(지금 할 일)는
                    다른 말이다. 벼림이 한 문장을 둘로 갈라줬고(`stepExcluded`),
                    자리는 여기서 정한다 — 말은 셈이 짓고 화면은 어디에 둘지만 한다.

                    **위가 아니라 아래다.** 위에 두면 카드를 여는 첫 줄이 「뺐어요」가
                    되고, 사람이 **advice 를 보기 전에 빠진 것**부터 읽는다. 주장을
                    먼저, 단서를 뒤에 — 그게 읽는 차례다.

                    한 문장이던 것이 접은 폴더블(280px)에서 **넉 줄 한 덩이**였다
                    (75자 · 769px / 안쪽 폭 236px). 갈라 놓으면 각각 두 줄이고,
                    크기와 색이 다르니 **덩이가 둘로 보인다.** */}
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.7 }}>
                  {stepReason(step)}
                </div>
                {stepExcluded(step) && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.6 }}>
                    {stepExcluded(step)}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn-primary" onClick={fillStep}
                    style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}>이대로 채우기</button>
                  {step.kind === 'up' && (
                    <button type="button" className="btn-secondary" onClick={fillSame}
                      style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}>지난번과 같게</button>
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 7, lineHeight: 1.6 }}>
                  권하는 것일 뿐이에요 — 오늘 컨디션은 사람이 압니다. 칸은 그대로 고칠 수 있어요.
                </div>
              </div>
            )}

            {/* ── 여유를 쓴다 ── (2026-11-25 · 시안 1124 ①)
                적어둔 「몇 개 더 할 수 있었나」를 **센 사실**이다. 권하지 않는다 — 권하는
                자리는 바로 위 「다음 한 걸음」이다. 그래서 **금 테두리를 안 쓴다**(그 카드와
                같은 옷이면 권유로 읽힌다) · 축하가 아니라 최고 기록 배너의 옷도 아니다.
                셈과 말은 `data/rirRoom.js` 가 한다 */}
            {room && !editingId && (
              <div style={{
                marginBottom: 12, padding: '10px 12px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  {rirRoomText(room).head}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.6 }}>
                  {rirRoomText(room).dates}
                </div>
              </div>
            )}

            {/* ── 지난 판 ── (2026-11-05)
                「지난번 80kg」 한 줄만 보였다. 그날 무게를 내려 더 한 것과 드롭으로
                내려간 줄은 **기록 탭으로 나가야** 보였다. 적는 자리에 접어 둔다 —
                세트 칸을 누르는 중에도 그 자리에 있다.
                ★ 「세트 사이」라고 적지 않는다 — 우리가 아는 것은 **줄을 적은
                시각**뿐이다 (`data/pace.js` 가 못 박아둔 말이다) */}
            {lastPlay && lastPlay.lines.length > 0 && !editingId && (
              <div style={{
                marginBottom: 12, borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              }}>
                <button
                  type="button"
                  onClick={() => setOpenLast((v) => !v)}
                  aria-expanded={openLast}
                  style={{
                    width: '100%', minHeight: 40, padding: '9px 12px', background: 'none', border: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                    font: 'inherit', fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer',
                  }}
                >
                  <span>지난 판 · {shortDate(lastPlay.date)}
                    <span style={{ color: 'var(--text-muted)' }}> ({lastPlay.ago})</span>
                    <span style={{ color: 'var(--text-muted)' }}> · {lastPlay.lines.length}줄</span>
                  </span>
                  <span style={{ color: 'var(--accent)', fontSize: 12 }}>{openLast ? '접기' : '펼치기'}</span>
                </button>
                {openLast && (
                  <div style={{ padding: '0 12px 11px' }}>
                    {lastPlay.lines.map((l, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0',
                        borderTop: '1px solid var(--border)', fontSize: 12,
                      }}>
                        <span style={{
                          width: 18, flexShrink: 0, color: 'var(--text-muted)',
                          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
                        }}>{i + 1}</span>
                        <span style={{
                          flexGrow: 1, minWidth: 0,
                          color: l.link === 'drop' ? 'var(--text-muted)' : 'var(--text-primary)',
                        }}>{l.weightText}</span>
                        <span style={{ color: 'var(--text-secondary)', flexShrink: 0 }}>
                          {l.reps != null ? `${l.reps}회` : '-'}{l.sets > 1 ? ` × ${l.sets}세트` : ''}
                        </span>
                        {l.link && (
                          <span style={{
                            flexShrink: 0, fontSize: 11, padding: '0 5px', borderRadius: 'var(--radius)',
                            border: '1px solid var(--border-hover)', color: 'var(--info)',
                          }}>{l.link === 'drop' ? '드롭' : '슈퍼'}</span>
                        )}
                      </div>
                    ))}
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 7, lineHeight: 1.6 }}>
                      세트 합 {lastPlay.totalSets}
                      {lastPlay.span && ` · 첫 줄부터 마지막 줄까지 ${lastPlay.span}`}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── 오늘 무게가 내 1RM 의 몇 %인가 ── (2026-10-05)
                「무엇을 하는 무게인가」만 말하고 **판단은 안 한다** — 가벼운 무게로
                횟수를 채우는 날이 있고, 다치고 돌아온 사람도 있다 */}
            {pct != null && (
              <div style={{
                marginBottom: 12, padding: '9px 12px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  내 최고 1RM <span style={{ color: 'var(--text-primary)' }}>{best.score}kg</span> 의{' '}
                  <strong style={{ color: 'var(--accent)' }}>{pct}%</strong>
                  {zone && <span style={{ color: 'var(--text-muted)' }}> · {zone.label}</span>}
                </div>

                {warmup.length > 0 && (
                  <div style={{ marginTop: 7, paddingTop: 7, borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: 0.5, marginBottom: 4 }}>
                      본세트까지 올라가기
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {warmup.map((w) => (
                        <span key={w.kg} style={{
                          fontSize: 12, padding: '3px 8px', borderRadius: 'var(--radius)',
                          background: 'var(--bg-tertiary)', color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                        }}>
                          {w.bar ? `빈 바 ${w.kg}` : w.kg}<span style={{ color: 'var(--text-muted)' }}>×{w.reps}</span>
                          {/* 올라가는 줄마다 뭘 꽂을지 — 다섯 번을 연달아 암산하던 자리다 */}
                          {w.plates && (
                            <span style={{ color: 'var(--text-muted)', marginLeft: 5 }}>{w.plates}</span>
                          )}
                        </span>
                      ))}
                      <span style={{
                        fontSize: 12, padding: '3px 8px', borderRadius: 'var(--radius)',
                        background: 'var(--accent-dim)', color: 'var(--accent)',
                        border: '1px solid var(--accent)', whiteSpace: 'nowrap',
                      }}>{todayKg} 본세트</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.6 }}>
                      {useBar > 0
                        ? `빈 바는 ${useBar}kg 으로 봤어요.`
                        : (barByName === 'none' ? '덤벨 · 머신 운동으로 봤어요.' : '바가 없는 기구로 봤어요.')}
                      {/* **「양쪽」을 한 번은 말한다** (2026-10-26). 줄에 붙는 원판 숫자는
                          자리가 좁아 「양쪽 」을 떼고 그린다(`25 + 1.25`) — 그러면 그것이
                          한쪽인지 합인지 알 수가 없다. 아래 원판 줄은 「양쪽」이라고
                          적는데 이 자리만 안 적혀 있었다. 틀리면 **두 배를 꽂는다** */}
                      {warmup.some((w) => w.plates) && ' 원판은 양쪽에 꽂는 것이에요.'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── 기구 세팅 ── (2026-09-17)
                기구 앞에서 **매번 다시 맞춘다** — 시트 몇 번, 발판 몇 칸, 그립 어디.
                한두 번 틀리게 맞춘 뒤에야 몸이 기억해내고, 그 사이에 세트 한두 개를 버린다.

                **운동 이름 바로 아래다.** 처음에는 이 카드 위에 따로 뒀는데, 캡처로 빼보니
                **세팅을 먼저 보고 그 다음에 무슨 운동인지 알게 되는** 차례였다 —
                「시트 4번」이 무엇의 시트인지 모르는 채로 먼저 읽힌다.
                기구를 맞추는 일은 무게를 적는 일보다 먼저이되, **어느 운동인지 안 다음**이다 */}
            {/* ── **없다고 적어둔 기구면 그 자리에서 말한다** ── (2026-11-19 · 맵시 · 시안 ③)
                적어두는 자리는 「기구」 화면이고, 그것을 **쓰는 자리가 여기**다 — 적어만
                두고 아무 데서도 안 쓰면 적을 까닭이 없다. 짐에 가서 기구 앞에 선 다음에야
                「아, 여긴 없지」가 되는 것을 **적기 전에** 막는다.
                ★ **권하지 않고 사실만 적는다** — 「대신 이걸 하세요」가 아니라 「같은 부위
                로 이런 게 있어요」다. 고르는 것은 사람이고, 누르면 그 운동으로 **바꿔만**
                준다(적지 않는다). 후보가 없으면(부위를 모르는 이름 등) **줄을 안 그린다** */}
            {없는기구다 && (
              <div
                role="status"
                style={{
                  display: 'flex', gap: 10, alignItems: 'flex-start',
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  borderLeft: '2px solid var(--warning)', borderRadius: 'var(--radius)',
                  padding: '10px 12px', marginBottom: 10,
                }}
              >
                <div style={{ minWidth: 0, flexGrow: 1 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                    <b style={{ color: 'var(--text-primary)' }}>{gym}</b> 에 없다고 적어두신 거예요.
                  </div>
                  {바꿀것.length > 0 && (
                    <>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', margin: '6px 0 5px' }}>
                        같은 부위로 할 수 있는 것 — 누르면 바꿔 드려요
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {바꿀것.map((a) => (
                          <button
                            key={a.이름}
                            type="button"
                            className="btn-secondary"
                            /* 가장 긴 이름이 「스미스머신 인클라인 프레스」(12자)다 —
                               기구 꼬리표까지 붙으면 320px 폰에서 한 줄(219px)을 넘는다.
                               **자르지 않고 접히게** 둔다(무슨 운동인지가 이름이다).
                               `letterSpacing` 은 `Bebas Neue` 용이라 한글에서는 폭만
                               먹는다 — 이 칩에서만 줄인다 (2026-11-19 · 맵시) */
                            style={{
                              fontSize: 12, padding: '7px 11px', letterSpacing: 0.3,
                              lineHeight: 1.45, textAlign: 'left',
                            }}
                            onClick={() => pick(a.이름)}
                          >
                            {a.이름}
                            {a.기구 && (
                              <span style={{ color: 'var(--text-muted)' }}> · {a.기구}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <GymSetting exercise={exercise} />

            {/* 적어둔 것 **전부**로 가는 길 (2026-09-19, 8차에 탭을 걷으면서).
                위 카드는 「지금 이 기구를 어떻게 맞추지」 하나를 말하고, 이 줄은
                「내가 무엇을 적어뒀지」 전부로 간다 — 7차에 탭으로 뒀던 그 질문이다.
                **길은 하나만 둔다**: 탭에도 서랍에도 안 걸고 여기 한 곳이다 */}
            <button
              type="button"
              onClick={() => navigate('/gym')}
              style={{
                background: 'none', border: 0, padding: '0 0 12px', marginTop: -4,
                color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              적어둔 기구 세팅 전부 보기
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent)"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>

            {/* ── 자판을 안 부르고 넣는다 ── (2026-10-15)
                여태 칸 셋 다 치는 것뿐이었다. 그런데 **자판이 화면 아래 1/3 을 먹는다** —
                바로 아래의 원판 안내 · 저장 단추 · 아래 탭바가 그 뒤로 들어간다.
                지난번 80kg 에서 82.5 로 올리는 데 손가락이 다섯 번 갔고, 그게 세트마다다.

                **무게는 2.5kg** (원판 1.25kg 짝 — 바에 꽂는 제일 작은 단위다),
                **횟수는 1회.** 꾹 누르면 이어진다. 칸은 그대로 둬서 이상한 값은
                눌러서 친다 — 자판을 막는 게 아니라 **안 부르게** 하는 것이다.

                세트 수는 ± 를 안 붙였다. 3↔5 처럼 **한 번에 정하는 값**이고,
                칸 셋에 단추가 여섯이면 좁은 폰(360)에서 숫자가 안 보인다. */}
            {/* ── 유산소는 칸이 다르다 ── (2026-11-05)
                무게 · 세트 · 횟수 대신 **시간(분) · 거리(km)**. 둘 중 하나만 적어도
                된다 — 「5km 뛰었다(시간은 안 봤다)」와 「30분 탔다(거리는 안 뜬다)」가
                둘 다 있다. 한쪽을 필수로 걸면 그중 한 사람은 또 지어내야 한다 */}
            {cardio ? (
              <div style={{ marginBottom: 10 }}>
                {/* 유산소도 **같은 류**다 (2026-11-19 · 맵시) — 두 칸을 반반으로 쪼개면
                    320px 폰에서 한 칸이 119px 이고 글 자리가 33px 이라 「120.5」가 잘린다.
                    아래 꼴과 같은 손을 쓴다: 바닥을 깔고 모자라면 줄이 바뀐다 */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: stepFloor(담을자릿수(MINUTES_MAX)), minWidth: 0 }}>
                    <NumberStep
                      id="tr-min" label="시간 분" value={minutes} onChange={setMinutes}
                      step={5} min={1} max={MINUTES_MAX} startAt={5} inputMode="numeric"
                    />
                  </div>
                  <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: stepFloor(담을자릿수(DISTANCE_KM_MAX, 1)), minWidth: 0 }}>
                    <NumberStep
                      id="tr-km" label="거리 km" value={distance} onChange={setDistance}
                      step={0.5} min={0} max={DISTANCE_KM_MAX} startAt={0.5} placeholder="비워도 돼요" inputMode="decimal"
                    />
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 7, lineHeight: 1.6 }}>
                  유산소는 <b style={{ color: 'var(--text-secondary)' }}>시간과 거리</b>로 적어요 —
                  무게 · 세트 · 횟수는 안 적습니다. 둘 중 하나만 적어도 됩니다.
                  {/* 지어내는 것이 아니라 나눗셈이다. 그래도 「평균」이라고 적는다 —
                      걷다 뛰었으면 그 수는 평균이다 */}
                  {paceLabel(minutes, distance) && (
                    <> 지금 적은 것은 평균 <b style={{ color: 'var(--accent)' }}>{paceLabel(minutes, distance)}</b> 예요.</>
                  )}
                </div>
              </div>
            ) : (
            /* ── **적어둔 무게가 좁은 폰에서 안 보였다** ── (2026-11-19 · 맵시 · 주인이 고른 안)
                칸 셋을 `minmax(0, …fr)` 로 나눠 세웠더니 320px 폰에서 무게 칸이 89px 이고,
                그중 **86px 을 ± 와 여백이 먼저 가져가** 글 자리가 **2.7px** 이었다
                (360 → 18.1 · 390 → 29.7 · 430 → 45.1). 「100.5」가 드는 데 33.4px 이니
                **430 아래 전부**에서 적어둔 숫자가 잘렸다.
                ★ **± 를 깎는 길은 접었다** — 320 에서 단추 28 · 여백 0 으로 해도 25.5px 라
                「100.5」가 안 들고, 글자를 150% 로 쓰면 어느 폭에서든 다시 무너진다.
                11/18 의 42→36 이 그 깎기였고 390 만 겨우 살렸다. **다음 손도 그 길로 가지 말 것.**
                그래서 **폭을 숫자로 가르지 않는다**(미디어쿼리 없다). 한 칸의 **바닥**을
                `NumberStep.stepFloor(자릿수)` 로 깔아두면 자리가 모자란 폰에서 **flex 가 알아서
                줄을 바꾼다** — 320 은 [무게] / [횟수 세트], 360·390 은 [무게 횟수] / [세트],
                430 과 PC 는 **지금처럼 한 줄**이고 비율도 `flexGrow` 로 그대로다.
                `ch` 는 브라우저가 그 글꼴의 `0` 폭으로 재는 단위라 **글자를 150% 로 쓰면
                바닥도 같이 자라** 그때도 맞는다 */
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              {/* 자릿수도 **상한에서 센다** — 「999.5」 다섯 자 (2.5 단위라 소수점이 붙는다).
                  ★ **± 칸 둘은 같은 바닥을 쓴다** (2026-11-19 · 정석 제안) — 무게는 다섯 자,
                  횟수는 「1000」 네 자인데 **둘을 따로 재면 같은 종류 칸이 다른 폭**이 되고,
                  좁은 폰에서 횟수만 조금 더 버텨 **한 줄에 어정쩡하게 남는 폭 구간**이 생긴다.
                  그래서 **넓은 쪽으로 맞춘다**(`숫자칸자릿수`). 횟수가 한 자리를 더 받는
                  셈이지만 이 저장소는 같은 거래를 이미 한 번 했다 — `tabular-nums` 를
                  전역으로 걸어 글 속 수까지 고정폭이 되는 것을 받아들이고 떨림을 없앴다.
                  덧으로 PC 에서 무게·횟수가 **다시 같은 폭**이 된다(221/109/221) */}
              <div style={{ flexGrow: 1.35, flexShrink: 1, flexBasis: stepFloor(숫자칸자릿수), minWidth: 0 }}>
                <NumberStep
                  id="tr-w" label="무게 kg" value={weight} onChange={setWeight}
                  step={2.5} min={0} max={WEIGHT_KG_MAX} startAt={2.5} placeholder="맨몸" inputMode="decimal"
                />
              </div>
              <div style={{ flexGrow: 0.8, flexShrink: 1, flexBasis: plainFloor(담을자릿수(SETS_MAX)), minWidth: 0 }}>
                <label className="label" htmlFor="tr-s">세트</label>
                {/* **테두리를 건다** (2026-10-31). 칸 셋 중 이것만 ± 가 없어
                    `NumberStep` 을 안 쓰는데, 그러면서 `min`·`max` 도 안 받고
                    있었다 — 옆의 무게·횟수는 들고 있다 */}
                <input id="tr-s" className="input" type="number" inputMode="numeric"
                  min="1" max={SETS_MAX} value={sets}
                  onChange={(e) => setSets(e.target.value)} style={{ textAlign: 'center' }} />
              </div>
              {/* 무게와 **같은 바닥**이다 (위 ★ 의 까닭) — 상한은 「1000」 네 자다 */}
              <div style={{ flexGrow: 1.35, flexShrink: 1, flexBasis: stepFloor(숫자칸자릿수), minWidth: 0 }}>
                <NumberStep
                  id="tr-r" label="횟수" value={reps} onChange={setReps}
                  step={1} min={1} max={REPS_MAX} startAt={1} inputMode="numeric"
                />
              </div>
            </div>
            )}

            {/* ── 한쪽씩 하는 운동 ── (2026-11-19 · 시안 1119 ①)
                **없는 것이 기본이다.** 안 쓰는 사람에게 칸 둘이 늘면 적는 일이 느려지므로
                한 줄로 접어 둔다 — 그리고 **비우면 담기는 줄이 지금과 같다**(서버가 좌우가
                같으면 칸을 안 만든다). 바닥은 위 칸 셋과 **같은 `stepFloor`** 라, 320 에서는
                [무게 왼][무게 오] / [횟수 왼][횟수 오] 로 저절로 떨어진다 */}
            {!cardio && (!sideOpen ? (
              <button
                type="button"
                onClick={() => setSideOpen(true)}
                aria-expanded={false}
                style={{
                  background: 'none', border: 'none', padding: 0, marginBottom: 10,
                  color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >+ 오른쪽이 다릅니다 (한쪽씩 하는 운동)</button>
            ) : (
              <div style={{ marginBottom: 10 }}>
                {/* ── **펼친 뒤 닫는 길이 없었다** ── (2026-11-19 · 맵시)
                    여는 단추는 펼치면 사라지고 접는 길이 아무 데도 없었다 — 잘못
                    누른 사람은 **칸 둘을 계속 보며 적어야** 한다. 그리고 닫을 때는
                    적은 것을 **비워야** 한다: 칸만 숨기고 값을 들고 있으면 안 보이는
                    값이 저장되고, 그것은 **화면이 거짓말을 하는 것**이다 */}
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <div className="label" style={{ marginBottom: 5 }}>오른쪽 — 비우면 왼쪽과 같아요</div>
                  <button
                    type="button"
                    onClick={() => { setSideOpen(false); setWeightR(''); setRepsR(''); }}
                    aria-expanded
                    style={{
                      marginLeft: 'auto', flexShrink: 0, background: 'none', border: 'none',
                      padding: '2px 0', color: 'var(--text-muted)', fontSize: 11,
                      cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline',
                    }}
                  >접기</button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: stepFloor(숫자칸자릿수), minWidth: 0 }}>
                    <NumberStep
                      id="tr-wr" label="오른쪽 무게 kg" value={weightR} onChange={setWeightR}
                      step={2.5} min={0} max={WEIGHT_KG_MAX} startAt={2.5} placeholder="맨몸" inputMode="decimal"
                    />
                  </div>
                  <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: stepFloor(숫자칸자릿수), minWidth: 0 }}>
                    <NumberStep
                      id="tr-rr" label="오른쪽 횟수" value={repsR} onChange={setRepsR}
                      step={1} min={1} max={REPS_MAX} startAt={1} inputMode="numeric"
                    />
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  세트는 하나예요 — 양쪽을 한 세트로 셉니다
                </div>
              </div>
            ))}

            {/* ── 바에 뭘 꽂나 ── (2026-10-05)
                100kg 을 치려면 양쪽에 25+15. **매 세트 머리로 하던 계산**이다.
                경쟁 앱은 거의 다 갖고 있고 우리만 없었다.

                **한쪽 것만 적는다** — 「양쪽에 25+15」라고 말해야지 총 개수를 적으면
                바 앞에서 다시 나눠야 한다 (`data/plateMath.js` 머리글). */}
            {todayKg > 0 && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                marginBottom: 10, padding: '7px 11px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', flexGrow: 1, minWidth: 0 }}>
                  {useBar === 0
                    ? (barByName === 'none'
                      ? '덤벨 · 머신 운동이라 꽂을 원판이 없어요'
                      : '덤벨 · 머신 — 꽂을 원판이 없어요')
                    : (plateText(todayKg, useBar) || `${useBar}kg 바보다 가벼워요`)}
                </span>
                {/* 헬스장마다 바가 다르다. 한 번 고르면 이 기기에 남는다.
                    **운동 이름이 기구를 말해주면 안 그린다** — 덤벨컬 앞에서 바를
                    고르게 해놓으면 그 고른 값이 다음 벤치프레스까지 따라간다
                    (그것이 2026-10-22 에 고친 버그다) */}
                {barByName !== 'none' && (
                <select
                  value={barKg}
                  onChange={(e) => changeBar(Number(e.target.value))}
                  aria-label="바 무게"
                  style={{
                    background: 'var(--bg-tertiary)', color: 'var(--text-secondary)',
                    border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    fontSize: 11, padding: '3px 6px', fontFamily: 'inherit', flexShrink: 0,
                  }}
                >
                  {BARS.map((b) => <option key={b.kg} value={b.kg}>{b.label}</option>)}
                </select>
                )}
              </div>
            )}

            {/* 목소리로 적기 (2026-09-16). **폼을 채우는 데까지**만 한다 —
                헬스장은 시끄럽고 알아듣기는 틀린다. 곧바로 저장하면 틀린 기록이
                조용히 쌓이고, 그러면 이 앱의 모든 숫자를 못 믿게 된다.
                알아듣기가 안 되는 브라우저에서는 단추가 아예 안 나온다 */}
            <div style={{ marginBottom: 10 }}>
              {/* ── 유산소에서는 목소리 단추를 안 그린다 ── (2026-11-05)
                  목소리는 **무게 · 세트 · 횟수**를 듣는다(`data/voiceLog.js`).
                  유산소 칸에서는 그 셋이 화면에 없어서, 눌러 말해도 **아무 일도
                  안 일어난 것처럼** 보인다 — 없는 단추보다 나쁘다 */}
              {voiceLog && !cardio && <VoiceSet onFill={(v) => {
                // 안 들은 칸은 그대로 둔다. 비우면 지난 기록으로 채워둔 값이 날아간다
                if (v.weight !== null) setWeight(v.weight === '맨몸' ? '' : String(v.weight));
                if (v.reps !== null) setReps(String(v.reps));
                if (v.sets !== null) setSets(String(v.sets));
                setError('');
              }} />}

              {/* ── 횟수를 세어준다 (2026-09-30) ──
                  목소리로 적기와 **같은 성격**이라 같은 자리에 둔다 — 둘 다 칸을
                  채워주는 도구고, 저장은 사람이 누른다. 폰을 옆에 세워두면 관절이
                  접혔다 펴지는 것을 세서 횟수 칸에 넣는다 (계산은 `data/repCount.js`).
                  **셀 수 없는 운동에는 단추를 안 낸다** — 플랭크 옆에 「세어줄까요」가
                  있으면 눌러보고 0 을 보게 된다 (`cannotCount` 가 가른다) */}
              {picked && !cannotCount(picked) && (
                <button
                  className="btn-secondary"
                  onClick={() => setCountOpen(true)}
                  style={{ width: '100%', minHeight: 40, marginTop: 8, fontFamily: 'inherit', fontSize: 12, cursor: 'pointer' }}
                >횟수를 세어줄까요? (폰을 옆에 두세요)</button>
              )}
            </div>

            {/* ── 어느 날 것인가 ── (2026-09-18)
                **접혀 있다.** 오늘을 적는 사람은 여기를 볼 일이 없어야 한다 —
                한 줄이 늘면 매일 한 번씩 읽어야 하는 것이 한 줄 늘어난다.
                오늘이 아니면 펴진 채로 있고, 무슨 날인지 글자로 적힌다 */}
            {(isToday && !pickDay && !editingId) ? (
              <button
                onClick={() => setPickDay(true)}
                style={{
                  background: 'none', border: 'none', padding: 0, marginBottom: 10,
                  color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >지난 날짜에 적기</button>
            ) : (
              <div style={{ marginBottom: 10 }}>
                <div className="label">어느 날 한 것</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
                  {[today, yesterday].map((d) => (
                    <button
                      key={d}
                      className="btn-secondary"
                      aria-pressed={date === d}
                      onClick={() => { datePicked.current = true; setDate(d); }}
                      style={{
                        width: 'auto', padding: '6px 13px', fontSize: 12,
                        ...(date === d ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' } : null),
                      }}
                    >{dayLabel(d)}</button>
                  ))}
                  <input
                    className="input"
                    type="date"
                    value={date}
                    max={today}
                    /* **아래 테두리도 있다** — `max` 만 걸면 연도를 직접 칠 수 있어서
                       2026 대신 1026 이 들어간다. 한 번 들어간 줄은 1년 벽 · 달력 ·
                       이어온 주에 계속 남는다 (서버도 같은 값으로 막는다).
                       **그 날짜는 한 자리에서 온다** (`data/useRecordDate.js`,
                       2026-10-31에 고쳤다) — 10/21 에 「칸마다 적지 않는다」고 묶은
                       자리인데 **이 화면만 제 글자로 적고 있었다.** 이 화면은 그 훅을
                       안 쓰지만(제 `datePicked` 를 든다) **벽은 같은 데서 와야 한다** */
                    min={MIN_RECORD_DAY}
                    aria-label="다른 날"
                    onChange={(e) => {
                      // 빈 값으로 오면 무시한다 — 달력을 열었다 닫기만 해도 빈 값이 온다.
                      // 그대로 받으면 날짜 없는 기록을 보내게 된다
                      if (!e.target.value) return;
                      datePicked.current = true;
                      setDate(e.target.value);
                    }}
                    style={{ width: 'auto', flexGrow: 1, minWidth: 130, padding: '6px 10px', fontSize: 12 }}
                  />
                </div>
                {!isToday && (
                  <div style={{ fontSize: 11, color: 'var(--warning)' }}>
                    오늘이 아닌 {dayLabel(date)} 자리에 적습니다
                  </div>
                )}
              </div>
            )}

            {/* ── 한 줄 메모 · 여유 횟수 ── (2026-11-18 · 시안 1118b ⑧ ①)
                지난번 메모는 **늘 보인다**(다음에 읽히라고 적은 말이다). 적는 칸은 접어 둔다 */}
            {lastNote && !editingId && (
              <div style={{
                fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8,
                borderLeft: '2px solid var(--accent)', paddingLeft: 9, lineHeight: 1.5,
              }}>
                <span style={{ color: 'var(--text-muted)' }}>지난번 메모 · {shortDate(lastNote.date)}</span>
                <div style={{ overflowWrap: 'anywhere' }}>{lastNote.note}</div>
              </div>
            )}
            {!moreOpen ? (
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={false}
                style={{
                  background: 'none', border: 'none', padding: 0, marginBottom: 10,
                  color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >{cardio ? '+ 메모' : '+ 메모 · 몇 개 더 할 수 있었나'}</button>
            ) : (
              <div style={{ marginBottom: 10 }}>
                {/* 유산소 줄에는 여유 횟수가 없다 — 세트가 없다 */}
                {!cardio && (
                  <>
                    <div className="label" id="rir-label">몇 개 더 할 수 있었나요?</div>
                    <div role="radiogroup" aria-labelledby="rir-label" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 9 }}>
                      {RIR_VALUES.map((v) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={rir === v}
                          className="btn-secondary"
                          // 한 번 더 누르면 푼다 — 「안 적기」 단추를 따로 두지 않는다
                          onClick={() => setRir((cur) => (cur === v ? '' : v))}
                          style={{
                            width: 'auto', padding: '6px 13px', fontSize: 12,
                            ...(rir === v ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' } : null),
                          }}
                        >{v === '0' ? '0 · 끝까지' : v === '1~2' ? '1~2개' : '3개 이상'}</button>
                      ))}
                    </div>
                  </>
                )}
                <input
                  className="input"
                  value={rowNote}
                  onChange={(e) => setRowNote(e.target.value)}
                  maxLength={WORKOUT_NOTE_MAX}
                  placeholder="한 줄 메모 (예: 그립 넓게)"
                  aria-label="이 줄 메모"
                  style={{ marginBottom: 4 }}
                />
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {rowNote.length}/{WORKOUT_NOTE_MAX}자 · 다음에 이 운동을 열면 위에 떠요
                </div>
              </div>
            )}

            {error && (
              <div role="alert" style={{ fontSize: 12, color: 'var(--danger)', marginBottom: 10 }}>{error}</div>
            )}

            {/* 지금 적는 줄이 앞 줄과 이어진 것이라는 표시. 눌러놓고 잊지 않게 띄워둔다 */}
            {nextLink && !editingId && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9,
                padding: '7px 11px', borderRadius: 'var(--radius)',
                background: 'var(--accent-dim)', border: '1px solid var(--accent)',
              }}>
                <span style={{ fontSize: 12, color: 'var(--accent)', flexGrow: 1 }}>
                  {nextLink === 'drop' ? '드롭세트로 이어 적는 중' : '슈퍼세트로 이어 적는 중'}
                  <span style={{ color: 'var(--text-muted)' }}> · 앞 줄과 묶여 보여요</span>
                </span>
                <button
                  type="button"
                  onClick={() => setNextLink(null)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--text-muted)', fontSize: 12, padding: 2, fontFamily: 'inherit',
                  }}
                >그만</button>
              </div>
            )}

            {/* **괄호를 쓴다** — `onClick={save}` 로 두면 리액트가 클릭 사건을
                `over` 자리에 넘긴다 (2026-10-21에 `over` 를 붙이면서) */}
            <button className="btn-primary" disabled={saving} onClick={() => save()}>
              {saving
                ? (editingId ? '고치는 중…' : '적는 중…')
                : editingId ? '이대로 고치기' : isToday ? '이 운동 적기' : `${dayLabel(date)} 자리에 적기`}
            </button>

            {/* 고치는 중에는 **운동을 바꾸거나 건너뛰지 않는다.** 그 줄이 어느 운동이었는지가
                고치는 일의 전제다 — 이름을 바꾸려면 지우고 새로 적는 것이 맞다 */}
            {!editingId && (
              <div style={{ display: 'flex', gap: 7, marginTop: 9 }}>
                <button className="btn-secondary" style={{ flexGrow: 1, fontSize: 12, padding: '8px 0' }}
                  onClick={() => setFinding((v) => !v)}>
                  {finding ? '닫기' : '운동 바꾸기'}
                </button>
                {(current || picked) && (
                  <button className="btn-secondary" style={{ flexGrow: 1, fontSize: 12, padding: '8px 0' }}
                    onClick={skip}>{picked ? '물리기' : '건너뛰기'}</button>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="label">무슨 운동을 하셨나요</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 10 }}>
              이름을 찾아 고르면 지난 기록이 저절로 채워집니다.
            </div>
            <button className="btn-primary" onClick={() => setFinding(true)}>운동 찾기</button>
          </>
        )}

        {/* ── 쉬지 않고 이어가기 ── (2026-10-05, 리뷰에서 자리를 바로잡았다)
            **폼 바깥이다.** 안에 두면 절대 안 나왔다 — `save()` 가 끝에서
            `setPicked(null)` 을 하므로 적고 나면 `exercise` 가 빈 문자열이 되고,
            폼 전체(`{exercise ? …}`)가 접히면서 이 단추도 같이 사라졌다.
            루틴 중에는 `advance` 가 다음 운동으로 넘겨서 또 사라졌다.

            그래서 **지금 고른 운동이 아니라 방금 적은 것**(`justSaved`)만 본다.
            누르면 그 운동을 다시 고른 상태로 되돌린다 */}
        {justSaved && !editingId && !nextLink && isToday && !finding && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
              방금 적은 <span style={{ color: 'var(--text-secondary)' }}>{justSaved.exercise}</span> 에 쉬지 않고 이어가기
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              {justSaved.kg > 0 && dropSets(justSaved.kg).length > 0 && (
                <button
                  className="btn-secondary"
                  style={{ flex: 1, fontSize: 12 }}
                  onClick={() => {
                    const next = dropSets(justSaved.kg)[0];
                    // 지난 기록이 이 무게를 덮지 않게 한 번 비켜달라고 표시해둔다
                    linkValues.current = true;
                    setPicked(justSaved.exercise);       // 폼을 그 운동으로 되돌린다
                    setNextLink('drop');
                    setWeight(String(next.kg));
                    setSets('1');
                    setReps(String(justSaved.reps || ''));
                    // **돌던 휴식을 멈춘다.** 본세트를 적을 때 타이머가 켜졌는데,
                    // 드롭세트는 쉬지 않고 바로 가는 것이다 — 켜둔 채로 두면
                    // 화면이 하라는 것과 반대로 말한다
                    useRestTimerStore.getState().stop();
                    setShowTimer(false);
                    setJustSaved(null);
                    toast(`${next.kg}kg 으로 내렸어요 — 쉬지 말고 못 들 때까지`);
                  }}
                >드롭세트 {dropSets(justSaved.kg)[0].kg}kg</button>
              )}
              <button
                className="btn-secondary"
                style={{ flex: 1, fontSize: 12 }}
                onClick={() => {
                  setNextLink('super');
                  useRestTimerStore.getState().stop();
                  setShowTimer(false);
                  setJustSaved(null);
                  setFinding(true);
                }}
              >슈퍼세트</button>
            </div>
          </div>
        )}

        {/* **찾는 자리가 이 화면 안에 있다.** 예전에는 이름이 생각 안 나면 운동 검색
            화면으로 나갔다 들어와야 했다 — 적으려던 것을 도중에 끊는 셈이었다 */}
        {finding && (
          <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            {/* **자주 하는 것** — 그 사람 기록에서 많이 한 순. 하나도 없으면
                (처음 온 사람) 이 칸을 **아예 안 그린다** */}
            {often.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  자주 하는 것
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {often.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: 12, padding: '6px 11px' }}
                      onClick={() => pick(n)}
                    >{n}</button>
                  ))}
                </div>
              </div>
            )}
            <ExerciseFinder onPick={pick} pickLabel="이걸로" autoFocus compact initialQuery={enteredPart} />
          </div>
        )}
      </div>

      {/* 최고 기록을 넘겼을 때만 뜬다. **기록 화면이 쓰던 그 배너를 그대로 쓴다** —
          같은 일을 두 벌로 그리면 한쪽만 고치는 날이 온다 */}
      {/* **낭독기에도 들리게** (2026-11-12) — 두 띠 다 소리 없이 나타났다. 늘 그려 두는
          자리에 `role="status"` 를 건다(나타나는 것에 걸면 읽지 않는 낭독기가 있다) */}
      <div role="status" aria-live="polite">
        <PersonalRecordBanner record={record} onClose={() => setRecord(null)} />
        <SameWeightBanner best={sameBest} today={today} onClose={() => setSameBest(null)} />
      </div>

      {/* ── 그 날 적은 것 ── 목록은 위에서 고른 날을 따라간다 */}
      <div className="section-title">
        <div className="accent-bar" />
        {isToday ? '오늘 적은 것' : `${dayLabel(date)} 에 적은 것`}
        {dayList.length > 0 && (
          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)', fontFamily: "'Barlow', 'BI Sans KR', sans-serif", letterSpacing: 0 }}>
            {dayList.length}개
          </span>
        )}
      </div>

      {dayList.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7 }}>
          {isToday
            ? '아직 없어요. 위에서 한 개 적으면 여기 쌓입니다.'
            : `${dayLabel(date)} 에 적은 것이 없어요.`}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {dayList.map((w, i) => {
            const b = linkBoundary;     // 줄 사이를 묶을지 미리 정해둔 표 (위 useMemo)
            const mergedBelow = b[i];       // 나와 아래 줄이 한 덩어리다
            const mergedAbove = b[i - 1];   // 나와 위 줄이 한 덩어리다
            return (
            <div key={w.id} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px',
              background: 'var(--card-bg)',
              border: `1px solid ${editingId === w.id ? 'var(--warning)' : 'var(--border)'}`,
              borderLeft: (mergedBelow || mergedAbove) ? '2px solid var(--accent)' : undefined,
              borderBottom: mergedBelow ? 'none' : undefined,
              borderBottomLeftRadius: mergedBelow ? 0 : undefined,
              borderBottomRightRadius: mergedBelow ? 0 : undefined,
              borderTopLeftRadius: mergedAbove ? 0 : undefined,
              borderTopRightRadius: mergedAbove ? 0 : undefined,
              marginBottom: mergedBelow ? -7 : undefined,
              boxShadow: 'var(--card-edge)', borderRadius: 'var(--radius)',
              opacity: w.pending ? 0.7 : 1,
            }}>
              {w.link && (
                <span className="badge badge-accent" style={{ flexShrink: 0 }}>
                  {w.link === 'drop' ? '드롭' : '슈퍼'}
                </span>
              )}
              {/* 이름 아래에 **여유 · 메모** 한 줄 (2026-11-18). 없으면 줄 모양이 그대로다 */}
              <div style={{ flexGrow: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{w.exercise}</div>
                {(w.rir || w.note || 오른쪽글(w)) && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                    {/* ── **오른쪽 값은 이름 줄이 아니라 이 줄에 적는다** ── (2026-11-19 · 맵시)
                        값 칸(오른쪽 끝)에 `22.5/20 × 3×10/8 왼/우` 로 넣으면 320px 폰에서
                        그 칸이 **124px** 을 가져가고, 단추 둘(60) · 틈(24) 을 빼면 **이름에
                        46px** 만 남는다 — 「벤치프레스」(65px)가 **두 줄로 접힌다.**
                        이 줄은 이미 긴 글을 받게 만들어 둔 자리다(`overflowWrap: anywhere`).
                        여기서는 **짧은 꼬리표(`왼/우`) 없이 제대로** 적을 수 있다 */}
                    {오른쪽글(w) && <span>{오른쪽글(w)}</span>}
                    {오른쪽글(w) && (w.rir || w.note) && ' · '}
                    {w.rir && <span>여유 {w.rir}</span>}
                    {w.rir && w.note && ' · '}
                    {w.note && <span>{w.note}</span>}
                  </div>
                )}
              </div>
              {w.failed && (
                <span style={{ fontSize: 11, color: 'var(--danger)' }}>못 올림</span>
              )}
              {w.pending && !w.failed && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>이 기기에</span>
              )}
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {isCardioRow(w)
                  ? cardioText(w)
                  /* 한쪽씩 적은 줄의 **오른쪽 값은 이름 아래 줄**에 있다 (위 `오른쪽글`).
                     이 칸에 같이 넣으면 이름 자리가 46px 로 줄어 **이름이 접힌다**
                     (2026-11-19 · 맵시가 폭을 재고 옮겼다) */
                  : <>{isBodyweight(w.weight) ? '맨몸' : `${w.weight}`} &times; {w.sets}&times;{w.reps}</>}
              </span>

              {/* ── 고치기 · 지우기 ── (2026-09-18)
                  **글자가 아니라 그림으로 둔다** — 줄마다 「고치기 · 지우기」를 적으면
                  기록 스무 줄에 같은 말이 마흔 번 적힌다.
                  **보이는 꼴은 30px 이고 닿는 자리는 44px 다** (`tap-box`) — 이 줄은
                  「36px 를 지킨다」고 적어뒀는데 값은 처음부터 30 이었다. 글과 값이
                  갈린 자리였다 (2026-11-19 · 맵시).
                  못 올린 줄도 고치고 지울 수 있다 — 줄에 세워둔 것은 스토어가 알아서
                  기기 안에서 고친다(`isLocalId`) */}
              <button
                onClick={() => startEditing(w)}
                aria-label={`${w.exercise} 고치기`}
                title="고치기"
                className="tap-box"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 30, height: 30, flexShrink: 0, marginLeft: 2,
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"
                  stroke={editingId === w.id ? 'var(--warning)' : 'var(--text-muted)'}
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20h4L20 8l-4-4L4 16v4Z" /><path d="M14.5 5.5 18.5 9.5" />
                </svg>
              </button>
              <button
                onClick={() => removeRecord(w)}
                aria-label={`${w.exercise} 지우기`}
                title="지우기"
                className="tap-box"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 30, height: 30, flexShrink: 0,
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"
                  stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" />
                </svg>
              </button>
            </div>
            );
          })}
        </div>
      )}

      {/* ── 횟수 세기 (2026-09-30) ──
          위를 덮는다. **세고 나서 숫자만 가져온다** — 영상은 아무 데도 안 남는다.
          저장은 여기서 하지 않는다: 목소리로 적기와 같은 규칙이다(칸만 채우고
          저장은 사람이 누른다). 알아듣기가 틀릴 수 있는 것과 같은 까닭이다 */}
      {countOpen && picked && (
        <RepCounter
          exercise={picked}
          onDone={(n) => {
            setCountOpen(false);
            if (n > 0) { setReps(String(n)); setError(''); }
          }}
          onClose={() => setCountOpen(false)}
        />
      )}
    </div>
  );
}
