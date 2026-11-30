import { useRefreshTick } from '../store/refreshStore';
import { onEnterSpace } from '../data/pressKey';
// 「가장 최근」을 고르는 손 — 앞날 줄을 빼고 고른다 (2026-11-05)
import { latestInbody } from '../data/inbodyLatest';
import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';
import { useWorkoutStore } from '../store/workoutStore';
import { useInbodyStore } from '../store/inbodyStore';
import { useRoutineSessionStore } from '../store/routineSessionStore';
import { toast } from '../components/Toast';
import { LogoMark, LogoWord } from '../components/Logo';
import WeeklyReport from '../components/WeeklyReport';
import HomeSearch from '../components/home/HomeSearch';
import TodayCard from '../components/home/TodayCard';
import GoalCard from '../components/home/GoalCard';
import { useGoalStore } from '../store/goalStore';
import { weekProgress, weekLine, hasGoal } from '../data/goal';
import { dateKey, upToToday, longDayOf, atDay } from '../data/dateKey';
import { useToday } from '../data/useToday';
import { daysBetween } from '../data/personalRecord';
import { buildHeat } from '../data/bodyHeat';
// ── **아픈 곳을 홈도 안다** ── (2026-11-03)
//
// 「서랍 → 부위」에서 아픈 곳을 적어두면 그 화면은 그 말을 제대로 쓴다
// (「가슴 · 등을 권해요 · **어깨는 빼뒀어요**」 — `sorePart.restAdvice`).
// 그런데 **홈은 그 말을 몰라서** 아픈 어깨를 「12일째 식어 있습니다」로 **권했다.**
// 사람이 적어둔 것을 앱이 안 듣고 있던 자리다.
//
// **권하는 자를 새로 만들지 않는다** — 그 화면이 쓰는 것을 그대로 부른다.
// 아픈 곳을 빼고 **식은 차례는 몸 지도와 같은 것**을 쓰고, **뺀 것을 같이 돌려준다**
// (「왜 어깨가 안 보이는지 화면이 말해야 한다」 — 그 자리에 그렇게 적혀 있다).
import { restAdvice } from '../data/sorePart';
import { readSore } from '../data/soreLocal';
import { buildSummary } from '../data/sessionSummary';
import { showFinish } from '../components/SessionFinish';
import { mondayOf, weekKeys } from '../data/weeklyReport';
import NavIcon from '../components/NavIcon';
// **들어오자마자 사람 앞에 서는 기능 지도** (2026-11-30 · 맵시 · 주인 지시).
// 처음 들어온 사람에게 한 번만 뜬다 — 「봤다」는 사람의 것이라 로그아웃하면 지워진다
import GuideModal from '../components/GuideModal';
import { 안내봤나 } from '../data/appGuide';
// 몸 그림 조각과 칠은 **한 자리에서** 온다 (2026-10-31) — 여기가 제 것을 들고 있었다
import { FRONT, HEAD, SKIN, SKIN_EDGE, VIEWBOX, heatPaint } from '../components/bodyShapes';

import { particle } from '../data/particle';
// 홈.
//
// 매일 여는 화면인데 **오늘 뭘 할지는 아무 데도 없었다.** 위에서부터 로고 · 검색 ·
// 오늘의 요약 · 통계 셋 · 주간 달력 · 주간 요약 · 빠른 이동 여러 덩어리가
// 순서 없이 쌓여 있었다. 다시 짜면서 세 가지를 바꿨다.
//
// **1. 하던 것을 안다.** 루틴을 시작해두고 홈에 오면 진행표가 기록 화면에만 있어서
// 홈은 「아직 오늘 운동 기록이 없어요」라고 했다. 시작해둔 사람에게 시작하라고 하고
// 있었다. 이제 홈도 `/routine-session` 을 보고 「이어서 하기」를 맨 위에 준다.
//
// **2. 같은 주를 세 번 그리지 않는다.** 통계의 「이번 주 n/7」, 주간 달력,
// 주간 요약의 「운동한 날」이 전부 같은 수였다. WeeklyReport 에는 「같은 주를 두 번
// 안 그린다」고 주석까지 적혀 있는데 그 위의 통계 상자가 세 번째였다. 상자를 걷어냈다.
//
// **3. 아래 탭바를 다시 그리지 않는다.** 「빠른 이동」 일곱 칸 중 기록 · 인바디 ·
// 루틴은 아래 탭바에 늘 떠 있다 — 한 번에 닿는 것을 홈에서 또 그릴 이유가 없다.
// 두 번 눌러야 하는 더보기 안의 것만 남겼다 (빠져 있던 운동 알림을 넣었다).

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

