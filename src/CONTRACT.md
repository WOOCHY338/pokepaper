# 포켓페이퍼 (PokePaper) — 두 에이전트 공동 작업 계약서

최종 결과물: 단일 HTML 파일 `C:\Users\edu\Desktop\미국 전통 음식\퀴즈\포켓페이퍼.html`
(작업 파일은 이 폴더 `pp/` 안에서. 메인 Claude가 마지막에 합침.)

- 에이전트 A (엔진): `pp/engine.js` — 데이터 + 배틀 엔진 + AI + 종이 스타일 포켓몬 그림. DOM 사용 금지(그림은 SVG 문자열만 반환).
- 에이전트 B (UI): `pp/ui.html` — 화면 전체, 저장, 뽑기, 랭크, 덤불, 매칭/온라인 대전. `<script src="engine.js"></script>`로 엔진을 불러옴 (나중에 인라인됨).

모든 화면 글자는 한국어. 그래픽은 **종이 스타일**(크라프트지/공책 배경, 손으로 오린 듯한 종이 조각, 굵은 잉크 외곽선, 살짝 기울어진 카드, 손글씨 폰트 — Google Fonts `Gaegu`, `Jua` 사용 가능). 외부 스크립트는 cdnjs/jsdelivr/unpkg만, 버전 고정.

## 게임 규칙 (사용자 요구)
- 이름: 포켓페이퍼. 일반 포켓몬 턴제 배틀 규칙(타입 상성, 자속 1.5배, 급소, 명중, PP, 우선도, 스피드 순서, 상태이상, 능력치 랭크 ±6, 교체, 가방 아이템 사용 = 턴 소모).
- 포켓몬 9종: 피카츄, 꼬부기, 이상해씨, 루카리오, 뮤, 뮤츠, 펄기아, 디아루가, 자포코일. 종족값·타입·기술은 원작(나무위키) 그대로. 기술 효과도 원작대로(예: 10만볼트 10% 마비, 사이코키네시스 10% 특방↓, 시간의포효 다음 턴 행동불가, 아공절단 급소율↑, 파동탄 필중, 칼춤 공격+2, 명상 특공·특방+1, 자기부상, 등).
- 팀: 최대 3마리 출전 (3대3). 보유 포켓몬 중 선택.
- 재화: 포켓코인. 시작 100코인.
- 뽑기: 일반 뽑기 20코인 (상처약, 좋은상처약, 고급상처약, 풀회복약, 기력의조각, 기력의덩어리, 이상한사탕(레벨업), PP에이드, 만병통치제, 몬스터볼, 슈퍼볼 등 회복/레벨업/볼). 스페셜 뽑기 40코인 (금강옥, 백옥, 금속코트, 전기구슬, 신비의물방울, 기적의씨, 휘어진스푼, 검은띠, 생명의구슬, 하이퍼볼, 마스터볼(매우 낮은 확률), 이상한사탕 다수 등 — 지닌 물건/진화·강화 계열).
- 모드:
  - 일반전: 매칭(다른 플레이어, 티어 무관). 이긴 사람이 포켓몬을 얻음 → 덤불 3개 중 하나 골라 그 안의 포켓몬 획득(가오레 방식).
  - 경쟁전: 매칭(내 티어 ±3단계까지만 매칭). 포켓몬 보상 없음, 점수만. 이기면 성과에 따라 +0~50, 지면 성과에 따라 −0~50. MMR 없음.
  - 포켓몬 얻기: 덤불 3개 중 하나 선택 → 야생 포켓몬과 배틀(AI) → 볼 던져 포획.
- 티어 7개: 브론즈, 실버, 골드, 플래티넘, 다이아, 레전더리, 포켓챔피언. 티어당 100점 (0~99 브론즈 … 600+ 포켓챔피언). 0점 밑으로 안 내려감.
- 처음 시작: 닉네임 입력 + 스타터 선택(피카츄/꼬부기/이상해씨, Lv10), 상처약 3, 몬스터볼 5.
- 코인 보상: 일반전 승 30 / 패 10, 경쟁전 승 40 / 패 10, 야생 배틀 15.

## 엔진 API (전역 `window.PP`) — A가 구현, B가 사용
모든 객체는 JSON 직렬화 가능해야 함 (온라인으로 그대로 보냄). 함수 안 넣기.

