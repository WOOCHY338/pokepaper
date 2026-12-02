# 포켓페이퍼 버그 목록 (버그 담당 관리)

상태: OPEN / FIXED / WONTFIX / 대기(새 기능 작업 중) — 2026-12-02 갱신 (커밋 `6e7c84c` 기준 + 작업 중인 src 확인)

## 테스트 실행
- 엔진 전체: `node tools/bugtests/run_all.js` (다른 소스로: `PP_SRC=<폴더> node ...`)
  - `t6_rules.js` 배틀 규칙·버그 재현 (assert, 실패 수 = 종료 코드) · `t7_upcoming.js` 새 기능 명세 · `t1.js` 종합 무작위 · `t3.js` 기술 효과 출력 · `t4.js` 그림 SVG 검사 · `t5.js` 스타터 밸런스 출력 · `t2.js` 데이터 덤프
- 브라우저(온라인 호스트/게스트, 가짜 서버 `sb_mock.js`): `node tools/bugtests/serve.js` → `http://127.0.0.1:8791/tools/bugtests/online.html#timer` (`#hostsilent` `#finaldrop` `#cloudfail`). 시간 10배속. 결과는 화면 로그·`window.__result`.
  - `serve.js`는 `?mock=1`이면 Supabase CDN 대신 `sb_mock.js`를 끼워 줌 (src 파일은 안 바뀜).

## 열린 버그

| ID | 설명 | 재현 | 담당 파일 | 상태 |
|----|------|------|-----------|------|
| O1 | 호스트가 조용히 끊기면 게스트가 20초 뒤 "연결 끊김 승리", 그 뒤 게스트가 통신을 끊으니 호스트도 20초 뒤 "연결 끊김 승리" → **양쪽 다 승 +1, 코인 받음** | `online.html#hostsilent` → FAIL (totalWins 2) | ui.html `joinRoom` 하트비트(20초 무응답 → `endOnline(..., ctx.me)`) | OPEN |
| O2 | 호스트가 이긴 마지막 step 메시지가 유실되고 호스트가 4초 뒤 채널을 닫으면, **진 게스트가 20초 뒤 "연결 끊김 승리"** 로 기록 | `online.html#finaldrop` → FAIL (호스트 승 1, 게스트도 승 1) | ui.html `hostStart` 끝(`net.close` 4초) + 하트비트 | OPEN |
| O3 | 로그인 직후 클라우드 불러오기(`cloudLoad`)가 네트워크 오류로 실패하고 이 기기 캐시가 없으면 새 시작 화면으로 감 → 스타터 고르면 **기존 클라우드 저장을 덮어씀(데이터 손실)** | `online.html#cloudfail` → FAIL (코인 9999 → 100) | ui.html `onLoggedIn` (실패면 새로 시작하지 말고 재시도/게스트 안내) | OPEN |
| E5 | 경쟁전 성과 `PP.performance`가 기권/연결끊김을 반영 안 함 → **1턴 기권하면 성과 0.65 → −18점만** 잃음(끝까지 지면 −33~−50). 이긴 쪽도 +33뿐 | `t6_rules.js` [BUG-E5] | engine.js `performance`(reason 반영) 또는 ui.html `finishBattle`/`endOnline` (기권·끊김 패배는 perf 0) | OPEN |
| U8 | 파괴광선 반동·솔라빔 모으기·난동으로 기술이 고정된 턴: 엔진 `normAction`이 기권/볼/도망을 무시하고 기술로 바꿈. UI는 볼 버튼·기권 버튼이 살아 있고 **볼을 가방에서 먼저 뺌** → 볼만 사라지고, 확인까지 누른 기권은 무시 | `t6_rules.js` [BUG-U8] (야생에서 파괴광선 다음 턴 마스터볼) | engine.js `normAction`(forfeit/run/ball 허용) 또는 ui.html `chooseAction`(locked면 볼·도망·기권 막기) | OPEN |
| U9 | 경쟁전에서 결과가 무승부/오류(`winner == null`, 예: "오류가 생겼어요")면 `ptsDelta`가 패배 계산으로 들어가 **점수만 깎임**(패 기록은 안 늘어남) | 코드: `finishBattle` `ptsDelta = win ? … : -…` | ui.html `finishBattle` | OPEN (낮음) |
| U10 | 호스트는 게스트 입력을 시간 제한 없이 기다림(게스트 쪽 40초 타이머만 있음). 조작된 게스트가 ping만 보내고 입력을 안 보내면 배틀이 영원히 안 끝남 | 코드: `hostStart` `guestInput()` | ui.html `hostStart` (예: 45초 지나면 `aiChoose(…,'easy')`) | OPEN (낮음) |
| U11 | 호스트가 게스트의 `item` 행동을 가방 확인 없이 적용 → 조작된 게스트는 아이템 무한 사용 가능 (게스트는 자기 화면에서만 차감) | 코드: `hostStart` → `PP.resolveTurn` | ui.html (게스트 가방 개수 교환/제한) | OPEN (낮음, 치트) |
| U6 | 데스크톱 800x528에서 내 포켓몬 그림이 상대 정보 상자와 겹침 (모바일 375 정상) | 브라우저 800x528 배틀 화면 | ui.html CSS | OPEN (낮음, 재확인 필요) |
| A1 | 새 종 그림 없음 → art.js `_generic` 대체 그림으로 나옴: charmander, charmeleon, charizard, rayquaza, kyogre, groudon (+ 원시회귀 2종 확인 필요) | `t7_upcoming.js` "모든 종에 전용 그림" | art.js | 대기 (그림 담당 작업 중) |