// **「바로 가기」 격자를 걷었다** (5차 리모델링, 2026-09-04).
//
// 4차에 이미 절반을 걷었다 — 일곱 칸 중 기록 · 인바디 · 루틴은 아래 탭바에 늘 떠
// 있어서 홈에서 또 그릴 이유가 없었다. 그런데 남은 여섯도 같은 문제였다.
// 히스토리는 이제 탭바의 「기록」이고, 측정은 「몸」 안에, 운동 검색은 「운동」 안에
// 있다. 남는 셋(기능성운동 · 운동 알림 · 고객센터)만 두려고 격자 한 판을 그리면,
// **길이 세 벌**이 된다 — 탭바 · 더보기 · 홈 격자.
//
// 홈은 「오늘 무엇을 하면 되는가」 하나만 말한다. 가는 길은 탭바와 서랍이 맡는다.

// 이 날짜 이후로 인바디를 안 적었으면 한 번 짚어준다
const INBODY_STALE_DAYS = 14;

function SectionTitle({ id, children }) {
  return (
    <div className="section-title" id={id} style={{ scrollMarginTop: 16 }}>
      <div className="accent-bar" />
      {children}
    </div>
  );
}

// 최근 체중 한 줄.
//
// 예전에는 36px 통계 상자에 「최근 체중」 하나가 들어 있었고, 기록이 없으면 `-` 를
// 크게 띄웠다. 없는 것을 크게 띄우는 자리는 없앤다 — 기록이 없으면 안 그린다.
// `today` 를 **받는다** (2026-11-17) — 아래 `gap` 이 `dateKey()` 로 **또 다른
// 시계**를 읽었다. 이 화면은 `useToday` 로 자정을 따라가므로, 어긋나는 순간
// 「오늘 잰 체중」이 「1일 전」으로 적힌다 (셈이 `daysBetween(잰 날, 오늘)` 이다)
function BodyLine({ records, onGo, today = dateKey() }) {
  if (!records || records.length === 0) return null;
  // **앞날 줄은 「최근」이 아니다** (2026-11-05). 서버는 인바디 날짜를 하루 넉넉하게
  // 받고(시차 · 자정 무렵) 목록은 날짜 내림차순이라, `records[0]` 이 **아직 안 잰
  // 값**이 될 수 있었다 — 그러면 이 카드가 그 값을 크게 적고 날 수가 「-1일 전」이 된다
  // 앞날의 경계도 이 화면의 오늘이다 (2026-11-17)
  const { latest, prev } = latestInbody(records, today);
  if (!latest) return null;
  const gap = daysBetween(latest.date, today);
  const delta = prev != null && latest.weight != null && prev.weight != null
    ? Number((latest.weight - prev.weight).toFixed(1))
    : null;
  const stale = gap !== null && gap >= INBODY_STALE_DAYS;

  return (
    // 눌리는 카드는 단추처럼 다뤄야 한다 — 안 그러면 자판만 쓰는 사람은 닿을 수가 없다
    <div
      className="card clickable"
      role="button"
      tabIndex={0}
      onClick={() => onGo(stale)}
      onKeyDown={onEnterSpace(() => { onGo(stale); })}
      style={{
      marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
        <span className="label" style={{ marginBottom: 0 }}>최근 체중</span>
        <span style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 22, letterSpacing: 1.5, color: 'var(--accent)' }}>
          {latest.weight}kg
        </span>
        {delta !== null && delta !== 0 && (
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            지난 기록보다 {delta > 0 ? '+' : ''}{delta}kg
          </span>
        )}
      </div>
      <div style={{ fontSize: 12, color: stale ? 'var(--warning)' : 'var(--text-muted)', flexShrink: 0, textAlign: 'right' }}>
        {gap === 0 ? '오늘' : gap !== null ? `${gap}일 전` : ''}
        {stale && <><br />기록하러 가기 ›</>}
      </div>
    </div>
  );
}

