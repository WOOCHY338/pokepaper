/* 포켓페이퍼 효과음 — Web Audio 합성만 사용 (오디오 파일·외부 라이브러리 없음)
   PP.sfx(name, opts)            소리 재생 (꺼져 있거나 AudioContext가 없으면 조용히 무시)
   PP.sfx.setMuted(bool) / PP.sfx.isMuted() / PP.sfx.toggle()   localStorage 'pokepaper_mute' 에 저장
   PP.sfx.unlock()               첫 사용자 입력 때 AudioContext 생성/재개 (자동으로 걸어 둠)
   PP.sfx.names                  재생 가능한 이름 목록
   배틀 rng(battle.rng)는 절대 쓰지 않음 — 소리의 무작위는 Math.random 만. */
(function () {
'use strict';
var root = (typeof window !== 'undefined') ? window : globalThis;
var PP = root.PP = root.PP || {};
var KEY = 'pokepaper_mute';
var ctx = null, master = null, noiseBuf = null, muted = false, VOL = 0.55;
try { muted = root.localStorage && root.localStorage.getItem(KEY) === '1'; } catch (e) {}

function ensure() {
  if (ctx) return ctx;
  var AC = root.AudioContext || root.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = VOL;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    var n = Math.floor(ctx.sampleRate * 1.5);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
  return ctx;
}
function unlock() {
  var c = ensure();
  if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
}
if (root.addEventListener) {
  var u = function () { unlock(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { root.addEventListener(ev, u, { capture: true, passive: true }); });
}

/* ───── 기본 소리 조각 ───── */
function T() { return ctx.currentTime; }
// 음: f(Hz) → to(Hz)로 미끄러짐, dur(s), wave, g(볼륨), at(지연)
function tone(f, dur, wave, g, to, at, attack) {
  var t0 = T() + (at || 0), o = ctx.createOscillator(), v = ctx.createGain();
  o.type = wave || 'sine';
  o.frequency.setValueAtTime(Math.max(20, f), t0);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  var a = attack || 0.005;
  v.gain.setValueAtTime(0.0001, t0);
  v.gain.exponentialRampToValueAtTime(Math.max(0.0002, g || 0.1), t0 + a);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(v); v.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
// 잡음: 필터 종류/주파수(→to) 로 종이 바스락·찢김·바람 표현
function noise(dur, o) {
  o = o || {};
  var t0 = T() + (o.at || 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
  src.buffer = noiseBuf; src.playbackRate.value = o.rate || 1;
  f.type = o.type || 'bandpass'; f.Q.value = o.q == null ? 1 : o.q;
  f.frequency.setValueAtTime(o.f || 2000, t0);
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
  var a = o.attack || 0.004, g = o.g || 0.15;
  v.gain.setValueAtTime(0.0001, t0);
  v.gain.exponentialRampToValueAtTime(g, t0 + a);
  if (o.hold) v.gain.setValueAtTime(g, t0 + a + o.hold);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(v); v.connect(master);
  var off = Math.random() * 0.8;
  src.start(t0, off, dur + 0.05);
}
// 종이 바스락: 짧은 잡음 알갱이 여러 개
function crackle(n, span, o) {
  o = o || {};
  for (var i = 0; i < n; i++) {
    noise(0.02 + Math.random() * 0.04, { at: (o.at || 0) + Math.random() * span, f: (o.f || 3000) + Math.random() * (o.spread || 3000), q: o.q || 2, g: (o.g || 0.08) * (0.5 + Math.random() * 0.7), type: 'bandpass' });
  }
}
function thump(f, g, at) { tone(f || 120, 0.18, 'sine', g || 0.35, (f || 120) * 0.4, at); noise(0.06, { at: at, type: 'lowpass', f: 900, g: (g || 0.35) * 0.5, q: 0.7 }); }
function chord(fs, dur, wave, g, step, at) { fs.forEach(function (f, i) { tone(f, dur, wave, g, 0, (at || 0) + i * (step || 0)); }); }

/* ───── 타입별 공격음 ───── */
var ATK = {
  fire: function () { noise(0.5, { type: 'lowpass', f: 400, to: 3000, g: 0.22, attack: 0.05, q: 0.8 }); crackle(10, 0.45, { f: 1500, g: 0.07 }); tone(90, 0.35, 'sawtooth', 0.05, 60); },
  water: function () { noise(0.4, { type: 'bandpass', f: 600, to: 1800, g: 0.14, q: 1.5, attack: 0.03 }); for (var i = 0; i < 5; i++) tone(300 + Math.random() * 500, 0.07, 'sine', 0.09, 900 + Math.random() * 600, i * 0.06); },
  electric: function () { for (var i = 0; i < 6; i++) tone(200 + Math.random() * 1400, 0.05, 'square', 0.05, 80 + Math.random() * 2000, i * 0.04); noise(0.3, { type: 'highpass', f: 3000, g: 0.08, q: 0.5 }); },
  grass: function () { crackle(14, 0.4, { f: 1800, spread: 2500, g: 0.1 }); noise(0.35, { type: 'bandpass', f: 1200, to: 2600, g: 0.08, q: 2 }); },
  ice: function () { for (var i = 0; i < 6; i++) tone(1800 + Math.random() * 1600, 0.12, 'triangle', 0.04, 0, i * 0.05); noise(0.3, { type: 'highpass', f: 5000, g: 0.06 }); },
  psychic: function () { tone(300, 0.5, 'sine', 0.1, 900); tone(305, 0.5, 'sine', 0.08, 880, 0.04); tone(600, 0.4, 'triangle', 0.04, 1500, 0.1); },
  dragon: function () { tone(70, 0.55, 'sawtooth', 0.12, 140); noise(0.5, { type: 'lowpass', f: 500, to: 1800, g: 0.2, attack: 0.08 }); },
  dark: function () { tone(110, 0.4, 'sawtooth', 0.1, 55); noise(0.12, { type: 'bandpass', f: 900, g: 0.15, q: 3, at: 0.05 }); },
  ghost: function () { tone(400, 0.6, 'sine', 0.08, 200, 0, 0.15); tone(410, 0.6, 'sine', 0.06, 190, 0.05, 0.15); },
  fighting: function () { noise(0.15, { type: 'bandpass', f: 600, to: 2400, g: 0.2, q: 1 }); thump(110, 0.35, 0.1); },
  normal: function () { noise(0.14, { type: 'bandpass', f: 500, to: 2500, g: 0.18, q: 1 }); thump(140, 0.25, 0.08); },
  ground: function () { tone(55, 0.6, 'sine', 0.35, 35); noise(0.55, { type: 'lowpass', f: 300, g: 0.3, attack: 0.03, q: 0.7 }); crackle(8, 0.5, { f: 600, spread: 800, g: 0.08 }); },
  rock: function () { thump(90, 0.35); crackle(8, 0.25, { f: 700, spread: 1200, g: 0.12, at: 0.05 }); },
  flying: function () { noise(0.5, { type: 'bandpass', f: 400, to: 3500, g: 0.16, q: 2.5, attack: 0.1 }); },
  steel: function () { tone(1250, 0.5, 'triangle', 0.07); tone(1870, 0.45, 'sine', 0.05); tone(3100, 0.3, 'sine', 0.03); thump(160, 0.2); },
  poison: function () { for (var i = 0; i < 5; i++) tone(180 + Math.random() * 200, 0.09, 'sine', 0.08, 500, i * 0.07); },
  bug: function () { tone(500, 0.35, 'sawtooth', 0.03, 520); tone(530, 0.35, 'square', 0.02, 500); crackle(6, 0.3, { f: 2500, g: 0.05 }); },
  fairy: function () { chord([1318, 1568, 2093, 2637], 0.25, 'sine', 0.05, 0.05); },
  typeless: function () { thump(130, 0.3); }
};

var S = {
  /* 화면 */
  click: function () { noise(0.035, { type: 'bandpass', f: 2500, q: 3, g: 0.12 }); tone(900, 0.04, 'triangle', 0.04, 600); },
  page: function () { noise(0.28, { type: 'bandpass', f: 1500, to: 4500, g: 0.13, q: 1.2, attack: 0.03 }); crackle(5, 0.22, { f: 3500, g: 0.05 }); },
  tab: function () { noise(0.12, { type: 'bandpass', f: 3000, to: 1800, g: 0.1, q: 2 }); tone(1200, 0.03, 'triangle', 0.03); },
  type: function () { noise(0.015, { type: 'highpass', f: 4000, g: 0.025 }); },
  rustle: function () { crackle(18, 0.7, { f: 1200, spread: 2500, g: 0.09 }); noise(0.6, { type: 'bandpass', f: 1500, g: 0.06, q: 1, attack: 0.1 }); },
  appear: function () { tone(300, 0.25, 'square', 0.06, 900); noise(0.2, { type: 'bandpass', f: 2000, to: 5000, g: 0.1 }); },
  tear: function () { noise(0.4, { type: 'bandpass', f: 1200, to: 5000, g: 0.2, q: 0.9, attack: 0.01 }); crackle(12, 0.38, { f: 2500, g: 0.08 }); },
  crumple: function () { crackle(24, 0.45, { f: 800, spread: 3500, g: 0.12 }); },
  stamp: function () { thump(80, 0.5); noise(0.08, { type: 'lowpass', f: 1500, g: 0.25 }); tone(220, 0.08, 'square', 0.05, 160, 0.02); },
  chat: function () { tone(1046, 0.07, 'sine', 0.05); tone(1568, 0.1, 'sine', 0.05, 0, 0.07); },
  coin: function () { tone(988, 0.07, 'square', 0.04); tone(1319, 0.18, 'square', 0.04, 0, 0.07); },
  tick: function () { tone(1150 + Math.random() * 200, 0.03, 'square', 0.02); },
  /* 배틀 */
  attack: function (o) {
    o = o || {};
    if (o.cat === 'status') { S.statusmove(o); return; }
    (ATK[o.type] || ATK.normal)();
  },
  statusmove: function () { for (var i = 0; i < 4; i++) tone(700 + i * 180, 0.12, 'sine', 0.04, 0, i * 0.05); noise(0.3, { type: 'highpass', f: 4000, g: 0.04 }); },
  hit: function () { thump(160, 0.3); noise(0.1, { type: 'bandpass', f: 1800, g: 0.16, q: 1 }); },
  hit_super: function () { thump(110, 0.5); noise(0.25, { type: 'bandpass', f: 1200, to: 400, g: 0.28, q: 0.8 }); crackle(10, 0.2, { f: 1500, g: 0.1 }); tone(70, 0.3, 'sawtooth', 0.08, 40); },
  hit_weak: function () { tone(260, 0.1, 'sine', 0.12, 140); noise(0.06, { type: 'lowpass', f: 1200, g: 0.08 }); },
  crit: function () { noise(0.12, { type: 'highpass', f: 2500, g: 0.2 }); tone(1800, 0.12, 'square', 0.05, 500); thump(100, 0.5, 0.04); },
  miss: function () { noise(0.3, { type: 'bandpass', f: 3000, to: 600, g: 0.1, q: 3, attack: 0.05 }); },
  faint: function () { tone(500, 0.7, 'triangle', 0.09, 90); crackle(14, 0.5, { f: 900, spread: 2500, g: 0.08, at: 0.2 }); },
  heal: function () { chord([660, 880, 1175], 0.22, 'sine', 0.06, 0.08); noise(0.4, { type: 'highpass', f: 5000, g: 0.03, at: 0.05 }); },
  status: function (o) {
    var st = (o && o.status) || '';
    if (st === 'par') ATK.electric();
    else if (st === 'brn') { noise(0.35, { type: 'lowpass', f: 600, to: 2500, g: 0.15 }); crackle(6, 0.3, { f: 1500, g: 0.06 }); }
    else if (st === 'psn' || st === 'tox') ATK.poison();
    else if (st === 'slp') { tone(500, 0.3, 'sine', 0.06, 350); tone(420, 0.35, 'sine', 0.05, 280, 0.3); }
    else if (st === 'frz') ATK.ice();
    else tone(400, 0.3, 'triangle', 0.06, 250);
  },
  cure: function () { chord([880, 1175], 0.15, 'sine', 0.05, 0.06); },
  statup: function () { for (var i = 0; i < 4; i++) tone(440 * Math.pow(1.26, i), 0.1, 'triangle', 0.05, 0, i * 0.06); },
  statdown: function () { for (var i = 0; i < 4; i++) tone(880 / Math.pow(1.26, i), 0.1, 'triangle', 0.05, 0, i * 0.06); },
  switch: function () { noise(0.2, { type: 'bandpass', f: 800, to: 3500, g: 0.12, q: 1.5 }); tone(500, 0.15, 'triangle', 0.06, 1200, 0.05); },
  ball_throw: function () { noise(0.45, { type: 'bandpass', f: 600, to: 2800, g: 0.12, q: 2, attack: 0.05 }); tone(300, 0.4, 'sine', 0.05, 800); },
  ball_open: function () { tone(1000, 0.18, 'square', 0.04, 300); noise(0.2, { type: 'highpass', f: 3000, g: 0.08 }); },
  ball_shake: function () { tone(260, 0.06, 'square', 0.07, 200); thump(200, 0.15, 0.04); },
  ball_caught: function () { thump(120, 0.3); chord([784, 988, 1175, 1568], 0.18, 'square', 0.04, 0.09, 0.1); },
  ball_break: function () { noise(0.15, { type: 'bandpass', f: 1500, g: 0.2 }); tone(200, 0.25, 'sawtooth', 0.06, 500); crackle(8, 0.2, { f: 2500, g: 0.08 }); },
  /* 뽑기 · 강화 · 진화 */
  gacha_roll: function () { for (var i = 0; i < 8; i++) { noise(0.05, { type: 'bandpass', f: 1800 + i * 200, q: 4, g: 0.08, at: i * 0.09 }); tone(400 + i * 60, 0.04, 'triangle', 0.03, 0, i * 0.09); } },
  gacha_reveal: function () { crackle(5, 0.12, { f: 3000, g: 0.06 }); chord([784, 1046, 1318], 0.2, 'triangle', 0.05, 0.07, 0.05); },
  gacha_rare: function () { crackle(5, 0.12, { f: 3000, g: 0.06 }); chord([523, 659, 784, 1046, 1318, 1568], 0.35, 'square', 0.035, 0.08, 0.05); noise(0.8, { type: 'highpass', f: 5000, g: 0.05, at: 0.1 }); tone(2093, 0.6, 'sine', 0.05, 0, 0.55); },
  hammer: function () { thump(180, 0.3); tone(1400, 0.15, 'triangle', 0.05, 0, 0.01); },
  enhance_ok: function () { chord([523, 659, 784, 1046], 0.2, 'triangle', 0.06, 0.08); noise(0.6, { type: 'highpass', f: 5000, g: 0.05, at: 0.2 }); },
  enhance_fail: function () { S.crumple(); tone(300, 0.5, 'sawtooth', 0.05, 120, 0.1); },
  evolve: function () {
    for (var i = 0; i < 10; i++) tone(330 * Math.pow(1.12, i), 0.22, 'triangle', 0.045, 0, i * 0.2);
    noise(2.0, { type: 'bandpass', f: 500, to: 5000, g: 0.06, q: 1, attack: 0.5 });
    chord([523, 659, 784, 1046], 0.5, 'square', 0.035, 0.1, 2.1);
  },
  levelup: function () { chord([523, 659, 784, 1046], 0.14, 'square', 0.04, 0.07); },
  win: function () { chord([523, 659, 784], 0.16, 'square', 0.045, 0.12); tone(1046, 0.45, 'square', 0.05, 0, 0.36); },
  lose: function () { chord([392, 330, 262], 0.25, 'triangle', 0.07, 0.2); tone(196, 0.5, 'triangle', 0.06, 0, 0.6); }
};
// 별칭
S.hit_crit = S.crit; S.quest = S.stamp; S.screen = S.page;

var last = {};
function sfx(name, opts) {
  if (muted) return;
  var fn = S[name]; if (!fn) return;
  if (!ensure() || !master) return;
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  var now = Date.now();
  if (last[name] && now - last[name] < 35) return;   // 같은 소리 연타 방지
  last[name] = now;
  try { fn(opts || {}); } catch (e) {}
}
sfx.names = Object.keys(S);
sfx.unlock = unlock;
sfx.isMuted = function () { return muted; };
sfx.ctx = function () { return ctx; };
sfx.setMuted = function (m) {
  muted = !!m;
  try { root.localStorage && root.localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
  try { if (BGM.bus && ctx) BGM.bus.gain.setValueAtTime(muted ? 0 : 0.32, ctx.currentTime); } catch (e) {}
  return muted;
};
sfx.toggle = function () { return sfx.setMuted(!muted); };
PP.sfx = sfx;

/* ───────── 배경음악: 직접 만든 3곡 (장르가 다름), 무작위로 번갈아 재생 ─────────
   PP.bgm.shuffle()   아직 안 나오고 있으면 무작위 곡으로 시작 (곡마다 약 1분 뒤 다른 곡으로)
   PP.bgm.play(id)    특정 곡 / PP.bgm.next() 다음 곡 / PP.bgm.stop() / PP.bgm.current() / PP.bgm.onchange = fn(곡)
   🔊 끄면 같이 꺼짐. 악보: "음:길이"(16분음표 칸), '-' = 쉼표. 코드: "근음:종류" 마디마다 하나 */
var NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
var QUAL = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10] };
function midi(n) { var m = /^([A-G]#?)(-?\d)$/.exec(n); return m ? NOTE[m[1]] + (+m[2] + 1) * 12 : null; }
function parse(str) {
  var out = [], t = 0;
  str.trim().split(/\s+/).forEach(function (tok) {
    var p = tok.split(':'), len = +(p[1] || 2), n = p[0] === '-' ? null : midi(p[0]);
    if (n != null) out.push({ at: t, len: len, n: n });
    t += len;
  });
  return { byStep: out.reduce(function (o, x) { (o[x.at] = o[x.at] || []).push(x); return o; }, {}), steps: t };
}
function chords(str) { return str.trim().split(/\s+/).map(function (c) { var p = c.split(':'); return { root: midi(p[0] + '2'), iv: QUAL[p[1]] || QUAL.maj }; }); }
function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
var SONGS = [
  { id: 'chip', title: '모험의 시작', genre: '8비트 칩튠', bpm: 132, style: 'chip',
    lead: 'E5:2 G5:2 C6:4 B5:2 G5:2 E5:4  F5:2 A5:2 D6:4 C6:2 A5:2 F5:4  E5:2 G5:2 C6:2 E6:2 D6:4 C6:2 B5:2  A5:4 B5:2 C6:2 D6:8 ' +
          'E6:2 D6:2 C6:4 A5:2 C6:2 G5:4  F5:2 E5:2 F5:2 A5:2 G5:8  E5:2 F5:2 G5:2 C6:2 B5:2 A5:2 G5:2 F5:2  E5:4 D5:4 C5:8',
    chords: 'C:maj F:maj C:maj G:maj A:min F:maj G:maj C:maj' },
  { id: 'lofi', title: '포켓센터의 오후', genre: '로파이 칠', bpm: 84, swing: 0.32, style: 'lofi',
    lead: 'A5:6 G5:2 F5:4 -:4  G5:4 E5:4 -:4 D5:2 E5:2  F5:6 A5:2 C6:4 A5:4  G5:12 -:4 ' +
          'D6:4 C6:2 A5:2 -:4 F5:2 G5:2  A5:6 C6:2 A5:4 G5:4  F5:4 G5:2 A5:2 D5:4 F5:4  E5:8 G5:4 -:4',
    chords: 'F:maj7 E:m7 D:m7 C:maj7 A#:maj7 A:m7 G:m7 C:7' },
  { id: 'synth', title: '챔피언 로드', genre: '신스웨이브', bpm: 126, style: 'synth',
    lead: 'E5:2 E5:2 A5:2 E5:2 C6:4 B5:2 A5:2  A5:2 G5:2 F5:4 -:2 F5:2 A5:2 C6:2  E6:4 D6:2 C6:2 D6:4 C6:2 B5:2  B5:8 G5:4 B5:4 ' +
          'C6:2 B5:2 A5:2 E5:2 A5:2 B5:2 C6:4  D6:2 C6:2 A5:2 F5:2 A5:4 C6:4  B5:4 D6:4 G6:4 F6:2 D6:2  E6:12 -:4',
    chords: 'A:min F:maj C:maj G:maj A:min F:maj G:maj E:maj' },
  // 레이드 전용 (무작위 순환에 안 들어감): 레지기가스 레이드 — 160bpm 단조, 16분 베이스 오스티나토 + 북 + 경보 같은 금관
  { id: 'raid', title: '거신의 진격', genre: '레이드 배틀', bpm: 160, style: 'raid', noRotate: true,
    lead: 'D5:2 D5:2 F5:2 D5:2 A5:4 G#5:2 A5:2  D6:4 C6:2 A5:2 G5:4 F5:4  E5:2 E5:2 G5:2 E5:2 A#5:4 A5:2 G5:2  A5:8 -:4 A4:2 C#5:2 ' +
          'D5:2 F5:2 A5:2 D6:2 C6:2 A#5:2 A5:2 G5:2  F5:4 A5:4 D6:4 F6:4  E6:2 D6:2 C#6:2 D6:2 E6:4 A5:4  D6:12 -:4',
    chords: 'D:min D:min A#:maj A:maj D:min C:maj A#:maj A:7' }
];
SONGS.forEach(function (S) { S._lead = parse(S.lead); S._ch = chords(S.chords); });
var BGM = { song: null, bus: null, timer: 0, next: 0, step: 0, loops: 0, wantLoops: 0, on: false };
function bgmBus() {
  if (!ensure()) return null;
  if (!BGM.bus) { BGM.bus = ctx.createGain(); BGM.bus.gain.value = muted ? 0 : 0.32; BGM.bus.connect(master); }
  return BGM.bus;
}
// 악기
function osc(type, f, t, dur, g, o) {
  o = o || {};
  var x = ctx.createOscillator(), a = ctx.createGain(), out = a;
  x.type = type; x.frequency.setValueAtTime(f, t); if (o.to) x.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  if (o.detune) x.detune.value = o.detune;
  if (o.vib) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.006; l.connect(lg); lg.connect(x.frequency); l.start(t + 0.12); l.stop(t + dur + 0.05); }
  var atk = o.atk || 0.01;
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  x.connect(a);
  if (o.lp) { var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); fl.Q.value = o.q || 1; a.connect(fl); out = fl; }
  out.connect(BGM.bus); x.start(t); x.stop(t + dur + 0.03);
}
function hiss(t, dur, g, type, f, q) {
  var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), a = ctx.createGain();
  s.buffer = noiseBuf; fl.type = type || 'highpass'; fl.frequency.value = f || 6000; fl.Q.value = q || 0.7;
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(a); a.connect(BGM.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
function kick(t, g, deep) { osc('sine', deep ? 150 : 130, t, deep ? 0.32 : 0.16, g, { to: 38 }); }
var STYLE = {
  chip: function (S, st, k, t, sp, ch) {   // 네모파 멜로디 + 세모파 베이스 + 아르페지오 + 노이즈 드럼
    (S._lead.byStep[st] || []).forEach(function (x) { osc('square', hz(x.n), t, x.len * sp * 0.9, 0.065); osc('square', hz(x.n), t, x.len * sp * 0.6, 0.02, { detune: 9 }); });
    var bseq = [0, 0, 12, 0, 7, 0, 12, 7]; osc('triangle', hz(ch.root + bseq[k % 8]), t, sp * 0.95, 0.17);
    if (k % 2 === 1) { var iv = ch.iv[((k - 1) / 2) % ch.iv.length]; osc('square', hz(ch.root + 36 + iv), t, sp * 0.7, 0.014); }
    if (k % 4 === 0) kick(t, 0.38);
    if (k === 4 || k === 12) hiss(t, 0.11, 0.15, 'highpass', 1800);
    if (k % 2 === 1) hiss(t, 0.03, 0.045, 'highpass', 7500);
  },
  lofi: function (S, st, k, t, sp, ch) {   // 둥근 건반 7화음 + 부드러운 사인 멜로디 + 둔탁한 드럼 + LP 잡음
    (S._lead.byStep[st] || []).forEach(function (x) { osc('sine', hz(x.n), t, x.len * sp * 1.1, 0.075, { atk: 0.03, vib: 1 }); osc('triangle', hz(x.n + 12), t, x.len * sp * 0.5, 0.012, { atk: 0.03 }); });
    if (k === 0 || k === 10) ch.iv.forEach(function (iv, i) { osc('sine', hz(ch.root + 24 + iv), t + i * 0.012, sp * (k === 0 ? 9 : 5), 0.035, { atk: 0.025 }); osc('triangle', hz(ch.root + 24 + iv), t + i * 0.012, sp * 3, 0.012, { atk: 0.02, lp: 1400 }); });
    if (k === 0) osc('sine', hz(ch.root + 12), t, sp * 6, 0.2, { atk: 0.02 });
    if (k === 7) osc('sine', hz(ch.root + 12 + 7), t, sp * 3, 0.14, { atk: 0.02 });
    if (k === 10) osc('sine', hz(ch.root + 12), t, sp * 4, 0.17, { atk: 0.02 });
    if (k === 0 || k === 7 || k === 10) kick(t, 0.32, true);
    if (k === 4 || k === 12) { hiss(t, 0.18, 0.09, 'bandpass', 1400, 0.8); osc('triangle', 190, t, 0.08, 0.05, { to: 140 }); }
    if (k % 2 === 0) hiss(t, 0.04, k % 4 === 2 ? 0.03 : 0.018, 'highpass', 8000);
    if (Math.random() < 0.35) hiss(t + Math.random() * sp, 0.012, 0.012 + Math.random() * 0.02, 'highpass', 3000);   // 레코드판 지직
  },
  raid: function (S, st, k, t, sp, ch) {   // 금관 리드(톱니 2겹) + 16분 오스티나토 베이스 + 북(타이코) + 스네어 롤 + 경보 스텝
    (S._lead.byStep[st] || []).forEach(function (x) {
      osc('sawtooth', hz(x.n), t, x.len * sp * 0.9, 0.05, { lp: 2600, detune: -10, atk: 0.02 }); osc('sawtooth', hz(x.n), t, x.len * sp * 0.9, 0.05, { lp: 2600, detune: 10, atk: 0.02 });
      osc('square', hz(x.n - 12), t, x.len * sp * 0.7, 0.02, { lp: 1500 });
    });
    var ost = [0, 0, 12, 0, 0, 0, 13, 0, 0, 0, 12, 0, 15, 13, 12, 7]; osc('sawtooth', hz(ch.root + ost[k]), t, sp * 0.8, 0.12, { lp: 700, lpTo: 260, q: 6 });
    if (k === 0 || k === 6 || k === 8 || k === 11) { kick(t, 0.55, true); osc('triangle', 95, t, 0.3, 0.2, { to: 55 }); }
    if (k === 4 || k === 12) { hiss(t, 0.14, 0.16, 'bandpass', 1800, 0.7); osc('triangle', 220, t, 0.07, 0.07, { to: 160 }); }
    if (k % 2 === 1) hiss(t, 0.03, 0.05, 'highpass', 8000);
    if (k === 0) ch.iv.forEach(function (iv) { osc('sawtooth', hz(ch.root + 24 + iv), t, sp * 3, 0.03, { lp: 1800, atk: 0.01 }); osc('sawtooth', hz(ch.root + 24 + iv), t + sp * 3, sp * 1, 0.025, { lp: 1800 }); });
    if (Math.floor(st / 16) % 4 === 3 && k >= 8) hiss(t, 0.05, 0.03 + (k - 8) * 0.01, 'bandpass', 2200, 1);   // 마디 끝 스네어 롤
    if (st % 64 === 0) { osc('square', 880, t, sp * 3, 0.02, { to: 660 }); osc('square', 660, t + sp * 4, sp * 3, 0.02, { to: 880 }); }   // 경보음
  },
  synth: function (S, st, k, t, sp, ch) {   // 톱니파 리드 + 필터 베이스 + 패드 + 16분 아르페지오 + 4비트 킥
    (S._lead.byStep[st] || []).forEach(function (x) {
      osc('sawtooth', hz(x.n), t, x.len * sp * 0.95, 0.04, { lp: 3200, detune: -7 }); osc('sawtooth', hz(x.n), t, x.len * sp * 0.95, 0.04, { lp: 3200, detune: 7 });
      osc('square', hz(x.n - 12), t, x.len * sp * 0.8, 0.015, { lp: 1800 });
    });
    if (k % 2 === 0) osc('sawtooth', hz(ch.root + (k % 4 === 2 ? 12 : 0)), t + sp * 0.15, sp * 1.6, 0.11, { lp: 900, lpTo: 300, q: 4, atk: 0.02 });   // 킥 뒤로 살짝 밀린 펌핑 베이스
    var arp = [0, 1, 2, 1, 2, 3, 2, 1], ai = ch.iv[arp[k % 8] % ch.iv.length] + (arp[k % 8] >= ch.iv.length ? 12 : 0);
    osc('square', hz(ch.root + 36 + ai), t, sp * 0.8, 0.016, { lp: 4000 });
    if (k === 0) ch.iv.forEach(function (iv) { osc('sawtooth', hz(ch.root + 24 + iv), t, sp * 16, 0.012, { lp: 1100, atk: 0.4 }); });
    if (k % 4 === 0) kick(t, 0.45, true);
    if (k === 4 || k === 12) { hiss(t, 0.16, 0.13, 'bandpass', 1600, 0.6); hiss(t + 0.012, 0.12, 0.08, 'bandpass', 2400, 0.8); }
    if (k % 4 === 2) hiss(t, 0.09, 0.06, 'highpass', 7000);
    if (st % 128 === 120 && k >= 8) hiss(t, sp * 8, 0.04, 'highpass', 2000);   // 마지막 마디 쏴아
  }
};
function pick(exceptId) {
  var pool = SONGS.filter(function (s) { return s.id !== exceptId && !s.noRotate; });
  return pool[Math.floor(Math.random() * pool.length)];
}
function begin(S) {
  BGM.song = S; BGM.step = 0; BGM.loops = 0;   // next는 그대로 (0으로 되돌리면 bgmTick의 while이 끝나지 않아 멈춤)
  var loopSec = S._lead.steps * 60 / S.bpm / 4;
  BGM.wantLoops = Math.max(2, Math.round(70 / loopSec));   // 약 1분 남짓 뒤 다른 곡
  try { if (typeof bgm.onchange === 'function') bgm.onchange({ id: S.id, title: S.title, genre: S.genre }); } catch (e) {}
}
function bgmTick() {
  if (!BGM.song || !ctx || ctx.state !== 'running' || muted) return;
  if (!bgmBus()) return;
  if (!(BGM.next >= ctx.currentTime)) BGM.next = ctx.currentTime + 0.05;
  var guard = 0;
  while (BGM.next < ctx.currentTime + 0.25 && guard++ < 64) {
    var S = BGM.song, sp = 60 / S.bpm / 4, k = BGM.step % 16, ch = S._ch[Math.floor(BGM.step / 16) % S._ch.length];
    var t = BGM.next + (S.swing && k % 2 === 1 ? sp * S.swing : 0);
    try { STYLE[S.style](S, BGM.step, k, t, sp, ch); } catch (e) {}
    BGM.next += sp; BGM.step++;
    if (BGM.step >= S._lead.steps) {
      BGM.step = 0; BGM.loops++;
      if (BGM.on && BGM.loops >= BGM.wantLoops) begin(pick(S.id));
    }
  }
}
var bgm = {
  shuffle: function () { if (BGM.timer && BGM.on) return; bgm.play(pick(null).id, true); },
  play: function (id, rotate) {
    var S = SONGS.filter(function (s) { return s.id === id; })[0]; if (!S) return;
    clearInterval(BGM.timer);
    BGM.on = rotate !== false; begin(S); bgmBus();
    BGM.timer = setInterval(bgmTick, 60); bgmTick();
  },
  next: function () { if (BGM.song) { bgm.stop(true); bgm.play(pick(BGM.song.id).id, true); } else bgm.shuffle(); },
  stop: function (keep) {
    clearInterval(BGM.timer); BGM.timer = 0; if (!keep) { BGM.song = null; BGM.on = false; }
    if (BGM.bus && ctx) { try { BGM.bus.disconnect(); } catch (e) {} BGM.bus = null; }   // 이미 예약된 음도 바로 끊김
  },
  current: function () { return BGM.song ? { id: BGM.song.id, title: BGM.song.title, genre: BGM.song.genre } : null; },
  songs: SONGS.map(function (s) { return { id: s.id, title: s.title, genre: s.genre }; }),
  onchange: null
};
PP.bgm = bgm;
})();
