# 포켓페이퍼 버그 목록 (버그 담당 관리)

상태: OPEN / SENT(담당자에게 보냄) / FIXED / WONTFIX / ASK(리드 확인 필요)
테스트 스크립트: `scratchpad/bugtests/` (t1.js 엔진 종합, t3.js 기술 효과, serve.js 정적 서버 127.0.0.1:8791)

엔진 종합 테스트(t1): 600 AI 배틀(easy/normal/hard, Lv1~100), 랜덤 합법 행동 300판, 결정성+배틀 중 JSON 왕복 40판, 발버둥, 반동 턴, 수면/마비/얼음, 볼 4종, 도망/기권, 동시 기절 — 크래시·멈춤·HP/PP/랭크 범위 이탈 없음.

| # | 파일 | 증상 | 상태 |
|---|------|------|------|
| E1 | engine.js makeMon/movesAt | 스타터 Lv10 공격기 1개뿐: 피카츄(꼬리흔들기·전광석화·전기자석파·그림자분신), 이상해씨(울음소리·덩굴채찍·성장·씨뿌리기). 피카츄 Lv5, 꼬부기 Lv30, 루카리오 Lv30(본러쉬만)도 같음 | SENT |
| E2 | engine.js checkEnd | 턴 끝(독 등) 동시 기절 시 lastActor=null → 항상 side 0 승리(호스트/플레이어 유리) | SENT (낮음) |
| E3 | engine.js MOVES.struggle | type 'typeless'가 TYPES/TYPE_KO/TYPE_COLOR에 없음 | SENT (낮음) |
| E4 | engine.js sanitizeMon | 온라인 상대 팀의 level/enh/stats/maxHp/status/item/moves 검증 없음 → Lv999·스탯 조작, enh 문자열로 UI XSS 가능 | SENT |
| U1 | ui.html enhTag/renderInfo | `+${m.enh}`, `Lv${m.level}`, `class="st ${m.status}"`·`|| m.status` 이스케이프 안 됨 (원격 데이터) | SENT |
| U2 | ui.html 강화 결과 모달 | "피카츄+1 강화 성공! 피카츄 +1!" 이름·문구 중복 (monName + r.msg) | SENT (낮음) |
| U3 | ui.html battleBag | PP.canUseItem 미사용 → HP 가득한 포켓몬에 상처약/상태 없는데 만병통치제 사용 가능, 아이템만 소모 | SENT (낮음) |
| U5 | ui.html finishBattle | 코인 보상이 랜덤(일반 승25~50/패5~20, 경쟁 30~60/5~20, 야생 10~30) — 계약서는 30/10, 40/10, 15 | ASK |
| U6 | ui.html 배틀 화면 | 데스크톱 800x528에서 내 포켓몬 스프라이트가 상대 정보 상자와 겹침 (모바일 375은 정상) | SENT (낮음) |
| U7 | ui.html battleBag | 볼/아이템은 고르는 순간 가방에서 차감 — 온라인에서 타이머 만료와 겹치면 행동은 무시되고 아이템만 사라짐 | SENT (낮음) |
| — | ui.html | 발버둥 버튼, 조사(fixJosa), 덤불 보상 문구 | 확인됨 정상 |