```js
PP.TYPES            // ['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']
PP.TYPE_KO          // { electric:'전기', ... }
PP.TYPE_COLOR       // { electric:'#f5c84c', ... } 종이 톤 색
PP.SPECIES          // { pikachu, squirtle, bulbasaur, lucario, mew, mewtwo, palkia, dialga, magnezone }
                    //   각: { id, name:'피카츄', types:[...], base:{hp,atk,def,spa,spd,spe}, learnset:[[lv,moveId],...],
                    //         legendary:bool, rarity:1..5 (덤불 출현 가중치용; 1=흔함), catchRate:0..255 }
PP.MOVES            // { thunderbolt:{ id, name:'10만볼트', type, cat:'physical'|'special'|'status', power, acc(0=필중), pp, priority, desc, ...효과 필드 } }
PP.ITEMS            // { potion:{ id, name:'상처약', desc, kind:'heal'|'revive'|'pp'|'cure'|'levelup'|'ball'|'hold', ... } }
PP.GACHA            // { normal:{ price:20, pool:[[itemId, weight],...] }, special:{ price:40, pool:[[itemId, weight],...] } }
PP.rollGacha(kind, rand=Math.random) -> itemId

PP.makeMon(speciesId, level, rand=Math.random) -> mon
   // mon = { uid, species, level, exp, hp, maxHp, stats:{atk,def,spa,spd,spe}, moves:[{id,pp,maxPp}] (최대 4, 그 레벨까지 배운 마지막 4개),
   //         status:null|'par'|'brn'|'psn'|'tox'|'slp'|'frz', item:null|holdItemId }
PP.recalc(mon)                       // 레벨/종족값으로 stats·maxHp 다시 계산 (hp 비율 유지)
PP.gainExp(mon, amount) -> { levels, learned:[moveId] }   // 4개 넘으면 가장 오래된 기술과 교체
PP.useItemOutside(mon, itemId) -> { ok, msg }             // 배틀 밖 사용(회복/이상한사탕/PP에이드/지닌물건 장착은 B가 mon.item에 직접)
PP.expForWin(defeatedMon) -> number

PP.newBattle({ sides:[{ name, team:[mon,...] }, { name, team:[...] }], seed, wild:false }) -> battle
   // battle = { turn, sides:[{ name, team, active, stages:{atk,def,spa,spd,spe,acc,eva}, volatile:{...} }, ...],
   //            rng, needSwitch:[bool,bool], over:false, winner:null|0|1, log:[] }
   // 팀 mon은 깊은 복사해서 씀 (원본 저장 데이터 안 바뀜). 끝난 뒤 경험치/HP 반영은 B가.
PP.resolveTurn(battle, [action0, action1]) -> events[]
   // action = { type:'move', slot:0..3 } | { type:'switch', index } | { type:'item', item:itemId, target:index }
   //        | { type:'ball', item:ballId } (야생만, side 0) | { type:'run' } (야생만) | { type:'forfeit' }
   // battle.rng(시드 기반) 만 사용 → 같은 입력이면 같은 결과.
PP.forceSwitch(battle, side, index) -> events[]   // battle.needSwitch[side]일 때
PP.validActions(battle, side) -> { moves:[bool x4], switches:[index...], canItem, mustSwitch }
PP.aiChoose(battle, side, level='normal') -> action     // 'easy'|'normal'|'hard'; 기절 시 교체도 고름 (type:'switch')
PP.performance(battle, side) -> 0..1     // 성과: 남은 HP 비율, 남은 마리 수, 쓰러뜨린 수 등
PP.typeEff(moveType, defTypes) -> 0|0.25|0.5|1|2|4

// 이벤트 (UI가 순서대로 재생):
// {t:'text', msg}                              예: '피카츄의 10만볼트!'
// {t:'move', side, move}                       공격 연출
// {t:'damage', side, hp, maxHp, eff, crit}     side = 맞은 쪽
// {t:'heal', side, hp, maxHp}
// {t:'status', side, status}                   null이면 회복
// {t:'stat', side, stat, change}
// {t:'faint', side}
// {t:'switch', side, index}
// {t:'ball', item, shakes, caught}             야생 포획
// {t:'end', winner}                            0|1 (야생 도망은 winner:null + reason:'run')

PP.art(speciesId, { flip:false, size:160 }) -> '<svg ...>' 문자열   // 종이 오리기 스타일 포켓몬 그림 (오리지널 일러스트, 원작 스프라이트 복제 금지)
PP.itemArt(itemId, size=48) -> '<svg ...>'                         // 아이템 종이 아이콘
PP.bushArt(size=140) -> '<svg ...>'                                // 덤불
```

