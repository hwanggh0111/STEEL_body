// 열쇠 이름의 `ironlog_` 는 이 앱의 옛 이름이다. **일부러 그대로 둔다** —
// 이름은 아무 데도 안 보이는데, 바꾸면 쓰던 사람의 브라우저에 남은 것을 못 찾는다
// (프로필 사진 · 비교 사진 · 점검 캐시가 통째로 사라진다).
// 2026-08-28 에 파일 이름과 패키지 이름만 steelbody 로 옮겼다가,
// **2026-09-01 에 앱 이름을 BLACK IRON 으로 정했다.**
// 그런데 여기 열쇠 이름은 `ironlog_` 와 `steelbody_` 로 남아 있다 — **일부러 그대로 둔다.**
// 이름은 아무 데도 안 보이는데, 바꾸면 쓰던 사람의 프로필 사진 · 비교 사진 ·
// 휴식 타이머 설정 · 답변 확인 시각이 통째로 사라진다.
// **앱 이름이 바뀔 때마다 따라 바꾸면 안 되는 자리다.**
// 브라우저에 남겨두는 것들의 이름.
//
// **왜 한 곳에 모으는가.** 로그아웃할 때 지울 목록(`store/authStore.js` 의
// `LOGOUT_KEYS`)과, 실제로 저장하는 화면이 **따로 적어두고 있었다.** 그러면 새 키를
// 만든 사람이 목록에 넣는 것을 잊는다. 실제로 잊혔다 —
//
//   - 몸 사진 두 개 → 같은 기기에서 다음 사람이 로그인하면 **앞 사람 사진**이 떴다
//   - 검색 기록 → 앞 사람이 무엇을 찾았는지 그대로 보였다
//   - 답변 확인 시각 → 앞 사람의 시각이 남아, 새 사람의 답변이 **이미 읽은 것**으로
//     처리돼 「답변이 왔어요」가 영영 안 떴다
//
// 그래서 이름을 여기 두고, 지우는 쪽은 `PER_USER_KEYS` 를 그대로 쓴다.
// 새 키를 여기 만들면 지우는 일은 저절로 따라온다.

// ── 사람마다 다른 것. 로그아웃하면 지운다 ──
//
// **누구인지를 적어두는 다섯에도 이름을 준다** (2026-10-27).
// 여태 이 다섯은 아래 `PER_USER_KEYS` 에 **글자로만** 들어 있었다. 그래서 쓰는 쪽은
// `readLS('ironlog_email')` 처럼 **글자를 또 적었고, 그 자리가 열여섯이었다.**
// 이 파일의 첫 줄(「따로 적어두면 새 키를 목록에 넣는 것을 잊는다」)이 말하는 바로
// 그 모양이라, 이름을 주고 양쪽이 같은 것을 보게 한다.
export const TOKEN_KEY = 'token';
export const NICKNAME_KEY = 'nickname';
export const EMAIL_KEY = 'ironlog_email';
export const ROLE_KEY = 'ironlog_role';
export const AUTO_LOGIN_KEY = 'auto_login';
export const SAVED_ID_KEY = 'saved_id';
export const SAVED_NICKNAME_KEY = 'saved_nickname';

