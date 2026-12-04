// 접속자 IP 를 **진짜 사람의 주소로 읽는가** (2026-10-15)
//
//   npm run proxy
//
// 10/14 에 배포본의 차단 목록에 `10.31.78.209` · `10.31.50.190` 이 남아 있었다.
// 사람 IP 가 아니라 **Render 내부 프록시 주소**다. `TRUST_PROXY=1` 이 홉 수로
// 세고 있었고, Render 는 XFF 끝에 내부 주소를 하나 더 붙인다.
//
// 그래서 **한 명이 차단되면 그 홉을 지나는 사람이 전부 막혔다** — 내가 점검하다
// 차단되자 다른 통신망에 있던 핸드폰까지 못 들어왔다. rate limit 도 사람별이 아니라
// 전체 한 덩어리로 걸렸다.
//
// 이 검사가 지키는 것은 셋이다 —
//   1. `TRUST_PROXY` 값이 홉 수가 아니라 **사설 범위**로 읽히는가
//   2. 실제 express 의 `req.ip` 가 위조 XFF 에도 **진짜 공인 IP** 를 주는가
//   3. 사설 주소는 차단 목록에 **못 들어가는가** (들어가면 그 자체가 잘못된 신호다)
//
// 서버를 띄우지 않는다 — 임시 express 하나를 127.0.0.1 의 빈 포트에 올려서 본다.
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
// ── ★ **되돌려: IP 를 믿는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서 9번)
//
// 이 자가 지키는 자리가 **10/15 에 실제로 터진 그 버그**다 — `TRUST_PROXY` 를
// 잘못 읽으면 `req.ip` 가 **내부 주소(10.31.x.x)**가 되고, 그러면 차단 목록이
// **사람이 아니라 Render 의 홉**을 막는다. 한 사람이 막히면 **그 뒤 모두가 막힌다.**
// 그런데 **되돌려가 없었다.**
//
// ★ 독은 `src/config/trustProxy.js` 의 **사본**(임시 자리)에 넣는다. 그 파일은
// 다른 것을 안 부르는 48줄이라 사본이 그대로 돈다 — 공유 트리의 소스는 안 만지고,
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니다. 과녁 글자가 없으면 **터진다.**
const 독들 = {
  '1': { 이름: "'true'(모두 신뢰)를 받아 버린다 — 10/15 그 구멍",
    과녁: "  return false; // 'true'(모두 신뢰)는 일부러 안 받는다",
    바꿈: "  if (v === 'true') return true;\n  return false; //" },
  '2': { 이름: "'private' 을 사설 범위가 아니라 홉 수 1 로 읽는다",
    과녁: "if (v === 'private' || v === 'auto') return TRUST_PRIVATE;",
    바꿈: "if (v === 'private' || v === 'auto') return 1;" },
  '3': { 이름: "앞뒤 공백·대문자를 안 흘린다",
    과녁: "String(raw ?? '').trim().toLowerCase()",
    바꿈: "String(raw ?? '')" },
};
const 독번호 = process.env.PROXY_REVERT || null;

// 독이 없으면 **그대로** 부른다 (평소 바퀴는 하나도 안 달라진다)
let 과녁길 = '../src/config/trustProxy';
if (독번호 && 독들[독번호]) {
  const 독 = 독들[독번호];
  const os = require('os');
  const 원본길 = path.join(__dirname, '..', 'src', 'config', 'trustProxy.js');
  const 글 = fs.readFileSync(원본길, 'utf-8');
  if (!글.includes(독.과녁)) {
    console.log('터졌다: 되돌림 과녁을 못 찾았다 — ' + 독.이름);
    process.exit(1);
  }
  const 방 = fs.mkdtempSync(path.join(os.tmpdir(), 'proxy-revert-' + process.pid + '-'));
  과녁길 = path.join(방, 'trustProxy.cjs');
  fs.writeFileSync(과녁길, 글.replace(독.과녁, 독.바꿈), 'utf-8');
  console.log('※ 되돌림 ' + 독번호 + ' — ' + 독.이름 + ' (아래에 FAIL 이 있어야 한다)');
  process.on('exit', () => { try { fs.rmSync(방, { recursive: true, force: true }); } catch { /* 곁두리 */ } });
}
// eslint-disable-next-line import/no-dynamic-require, global-require
const { parseTrustProxy, TRUST_PRIVATE } = require(과녁길);

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