## 온라인 매칭 (B 담당) — 찬찬배틀과 같은 Supabase 사용
- `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js`
- URL `https://mqdzetyhwltrjvwhkpty.supabase.co`, anon 키는 `C:\Users\edu\Desktop\chanchan-fps-work\chanchan-fps\index.html` 4565줄 `SUPABASE_KEY` 값 그대로 (공개 키).
- 테이블 없이 Realtime **broadcast** 채널만 사용 (Presence는 그 프로젝트에서 응답 없음).
- 매칭 채널 `pokepaper-mm`: 찾는 중이면 1초마다 `{id, mode:'normal'|'ranked', tier, name}` 방송. 같은 mode이고 (경쟁전이면 |티어차| ≤ 3) id가 작은 쪽이 `offer{to, room}` → 큰 쪽 `accept` → 둘 다 `pokepaper-room-<room>` 입장. 작은 id = 호스트.
- 대전: 서로 팀(mon JSON) 교환 → 호스트가 `PP.newBattle`(seed 포함) 후 상태 전송. 매 턴 게스트가 action 보내면 호스트가 `PP.resolveTurn` → `{events, battle}` 방송. 게스트 화면은 side 1 시점(좌우 뒤집어 표시). 턴 제한 40초(시간 지나면 자동 선택), 상대 20초 무응답 → 연결 끊김 승리 처리.
- 매칭 대기 화면: 경과 시간, 모드, 내 티어, 취소 버튼. 12초 지나면 "AI 트레이너와 대전" 버튼도 보여줌(같은 보상 규칙, 경쟁전은 내 티어 근처 AI).

## 저장
localStorage `pokepaper_save` (JSON): { name, coins, mons:[mon...], team:[uid,...], bag:{itemId:count}, rankPts, wins, losses, pid }

## A의 변경/추가 (engine.js)
기존 API 이름·모양은 그대로. 아래는 추가 사항.

**포켓몬/데이터**
- `PP.SPECIES[id]`에 추가 필드: `color`, `color2`(그림 담당용 몸 색), `growth`('mf'|'ms'|'slow'), `baseExp`, `dex`, `desc`, `evolvedOnly`, `baseSpecies`, `innateBoost`.
- 진화형 7종 추가: `raichu`(라이츄), `wartortle`(어니부기), `blastoise`(거북왕), `ivysaur`(이상해풀), `venusaur`(이상해꽃), `dialga_origin`(디아루가(오리진폼), 강철·드래곤 1.2배 내장), `palkia_origin`(펄기아(오리진폼), 물·드래곤 1.2배 내장). 모두 `evolvedOnly:true, rarity:0`. 메가진화 없음.
- **`PP.WILD_LIST`** = 덤불/보상/AI 팀에 나올 수 있는 9종 id 배열. ⚠ B: `Object.keys(PP.SPECIES)` 대신 이걸 쓰거나 `evolvedOnly`를 걸러야 함 (지금 `randSpecies`는 rarity 0을 가중치 5로 뽑음).
- `PP.SPECIES_LIST` = 전체 id. `PP.STAT_KO`, `PP.STATUS_KO`, `PP.CAT_KO` 한국어 라벨.
- mon 추가 필드: `ivs`, `enh`(0~10), `sleepTurns`. `mon.exp`는 **누적 경험치**. 게이지용 `PP.expProgress(mon) -> {cur, need, ratio}`, `PP.expAt(speciesId, level)`.
- `PP.MOVES[id]`에 `target:'self'|'foe'` 추가. 효과 필드: `sec{chance,status,confuse,flinch,foeStats,selfStats,tri}`, `foeStats`, `selfStats`, `afterStats`, `recoil`, `drain`, `crit`, `multi`, `charge`, `recharge`, `rampage`, `protect`, `screen`, `heal`, `leechSeed`, `magnetRise`, `powerFn`, `useDef`.