export const PROFILE_PHOTO_KEY = 'ironlog_profile_photo';
export const COMPARE_PHOTOS_KEY = 'ironlog_photos';
export const SEARCH_HISTORY_KEY = 'ironlog_search_history';
export const SEEN_REPLY_KEY = 'steelbody_report_seen_reply';
// 관리자가 **새 오류를 언제까지 봤나** (`components/useNewClientErrors.js`).
// 사람에 딸린 것이라 로그아웃하면 지운다 — 안 지우면 다음 관리자에게 앞 사람이
// 본 시각이 남아 새 오류가 「이미 본 것」으로 처리된다 (위의 「답변 확인 시각」과
// 똑같은 자리다). **목록에 없던 하나**였다 (2026-10-27)
export const ERRORS_SEEN_KEY = 'ironlog_errors_seen';
// 신호가 없을 때 쓰는 둘 (`data/offline.js`).
//   cache — 마지막으로 받아온 기록. 못 받아오면 이것으로 그린다
//   queue — 아직 못 올린 기록. **사람이 적은 것이라 제일 잃으면 안 되는 값이다**
// 사람마다 다르므로 로그아웃하면 지운다 — 다음 사람 화면에 앞 사람 기록이 뜨면 안 된다.
// (줄에 남은 것이 있으면 로그아웃 전에 화면이 먼저 말린다. `Layout` 참고)
export const WORKOUT_CACHE_KEY = 'ironlog_workouts_cache';
export const WORKOUT_QUEUE_KEY = 'ironlog_workout_queue';
// 달력의 그날 메모도 같은 둘을 쓴다 (`data/offlineNotes.js`).
// **메모도 헬스장에서 적는다** — 「어깨가 안 좋아 가볍게」는 집에 와서 적는 말이 아니다.
// 세트를 적는 것만 담아두고 메모는 못 적게 두면, 사람은 같은 자리에서 한 번은 되고
// 한 번은 안 되는 앱을 쓰게 된다.
export const NOTE_CACHE_KEY = 'ironlog_day_notes_cache';
export const NOTE_QUEUE_KEY = 'ironlog_day_note_queue';
// **진행 중인 루틴도 지하에서 이어진다** (2026-11-04, `data/offlineSession.js`).
// 사본은 없다 — 진행표는 서버가 들고 있고 받아오면 되는 것이라, 담을 값은
// **못 올린 누름**뿐이다(세트 체크 · 칸 넘김). 그것은 사람이 손으로 누른 것이다.
// 줄 하나에 어느 진행표의 것인지를 같이 담는다(루틴을 새로 시작하면 버린다)
export const SESSION_QUEUE_KEY = 'ironlog_routine_session_queue';
// 체형에서 **지난 번 사진으로 잰 비율** (2026-09-22). 사진이 아니라 숫자 몇 개지만
// **그 사람의 몸**이다 — 안 지우면 다음에 로그인한 사람이 앞 사람 실루엣을
// 점선으로 겹쳐 보게 된다. 위에 적힌 「몸 사진 두 개」와 똑같은 자리다.
export const SHAPE_RATIOS_KEY = 'shape:lastRatios';
// 체형에서 **잰 비율의 이력** (2026-09-29, 04 단계). 위의 한 칸(`SHAPE_RATIOS_KEY`)이
// 하던 일을 넘겨받았다 — 「지난 번」 말고 **처음과도** 견주려면 한 칸으로는 안 된다.
// 옛 한 칸은 **지우는 목록에 그대로 둔다**: 쓰던 사람의 브라우저에 아직 남아 있고,
// 그것도 그 사람의 몸이라 로그아웃하면 같이 지워져야 한다.
// 여기에도 **사진은 안 들어간다** — 비율 숫자와 날짜뿐이다.
export const SHAPE_LOG_KEY = 'shape:log';
// 지금 있는 헬스장 (`store/gymStore.js`). 세팅 자체는 서버에 있고, **어디 있는지만**
// 기기에 남긴다 — 폰에서 고른 곳이 집 PC 까지 바뀌면 안 되기 때문이다.
// 그래도 **사람이 바뀌면 지운다**: 다음에 로그인한 사람이 앞 사람이 다니는 헬스장
// 이름으로 시작하게 둘 이유가 없다 (2026-09-22 에 옮겼다).
export const GYM_KEY = 'steelbody_gym';
// 지난번에 한 홈트 프로그램 (`pages/HomeworkoutPage.jsx`). 홈트는 아직 서버에 안
// 쌓여서 기기에만 남는데, **그 사람이 한 것**이다 — 안 지우면 다음 사람 화면에
// 「지난번에 ○○ 하셨네요」가 앞 사람 것으로 뜬다 (2026-09-22 에 찾았다).
export const HOME_LAST_KEY = 'steelbody_home_last';
// 홈트에서 **멈춘 자리** (2026-10-27, `data/homeworkoutResume.js`).
// 어느 판의 몇 번째 칸에서 몇 초 남기고 멈췄나 · 넘긴 동작 번호뿐이다.
// 그래도 **그 사람이 하던 것**이라 로그아웃하면 지운다 — 다음에 로그인한 사람에게
// 「8번째 운동에서 멈췄어요」가 남아 있으면 안 된다 (위의 「지난번에 한 것」과 같은 자리다).
export const HOME_RESUME_KEY = 'steelbody_home_resume';
// 홈트에서 **숨이 가라앉는 데 걸린 초** (2026-09-30, `data/breathRecover.js`).
// 소리는 안 들어간다 — 초 · 날짜 · 어느 동작이었나뿐이다. 그래도 **그 사람의 몸**이라
// 로그아웃하면 지운다(체형의 비율 이력과 똑같은 자리다). 회복이 빨라진 자취를 다음에
// 로그인한 사람이 자기 것으로 보게 둘 이유가 없다.
export const BREATH_LOG_KEY = 'breath:recover';
// 서랍의 「부위」 화면에 적어둔 **아픈 곳** (2026-09-30, `data/sorePart.js`).
// 부위 이름과 적은 날뿐이지만 **그 사람의 몸**이라 로그아웃하면 지운다 — 다음에
// 로그인한 사람에게 「어깨 4일째」가 남아 있으면 안 된다.
export const SORE_KEY = 'parts:sore';

