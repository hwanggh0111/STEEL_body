import { useState, useRef, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { Outlet, useNavigate, useLocation, useNavigationType } from 'react-router-dom';
import TabBar from './TabBar';
import RestBar from './RestBar';
import SessionFinish from './SessionFinish';
import { useAuthStore } from '../store/authStore';
import { isAdmin as checkAdmin } from '../data/admin';
import MiniSplash from './MiniSplash';
import { toast } from './Toast';
import { leaveApp } from '../data/leaveApp';
import { loadTones } from '../data/customTones';
import { setExtraTones } from '../data/alertSound';
import ErrorBoundary from './ErrorBoundary';
import Logo from './Logo';
import { confirmDialog } from './ConfirmModal';
import client from '../api/client';
import { readLS, removeLS, saveLS } from '../data/safeStorage';
import { PHOTO_MAX_BASE64, photoRejectMessage } from '../data/photoLimit';
import { EMAIL_KEY, PROFILE_PHOTO_KEY } from '../data/localKeys';
// **사진을 고를 때만 받는다** (2026-09-22). 이미지를 줄이는 코드는 캔버스를 다루는
// 덩어리라, 사진을 한 번도 안 올리는 사람에게까지 첫 화면에서 받게 할 이유가 없다
// 모달 둘과 계정 시트는 **열 때 받는다.** 비밀번호를 바꾸거나 계정을 지우는 일은
// 몇 달에 한 번이고, 시트도 눌러야 열린다 — 셋이 첫 화면에 얹힐 이유가 없다
const PasswordChangeModal = lazy(() => import('./PasswordChangeModal'));
// 비밀번호가 **없는** 사람(구글로만 가입)이 정하는 자리 — 메일로 번호를 받는 길을 쓴다
const PasswordResetModal = lazy(() => import('./PasswordResetModal'));
import { useIsPC } from './useIsPC';
const AccountDeleteModal = lazy(() => import('./AccountDeleteModal'));
import OfflineBar from './OfflineBar';
const AccountSheet = lazy(() => import('./AccountSheet'));
import { DRAWER_ITEMS, screenOf } from '../data/navItems';
import { usePendingReports } from './usePendingReports';
import { useWorkoutStore } from '../store/workoutStore';
import { useToday } from '../data/useToday';
import { useNoteStore } from '../store/noteStore';
import { useRefreshStore } from '../store/refreshStore';
import { useRoutineSessionStore } from '../store/routineSessionStore';
import { sessionEpoch, isSameSession } from '../store/session';
import NavIcon from './NavIcon';
import { useScrollLock } from '../data/useModalFocus';
import { LAYER } from '../data/layers';
import { 위로 } from '../data/motion';

const PROFILE_KEY = PROFILE_PHOTO_KEY;


export default function Layout() {
  const { nickname, logout } = useAuthStore();
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const [sideMenu, setSideMenu] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(readLS(PROFILE_KEY) || '');
  const [savingNick, setSavingNick] = useState(false);
  const [zoomImg, setZoomImg] = useState(null);
  // 프로필 사진 요청의 **순번**. 늦게 온 답이 새것을 덮지 않게 한다 (2026-11-20)
  const photoSeqRef = useRef(0);
  // ── **고르는 동안 그 자리에서 말한다** ── (2026-11-20 · 시안 1120-photo A안)
  //
  // 여태 누른 뒤 **아무 표시가 없었다.** 8MB 사진은 읽기·굽기에 1~3초인데 화면이
  // 그대로라 **한 번 더 누르게** 되고, 그것이 「두 번 고르면 옛 사진으로 되돌아간다」
  // 버그를 부르던 짝이다. 홈페이지 사진(「올리는 중…」) · 체형(걸음 이름)은 이미
  // 말하고 있었고 **프로필만 없었다** — 다섯 중 하나만 다른 자리는 잊은 자리다.
  const [photoStage, setPhotoStage] = useState(null);   // 'read' | 'shrink' | 'upload'
  // 까닭은 **토스트가 아니라 그 자리에** 남긴다 — 토스트는 3초면 사라져서
  // 「무엇을 하라는 거였지」가 된다. 다음 걸음까지 한 줄로 적는다
  const [photoFail, setPhotoFail] = useState('');

  // 서랍에 담기는 줄. **목록은 `TabBar` 가 들고 있다** — 아래 길찾기(PC 사이드바)와
  // 같은 것을 써야 한쪽에만 새 줄이 생기는 일이 없다.
  // 관리자 줄은 관리자에게만, 손볼 제보 수는 그 줄에 붙인다
  const pending = usePendingReports();
  const drawerItems = useMemo(
    () => DRAWER_ITEMS
      .filter((i) => !i.adminOnly || checkAdmin())
      .map((i) => (i.path === '/admin' ? { ...i, badge: pending.total } : i)),
    [pending.total],
  );
  // `false` 면 닫힘, `'change'` 면 바꾸기, `'make'` 면 **만들기**(비밀번호가 없는 사람)
  const [changingPw, setChangingPw] = useState(false);
  const [showMiniSplash, setShowMiniSplash] = useState(false);
  const location = useLocation();
  // 설정함에 서 있으면 기어에 불이 들어온다 — 아래 탭바가 안 켜지는 자리라
  // (탭의 자식이 아니다) 여기라도 켜주지 않으면 내가 어디인지 모른다
  const onSettings = location.pathname === '/settings';

  // ── 머리의 길 줄 ── (2026-10-16)
  //
  // 탭 밖 화면에서는 아래 탭이 안 켜지거나(서랍 화면 여섯) 자기를 열어준 탭이
  // 켜진다(탭의 자식 여섯). 뒤엣것도 **「운동」에 불이 들어와 있을 뿐**이지
  // 지금 보는 것이 「운동 찾기」인지 「기구 세팅」인지는 아무 데도 안 적혀 있었다.
  // 서랍 화면에서는 아예 아무것도 안 켜져서 **나가는 길이 기기의 뒤로가기뿐**이었다.
  //
  // 그래서 머리 아래에 한 줄을 깐다 — **여기가 어디인가(이름) · 어떻게 나가나(←)**.
  // 탭 칸을 늘리지 않는다(9/19 에 「기구」를 뺀 판단을 뒤집지 않는다).
  //
  // 짝은 `data/navItems.js` 한 곳에 있다 — 탭바도 같은 것을 본다.
  const crumb = screenOf(location.pathname);

  // ── 홈 화면 위젯에 넘긴다 ── (2026-10-16)
  //
  // 「오늘 뭐 하지」의 답(「가슴이 3일째 식어 있습니다」)을 **앱을 안 열어도** 보게
  // 한다. 계산은 홈 카드와 같은 하나를 본다 — 까닭과 규칙은 `data/homeWidget.js`.
  //
  // **이 자리에 두는 이유.** 껍데기는 어느 화면에서나 떠 있어서, 운동을 적고 어디로
  // 가든 한 번은 지난다. 화면마다 두면 어떤 길로 적었느냐에 따라 위젯이 안 바뀐다
  // (휴식 띠의 알림을 이 껍데기에 한 번만 둔 것과 같은 이유다).
  //
  // **브라우저에서는 아무 일도 안 한다** — 다리(`window.BlackIronApp`)가 없다.
  // **껍데기를 기록에 매달지 않는다** (처음 판을 그날 바로 고친 것).
  //
  // 처음에는 `useWorkoutStore(s => s.workouts)` 로 구독했다. 그러면 **세트를 적을
  // 때마다 껍데기 전체가 다시 그려진다** — 머리 · 탭바 · 휴식 띠까지. 위젯은
  // **앱에서만** 쓰는 것인데 그 값을 브라우저로 쓰는 사람도 같이 치른다.
  //
  // 그래서 구독을 그리는 쪽에서 떼고 효과 안으로 넣는다(`store.subscribe`) —
  // 값이 바뀌어도 다시 그리지 않고, 위젯 글만 다시 만든다.
  //
  // 그리고 **한가할 때 센다.** 기록 하나를 적으면 화면이 그 자리에서 바뀌어야 하는데,
  // 그 순간에 5년치 날짜를 훑으면 손가락에 걸린다(`requestIdleCallback`).
  //
  // **조각도 앱에서만 받는다** (같은 날 재서 고친 것). 위에서 `import` 하면
  // `homeWidget` 과 그것이 보는 `bodyHeat` 가 **껍데기 조각에 같이 실린다** —
  // 재보니 5.3KB 였고, 홈 화면 조각에 이미 들어 있는 것을 **한 벌 더** 받는
  // 셈이었다. 브라우저로 쓰는 사람은 **영영 안 쓸 것**이다.
  // 다리가 있는지 먼저 보고, 있을 때만 받는다 (10/15 의 「첫 화면 무게」와 같은 결).
  const todayKey = useToday();
  useEffect(() => {
    // `canWidget()` 을 쓰지 않는다 — 그걸 부르려면 그 조각을 먼저 받아야 한다.
    // 보는 것은 같은 것이다 (`data/homeWidget.js` 의 canWidget)
    if (typeof window === 'undefined' || typeof window.BlackIronApp?.saveWidget !== 'function') return undefined;

    let live = true;
    let queued = false;
    let push = null;
    const run = () => {
      queued = false;
      if (push) push(useWorkoutStore.getState().workouts, todayKey);
    };
    // 여러 번 바뀌어도 한 번만 센다 — 루틴 하나를 저장하면 기록이 연달아 들어온다
    const soon = () => {
      if (queued) return;
      queued = true;
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 });
      else setTimeout(run, 300);
    };

    import('../data/homeWidget').then((m) => {
      if (!live) return;
      push = m.pushWidget;
      soon();
    }).catch(() => { /* 위젯 하나 때문에 앱이 멈추면 안 된다 */ });

    // ── 쉬는시간 알림 조각도 **여기서 데워둔다** ── (2026-10-20)
    //
    // 여기는 **앱이라는 것이 이미 밝혀진 자리**다(위의 `BlackIronApp.saveWidget`).
    // 알림 플러그인은 「쓸 때 받는다」인데 **쓰는 때가 하필 신호 없는 지하**다 —
    // 까닭과 무게(1.8KB)는 `data/restAlarm.js` 의 `prefetchRestAlarm` 머리글에 적었다.
    import('../data/restAlarm').then((m) => {
      if (live) m.prefetchRestAlarm();
    }).catch(() => { /* 알림 하나 때문에 앱이 멈추면 안 된다 */ });

    const unsub = useWorkoutStore.subscribe(soon);
    // **앱을 떠날 때는 미루지 않고 바로** 넘긴다. 적은 것이 서버로 올라가며 스토어가
    // 늦게 바뀌는 경우가 있는데, 그 사이에 홈 화면으로 나가면 위젯은 옛 글을 들고 있다
    const onHide = () => { if (document.visibilityState === 'hidden') run(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      live = false;
      unsub();
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [todayKey]);

  /**
   * 길 줄의 ← . **들어온 데로 돌아간다.**
   *
   * 앞 화면이 있으면 히스토리를 한 칸 되돌린다 — 「운동」에서 기구 세팅에 들어온
   * 사람은 「운동」으로 돌아가는 것이 맞지, 그 화면의 부모 탭 첫 화면으로 튕기는
   * 것이 아니다(스크롤도 적던 값도 그대로 있다).
   *
   * 주소를 직접 열어 온 사람은(북마크 · 폰 홈 화면 바로가기 · 알림에서) 되돌릴
   * 칸이 없다(`location.key === 'default'`). 그때는 **부모 탭**으로, 서랍 화면이라
   * 부모가 없으면 홈으로 보낸다 — 거기서 `-1` 을 하면 앱 밖으로 나간다.
   */
  const goBackFromCrumb = () => {
    if (location.key && location.key !== 'default') navigate(-1);
    else navigate(crumb?.tab || '/home');
  };

  /**
   * 기어를 한 번 더 누르면 **나간다** (2026-09-30).
   *
   * 여태 설정함에서 나가는 길은 아래 탭바로 딴 데 가는 것뿐이었다. 그런데 설정은
   * **탭이 아니라 잠깐 들른 자리**여서, 사람은 「보던 화면으로 돌아가기」를 찾는다.
   * 들어온 문이 나가는 문도 되는 것이 그 자리에서 가장 짧은 길이다.
   *
   * 「나가기」라는 이름의 단추를 새로 달지 않은 까닭 — 설정함 맨 아래의 「나가기」 칸은
   * **로그아웃**이다. 같은 말을 두 가지 일에 쓰면 그 자리에서 로그아웃을 누르게 된다.
   *
   * 돌아가는 곳은 **들어올 때 적어둔 자리**(`state.from`)가 있으면 히스토리를 한 칸
   * 되돌린다 — 새 칸을 밀어 넣으면 기기의 뒤로가 다시 설정함으로 데려온다.
   * 주소를 직접 열어 온 것이라면 적어둔 것이 없으므로 홈으로 보낸다.
   */
  const toggleSettings = () => {
    if (!onSettings) {
      navigate('/settings', { state: { from: location.pathname + location.search } });
      return;
    }
    if (location.state?.from) navigate(-1);
    else navigate('/home');
  };
  const navType = useNavigationType();
  const isPC = useIsPC();
  // 휴식 띠 · 탭바 높이는 각자 재서 `--restbar-h` · `--tabbar-h` 로 알린다 —
  // 본문 아래 여백도 그 값을 읽는다(아래 `main` 참고 · 2026-11-23 · 맵시)
  const [showTopBtn, setShowTopBtn] = useState(false);

  // 떠 있는 동안 **뒤 화면이 안 밀리게** 한다 (2026-11-16 · 맵시).
  // 곁 메뉴는 **밀려 나오는 서랍**이라 그 위에서 쓸어 넘기면 뒤 목록이 움직였다 —
  // 닫고 보면 엉뚱한 자리다. 사진 확대도 같다. 세는 한 벌이라 둘이 겹쳐도 안 어긋난다
  useScrollLock(sideMenu || !!zoomImg);

  // 새로고침. 누르면 여럿이 같이 쓰는 목록을 다시 받고, 화면들이 자기 것을 다시 받는다.
  // **왜 여기 하나만 두는지**는 `store/refreshStore.js` 에 적어뒀다
  const refreshing = useRefreshStore((s) => s.busy);
  const runRefresh = useRefreshStore((s) => s.refresh);
  const doRefresh = useCallback(async () => {
    const did = await runRefresh();
    // 연달아 눌러 건너뛴 것에는 아무 말도 안 한다 — 「방금 했어요」를 두 번 띄우면
    // 그게 더 시끄럽다
    if (did) toast('새로 받았어요');
  }, [runRefresh]);

  // 다른 화면으로 가면 맨 위에서 시작한다.
  //
  // 없으면 스크롤 위치가 그대로 남아, 히스토리를 한참 내려보다 루틴으로 넘어가면
  // 루틴 화면이 한가운데부터 보인다. 뒤로 가기(POP)일 때는 건드리지 않는다 —
  // 보던 자리로 돌아가는 게 맞다.
  useEffect(() => {
    if (navType === 'POP') return;
    window.scrollTo(0, 0);
  }, [location.pathname, navType]);

  // ── 「맨 위로」를 스크롤로 재지 않는다 ── (2026-10-06)
  //
  // 앞서는 이랬다 —
  //
  //     const handleScroll = () => setShowTopBtn(window.scrollY > 300);
  //     window.addEventListener('scroll', handleScroll);
  //
  // 두 가지가 나쁘다.
  //
  // **1. 패시브가 아니다.** 그러면 브라우저는 이 손이 스크롤을 **막을 수도 있다**고
  // 보고 **기다린다** — 폰에서 스크롤이 끈적해지는 전형적인 자리다. 이 앱은 폰이
  // 주 무대고 기록 목록은 몇 백 줄이다. 홈페이지(`/site`)는 `{ passive: true }` 를
  // 쓰는데(10/5), **앱의 틀에는 그 교훈이 안 와 있었다.**
  //
  // **2. 앱 전체를 감싸는 자리에서 매 이벤트마다 `setState` 를 부른다.** 같은 값이면
  // React 가 건너뛰지만, 300px 경계를 넘나드는 순간에는 **앱이 통째로 다시 그려진다** —
  // 목록 한가운데에서 손가락을 떨면 그 리렌더가 연달아 난다.
  //
  // 그래서 **스크롤을 아예 안 듣는다.** 머리 아래 300px 자리에 보이지 않는 표를
  // 하나 두고, 그것이 화면에서 벗어났나만 본다 — 관찰자는 **들어오고 나갈 때
  // 두 번만** 깨운다. 오늘 설정함의 칩 줄에서 쓴 것과 같은 방식이다.
  const topMarkRef = useRef(null);
  useEffect(() => {
    const el = topMarkRef.current;
    if (!el) return;
    // 관찰자를 못 쓰는 브라우저에서는 단추를 안 그린다 — 없어도 맨 위로 올릴
    // 길은 있다(스크롤). 쓰려고 패시브 아닌 손을 되돌릴 자리가 아니다
    if (typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(
      ([entry]) => setShowTopBtn(!entry.isIntersecting),
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const goHome = useCallback(() => {
    if (location.pathname === '/home') return;
    setShowMiniSplash(true);
  }, [location.pathname]);
  const sideRef = useRef(null);
  const fileRef = useRef(null);

  // ── 신호가 없을 때 적은 것 ──
  //
  // 앱이 뜰 때 **기기에 담아둔 것을 먼저 화면에 올린다**(네트워크보다 먼저다 —
  // 지하에서 앱을 열면 그것이 곧 화면이다). 그리고 밀린 것이 있으면 올려본다.
  //
  // 그 뒤로는 브라우저가 알려주는 `online` 을 듣는다. 이 신호는 **거짓말을 잘 하지만**
  // (와이파이에 붙기만 해도 온다) 보내보고 실패하면 그대로 줄에 남으니 손해가 없다.
  useEffect(() => {
    // 운동 기록과 **그날 메모** 둘 다다. 같은 화면(히스토리)에서 하나는 담기고
    // 하나는 「저장 실패」가 뜨면, 사람은 뭐가 되고 뭐가 안 되는지 모른다
    useWorkoutStore.getState().hydrate();
    useNoteStore.getState().hydrate();
    const send = async () => {
      const res = await useWorkoutStore.getState().flushQueue();
      if (res.sent > 0) toast.success(`적어둔 기록 ${res.sent}개를 올렸어요`);
      if (res.failed > 0) toast('서버가 받지 않은 기록이 있어요. 위쪽에서 확인해주세요', 'error');
      const note = await useNoteStore.getState().flushQueue();
      if (note.sent > 0) toast.success(`적어둔 메모 ${note.sent}개를 올렸어요`);
      if (note.failed > 0) toast('서버가 받지 않은 메모가 있어요. 위쪽에서 확인해주세요', 'error');
      // **진행표도 같은 자리에서 올린다** (2026-11-04, D안). 지하에서 누른 세트 체크와
      // 칸 넘김이 담겨 있다 — 올라가면 조용히 지나간다(진행 막대가 이미 그만큼이다).
      // 기록처럼 「올렸어요」를 또 띄우지 않는다: 같은 한 판에서 토스트가 셋이 된다
      const ses = await useRoutineSessionStore.getState().flush();
      if (ses.failed > 0) toast('서버가 받지 않은 진행표가 있어요', 'error');
    };
    send();
    const onOnline = () => {
      useWorkoutStore.getState().setOnline(true);
      useNoteStore.getState().setOnline(true);
      send();
    };
    const onOffline = () => {
      useWorkoutStore.getState().setOnline(false);
      useNoteStore.getState().setOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // 나가기 전에 **아직 못 올린 것이 있는지** 본다.
  //
  // 로그아웃하면 그 사람 것을 다 지운다(`PER_USER_KEYS`) — 줄에 남은 기록도 같이
  // 사라진다. 다음 사람 화면에 앞 사람 기록이 뜨면 안 되니 지우는 것이 맞지만,
  // **말없이 지우면 헬스장에서 적은 것이 소리 없이 없어진다.** 한 번 묻는다
  // 나가기 전에 줄에 남은 것을 올린다. **그 일은 `data/leaveApp.js` 한 곳에 있다** —
  // 설정함에서도 로그아웃할 수 있게 되면서 두 벌이 될 뻔했고, 한쪽만 고치는 날이 오면
  // 그날 누군가의 기록이 날아간다 (2026-09-22 에 옮겼다)
  const leave = useCallback(async () => {
    const gone = await leaveApp();
    if (gone) navigate('/login');
    return gone;
  }, [navigate]);

  // ── 만든 소리를 앱이 켜질 때 얹는다 (2026-09-22 에 잡았다) ──
  //
  // 만든 소리를 알림음으로 골라둬도, **설정 화면을 안 열면 안 울렸다** —
  // 재생하는 쪽은 얹어준 것만 알고, 얹는 일을 설정 화면만 하고 있었다.
  // 골라둔 소리가 목록에 없으면 기본 소리로 떨어진다: 고른 것과 **다른 소리가 난다.**
  //
  // 여기는 로그인한 뒤 모든 화면을 감싸는 자리라, 한 번만 읽으면 된다
  useEffect(() => { setExtraTones(loadTones()); }, []);

  useEffect(() => {
    // **서버가 답했으면 서버가 진실이다** — 「없다」는 답도 답이다.
    // 예전에는 사진이 있을 때만 맞췄다. 다른 기기에서 지우면 이쪽은 브라우저에
    // 남은 옛 사진을 계속 띄웠다. 못 불러왔을 때(catch)만 있던 것을 지킨다
    // **프로필 한 장만 받는다** (2026-10-05).
    // 예전에는 `/photos` 를 그냥 불러 **세 장을 base64 로 통째로**(최대 6MB) 받았다 —
    // 여기서 쓰는 것은 머리에 그릴 32px 아바타 하나다. 폰에서 열 때마다 그랬다
    // ── 받는 중에 나갔으면 **담지 않는다** ── (2026-11-04)
    //
    // 이 답은 `PROFILE_KEY` 로 **기기에 담긴다.** 로그아웃은 그 자리를 지우는데
    // (`PER_USER_KEYS`), 받는 중에 나가면 **지운 자리에 앞 사람 얼굴이 다시 적힌다** —
    // 다음에 로그인한 사람 머리에 앞 사람 아바타가 뜬다(자기 것을 받아올 때까지).
    // 저장소에서 고친 것과 같은 모양이다 (까닭은 `store/session.js`)
    const mine = sessionEpoch();
    client.get('/photos', { params: { type: 'profile' } }).then(({ data }) => {
      if (!isSameSession(mine)) return;
      const list = Array.isArray(data) ? data : [];
      const profile = list.find(p => p.type === 'profile');
      setProfilePhoto(profile ? profile.data : '');
      if (profile) saveLS(PROFILE_KEY, profile.data);
      else removeLS(PROFILE_KEY);
    }).catch(() => {});
  }, []);

  // 바깥을 누르면 닫는 일은 **뒤에 깔린 판**이 한다.
  //
  // 예전에는 `document` 의 mousedown 을 듣고 시트 밖이면 닫았다. 시트를 머리의
  // 아바타 아래로 옮기고 나면 그 방식이 깨진다 — 아바타를 눌러 닫으려 하면
  // mousedown 이 먼저 닫고 click 이 다시 열어서 영영 안 닫힌다.
  // 판이 아바타를 덮고 있으니 판만 있으면 된다.

  // 열려 있는 동안 Esc 로도 닫는다
  useEffect(() => {
    if (!sideMenu) return;
    // 서랍에서 띄운 사진이 위에 있으면 Esc 는 **그 사진만** 닫는다 (2026-11-23) —
    // 두 손이 다 `document` 에서 들어서 한 번에 사진과 서랍이 같이 닫혔다
    const onKey = (e) => { if (e.key === 'Escape' && !zoomImg) setSideMenu(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sideMenu, zoomImg]);

  // ── **크게 띄운 사진은 Esc 로 닫을 길이 없었다** ── (2026-11-11)
  //
  // 바로 위의 서랍은 이 손을 갖췄는데 **사진만 빠져 있었다.** 닫는 길이 「사진을
  // 누르기」 하나뿐이라, 자판만 쓰는 사람은 화면 전체를 덮은 사진 앞에서 빠져나갈
  // 수가 없다. 홈페이지의 사진 크게 보기도 같은 자리였다(그쪽도 11/11 에 고쳤다).
  useEffect(() => {
    if (!zoomImg) return;
    const onKey = (e) => { if (e.key === 'Escape') setZoomImg(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [zoomImg]);

  // 첫 **글자**다 — `charAt(0)` 은 이모지를 반으로 잘라 깨진 네모를 그렸다 (2026-11-18 · 정석)
  const initial = nickname ? Array.from(nickname)[0].toUpperCase() : '?';

  // **한도를 지키라고 말하는 대신 우리가 줄인다.**
  // 요즘 폰 사진은 3~8MB 라, 예전에는 앨범에서 고른 것이 거의 다 거절당했다
  // (shrinkImage 주석 참고). 그래도 안 되는 것만 안내한다
  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    // 하는 중이면 **받지 않는다** — 시트에서도 못 누르게 막지만, 파일 칸은 자판
    // 단축키로도 열리므로 **손이 둘이면 막는 자리도 둘**이어야 한다
    if (photoStage) { e.target.value = ''; return; }
    // **고른 것을 비워둔다** (2026-10-21에 고쳤다). 파일 칸은 **값이 같으면
    // `change` 를 안 준다** — 그래서 사진을 지웠다가 **같은 사진을 다시 고르면
    // 아무 일도 안 일어났다.** 올리다 실패해서 같은 것을 다시 고르는 길도 막혀 있었다.
    // 가져오기 · 견주기 · 체형 · 홈페이지 사진 **넷은 이미 이 줄을 갖고 있었고
    // 프로필 사진만 빠져 있었다** — 다섯 중 하나만 다른 자리는 잊은 자리다
    e.target.value = '';
    if (!file) return;
    let photoData;
    let 못읽음 = false;
    setPhotoFail('');
    setPhotoStage('read');
    try {
      const { shrinkImage, PROFILE_EDGE } = await import('../data/shrinkImage');
      // **프로필은 26px 로 그린다** — 긴 변 256 으로 줄여 올린다 (2026-10-31).
      // 여태 전·후 사진과 같은 자로 줄여서, 한도(2MB) 안이면 **안 줄였다** —
      // 300KB 짜리가 기기를 바꿀 때마다 그대로 내려왔다
      ({ data: photoData, unreadable: 못읽음 } = await shrinkImage(file, {
        maxEdge: PROFILE_EDGE, always: true, onStage: setPhotoStage,
      }));
    } catch {
      setPhotoStage(null);
      setPhotoFail('사진을 읽지 못했어요 — 다른 사진으로 다시 골라주세요');
      return;
    }
    // ── ★ **못 읽은 것은 크기와 상관없이 거절한다** ── (2026-11-20 · 정석 1차)
    //
    // 11/20 아침에 고친 것은 **말**이었다 — 판단은 그대로 **크기 하나**에 매여 있었다.
    // 그래서 못 읽은 사진이 **한도 아래면 그냥 올라갔다.** 올라가면 이 기기에서도
    // 깨져 보이고(같은 브라우저가 못 읽는다) 다른 기기·관리자 화면에서도 깨진다.
    // **우리가 못 읽은 그림을 담아두면 아무도 그것을 볼 수 없다.**
    if (못읽음 || typeof photoData !== 'string' || photoData.length > PHOTO_MAX_BASE64) {
      // ── ★ **못 읽은 것을 「크다」고 말하지 않는다** ── (2026-11-20)
      //
      // 여태 까닭을 하나로만 말했다 — 「사진은 1.5MB 이하만 가능해요」. 그런데 못 여는
      // 형식(데스크톱 크롬의 HEIC 등)이면 줄이는 손이 **원본을 그대로** 돌려주므로
      // **1.2MB 짜리를 골라도 그 말이 떴다.** 사실과 다르고, 줄여 와도 또 안 되니
      // **할 수 있는 일을 안 알려준 셈**이다. 말은 `photoRejectMessage` 한 자리에서
      // 만든다 — 사진을 거절하는 세 자리가 **같은 손**을 부른다
      setPhotoStage(null);
      setPhotoFail(photoRejectMessage({ unreadable: 못읽음 }));
      return;
    }
    // ── ★ **늦게 온 실패가 뒤엣것을 덮었다** ── (2026-11-20)
    //
    // 미리 보기를 먼저 바꾸고 올리는데, 올리기가 실패하면 `readLS`(옛 사진)로
    // 되돌린다. 그런데 **두 번 고르면** 첫 요청의 실패가 **나중에** 와서,
    // **두 번째가 이미 성공해 있어도** 그 옛 사진으로 덮었다 — 사람이 보기에는
    // 「바꿨는데 옛 사진으로 되돌아간다」다. 고르는 동안 아무 표시가 없어
    // (한 번 더 누르기 쉬워) 걸리기도 쉬웠다.
    //
    // 순번을 매겨 **마지막으로 고른 것만** 화면을 되돌린다. 올라간 것은 서버가
    // 받은 차례대로이고, 되돌릴 자격은 **지금 보고 있는 그것**에만 있다
    const 내순번 = (photoSeqRef.current += 1);
    setPhotoStage('upload');
    setProfilePhoto(photoData);
    client.post('/photos', { type: 'profile', data: photoData }).then(() => {
      if (내순번 !== photoSeqRef.current) return;   // 더 나중 것이 올라갔다 — 손대지 않는다
      saveLS(PROFILE_KEY, photoData);
      setPhotoStage(null);
      toast('프로필 사진을 바꿨어요');
    }).catch(() => {
      if (내순번 !== photoSeqRef.current) return;   // 옛 실패가 새 사진을 덮지 않는다
      setProfilePhoto(readLS(PROFILE_KEY) || '');
      setPhotoStage(null);
      // 신호 탓인지 우리 탓인지 모르니 **다음 걸음만** 적는다
      setPhotoFail('사진을 올리지 못했어요 — 신호를 확인하고 다시 골라주세요');
    });
  };

  // 이름을 고친다. **성공했을 때만 편집 칸을 닫는다** (`done`) —
  // 실패했는데 닫히면 고쳐 쓰던 것이 사라지고, 무엇이 안 됐는지도 안 보인다
  // **담는 일은 스토어 한 자리가 한다** (2026-10-28, `authStore.rename`) —
  // 여기와 설정함이 같은 일을 손으로 적고 있었고, 그래서 둘 다
  // `SAVED_NICKNAME_KEY`(로그인 화면이 인사할 이름)를 빠뜨렸다
  const saveNickname = useCallback((name, done) => {
    const trimmed = String(name || '').trim();
    if (!trimmed || savingNick) return;
    setSavingNick(true);
    useAuthStore.getState().rename(trimmed).then(() => {
      done?.();
      toast('이름이 바뀌었어요');
    }).catch((err) => {
      toast(err.response?.data?.error || '이름을 바꾸지 못했어요', 'error');
    }).finally(() => setSavingNick(false));
  }, [savingNick]);

  const handlePhotoDelete = async () => {
    const ok = await confirmDialog('프로필 사진을 삭제할까요?', { title: '프로필 사진 삭제', confirmText: '삭제' });
    if (!ok) return;
    // 지우기도 **같은 순번을 올린다** — 올리던 것이 늦게 성공해 `saveLS` 로 다시
    // 담으면 지운 사진이 다음 번에 되살아난다
    photoSeqRef.current += 1;
    setPhotoFail('');
    removeLS(PROFILE_KEY);
    setProfilePhoto('');
    // **서버 삭제 실패를 삼키면 안 된다.** 이 기기에서만 지워지고 서버에는 남으면
    // **다음에 앱을 열 때 사진이 되살아난다** (아래에서 `/photos` 를 받아 다시 채운다).
    // 지운 줄 알았는데 그대로인 것은 몸 사진에서 특히 나쁘다 —
    // 비교 화면의 전·후 사진에서 고쳤던 것과 같은 자리다
    client.delete('/photos/profile')
      .then(() => toast('프로필 사진을 지웠어요'))
      .catch(() => toast('이 기기에서만 지워졌어요 — 다시 열면 되살아납니다', 'error'));
  };

  const Avatar = ({ size, fontSize }) => (
    profilePhoto ? (
      <img src={profilePhoto} alt="프로필" decoding="async" style={{
        // **동그라미는 줄어들면 안 된다** — flex 자식의 `flex-shrink` 기본값이 1 이라
        // 자리가 빠듯하면 폭만 눌려 `border-radius: 50%` 가 **달걀**이 된다
        // (2026-11-17 · 맵시). 높이는 그대로니 눌린 것이 바로 눈에 보인다
        flexShrink: 0,
        width: size, height: size, borderRadius: '50%', objectFit: 'cover',
        border: '2px solid var(--accent)',
      }} />
    ) : (
      <div style={{
        flexShrink: 0,
        width: size, height: size, borderRadius: '50%',
        background: 'var(--accent)', color: 'var(--on-accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        // 글자를 크게 쓰는 폰에서 머리글자가 **동그라미 밖으로 삐져나갔다** —
        // 칸은 `size` 로 묶여 있는데 글자만 자란다. 안에서 자르고 줄 높이를 1 로
        // 둔다(가운데 맞춤은 위의 flex 가 한다)
        overflow: 'hidden', lineHeight: 1,
        fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize, fontWeight: 700,
      }}>
        {initial}
      </div>
    )
  );

  return (
    <div className="page-wrapper">
      {/* 머리.
          예전에는 52px 로고 + 36px 워드마크 + 「Forge Your Body · Break Your Limits」
          태그라인이 **모든 화면 위에** 있었다. 앱 이름은 매일 오는 사람이 이미 알고,
          태그라인은 고객센터 소개에 있다. 한 줄로 줄여 본문에 자리를 내준다 */}
      <header style={{
        // 배경을 비치게 둔다. 불투명하게 칠하면 위에서 드는 빛이 여기서 끊긴다
        background: 'var(--surface)',
        backdropFilter: 'var(--surface-blur)',
        WebkitBackdropFilter: 'var(--surface-blur)',
        borderBottom: '1px solid var(--border)',
        padding: '12px 20px',
        // 아이폰 노치 · 안드로이드 상태바를 비켜준다. 지금은 대개 0 이고,
        // 끝까지 쓰는 화면으로 가는 날 여기 한 곳만 살아난다 (globals.css 머리글)
        paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          {/* PC 에서는 왼쪽 사이드바가 이미 BLACK IRON 를 크게 달고 있다.
              머리에도 그대로 두면 **같은 워드마크 두 개가 나란히** 놓인다.
              PC 는 사이드바가 이름과 길찾기를, 머리가 계정을 맡는다 */}
          {/* ── **머리의 이름이 길찾기인데 단추가 아니었다** ── (2026-11-11)
              눌러서 홈으로 가는 자리다(`goHome`). 맨 `div` 라 자판 탭이 멈추지 않고,
              읽어주는 기계에는 그림 하나였다 — **「홈으로」라고 말해줘야** 누를 생각을
              한다. 하단 탭바와 같은 류다(그쪽은 `<button>` 으로 바꿨다). */}
          {/* ── **좁은 폰에서 「BLACK IRON」이 새로고침 단추 밑으로 들어갔다** ── (2026-11-18 · 맵시)
              로고 단추는 `minWidth: 0` 으로 줄어드는데 글자는 `nowrap` 이라 **단추 밖으로
              넘쳐** 옆 단추에 깔렸다 — 재 보니 280 에서 42px · 300 에서 22px · 320 에서 2px.
              닉네임 알약이 90 까지 자라므로 **긴 닉네임이면 360 폰에서도** 겹친다.
              그래서 화면 폭이 아니라 **로고가 받은 자리**로 가른다 — 이 칸을 컨테이너로
              두고, 마크 + 글자(117px)가 안 들어가면 글자를 걷고 마크만 남긴다(globals.css
              `.head-logo-slot`). 워드마크는 잘려 보이면 로고가 아니다. 누르는 자리는 단추
              그대로다 — 빈 칸까지 「홈으로」가 되면 엉뚱한 데를 눌러 홈으로 간다 */}
          {/* `minWidth: 20` — 마크 자리. 30자 닉네임을 280 에 넣어 보니 이 칸이 **0** 이 되어
              마크까지 사라졌다. 마크는 남기고, 모자라는 몫은 닉네임 칸이 줄여 낸다(아래 `head-nick`) */}
          {/* 마크만 남으면 단추가 **20px 폭**이었다(280 폰 · 11/25 · 맵시). 왼쪽은 머리 여백
              쪽으로 12 를 뻗고(바깥 여백을 당겨 마크 자리는 그대로), 오른쪽 12 는 칸 안에서 받는다.
              그래서 칸의 바닥이 20 → 32 다 */}
          <div className="head-logo-slot" style={{ display: isPC ? 'none' : 'flex', flex: '1 1 0', minWidth: 32 }}>
            <button
              type="button"
              onClick={goHome}
              aria-label="홈으로"
              style={{
                cursor: 'pointer', display: 'flex',
                alignItems: 'center', gap: 8, minWidth: 0,
                background: 'none', border: 'none', padding: '0 12px', marginLeft: -12, font: 'inherit', color: 'inherit',
              }}
            >
              <Logo cap={18} />
            </button>
          </div>

          {/* ── 새로고침 ── (2026-09-17)
              **앱으로 쓰는 사람에게는 다시 받을 길이 하나도 없었다.** 목록은 30초
              동안 받아둔 것을 다시 쓰는데, 안드로이드 앱(웹뷰)과 홈 화면에 얹은
              PWA 에는 **주소창이 아예 없다** — 폰과 PC 를 같이 쓰면 한쪽에서 적은
              것이 다른 쪽에 안 보이고, 할 수 있는 일은 앱을 껐다 켜는 것뿐이었다.
              **화면을 다시 띄우지는 않는다** — 무게 칸에 80 을 쳐놓고 세트를 세는
              중일 수 있다. 데이터만 다시 받고 적던 값은 그대로 둔다 */}
          <button
            className="tap-round"
            onClick={doRefresh}
            disabled={refreshing}
            aria-label="새로고침"
            title="새로고침"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              width: 34, height: 34, marginLeft: 'auto', marginRight: 2,
              background: 'none', border: '1px solid var(--border)', borderRadius: 999,
              color: refreshing ? 'var(--accent)' : 'var(--text-muted)',
              cursor: refreshing ? 'default' : 'pointer',
              // 도는 동안 아이콘이 돈다. 누르고 아무 일도 안 일어난 것처럼 보이면 또 누른다
              animation: refreshing ? 'spin 0.8s linear infinite' : 'none',
            }}
          >
            <NavIcon name="refresh" size={16} />
          </button>

          {/* 설정함 — 기어 하나에 전부 (2026-09-22).
              설정이 일곱 군데에 흩어져 있었다: 휴식 타이머는 운동을 시작해 타이머를
              띄워야, 숨은 홈트에서 기능성을 고른 뒤에만, 화면 켜두기와 목소리로 적기는
              **끌 길이 아예 없었다.** 새로고침 옆에 둔다 — 둘 다 「화면이 아니라 앱에
              대한 것」이라 같은 자리가 맞다 */}
          <button
            className="tap-round"
            onClick={toggleSettings}
            aria-label={onSettings ? '설정 닫기' : '설정'}
            title={onSettings ? '설정 닫기' : '설정'}
            /* **지금 설정에 있다**를 금 테두리로만 말하고 있었다 (2026-11-30 · 맵시).
               아래 칸(`TabBar`)의 다섯 자리는 `aria-current="page"` 로 말하는데
               머리의 기어 하나만 빠져 있었다 — 이 기어도 **주소를 가는 자리**다
               (`/settings`, 펼치는 칸이 아니다. 그래서 `aria-expanded` 가 아니다) */
            aria-current={onSettings ? 'page' : undefined}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              width: 34, height: 34, marginRight: 6,
              background: onSettings ? 'var(--accent-dim)' : 'none',
              border: `1px solid ${onSettings ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 999,
              color: onSettings ? 'var(--accent)' : 'var(--text-muted)',
              cursor: 'pointer', transition: 'border-color 0.15s, color 0.15s',
            }}
          >
            <NavIcon name="gear" size={16} />
          </button>

          {/* 내 계정 — 누르면 시트가 열린다.
              예전에는 이 자리가 「아바타 + 닉네임 + 로그아웃 단추」였고, 계정을 손보려면
              화면 **오른쪽 아래에 떠 있는 56px 원형 버튼**을 따로 눌러야 했다.
              같은 사람에 대한 것이 두 자리에 있었고, 떠 있는 쪽은 화면 모서리를 늘 가렸다 */}
          <button
            onClick={() => setSideMenu(v => !v)}
            aria-label="내 계정"
            aria-expanded={sideMenu}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0,
              background: 'none', cursor: 'pointer', padding: '3px 8px 3px 3px',
              border: `1px solid ${sideMenu ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 999, transition: 'border-color 0.15s',
            }}
          >
            <Avatar size={26} fontSize={13} />
            {/* `head-nick` — 340px 이하에서는 상한이 60 으로 내려간다(globals.css).
                알약 전체는 동그라미 · 여백까지 136 이라, 280 에서는 90 을 다 주면 로고 몫이
                0 아래로 떨어진다 (2026-11-18 · 맵시) */}
            <span className="head-nick" style={{
              fontFamily: "'Barlow', 'BI Sans KR', sans-serif", fontSize: 13, fontWeight: 600,
              color: 'var(--text-secondary)', maxWidth: 90,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{nickname}</span>
            {checkAdmin() && (
              <span style={{
                fontSize: 11, fontWeight: 700, color: 'var(--on-accent)', background: 'var(--accent)',
                padding: '1px 6px', borderRadius: 'var(--radius)', letterSpacing: 0.5, flexShrink: 0,
              }}>관리자</span>
            )}
          </button>
        </div>
      </header>

      {/* ── 길 줄 ── 탭 밖 화면에서만 나온다 (2026-10-16).
          탭 넷의 화면에서는 아래 탭바가 이미 그 일을 하므로 그리지 않는다 —
          같은 말을 두 자리에서 하면 한 줄만큼 본문이 좁아진다 */}
      {crumb && (
        <div style={{
          position: 'sticky', top: 0, zIndex: 30,
          display: 'flex', alignItems: 'center', gap: 9,
          padding: '8px 20px',
          background: 'var(--surface)',
          backdropFilter: 'var(--surface-blur)',
          WebkitBackdropFilter: 'var(--surface-blur)',
          borderBottom: '1px solid var(--border)',
        }}>
          <button
            onClick={goBackFromCrumb}
            aria-label="뒤로"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              // **44px 를 지킨다** — 누르는 기계에서 작은 단추는 손가락에 안 닿는다
              // (2026-10-15 에 151 자리를 한꺼번에 고친 규칙이다)
              minWidth: 44, minHeight: 32, marginLeft: -12,
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--accent)', fontSize: 16, lineHeight: 1, padding: 0,
            }}
          >←</button>
          <span style={{
            fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif",
            fontSize: 14, letterSpacing: 1.4, color: 'var(--text-primary)',
            // `minWidth: 0` 이 **말줄임의 짝**이다 — 가로 flex 자식의 `min-width`
            // 기본값은 `auto` 라 글 길이 아래로 안 줄어들고, 그러면 아래 세 줄이
            // 적혀 있어도 점셋이 영영 안 뜬다. 지금 드는 글은 앱이 정한 짧은
            // 이름이지만 길어질 날에 **눈으로만 보인다** (2026-11-17 · 맵시)
            minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{crumb.label}</span>
        </div>
      )}

      {/* 아래 탭바가 홈바만큼 두꺼워지면 **본문도 그만큼 더 비켜야** 한다 (2026-10-05).
          안 하면 목록 마지막 줄이 탭바 뒤로 들어간다 — 끝까지 스크롤해도 안 보인다

          ── **「맨 위로」 밑에 마지막 글이 영영 깔렸다** ── (2026-11-23 · 맵시)

          여백이 짐작 px(`80` · 띠 `58`)였는데 바닥에 뜨는 것들은 11/19~20 에 잰 값으로
          옮겼다 — **본문만 안 따라왔다.** 「맨 위로」는 탭바 위 30~70px 에 뜨는데 본문은
          탭바 위 15px 까지만 비켜서, **맨 아래까지 내려도** 단추 밑 글이 안 나왔다
          (360×740 에서 잼: 고객센터 `v1.0.0` 줄 · 운동 알림 마지막 세 줄 · 기능성운동
          마지막 카드 두 줄). 띠도 실제는 68~96 인데 58 만 비켰다.

          그래서 **쌓인 것을 단추와 같은 식으로 더한다**: 탭바 + 띠 + 단추 틈 30 + 단추
          40 + 숨 10. 탭바 높이에 바닥 안전 여백이 이미 들어 있고(`TabBar` 가 그 칸까지
          잰다) PC 는 `--tabbar-h` 가 0 이라 **한 식이 두 쪽을 다 맞춘다** */}
      <main className="content-area" style={{
        paddingTop: 22,
        paddingBottom: 'calc(var(--tabbar-h, 60px) + var(--restbar-h, 0px) + 80px)',
      }}>
        {/* 주소를 key 로 준다. content-area 자체는 라우트가 바뀌어도 남아 있어서
            여기에 걸린 등장 애니메이션이 첫 화면에서 한 번만 돌고 말았다 */}
        {/* 신호가 없거나 아직 못 올린 것이 있을 때만 나온다. 아무 일도 없으면 안 나온다 */}
        <OfflineBar />
        <div key={location.pathname} className="page-enter">
          {/* **화면 하나가 죽어도 앱 전체가 죽지 않게.**
              바깥에도 에러 경계가 하나 있지만 그건 라우터까지 통째로 감싸서,
              한 화면이 터지면 **탭 바까지 사라진다** — 다른 데로 갈 길이 없어진다.
              여기서 받으면 터진 자리만 안내로 바뀌고 나머지는 그대로 쓸 수 있다.
              주소를 key 로 줘서 **다른 탭으로 가면 다시 살아난다** (에러 경계는 스스로
              풀리지 않는다 — 한 번 터지면 새로 만들어야 한다) */}
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>

      {/* 휴식 띠 — 탭 바 바로 위. PC 는 아래 탭 바가 없으므로 바닥에 붙는다 */}
      {/* 폰에서는 **탭바 높이만큼** 띄운다 — 60 을 박아두면 글자를 크게 쓰는 폰에서
          탭바가 자라 띠를 덮었다(진행 막대가 가려진다 · 2026-11-19 · 맵시) */}
      <RestBar bottom={isPC ? 0 : 'var(--tabbar-h, 60px)'} />

      {/* 루틴을 마치면 뜨는 결산. 화면 둘(운동 · 옛 기록)이 같은 것을 부른다 —
          껍데기에 한 벌만 걸어두고 `showFinish()` 로 부른다 (Toast 와 같은 결) */}
      <SessionFinish />

      <TabBar />

      {/* 미니 스플래시 */}
      {showMiniSplash && (
        <MiniSplash onDone={() => { setShowMiniSplash(false); navigate('/home'); }} />
      )}

      {/* 비밀번호 변경.
          바꾸면 서버가 모든 기기의 로그인을 끊는다 — 그래서 여기서도 로그아웃하고 로그인으로 보낸다.
          그대로 두면 다음 요청에서 401 을 맞고 영문 모른 채 튕긴다 */}
      {/* 계정 삭제 — 30일 뒤에 지워지고, 그 안에 다시 로그인하면 되살아난다.
          예약하면 서버가 그 자리에서 로그아웃시키므로 여기서도 나가야 한다 */}
      {deleting && (
        <Suspense fallback={null}><AccountDeleteModal
          onClose={() => setDeleting(false)}
          onDeleted={async (info) => {
            setDeleting(false);
            await logout();
            navigate('/login', { state: { deleted: info } });
          }}
        /></Suspense>
      )}

      {/* **여기서도 줄을 먼저 올린다** (2026-09-22 에 찾았다).
          비밀번호를 바꾸면 다시 로그인해야 하는데, 그냥 `logout()` 을 부르고 있어서
          **신호 없을 때 적어둔 기록이 그대로 사라졌다.** 계정 삭제와는 다르다 —
          그쪽은 기록도 같이 지우는 것이지만, 이쪽은 계속 쓸 계정이다.
          비밀번호를 **새로 정하는** 쪽도 같다 (`reset-password` 가 리프레시 토큰을 버린다) */}
      {changingPw && (
        <Suspense fallback={null}>
          {changingPw === 'make' ? (
            <PasswordResetModal
              fixedEmail={readLS(EMAIL_KEY) || ''}
              onClose={() => setChangingPw(false)}
              onDone={async () => {
                setChangingPw(false);
                await leaveApp();
                navigate('/login');
              }}
            />
          ) : (
            <PasswordChangeModal
              onClose={() => setChangingPw(false)}
              onChanged={async () => {
                setChangingPw(false);
                await leaveApp();
                navigate('/login');
              }}
            />
          )}
        </Suspense>
      )}

      {/* 이미지 확대 모달 */}
      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: LAYER.모달,
            cursor: 'zoom-out',
          }}
        >
          <img
            src={zoomImg}
            alt="확대"
            decoding="async"
            style={{
              maxWidth: '90vw',
              maxHeight: '85vh',
              borderRadius: 'var(--radius-lg)',
              border: '2px solid var(--accent)',
              objectFit: 'contain',
            }}
          />
          <div style={{
            position: 'absolute',
            top: 20,
            right: 20,
            color: 'var(--text-primary)',
            fontSize: 24,
            cursor: 'pointer',
          }}>✕</div>
        </div>
      )}

      {/* 내 계정 시트 — 머리의 아바타 아래에 붙는다.
          **길찾기는 여기 없다.** 예전에는 이 안에 「홈 / 운동 / 기록·분석 / 도움 / 관리」
          다섯 무리 열한 줄이 들어 있었다. 아래 탭바와 더보기가 이미 같은 곳을 전부
          담고 있어서, 앱의 세 번째 메뉴였다. 여기는 **나에 대한 것**만 한다 —
          사진 · 닉네임 · 비밀번호 · 로그아웃 */}
      {sideMenu && (
        <div
          onClick={() => setSideMenu(false)}
          style={{ position: 'fixed', inset: 0, zIndex: LAYER.뒤판, background: 'rgba(0,0,0,0.35)' }}
        />
      )}
      <div ref={sideRef} style={{
        // ── ★ **머리에 매달린 서랍도 아래로 넘친다** ── (2026-11-20 · 정석 1차)
        //
        // 11/20 에 고친 덮개 넷은 `inset: 0` 이라 자가 본다. 이 칸은 `top: 58` ·
        // `right: 12` 로 **머리에 매달려** 있어서 그 과녁 밖이었고, **아래 끝도 넘침
        // 손도 없었다.** 담긴 것은 사진 · 닉네임 · 이메일 · 서랍 줄 여럿 · 비밀번호 ·
        // 로그아웃 · 계정 삭제다 — 글자를 150~200% 로 쓰면 그 줄들이 **화면 아래로
        // 나가고**, 스크롤이 없으니 **로그아웃과 계정 삭제에 닿을 수가 없다.**
        //
        // 아래 끝을 화면에 묶고(`100dvh` — 주소창이 접히는 폰에서 `vh` 는 거짓말을
        // 한다) 넘치면 **서랍 안에서** 구르게 한다. 가운데 맞춤은 없으므로 위로
        // 넘치는 쪽은 생기지 않는다
        position: 'fixed',
        top: 58,
        right: 12,
        maxHeight: 'calc(100dvh - 58px - 12px)',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        zIndex: LAYER.서랍,
        display: sideMenu ? 'flex' : 'none',
        flexDirection: 'column', alignItems: 'flex-end',
      }}>
        {sideMenu && (
          <Suspense fallback={null}><AccountSheet
            nickname={nickname}
            email={readLS(EMAIL_KEY) || ''}
            photo={profilePhoto}
            onPickPhoto={() => fileRef.current?.click()}
            onDeletePhoto={handlePhotoDelete}
            onZoomPhoto={setZoomImg}
            photoStage={photoStage}
            photoFail={photoFail}
            onClearPhotoFail={() => setPhotoFail('')}
            onSaveNick={saveNickname}
            savingNick={savingNick}
            drawer={drawerItems}
            onGo={(item) => { setSideMenu(false); navigate(item.path + (item.param ? `?p=${encodeURIComponent(item.param)}` : '')); }}
            onChangePw={(isSocial) => { setSideMenu(false); setChangingPw(isSocial ? 'make' : 'change'); }}
            onLogout={async () => { setSideMenu(false); await leave(); }}
            onDeleteAccount={() => { setSideMenu(false); setDeleting(true); }}
          /></Suspense>
        )}
        {/* 사진 고르는 칸은 시트 밖에 둔다 — 시트가 닫히면서 같이 사라지면
            고른 파일이 `onChange` 에 닿기 전에 입력칸이 없어진다 */}
        <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
      </div>

      {/* 보이지 않는 표. **300px 자리**에 두고 이것이 화면에서 벗어나면 단추를
          그린다 — 스크롤을 안 듣고 같은 일을 한다 (위 `topMarkRef` 참고).
          `position: absolute` 라 어느 화면의 자리도 안 밀어낸다 */}
      <span
        ref={topMarkRef}
        aria-hidden="true"
        style={{ position: 'absolute', top: 300, left: 0, width: 1, height: 1, pointerEvents: 'none' }}
      />

      {showTopBtn && (
        <button
          className="tap-round"
          // 움직임을 줄여둔 사람에게는 **스르륵 없이** 바로 올린다 — 멀미가 나는
          // 움직임이다. 판단은 `data/motion` 한 벌에 있다 (12/4 에 여기 손으로 베낀
          // 식을 걷었다 — 같은 식이 세 벌이었고 여덟 자리는 안 따라와 있었다)
          // ★ `onClick={위로}` 로 두면 **클릭 이벤트가 첫 인자로** 들어가
          // `위로(event)` 가 된다 — `event.scrollTo` 가 없어 조용히 돌아오고 단추가
          // 죽는다. 감싸서 부른다 (12/4 에 내가 이 꼴로 한 번 넣었다)
          onClick={() => 위로()}
          style={{
            // ── **떠 있는 것끼리도 겹친다** ── (2026-11-20 · 맵시)
            //
            // 11/19 에 「탭바 위로 30」을 짐작한 px 에서 `--tabbar-h` 로 옮겼다. 층도
            // 자리도 탭바와는 안 겹치게 됐는데, **쉬는 띠를 빼먹었다** —
            //
            //     쉬는 띠    bottom 탭바          · 높이 68(기본)~96(글자 200%) · z 9998
            //     맨 위로    bottom 탭바 + 30     · 40×40                      · z 50
            //
            // 단추가 띠 **안에 통째로 들어가 있었다.** 층은 띠가 위라서(9998 > 50)
            // **쉬는 동안 내내 눌리지 않았다** — 눌러도 띠가 먹는다. 띠에는 종목 이름이
            // 적혀 있어 단추도 안 보인다. 글자를 키울수록 더 깊이 묻힌다.
            //
            // 둘 다 제 높이를 알리니(`--tabbar-h` · `--restbar-h`) **쌓인 것을 다 더한다.**
            // 띠가 없으면 `--restbar-h` 가 **0** 이라(`RestBar` 가 내려갈 때 0 을 적는다)
            // 지금과 똑같은 자리다. PC 는 탭바가 사이드바라 `--tabbar-h` 가 0 이고,
            // 그래서 `isPC` 갈래를 걷었다 — 한 식이 두 쪽을 다 맞춘다
            position: 'fixed',
            bottom: 'calc(var(--tabbar-h, 60px) + var(--restbar-h, 0px) + 30px)',
            left: 20,
            // ★ 이 키는 **px 로 둔다** — 본문 아래 여백이 이 수를 읽어 비킨다
            //   (`check-layer` 의 「본문이 떠 있는 것만큼 비키는가」). `max(40px, 2.2em)`
            //   으로 바꿨더니 그 자가 키를 못 읽어 울었고, 울어야 맞았다 — 단추가 글자를
            //   따라 88 까지 자라면 **맨 아래 글이 단추에 깔린다.** ↑ 한 글자는 200% 에서
            //   36px 이고 flex 가 가운데 앉히니 잘리지 않는다 (11/27 · 맵시)
            width: 40, height: 40, borderRadius: '50%',
            background: 'var(--accent)', color: 'var(--on-accent)', border: 'none',
            fontSize: 18, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 50, transition: 'opacity 0.2s',
          }}
          // `title` 만으로는 읽어주는 도구가 늘 읽지 않는다. 「↑」 하나는
          // 무슨 단추인지 알 수 없는 글자다
          aria-label="맨 위로"
          title="맨 위로"
        >↑</button>
      )}
    </div>
  );
}