**아이템**
- `candybag`(이상한사탕 꾸러미, kind 'levelup', 레벨 +3) — 스페셜 뽑기.
- `enhance_ticket`(확정강화권, kind 'enhance') — 일반 뽑기 약 1%, 스페셜 약 5%.
- 일반 뽑기: 상처약 26, 좋은상처약 15, 고급상처약 7, 풀회복약 3, 기력의조각 8, 기력의덩어리 2, 이상한사탕 8, PP에이드 7, 만병통치제 7, 몬스터볼 18, 슈퍼볼 8, 확정강화권 1.
- `PP.canUseItem(mon, itemId) -> bool` (회색 처리용). `useItemOutside`에 'hold'를 넣으면 장착하고 `{ok, prev, msg}`. 'levelup'은 `{ok,msg,levels,learned}`도 돌려줌.

**강화**
- `PP.ENHANCE = { max:10, statBonus:0.04, shardItem:'revive', cost(e)=20+15e, rate(e)=0..1 (1,.95,.9,.85,.8,.7,.6,.5,.4,.3), shards(e)=(0,0,0,0,0,1,1,2,2,3) }` — e는 현재 단계(e→e+1 시도).
- `PP.tryEnhance(mon, rand=Math.random, {ticket:true}?) -> {ok, enh, msg}` 실패 시 단계 유지. ticket이면 무조건 성공(코인·조각 비용은 UI가 안 받음). 성공 시 recalc됨.
- `PP.recalc`는 `(1+0.04*enh)` 배율을 maxHp와 5능력치에 적용. `enh` 없으면 0.

**진화 (포켓코인만)**
- `PP.EVOLUTIONS = { pikachu:[{to:'raichu',coins:80}], squirtle:[{to:'wartortle',coins:50}], wartortle:[{to:'blastoise',coins:150}], bulbasaur:[{to:'ivysaur',coins:50}], ivysaur:[{to:'venusaur',coins:150}], dialga:[{to:'dialga_origin',coins:400}], palkia:[{to:'palkia_origin',coins:400}] }`. 루카리오·뮤츠·뮤·자포코일은 진화 없음.
- `PP.canEvolve(mon, coins) -> [{to, name, coins, ok, reason}]`, `PP.evolve(mon, to) -> {ok, msg, learned, from, to}` (uid/level/exp/enh/item 유지, 빈 칸이 있으면 진화 기술 습득. 코인은 UI가 차감). `PP.EVOLUTIONS_FROM[to] = from`.

**배틀**
- battle 추가 필드: `reason`('ko'|'run'|'caught'|'forfeit'), `caught`(잡은 mon 복사본), `runAttempts`, 각 side의 `screens{reflect,lightscreen}`, `kos`. `battle.rng`는 mulberry32 숫자 상태.
- 이벤트 추가 필드: damage에 `amount`, `reason`('move'|'recoil'|'lifeorb'|'psn'|'tox'|'brn'|'leechseed'|'confusion'), heal에 `amount`, move에 `name`, `type`, end에 `reason`. 새 이벤트 타입은 없음.
- `validActions` 추가 필드: `locked`(null|'recharge'|'charge'|'rampage' — 이때 moves에 해당 칸 하나만 true, 그 칸을 보내면 됨), `struggle`(PP 전부 0 → moves[0]만 true, 아무 기술이나 보내면 발버둥), `canBall`, `canRun`, `waiting`(상대만 교체 중).
- `needSwitch` 중 `resolveTurn`을 부르면 교체만 처리하고 턴은 진행 안 함. 가능하면 `forceSwitch` 사용.
- `PP.aiChoose(battle, side, level, rand?)` — rand 생략 시 battle 상태에서 파생한 결정적 난수 사용(battle.rng는 건드리지 않음).
- `PP.calcDamage(battle, side, moveId, {crit, roll})`, `PP.josa(word,'은는')`, `PP.josaRo(word)` 보조 함수.
- 메시지는 중립 시점: 야생 쪽만 "야생 X". 트레이너 이름은 side.name.
- `PP.performance`: 0.4×남은 HP 비율 + 0.25×생존 마리 비율 + 0.35×쓰러뜨린 비율.