// 바 무게 (원판 계산에 쓴다). **기기의 것이다** — 로그아웃해도 남긴다.
// 그 사람이 누구냐가 아니라 **그 헬스장에 어떤 바가 있느냐**이기 때문이다
export const BAR_KEY = 'gym:bar';

// 지문·얼굴로 잠금 풀기 (`data/lockBio.js`, 2026-11-19 · 시안 1119 ⑤).
// **기기에 만든 열쇠의 이름**만 담는다 — 지문 자체는 기기의 보안 칸에만 있고
// 브라우저도 우리도 못 본다. 네 자리(`LOCK_KEY_NAME`)와 같은 결이라 로그아웃해도 남긴다
export const LOCK_BIO_KEY = 'steelbody_lock_bio';

// 잠금 화면에서 **틀린 횟수 · 마지막으로 틀린 때** (2026-11-25 · 근호). 메모리에만 두니
// 새로고침 한 번에 0 으로 돌아가 다섯 번마다 쉬는 시간이 사라졌다(네 자리 만 개를 쉬지
// 않고 다 해볼 수 있었다). 네 자리와 같은 기기의 것이라 로그아웃해도 남긴다
export const LOCK_TRIES_KEY = 'steelbody_lock_tries';

// **어디에 뭐가 있나 안내를 봤나** (`data/appGuide.js` · 2026-11-30 · 맵시).
// **사람의 것**이다 — 같은 기기에서 다음 사람이 로그인하면 그 사람에게는 처음이다.
// 안 지우면 이 파일 머리글이 적어둔 그 꼴이 된다(앞 사람의 「봤다」가 남아 새 사람이
// 안내를 영영 못 본다).
export const GUIDE_SEEN_KEY = 'steelbody_guide_seen';

export const PER_USER_KEYS = [
  // 누구인지 · 기억해둔 것
  TOKEN_KEY, NICKNAME_KEY, ROLE_KEY, EMAIL_KEY,
  AUTO_LOGIN_KEY, SAVED_ID_KEY, SAVED_NICKNAME_KEY,
  // 그 사람의 것
  PROFILE_PHOTO_KEY,
  COMPARE_PHOTOS_KEY,
  SEARCH_HISTORY_KEY,
  SEEN_REPLY_KEY,
  ERRORS_SEEN_KEY,
  WORKOUT_CACHE_KEY,
  WORKOUT_QUEUE_KEY,
  NOTE_CACHE_KEY,
  NOTE_QUEUE_KEY,
  SESSION_QUEUE_KEY,
  SHAPE_RATIOS_KEY,
  SHAPE_LOG_KEY,
  GYM_KEY,
  HOME_LAST_KEY,
  HOME_RESUME_KEY,
  BREATH_LOG_KEY,
  SORE_KEY,
  GUIDE_SEEN_KEY,
];