## 새 기능 명세 테스트 (`t7_upcoming.js`) 현황
- 커밋 `6e7c84c` 기준: 3/11 통과 (종·진화·볼 뽑기·전설티켓·sfx 전부 없음 — 정상)
- 작업 중인 src 기준: 10/11 통과 — 남은 것은 A1(그림)뿐. 새 종 8종, 진화표, `PP.GACHA.ball`, 일반/스페셜에서 볼 제거, 확정강화권 1%/5%, `legend_ticket`·`PP.LEGEND_LIST`, `PP.sfx`, sfx 섞어도 결정성 유지 → 통과.
- UI 쪽 새 기능(볼 뽑기 탭, 전설 티켓 사용 화면, 효과음 연결)은 다음 단계에서 브라우저로 확인 예정.

## 확인됨: 정상 / 고쳐짐
| ID | 내용 | 상태 |
|----|------|------|
| T1 | 40초 턴 타이머: 양쪽 아무것도 안 누르면 자동 선택으로 턴 진행 (`online.html#timer` PASS, 2턴 진행) | 정상 |
| E1 | 스타터 Lv10 공격기 1개뿐 → `movesAt`이 공격기 2개 이상 보장 | FIXED |
| E2 | 턴 끝 동시 전멸 시 항상 side 0 승 → 나중에 쓰러진 쪽 승 (`t6` 통과) | FIXED |
| E3 | 발버둥 타입 'typeless' → `TYPE_KO`/`TYPE_COLOR`에 있음 (화면 정상). `t1.js`의 "move struggle bad type"은 `PP.TYPES` 목록에 없다는 뜻이라 무시 | FIXED |
| E4 | 온라인 상대 팀 검증 없음 → `sanitizeMon`/`newBattle`이 정리 (`t6` 통과) | FIXED |
| U1 | 원격 데이터 이스케이프 (`Lv${level\|0}`, 상태는 화이트리스트일 때만) | FIXED |
| U2 | 강화 결과 문구 중복 | FIXED |
| U3 | 배틀 가방이 `PP.canUseItem` 사용, `canUseItem` = `useItemOutside` 결과 일치 (`t6` 통과) | FIXED |
| U5 | 코인 보상 무작위 (일반 25~50/5~20, 경쟁 30~60/5~20, 야생 10~30) — 사용자 기획대로 | WONTFIX(기획) |
| U7 | 아이템/볼은 행동이 확정될 때만 차감 (단, 고정 턴은 U8) | FIXED |
| — | `t1.js`의 "forceSwitch index 9 accepted"는 잘못된 index를 살아 있는 첫 포켓몬으로 바꾸는 정상 동작 | 정상 |
| — | 결정성(같은 시드+행동 → 같은 결과, 배틀 중 JSON 왕복 포함), aiChoose가 battle/rng 안 건드림, PP·상태이상·면역·교체·needSwitch·아이템·강화·진화·뽑기 경계·sanitize·경험치 상한, 무작위 300판 범위 검사 | 정상 (`t6`) |