**2차 추가 (2026-12-02, 시스템 담당)**
- 새 종: `charmander`(파이리, 야생 rarity 1, 스타터 선택 가능), `charmeleon`(리자드), `charizard`(리자몽, 불꽃·비행) — 진화형은 evolvedOnly. 전설(야생 rarity 5, catchRate 3): `rayquaza`(레쿠쟈, 드래곤·비행), `kyogre`(가이오가), `groudon`(그란돈). 원시회귀(evolvedOnly, legendary, baseSpecies): `kyogre_primal`(원시가이오가, 물 1.2배 내장), `groudon_primal`(원시그란돈, 땅·불꽃, 땅·불꽃 1.2배 내장). 종족값은 원작.
- 새 기술: `scratch` 할퀴기, `smokescreen` 연막, `bodyslam` 누르기, `ember` 불꽃세례, `firefang` 불꽃엄니, `firepunch` 불꽃펀치, `flamethrower` 화염방사, `fireblast` 불대문자, `heatwave` 열풍, `inferno` 연옥, `flareblitz` 플레어드라이브, `lavaplume` 분연, `eruption` 분화, `wingattack` 날개치기, `airslash` 에어슬래시, `hurricane` 폭풍, `dragonascent` 화룡점정, `dracometeor` 용성군, `outrage` 역린, `dragondance` 용의춤, `crunch` 깨물어부수기, `earthquake` 지진, `precipiceblades` 단애의칼, `bulkup` 벌크업, `stoneedge` 스톤에지, `originpulse` 근원의파동, `waterspout` 해수스파우팅. (드래곤클로 = 기존 `dragonclaw` '드래곤크루')
- `powerFn:'hpscale'` (분화·해수스파우팅: 위력 = 150 × 현재HP/최대HP). 불꽃 공격에 맞은 얼음 상태 포켓몬은 얼음이 녹음 (status 이벤트).
- 진화 추가: charmander→charmeleon 50, charmeleon→charizard 150, kyogre→kyogre_primal 400, groudon→groudon_primal 400. 레쿠쟈 진화 없음.
- **`PP.LEGEND_LIST`** = 야생 전설 id (`mew, mewtwo, palkia, dialga, rayquaza, kyogre, groudon`).
- 아이템 `legend_ticket`(전설 확정권, kind **'legend'**) — 스페셜 뽑기 1%. 배틀·`useItemOutside`에서는 못 씀(UI가 포켓몬 얻기에서 소모).
- 뽑기: **`PP.GACHA.ball = { price:30, name:'볼 뽑기', pool:[['pokeball',60],['greatball',28],['ultraball',11],['masterball',1]] }`**. 일반·스페셜에서 볼 전부 제거하고 재조정(합 100): 일반 확정강화권 1%, 스페셜 확정강화권 5% + 전설 확정권 1%.
- **효과음 `src/sfx.js`** (Web Audio 합성만, 빌드 때 engine.js 다음에 인라인): `PP.sfx(name, opts)`, `PP.sfx.setMuted(b)`, `PP.sfx.isMuted()`, `PP.sfx.toggle()`, `PP.sfx.unlock()`, `PP.sfx.names`. 음소거는 localStorage `pokepaper_mute`('1'/'0'). 이름: click page tab type rustle appear tear crumple stamp chat coin tick · attack({type,cat}) statusmove hit hit_super hit_weak crit miss faint heal status({status}) cure statup statdown switch · ball_throw ball_open ball_shake ball_caught ball_break · gacha_roll gacha_reveal gacha_rare hammer enhance_ok enhance_fail evolve levelup win lose (별칭 hit_crit quest screen). Math.random만 사용, battle.rng 안 건드림. Node에서 불러도 안전(AudioContext 없으면 무시).

**그림**: engine.js엔 단순 대체 그림만 있음(색 원 + 이름). 실제 그림은 art.js가 덮어씀.