// ── 기기의 것. 로그아웃해도 남긴다 ──
//
// 점검 안내는 누가 쓰든 같은 것이고, 휴식 타이머 설정(길이 · 소리 · 진동)은 그 기기에서
// 어떻게 쓰는지에 대한 취향이다. 사람이 바뀐다고 다시 정하게 할 이유가 없다.
export const MAINT_KEY = 'ironlog_maintenance';
export const MAINT_VERSION_KEY = 'ironlog_maint_version';
// **마지막으로 받아본 소셜 제공자 목록** (`components/SocialLoginButtons.jsx`, 2026-10-28).
//
// 못 물어봤을 때 **구글만 지어내고 있었다.** 그러면 네이버로 가입한 사람은 그
// 순간 들어올 길이 사라진다 — 소셜로만 들어온 사람에게는 **비밀번호가 없다.**
// 아무 것도 안 보여주는 것도 답이 아니라서, 지어내는 대신 **지난번에 서버가
// 말해준 것**을 쓴다. 누가 쓰든 같은 값이라 로그아웃해도 남긴다.
export const PROVIDERS_KEY = 'steelbody_oauth_providers';
// 휴식 타이머 취향 여섯 (`store/restTimerStore.js`). 길이 · 소리 · 음색 · 진동 · 볼륨 ·
// 자동 시작 — 그 기기에서 어떻게 쓰는지에 대한 취향이라 사람이 바뀌어도 남긴다.
export const REST_KEYS = {
  auto: 'steelbody_rest_auto',
  duration: 'steelbody_rest_duration',
  sound: 'steelbody_rest_sound',
  tone: 'steelbody_rest_tone',
  vibrate: 'steelbody_rest_vibrate',
  volume: 'steelbody_rest_volume',
};
// 설정함이 들고 있는 것들 (`store/settingsStore.js`, 2026-09-22).
//
// 여태 **아무 데서도 못 끄던 것들**이다 — 화면 켜두기는 코드에만 있었고, 목소리로
// 적기는 운동 화면 안에만 있었다. 전부 **그 기기에서 어떻게 쓰는지**에 대한 취향이라
// 로그아웃해도 남긴다.
//
// 휴식 타이머 여섯(소리 · 음색 · 볼륨 · 진동 · 자동 · 길이)은 여기 없다 —
// `REST_KEYS` 가 이미 갖고 있고, 설정 화면은 그쪽을 그대로 불러 쓴다.
// **같은 값을 두 벌로 두지 않는다.**
export const SETTINGS_KEYS = {
  keepAwake:   'steelbody_set_keepawake',
  voiceLog:    'steelbody_set_voicelog',
  prBanner:    'steelbody_set_prbanner',
  finishCard:  'steelbody_set_finishcard',
  breath:      'steelbody_set_breath',
  breathWhere: 'steelbody_set_breath_where',
  breathMax:   'steelbody_set_breath_max',
  breathSense: 'steelbody_set_breath_sense',
  // 인바디 점수 (2026-09-29). **기본은 꺼짐** — 이 앱은 몸에 점수를 안 매기기로
  // 했으므로(8/25), 보고 싶은 사람이 켜는 것이다. 그 기기에서 어떻게 볼지에 대한
  // 취향이라 로그아웃해도 남긴다.
  inbodyScore: 'steelbody_set_inbodyscore',
};

// 운동마다 쉬는 시간 (`data/restPerExercise.js`, 2026-11-19 · 시안 1119 ②).
//
// 길이가 **기기에 하나**였다(위 `REST_KEYS.duration`) — 스쿼트에 3분을 맞춰두면 컬에서도
// 3분을 기다렸다. 운동 이름 → 초 의 표를 한 줄(JSON)로 담는다. 휴식 취향 여섯과 같은 결이라
// **그 기기의 것**이고 로그아웃해도 남긴다.
export const REST_PER_EXERCISE_KEY = 'steelbody_rest_per_exercise';

// 그 짐에 **없는 것** (`data/altExercise.js`, 2026-11-19 · 시안 1119 ③).
//
// 강남점에 레그 익스텐션이 없다는 것은 **그 헬스장 이야기**다 — 바 무게를 기기에 두는 것과
// 같은 까닭이다(위 `BAR_KEY` 머리글). 짐 이름 → 없는 운동 이름들 의 표를 한 줄(JSON)로 담는다.
export const GYM_MISSING_KEY = 'steelbody_gym_missing';

// 휴식 알림 권한을 **물어본 적이 있나** (`data/restAlarm.js`).
// 세트마다 묻지 않으려고 이 기기에 적어둔다 — 그 기기의 것이라 로그아웃해도 남긴다.
// **여기 없었다** (2026-10-27): 이름을 모으는 파일인데 이 하나가 밖에만 있었다
export const REST_ASKED_KEY = 'steelbody_rest_notify_asked';

// 내가 만든 알림 소리 (`data/customTones.js`, 2026-09-22).
// 고른 재료(높이 · 몇 번 · 빠르기 · 결)만 남긴다 — **소리 파일은 안 받는다**.
// 그 기기에서 어떻게 쓰는지에 대한 취향이라 로그아웃해도 남긴다.
export const CUSTOM_TONES_KEY = 'steelbody_my_tones';

// 앱 잠금. **기기의 가림막**이라 로그아웃해도 남긴다 — 로그인은 그보다 센 자물쇠다.
//
// 여기 「계산이 `data/appLock.js` 에 있어서 이름도 거기 둔다」고 적어두고 **양쪽에
// 똑같은 글자를 적어뒀다** (2026-10-27 에 찾았다). 이 파일의 첫 줄이 「이름을 여기
// 두고 지우는 쪽은 `PER_USER_KEYS` 를 그대로 쓴다」인데, 그 파일 안에서 두 벌이
// 된 셈이다. 이제 `appLock.js` 가 **이것을 가져다 쓴다**
export const LOCK_KEY_NAME = 'steelbody_lock';
// 「로그인이 풀렸어요」를 로그인 화면에 한 번 알리는 쪽지 (`api/client.js`).
// 로그인 화면이 읽고 그 자리에서 지운다 — 사람에 딸린 것이 아니다.
export const SESSION_EXPIRED_KEY = 'session_expired';