// ── 오늘 할 곳 ── (2026-09-16, 6차)
//
// 「오늘」 탭의 **첫 카드**다. 앞서는 홈이 「오늘 기록이 없어요 · 루틴을 만드세요」
// 까지만 말했다 — **무엇을 할지는 끝내 안 말해줬다.** 부위별 마지막 자극일은 운동
// 기록에 이미 다 들어 있었는데 아무 데서도 안 꺼내 썬다.
//
// 계산은 몸 지도와 **같은 것 하나**(`data/bodyHeat.js`)를 본다 — 두 벌로 두면
// 홈과 지도가 서로 다른 부위를 말하는 날이 온다.
//
// **몸을 작게 같이 그린다.** 글자만 있으면 다른 운동 기록 앱의 안내 문구와 구별이
// 안 된다. 식은 자리를 눈으로 짚어주는 것이 이 앱이 하는 말이다.
// **달아오른 것은 홈이 세어 넘긴다** (2026-10-21). 여기서 세면 「제목을 그릴까」를
// 홈이 알 수 없다 — 아래 `canFocus` 머리글
function TodayFocus({ heat, cold, skipped = [], onGo }) {
  const hot = heat.list.filter((p) => p.level > 0).slice(0, 2);

  // ── **조각과 칠은 `bodyShapes.jsx` 에서 온다** ── (2026-10-31에 고쳤다)
  //
  // 여기는 **제 조각과 제 칠을 들고 있었다.** 그 파일 머리글이 적어둔 그대로 됐다 —
  // 「조각을 복사하면 두 그림이 조용히 달라진다」.
  //
  //     칠      몸 지도 0.78 / 0.46 / 0.2   ·   이 카드 0.72 / 0.42 / 0.18
  //     팔      지도는 네 덩이(위팔 + 팔뚝)  ·   이 카드는 **위팔 둘뿐**
  //
  // 10/20 에 **홈페이지 미리보기**의 칠을 이 한 자리로 합쳤는데, **앱의 홈은
  // 그때 안 봤다.** 그래서 같은 부위가 홈에서 조금 더 흐리게 칠해졌고, 팔이
  // 달아올라도 **팔뚝은 안 칠해졌다.** 나란히 놓고 보는 사람이 없으니 아무도
  // 모른다 — 그게 「조용히」다.
  const parts = Object.keys(FRONT);
  return (
    <div
      className="card clickable"
      role="button"
      tabIndex={0}
      onClick={onGo}
      onKeyDown={onEnterSpace(() => { onGo(); })}
      style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 16 }}
    >
      {/* 작은 몸 — **지도와 같은 조각**을 줄여 쓴다 */}
      <svg width="58" height="138" viewBox={VIEWBOX} fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
        <g fill={SKIN} stroke={SKIN_EDGE} strokeWidth="0.9">
          {HEAD}
          {parts.map((part) => <g key={part}>{FRONT[part]}</g>)}
        </g>
        {parts.map((part) => {
          const paint = heatPaint(heat.byPart[part]?.level || 0);
          if (!paint) return null;
          return (
            <g key={`heat-${part}`} fill={paint.fill} fillOpacity={paint.opacity}>{FRONT[part]}</g>
          );
        })}
      </svg>

      <div style={{ minWidth: 0, flexGrow: 1 }}>
        <div className="serif-display" style={{ fontSize: 18, lineHeight: 1.5 }}>
          {cold.days === null ? (
            <><span style={{ color: 'var(--accent)' }}>{cold.part}</span>{particle(cold.part, '은', '는')} 아직<br />한 번도 안 했습니다</>
          ) : cold.level === 0 ? (
            <><span style={{ color: 'var(--accent)' }}>{cold.part}</span>{particle(cold.part, '이', '가')} {cold.days}일째<br />식어 있습니다</>
          ) : (
            <>몸 전체가 아직<br />고루 달아 있습니다</>
          )}
        </div>
        {hot.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
            {hot.map((p) => `${p.part} ${p.days === 0 ? '오늘' : `${p.days}일 전`}`).join(' · ')}
          </div>
        )}
        {/* **뺀 것을 말한다** (2026-11-03). 말 없이 빼면 「어깨가 왜 안 뜨지」가 된다 —
            아픈 곳은 사람이 적어둔 것이고, 나았으면 지우는 것도 사람이 한다 */}
        {skipped.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 8 }}>
            {skipped.join(' · ')}{particle(skipped[skipped.length - 1], '은', '는')} 빼뒀어요 — 아프다고 적어두셨습니다
          </div>
        )}
        <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 10 }}>몸 지도 펼치기 ›</div>
      </div>
    </div>
  );
}