## B → 리드 메모 (UI)
- ⚠ `mqdzetyhwltrjvwhkpty.supabase.co` 가 DNS에서 **존재하지 않음**(NXDOMAIN, 8.8.8.8/dns.google 모두, 2026-12-02 확인). 프로젝트가 삭제/일시정지된 듯 → 지금은 온라인 매칭·로그인·클라우드 저장이 실제로 안 됨. UI는 연결 실패 시 "AI 트레이너와 대전" 버튼을 바로 보여주고 게스트 플레이는 정상. 온라인 로직은 BroadcastChannel로 만든 가짜 supabase(테스트 전용 파일)로 두 탭 대전 검증함.
- (버그 수정 E1/E2/E4) `makeMon`이 공격기를 최소 2개 갖도록 고름(부족하면 오래된 변화기를 그 레벨까지 배운 최신 공격기로, 자속 우선). `newBattle`은 팀 mon을 검증·정리함(level 1~100, enh 0~max, status 화이트리스트, item은 hold만, moves는 PP.MOVES id·pp≤기본 PP, stats/maxHp는 항상 재계산, nick은 12자·특수문자 제거). UI가 받은 상대 팀 표시용으로 **`PP.sanitizeMon(mon) -> 정리된 복사본`** 사용 가능. 턴 끝에 양쪽 동시 전멸이면 나중에 쓰러진 쪽 승리.
- (2026-12-02, 시스템 담당) 뽑기 화면에 **볼 뽑기** 탭(`data-g="ball"`, 1회/10연). 기계 그림은 `PP.uiArt('ballgacha', {size})`가 있으면 쓰고 없으면 봉투(●). 포켓몬 얻기 탭: 전설 확정권이 있으면 "전설 확정권 사용" 버튼 → 확인 후 1장 소모(코인 대신) → `openBushes('wild', {legend:true})`로 덤불 3개 모두 `LEGEND_LIST`에서 뽑음 → 일반 야생 배틀·볼 포획. 가방에 '전설' 종류로 표시, "쓰러 가기" 버튼. 스타터 4종(피카츄/파이리/꼬부기/이상해씨). 기존 `tone()` 소리는 전부 `PP.sfx`로 교체(배틀 이벤트·볼·뽑기·강화·진화·퀘스트 도장·채팅 수신·탭/화면 전환·레벨업). 🔊/🔇 버튼은 기존 `#mute`(메인 등 화면 오른쪽 아래)와 `#mute2`(배틀) 그대로, `PP.sfx.toggle()` 사용.

- (2026-12-02, 시스템 담당) **PC 메인 메뉴** (`min-width:900px`만, 모바일은 `.m-mob` 그대로): `#m-desk` 전체 화면 — 흐린 하늘 배경, 왼쪽 위 로고, 세로 선+◇ 메뉴(일반전·경쟁전·뽑기·내 포켓몬·가방·강화·진화·퀘스트·채팅·계정 / ? 도움말), 오른쪽 새 소식 카드(3장, 6초 자동 넘김, 화살표·점), "다시 보지 않기"(localStorage `pokepaper_news_hide`='n1'), 왼쪽 아래 계정 알약, 오른쪽 아래 키 안내. 키보드 ↑/↓/Enter(메인), ←/→(소식), Esc(모달·채팅 닫기, 뽑기·가방·내 포켓몬·강화·퀘스트에서 메인으로). 계정 모달 `openAccount()`, 도움말 `openHelp()`. 모바일 메인에는 "⚙ 계정" 작은 버튼만 추가.
- **게스트 → 계정 옮기기**: 로그인/가입 시 이 기기에 게스트 기록(owner 없음)이 있으면 항상 `pokepaper_save_guest_backup[_slot]`에 백업 후, 계정 기록 없음 → "옮기기/새로 시작", 있음 → 두 요약을 보여주고 "계정 기록 유지/게스트 기록으로 바꾸기"(한 번 더 경고, 바뀌는 계정 기록은 `pokepaper_save_cloud_backup_<uid>`에 백업). 옮기면 바로 `pokepaper_saves`에 업로드. 게스트 버튼은 저장칸이 계정 것이면 게스트 백업에서 이어서 함. 계정 모달의 "게스트 기록 계정으로 옮기기"(게스트일 때).
- **O3 수정**: 클라우드 불러오기 실패 + 이 기기 캐시 없음 → 잠긴 오류 창("다시 시도"/"로그아웃"), 새로 시작 화면으로 가지 않음. 캐시가 있으면 캐시로 시작하고 알림.
- **운영자 김네모**: `isOwner()` = 로그인 계정의 `pokepaper_profiles` 행(`id = user.id`)의 nickname === '김네모' (user_metadata는 사용자가 바꿀 수 있어 판정에 안 씀; 조회 실패 시 표시용 이름만 메타데이터, 운영자 아님). `account.nick`도 프로필 닉네임 우선. 채팅 👑는 메시지에 보낸 사람 id가 없어 표시 안 함. 로그인(및 첫 시작) 때 `ownerSetup()`: 코인 999,999까지 채움, 모든 아이템 99개, `SPECIES_LIST` 전 종 Lv100·강화 +0·개체값 31·좋은 기술(이미 Lv100인 종은 건너뜀, 가진 종은 하나를 Lv100으로). 계정 모달에 "👑 관리자": 코인·아이템 채우기, 포켓몬 추가(종·레벨, 강화 0), 오늘 퀘스트 초기화, 랭크 점수 설정. 이름 옆·채팅에 👑. 게스트/로컬은 '김네모'(공백 무시) 이름 불가("사용할 수 없는 닉네임이에요"), 예전 로컬 저장이면 '트레이너'로 바뀜.
- (2026-12-02, 시스템 담당) **강화 한도**: `PP.enhanceTier(id)` → 'normal'|'rare'|'legend' (legendary면 전설, 아니면 진화 전 종의 rarity ≥3이면 희귀), `PP.ENHANCE_TIERS`(일반 5·희귀 7·전설 10), `PP.ENHANCE.maxFor(id)`. `tryEnhance`는 한도면 `{ok:false, capped:true, msg:'이 포켓몬은 +N까지만 강화할 수 있어요'}`(확정강화권도). `PP.enhanceRefund(mon)` → 한도 초과분을 내리고 `{from,to,coins:round(1.2×Σcost), shards, shardItem}` (멱등). `sanitizeMon`은 종 한도로 자름. UI `goMain()`이 매번 `applyEnhCaps`로 환불·저장·클라우드 업로드·안내 창. 강화 화면에 "○○ 등급 · 강화 +n / 최대 +N".
- 볼 뽑기 결과 연출: `PP.playFx(layer, {move:'ballgacha-open', item, ball})` (`PP.FX_KINDS`에 있을 때만, 없으면 봉투).
- 엔진 버그 수정: BUG-U8(기술 고정 턴에도 기권·도망·볼 처리), BUG-E5(기권한 쪽 성과는 전멸로 계산).