console.log('── TRUST_PROXY 값을 어떻게 읽나 ──');
ok('없으면 안 믿는다', parseTrustProxy(undefined), false);
ok('빈 값도 안 믿는다', parseTrustProxy(''), false);
ok('"0" 은 안 믿는다', parseTrustProxy('0'), false);
ok('"true" 는 안 받는다 (그게 구멍이었다)', parseTrustProxy('true'), false);
ok('"private" → 사설 범위', parseTrustProxy('private'), TRUST_PRIVATE);
ok('"auto" 도 같다', parseTrustProxy('AUTO'), TRUST_PRIVATE);
ok('숫자는 아직 받는다 (셀 수 있는 곳용)', parseTrustProxy('1'), 1);
ok('앞뒤 공백·대문자를 흘린다', parseTrustProxy('  Private '), TRUST_PRIVATE);

console.log('\n── 배포본 설정이 홉 수로 돌아가 있지 않은가 ──');
// 이 검사의 본체다. 누가 render.yaml 을 "1" 로 되돌리면 여기서 걸린다.
const yaml = fs.readFileSync(path.join(__dirname, '..', '..', 'render.yaml'), 'utf8');
const m = yaml.match(/key:\s*TRUST_PROXY\s*\n\s*value:\s*"?([^"\n]+)"?/);
ok('render.yaml 에 TRUST_PROXY 가 있다', !!m, true);
const deployed = m ? m[1].trim() : '(없음)';
ok('배포본 값이 사설 범위로 읽힌다', parseTrustProxy(deployed), TRUST_PRIVATE);
if (/^\d+$/.test(deployed)) {
  console.log('     ↑ 홉 수(' + deployed + ')로 돌아가 있다. Render 는 홉이 하나 더 있어서,');
  console.log('       이 값으로는 차단 목록에 10.31.x.x 같은 내부 주소가 다시 들어간다.');
}

console.log('\n── 사설 주소는 사람이 아니다 ──');
const guard = require('../src/middleware/aiGuard');
for (const ip of ['10.31.78.209', '192.168.0.5', '172.16.0.1', '169.254.1.1', '127.0.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.9.9.9', 'unknown']) {
  ok('사설로 본다: ' + ip, guard.isPrivateIp(ip), true);
}
for (const ip of ['203.0.113.9', '8.8.8.8', '172.32.0.1', '::ffff:203.0.113.9', '2001:4860:4860::8888']) {
  ok('공인으로 본다: ' + ip, guard.isPrivateIp(ip), false);
}

console.log('\n── 사설 주소가 차단 목록에 들어가나 ──');
// 진짜 DB 는 안 건드린다
const TMP = require('./_tmpdb.cjs').임시길('proxy');
for (const f of [TMP, TMP.replace(/\.json$/, '') + '.photos.json']) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
process.env.DB_FILE = TMP;
const db = require('../src/db');
// 나가는 길에 임시 DB 를 치운다 — `db.js` 의 exit 손이 되살리는 것까지 (2026-10-28)
require('./_tmpdb.cjs')(TMP);

guard.manualBlock('10.31.78.209', 60);
ok('사설 주소는 막아도 안 들어간다', db.listBlocks().some(b => b.ip === '10.31.78.209'), false);
guard.manualBlock('203.0.113.9', 60);
ok('공인 주소는 그대로 막힌다', db.listBlocks().some(b => b.ip === '203.0.113.9'), true);

// 10/14 에 남은 것처럼 파일에 이미 사설 주소가 적혀 있는 경우 —
// 서버가 뜰 때 램에 올리지 않고 파일에서도 걷어내야 한다
db.blockIp('10.31.50.190', Infinity, 4, '검사: 예전에 잘못 적힌 것');
db.flushNow();
ok('파일에는 들어 있다 (걷기 전)', db.listBlocks().some(b => b.ip === '10.31.50.190'), true);
guard.hydrateBlocks();
ok('뜰 때 램에 안 올린다', guard.getSuspiciousIPs().includes('10.31.50.190'), false);
ok('파일에서도 걷어낸다', db.listBlocks().some(b => b.ip === '10.31.50.190'), false);
ok('공인 차단은 그대로 살아 있다', guard.getSuspiciousIPs().includes('203.0.113.9'), true);