// ── 오늘 결산 다시 보기 ── (2026-09-16, 6차)
//
// 결산은 루틴을 마치면 저절로 떴다가 닫으면 **그날 안에 다시 볼 길이 없었다.**
// 길찾기 어디에도 자리가 없었기 때문이다. 오늘 적은 것이 있으면 여기서 다시 열다.
// **루틴을 안 쓴 사람도 볼 수 있다** — 결산은 루틴의 상이 아니라 그날의 상이다.
function FinishAgain({ workouts, today }) {
  const summary = useMemo(() => {
    const list = workouts?.[today] || [];
    if (list.length === 0) return null;
    return buildSummary(workouts, today);
  }, [workouts, today]);
  if (!summary) return null;

  return (
    <button
      onClick={() => showFinish(summary)}
      className="card clickable"
      style={{
        width: '100%', marginBottom: 20, textAlign: 'left', fontFamily: 'inherit',
        borderColor: 'var(--accent)', background: 'var(--accent-dim)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
      }}
    >
      <span style={{ minWidth: 0 }}>
        <span className="label" style={{ marginBottom: 0, color: 'var(--accent)' }}>오늘 결산</span>
        <span style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
          {summary.kg > 0 ? `${summary.kg.toLocaleString()}kg · ` : ''}{summary.sets}세트
          {summary.record ? ' · 새 최고기록 1' : ''}
        </span>
      </span>
      <span style={{ fontSize: 12, color: 'var(--accent)', flexShrink: 0 }}>다시 보기 ›</span>
    </button>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const { workouts, loading: wLoading, fetchAll: fetchWorkouts } = useWorkoutStore();
  const { records, loading: iLoading, fetchAll: fetchInbody } = useInbodyStore();
  // 머리의 새로고침을 누르면 이 값이 올라간다 — 아래 effect 가 자기 것을 다시 받는다.
  // **화면마다 단추를 만들지 않으려고** 이렇게 둔다 (`store/refreshStore.js`)
  const refreshTick = useRefreshTick();
  const goal = useGoalStore(s => s.goal);
  const goalLoaded = useGoalStore(s => s.loaded);
  const fetchGoal = useGoalStore(s => s.fetch);
  const session = useRoutineSessionStore(s => s.session);
  const fetchSession = useRoutineSessionStore(s => s.fetch);
  const startSession = useRoutineSessionStore(s => s.start);

  // ── **기능 지도를 들어오자마자 띄운다** ── (2026-11-30 · 맵시 · 주인 「홈화면 바로
  // 뜨게 들어가자 마자 사용자 앞에 나오게 그리고 확인버튼까지」)
  //
  // 처음 그릴 때 **한 번만** 읽는다(`useState` 의 늦은 첫값) — 매 렌더에 읽으면
  // 「확인」을 눌러 적힌 값을 그 자리에서 다시 읽어 **닫히지 않는다**
  const [안내, set안내] = useState(() => !안내봤나());

  const [myRoutines, setMyRoutines] = useState([]);
  // 달력에서 오늘 하기로 담아둔 것. 없으면 카드가 아예 안 갈라진다
  const [plans, setPlans] = useState([]);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    fetchWorkouts();
    fetchInbody();
    fetchSession();
    // 목표. 못 받아와도 조용히 넘어간다 — 카드가 안 그려질 뿐이다
    fetchGoal();
    // 홈에서 루틴을 곧바로 시작하려면 목록이 있어야 한다.
    // 못 받아와도 조용히 넘어간다 — 홈이 토스트로 시끄러워질 자리가 아니다
    client.get('/my-routines')
      .then(({ data }) => setMyRoutines(Array.isArray(data) ? data : []))
      .catch(() => {});
    // 달력에서 미리 정해둔 것. 못 받아와도 조용히 넘어간다 —
    // 계획이 없는 사람에게는 원래 안 보이는 자리다
    client.get('/plans')
      .then(({ data }) => setPlans(Array.isArray(data) ? data : []))
      .catch(() => {});
  // 머리의 새로고침을 누르면 `refreshTick` 이 올라가면서 여기도 다시 받는다
  }, [refreshTick]);

  // 켜둔 채 날이 바뀌어도 오늘을 가리킨다 (useToday 주석 참고)
  const today = useToday();
  const todayWorkouts = workouts[today] || [];
  // 오늘 담아둔 것만. 지난 것과 앞날 것은 달력이 맡는다
  const todayPlans = useMemo(() => plans.filter(p => p.date === today), [plans, today]);
  // 매 렌더 새 배열을 만들면 아래 useMemo 의 deps 가 늘 달라져 memo 가 무의미해진다.
  // deps 를 비워두면 마운트할 때의 주를 붙들고 있어 일요일 밤을 못 넘긴다 —
  // `today` 를 본다 (하루 안에서는 같은 값이라 memo 는 그대로 유지된다)
  //
  // ── ★ **주 경계도 `today` 에서 나온다 — 시계를 또 읽지 않는다** ── (2026-11-17)
  //
  // `mondayOf()` 는 인자가 없으면 **그 순간의 기기 시계**를 읽는다. 그래서 이 띠는
  // 「우리가 아는 오늘」(`useToday` 의 `today`)이 아니라 **다른 시계**를 보고 있었다 —
  // 바로 아래 `isToday` · `future` · `weekDone` 은 `today` 를 본다. 두 시계가
  // 어긋나는 순간(자정 무렵 · 화면을 가린 동안 멈춰 있던 `today` · 기기 시간대가
  // 바뀐 뒤)에 **같은 띠에서 칸은 이번 주인데 「오늘」 테가 어제에 있는** 꼴이 된다.
  //
  // 날짜 키를 Date 로 되돌리는 손은 **한 벌**이다 — `data/dateKey.js` 의 `atDay`
  // (`goal.js` 의 `at` · `sessionSummary.js` 의 `T00:00:00` 과 같은 일을 하던 것을
  // 거기로 모았다). 못 읽는 키면 `null` 이 오므로 그때만 시계를 본다.
  const weekDates = useMemo(() => weekKeys(mondayOf(atDay(today) || new Date())), [today]);
  // ★ **이 줄도 앞날을 셌다** (2026-11-10). 바로 밑 주간 목표 고리는 `weekProgress` 가
  // 오늘까지만 세는데(`data/goal.js` 의 `doneIn`), 이 줄은 안 걸렀다 — 목요일에 토요일
  // 줄을 적어둔 사람에게 **같은 화면에서** 「이번 주 2일」 · 고리는 「1회 했어요」가 됐다.
  // ★ `weekDates` 는 그대로다 — 달력 칸은 앞날도 그려야 한다(거기서 고친다)
  const weekDone = useMemo(
    () => upToToday(weekDates, today).filter(d => workouts[d]?.length > 0).length,
    [weekDates, workouts, today],
  );
  // ── ★ **「지금까지 통틀어」가 앞날 줄을 세고 있었다** ── (2026-11-10)
  //
  // 11/09 에 기록 화면의 통계 칸을 고쳐 **오늘까지만** 세게 했다. 그런데 홈의 이 줄은
  // 그 손을 안 썼다 — **같은 앱이 두 수를 말했다** —
  //
  //     어제 하나 + 내일 하나 적어둔 사람
  //       기록 화면 통계 칸   총 운동 1
  //       홈 주간 달력 밑줄   통틀어 2회      ← 같은 앱, 다른 수
  //
  // 「지금까지」라는 말 자체가 **오늘까지**다. 앞날에 담아둔 계획이 「한 것」으로
  // 세어지면 그 줄은 거짓말이 된다. 같은 류 넷째 벌이다(11/05 주 연속 · 최고 N kg,
  // 11/09 통계 칸 · 한 해 벽).
  //
  // ★ `workouts` 자체는 거르지 않는다 — 달력과 목록이 그것을 그린다. 거르는 것은
  // **세는 자리**뿐이다(11/05 에 정한 선).
  const totalWorkouts = useMemo(
    () => upToToday(Object.keys(workouts), today)
      .reduce((n, d) => n + ((workouts && workouts[d]) || []).length, 0),
    [workouts, today],
  );
  // 주간 달력 위에 거는 한 줄. 달력은 **어느 날** 했는지를 말하고, 이 줄은
  // **몇 번 남았는지**를 말한다 — 같은 주를 두 번 그리는 것이 아니라 한 번 더 세는 것이다
  const weekGoal = useMemo(() => weekProgress(workouts, goal, today), [workouts, goal, today]);
  // 「오늘 할 곳」이 쓰는 값. **여기서 세는 까닭**은 제목을 그릴지도 이것으로 갈려서다 —
  // 카드 안에서 세면 홈은 그릴지 말지를 모른 채 제목부터 그린다 (2026-10-21)
  const heat = useMemo(() => buildHeat(workouts, today), [workouts, today]);
  // 아픈 곳은 **그 기기에만** 담긴다(「부위」 화면이 적어둔 그 자리를 읽는다).
  // 못 읽으면 빈 목록으로 본다 — 홈이 그 때문에 안 뜨면 안 된다
  // 읽는 손은 **한 벌**이다 (`data/soreLocal.js`, 2026-11-16) — 부위 화면 · 적는
  // 자리도 같은 손을 쓴다
  const sore = useMemo(readSore, [refreshTick]);
  // **아픈 곳을 뺀 것 중 가장 식은 곳.** 여섯이 다 아프면 `picks` 가 비는데,
  // 그때는 여태처럼 가장 식은 곳을 그린다 — 권할 곳이 없다고 홈을 비우지 않는다
  const advice = useMemo(() => restAdvice(sore, heat, 1), [sore, heat]);
  const focusPart = advice.picks[0] ? heat.byPart[advice.picks[0]] : heat.coldest;
  const canFocus = heat.any && !!focusPart;

  const loading = wLoading || iLoading;

  // 하던 것이 있으면 TodayCard 가 「이어서 하기」로 갈라지므로 여기까지 오지 않는다.
  // 그래서 「하던 걸 바꿀까요」를 물을 일이 없다 (루틴 화면은 물어야 한다)
  const startRoutine = async (routine) => {
    if (starting) return;
    setStarting(true);
    try {
      await startSession(routine.id ?? routine._id);
      navigate('/train');
    } catch (err) {
      toast(err.response?.data?.error || '루틴을 시작하지 못했어요', 'error');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div>
      {/* 들어오자마자 사람 앞에 선다 — 「확인」 하나로 닫히고 다시 안 뜬다.
          같은 목록을 **공지(고정)와 `/support/guide`** 도 쓴다 (`data/appGuide.js`) */}
      {안내 && <GuideModal onClose={() => set안내(false)} />}
      {/* 머리 — 앱 이름은 매일 오는 사람이 이미 안다. 한 줄로 줄이고 자리를 내준다 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <LogoMark size={34} />
        <div style={{ minWidth: 0 }}>
          <LogoWord cap={20} />
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {/* **아래와 같은 날을 적는다** (2026-11-11). 여기는 기기 시계(`new Date()`)를
                **따로** 읽고 아래 달력과 「오늘」 카드는 `useToday` 를 봤다 — 같은 날을
                두 자리가 각자 읽으니 날이 바뀌는 순간 **1분쯤 서로 다른 날**을 말한다
                (머리가 먼저 새것이 되고 달력이 1분 안에 따라온다).
                ★ 처음 적을 때 **방향을 거꾸로** 적었다(「머리는 어제」) — 재현 안 하고
                적은 말이다. 없는 결함을 기록에 남기면 다음 사람이 그것을 근거로 판단한다.
                고친 것은 **같은 글을 짓는 손을 한 벌로 모은 것**이다 (`longDayOf` 머리글) */}
            {longDayOf(today)}
          </div>
        </div>
      </div>

      <HomeSearch />

      {loading ? (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-muted)' }}>
          <div style={{ width: 20, height: 20, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
          <span style={{ fontSize: 13 }}>기록을 불러오는 중…</span>
        </div>
      ) : (
        <>
          {/* **오늘 할 곳이 맨 앞이다.** 「오늘」 탭의 질문은 「오늘 뭐 하지」이고,
              그 답은 하던 루틴보다도 먼저 와야 한다 — 루틴이 없는 사람에게도 답이 있어야 한다 */}
          {/* ── 내 목표 ── (2026-09-17)
              **맨 위다.** 「오늘 뭐 하지」의 답은 아래 「오늘 할 곳」이 부위로 말해주는데,
              **「오늘 꼭 해야 하나」의 답은 여기에만 있다.** 금요일에 3/4 을 보면 나간다.
              목표를 안 세운 사람에게는 한 줄만 보인다 — 없는 것을 크게 안 띄운다 */}
          {goalLoaded && hasGoal(goal) && <SectionTitle id="home-goal">내 목표</SectionTitle>}
          <GoalCard
            goal={goal}
            loaded={goalLoaded}
            workouts={workouts}
            records={records}
            today={today}
            onGo={() => navigate('/goal')}
          />

          {/* ── 제목과 카드는 **같이 뜨고 같이 없어진다** ── (2026-10-21)

              제목은 그냥 그리고 카드만 「기록이 없으면 안 그린다」로 두고 있었다.
              그래서 **처음 온 사람의 홈에 「오늘 할 곳」 제목만 떠 있고 아래가
              비어 있었다.** 유산소만 하는 사람도 같다 — 그 여섯 부위에 자리가
              없어서 카드가 안 그려진다(`bodyHeat` 의 `cardio`).

              바로 위의 목표 카드는 **이미 이렇게 돼 있었다**(`hasGoal` 로 제목까지
              같이 가린다). 둘 중 하나만 달랐다. */}
          {canFocus && <SectionTitle id="home-focus">오늘 할 곳</SectionTitle>}
          {canFocus && <TodayFocus heat={heat} cold={focusPart} skipped={advice.skipped} onGo={() => navigate('/map')} />}

          <SectionTitle id="home-today">오늘</SectionTitle>
          <TodayCard
            todayPlans={todayPlans}
            session={session}
            todayWorkouts={todayWorkouts}
            myRoutines={myRoutines}
            onStartRoutine={startRoutine}
            starting={starting}
          />

          {/* 오래 안 적었으면 인바디에 가서 폼까지 열어준다 —
              「기록하러 가기」를 눌렀는데 또 단추를 찾게 두지 않는다.
              **「몸」 탭의 인바디 갈래로 보낸다** (2026-09-18) — 옛 단독 화면(`/inbody`)으로
              보내면 탭바에 아무 칸도 안 켜진 화면에 서서 옆 갈래로 건너갈 수 없다 */}
          <BodyLine
            records={records}
            today={today}
            onGo={(stale) => navigate('/body', { state: { tab: 'inbody', ...(stale ? { write: true } : null) } })}
          />

          {/* 방금 끝난 운동의 결산. 닫았어도 그날 안에는 여기서 다시 본다 */}
          <FinishAgain workouts={workouts} today={today} />

          <SectionTitle id="home-week">이번 주 운동</SectionTitle>
          <div className="card" style={{ marginBottom: 20 }}>
            {/* 목표를 세웠으면 달력 **위에** 한 줄이 붙는다 (2026-09-17).
                달력은 「어느 날 했나」를 그리고 이 줄은 「몇 번 남았나」를 말한다 —
                달력만 보면 동그라미 셋이 많은 건지 적은 건지 알 길이 없다.
                목표가 없으면 아무것도 안 붙는다 (예전 그대로다) */}
            {weekGoal && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 7 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    주 <span style={{ color: 'var(--accent)' }}>{weekGoal.target}</span>회 목표
                  </span>
                  <span>
                    <span style={{ fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 16, letterSpacing: 1, color: weekGoal.met ? 'var(--success)' : 'var(--accent)' }}>
                      {weekGoal.done}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}> / {weekGoal.target}</span>
                  </span>
                </div>
                <div className="progress-bg">
                  <div className="progress-fill" style={{
                    width: `${Math.round(weekGoal.ratio * 100)}%`,
                    background: weekGoal.met ? 'var(--success)' : 'var(--accent)',
                  }} />
                </div>
                <div style={{ fontSize: 11, color: weekGoal.met ? 'var(--success)' : 'var(--accent-low)', marginTop: 7 }}>
                  {weekLine(weekGoal)}
                </div>
              </div>
            )}
            {/* ── **접은 폴더블(280px)에서 일요일이 카드 밖으로 5px 나갔다** ── (2026-11-18 · 맵시)
                `repeat(7, 1fr)` 의 `1fr` 는 **내용 폭 아래로 안 줄어든다**(`minmax(auto, 1fr)`).
                32 동그라미 일곱 + 틈 여섯 = 248 인데 280 화면에서 칸에 남는 자리가 그보다
                좁아 문서 전체가 285 로 벌어지고 탭바까지 같이 밀렸다. 칸은 `minmax(0, 1fr)`,
                동그라미는 「32 까지, 칸이 좁으면 칸만큼」— 360 이상에서는 그대로 32 다 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center' }}>
              {weekDates.map((d, i) => {
                const done = workouts[d]?.length > 0;
                const isToday = d === today;
                const future = d > today;
                // ── **눌리는 칸인데 단추가 아니었다** ── (2026-11-11)
                  //
                  // 기록이 있는 날은 눌러서 그날 기록으로 가는 칸이다. 그런데 맨
                  // `div` + `onClick` 이라 **자판으로는 닿을 수가 없었고**(탭이
                  // 안 멈춘다) 읽어주는 기계에는 그냥 숫자 하나였다 — 이 파일의
                  // 다른 눌리는 카드들은 이미 `role="button"` 과 Enter·Space 를
                  // 갖춰 뒀다(「눌리는 카드는 단추처럼 다뤄야 한다」). 이 칸만 빠졌다.
                  //
                  // `.tap-tight` 를 붙이는 까닭 — 격자 칸이라 44px 로 늘리면 일곱
                  // 칸이 서로 밀려 **옆 날짜가 눌린다**(globals.css 의 그 머리글).
                  // 칸은 이미 6 + 32 + 6 = 44 다.
                  const goDay = () => { if (done) navigate('/history', { state: { date: d } }); };
                  return (
                  <div
                    key={d}
                    className={done ? 'tap-tight' : undefined}
                    role={done ? 'button' : undefined}
                    tabIndex={done ? 0 : undefined}
                    // 읽어주는 기계는 `2026-11-11` 을 날짜로 안 읽는다 — 말로 적어준다
                    aria-label={done ? `${longDayOf(d)} 기록 보기` : undefined}
                    onClick={goDay}
                    onKeyDown={done ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goDay(); }
                    } : undefined}
                    style={{ padding: '6px 0', cursor: done ? 'pointer' : 'default' }}
                    title={done ? `${longDayOf(d)} 기록 보기` : undefined}
                  >
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>{DAYS[i]}</div>
                    <div style={{
                      width: '100%', maxWidth: 32, aspectRatio: '1', borderRadius: '50%', margin: '0 auto',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 13, fontWeight: isToday ? 700 : 400,
                      background: done ? 'var(--accent)' : isToday ? 'var(--bg-tertiary)' : 'none',
                      color: done ? 'var(--on-accent)' : isToday ? 'var(--accent)' : future ? 'var(--text-faint)' : 'var(--text-muted)',
                      border: isToday && !done ? '1px solid var(--accent)' : 'none',
                    }}>
                      {d.slice(8)}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 10 }}>
              이번 주 {weekDone}일 · 지금까지 통틀어 {totalWorkouts}회 기록
            </div>
          </div>

          <WeeklyReport workouts={workouts} today={today} />

          {/* ── 홈페이지로 ── (2026-09-16 에 다시 썼다)
              **새 화면으로 연다.** 앱 안에 탭으로 끼워 넣었다가 걷었다 — 운동을 적다가
              읽을 것을 보러 갔다 오면 **적던 자리가 그대로 있어야** 한다.
              `rel` 은 새 창이 이 화면을 건드리지 못하게 막는다 */}
          <a
            href="/site"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'flex', alignItems: 'center', gap: 11,
              marginTop: 18, padding: '15px 16px', textDecoration: 'none',
              background: 'var(--card-bg)', border: '1px solid var(--border)',
              boxShadow: 'var(--card-edge)', borderRadius: 'var(--radius)',
            }}
          >
            <NavIcon name="body" size={20} />
            <span style={{ flexGrow: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, color: 'var(--text-primary)' }}>블랙아이언 소개</span>
              <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                이 앱이 무엇을 하는지 · 새 화면으로 열려요
              </span>
            </span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--accent)"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </a>

        </>
      )}
    </div>
  );
}