**원작 기술 목록 (2026-12-02, 시스템 담당)**
- 모든 종의 `learnset` = 9세대(스칼렛·바이올렛 + DLC) 레벨업 목록 그대로 (출처 PokeAPI `scarlet-violet` level-up, Serebii SV로 대조). **레벨 0 = 진화할 때 배우는 기술**, 1 = 처음부터. 원시·오리진폼은 원래 종과 같음.
- `PP.evolve`: 레벨 0 기술과 현재 레벨 기술을 배움(칸이 꽉 차면 가장 오래된 기술과 교체). `makeMon`/`gainExp`/공격기 2개 규칙은 그대로.
- `PP.legalMoves(id)` (진화 전 종 포함), `PP.fixMoves(mon, strict)` — 없는 기술 제거(strict면 그 종이 못 배우는 기술도) 후 그 레벨까지 배운 기술로 채움. `sanitizeMon`은 strict 아님(없는 기술만), UI `fixSave`는 strict.
- 새 기술 52개 + 이름 공식명으로: 드래곤클로, 본러시, 전자부유(←자기부상), HP회복(←자기재생), 공간절단(←아공절단).
- battle 새 필드: `field{weather,wTurns,terrain,tTurns}`, `lastMoveUsed`, side `future`, screens `safeguard`·`mist`. volatile: `bound`, `lastHit`, `disabled`, `imprison`, `lockOn`, `aquaRing`, `insomnia`, `quickGuard`, `semiInv`, `types`, `tfBackup`. damage `reason`에 `'bind'` 추가. 변신은 배틀이 끝나거나 교체·기절·포획 때 원래대로.

- (2026-12-02, 시스템 담당) **PC 공통 화면 틀**(≥900px, 메인·배틀 제외): 흐린 하늘 배경 `#dk-sbg`, 오른쪽 위 정보 막대 `#dk-sinfo`(이름·코인·티어·🔊 `#mute4`), 오른쪽 아래 키 안내 `#dk-skeys`, 큰 로고풍 제목. 뽑기·강화는 탭이 왼쪽 세로 ◇ 메뉴(↑/↓ 이동, 마우스 올리면 tick), 내용은 오른쪽 카드. `shellUpdate(id)`가 `show()`에서 호출(body.dkshell). 모바일은 구조 그대로, 제목·모달 제목만 같은 글꼴 스타일.