console.log('\n── 실제 express 의 req.ip ──');
const CLIENT = '203.0.113.9';
const cases = [
  ['정상 (엣지 → 내부홉)', '203.0.113.9, 10.31.78.209', CLIENT],
  ['정상 3홉 (내부홉이 하나 더)', '203.0.113.9, 10.31.78.209, 10.31.50.190', CLIENT],
  ['위조 — 클라가 XFF 를 먼저 적음', '1.2.3.4, 203.0.113.9, 10.31.78.209', CLIENT],
  ['위조 — 사설 가면', '10.9.9.9, 203.0.113.9, 10.31.78.209', CLIENT],
  ['위조 — IPv4-mapped 사설 가면', '::ffff:10.9.9.9, 203.0.113.9, 10.31.78.209', CLIENT],
  ['헤더 없이 직접 접속', null, '127.0.0.1'],
];

const app = express();
app.set('trust proxy', parseTrustProxy('private'));
app.get('/', (req, res) => res.json({ ip: req.ip }));

const srv = http.createServer(app).listen(0, '127.0.0.1', async () => {
  const port = srv.address().port;
  for (const [label, xff, want] of cases) {
    const headers = xff ? { 'x-forwarded-for': xff } : {};
    const body = await new Promise((done, fail) => {
      const r = http.get({ port, host: '127.0.0.1', path: '/', headers }, (res) => {
        let s = ''; res.on('data', (d) => (s += d)); res.on('end', () => done(s));
      });
      r.on('error', fail);
    });
    ok(label, JSON.parse(body).ip, want);
  }
  srv.close();

  for (const f of [TMP, TMP.replace(/\.json$/, '') + '.photos.json']) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  console.log('\n' + (bad === 0 ? '전부 통과' : bad + '건 실패'));
  // ── ★ 되돌려 FAIL — 저를 네 번 돌려 **독마다 어느 칸이 우는지** 적는다 ──
  if (process.argv.includes('--되돌려') && !독번호) {
    console.log('');
    console.log('── 되돌려 FAIL — IP 를 믿는 선을 하나씩 걷어 본다 ──');
    const 울어야한다 = (무엇, 참인가) => {
      if (!참인가) bad += 1;
      console.log((참인가 ? 'OK   ' : 'FAIL ') + 무엇);
    };
    const { spawnSync } = require('child_process');
    const 돌리기 = (번호) => {
      const r = spawnSync(process.execPath, [__filename],
        { encoding: 'utf-8', env: { ...process.env, PROXY_REVERT: 번호 || '' } });
      const 글 = (r.stdout || '') + (r.stderr || '');
      return {
        나간값: r.status,
        운칸: [...글.matchAll(/^FAIL (.+?) →/gm)].map((m2) => m2[1].trim()),
        터졌나: /터졌다:/.test(글),
      };
    };
    const 대조 = 돌리기(null);
    울어야한다('★ 대조군 — 그대로 돌리면 조용하다 (나간 값 0 · FAIL 0)',
      대조.나간값 === 0 && 대조.운칸.length === 0 && !대조.터졌나);
    for (const 번호 of Object.keys(독들)) {
      const 결 = 돌리기(번호);
      울어야한다('★ 독 ' + 번호 + ' — ' + 독들[번호].이름
        + ' → 운다 (나간 값 ' + 결.나간값 + ' · 운 칸 ' + 결.운칸.length + '개'
        + (결.터졌나 ? ' · ★**독이 안 들어갔다 — 과녁을 못 찾아 터졌다**' : '') + ')',
        결.나간값 === 1 && 결.운칸.length > 0 && !결.터졌나);
      for (const n of 결.운칸.slice(0, 4)) console.log('         · ' + n);
      if (결.운칸.length > 4) console.log('         … 그리고 ' + (결.운칸.length - 4) + '개 더');
    }
  }

  process.exit(bad === 0 ? 0 : 1);
});
