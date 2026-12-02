/* 포켓페이퍼 엔진 (데이터 · 배틀 · AI) — DOM 미사용, 모든 상태는 JSON 직렬화 가능 */
(function () {
'use strict';
var root = (typeof window !== 'undefined') ? window : globalThis;
var PP = root.PP = root.PP || {};

/* ───────────── 타입 ───────────── */
PP.TYPES = ['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
PP.TYPE_KO = { normal:'노말', fire:'불꽃', water:'물', grass:'풀', electric:'전기', ice:'얼음', fighting:'격투', poison:'독', ground:'땅', flying:'비행', psychic:'에스퍼', bug:'벌레', rock:'바위', ghost:'고스트', dragon:'드래곤', dark:'악', steel:'강철', fairy:'페어리', typeless:'???' };
PP.TYPE_COLOR = { normal:'#b9b18f', fire:'#e8794a', water:'#5f9fe0', grass:'#7cbf5a', electric:'#f5c84c', ice:'#9dd7df', fighting:'#c2513d', poison:'#a462a8', ground:'#d6b46b', flying:'#a49ce6', psychic:'#ec6f8f', bug:'#a9b83c', rock:'#b9a354', ghost:'#6f5f98', dragon:'#6d5de0', dark:'#6b5a4c', steel:'#a9aec4', fairy:'#eaa4c3', typeless:'#9a948a' };
PP.STAT_KO = { hp:'HP', atk:'공격', def:'방어', spa:'특수공격', spd:'특수방어', spe:'스피드', acc:'명중률', eva:'회피율' };
PP.STATUS_KO = { par:'마비', brn:'화상', psn:'독', tox:'맹독', slp:'잠듦', frz:'얼음' };
PP.CAT_KO = { physical:'물리', special:'특수', status:'변화' };

var CHART = {
  normal:   ['', 'rock steel', 'ghost'],
  fire:     ['grass ice bug steel', 'fire water rock dragon', ''],
  water:    ['fire ground rock', 'water grass dragon', ''],
  electric: ['water flying', 'electric grass dragon', 'ground'],
  grass:    ['water ground rock', 'fire grass poison flying bug dragon steel', ''],
  ice:      ['grass ground flying dragon', 'fire water ice steel', ''],
  fighting: ['normal ice rock dark steel', 'poison flying psychic bug fairy', 'ghost'],
  poison:   ['grass fairy', 'poison ground rock ghost', 'steel'],
  ground:   ['fire electric poison rock steel', 'grass bug', 'flying'],
  flying:   ['grass fighting bug', 'electric rock steel', ''],
  psychic:  ['fighting poison', 'psychic steel', 'dark'],
  bug:      ['grass psychic dark', 'fire fighting poison flying ghost steel fairy', ''],
  rock:     ['fire ice flying bug', 'fighting ground steel', ''],
  ghost:    ['psychic ghost', 'dark', 'normal'],
  dragon:   ['dragon', 'steel', 'fairy'],
  dark:     ['psychic ghost', 'fighting dark fairy', ''],
  steel:    ['ice rock fairy', 'fire water electric steel', ''],
  fairy:    ['fighting dragon dark', 'fire poison steel', '']
};
var EFF = {};
Object.keys(CHART).forEach(function (a) {
  EFF[a] = {};
  [[0, 2], [1, 0.5], [2, 0]].forEach(function (p) {
    CHART[a][p[0]].split(' ').forEach(function (d) { if (d) EFF[a][d] = p[1]; });
  });
});
PP.typeEff = function (moveType, defTypes) {
  if (!moveType || moveType === 'typeless' || !EFF[moveType]) return 1;
  var m = 1;
  (defTypes || []).forEach(function (d) { var e = EFF[moveType][d]; if (e !== undefined) m *= e; });
  return m;
};

/* ───────────── 기술 ───────────── */
// [id, 이름, 타입, 분류, 위력, 명중(0=필중), PP, 효과, 설명]
var MOVE_ROWS = [
 ['tackle','몸통박치기','normal','physical',40,100,35,{},'몸 전체를 부딪쳐 공격한다.'],
 ['pound','막치기','normal','physical',40,100,35,{},'앞발이나 꼬리로 막 때려서 공격한다.'],
 ['growl','울음소리','normal','status',0,100,40,{foeStats:{atk:-1}},'귀여운 울음소리로 상대의 공격을 1랭크 떨어뜨린다.'],
 ['tailwhip','꼬리흔들기','normal','status',0,100,30,{foeStats:{def:-1}},'꼬리를 흔들어 상대의 방어를 1랭크 떨어뜨린다.'],
 ['quickattack','전광석화','normal','physical',40,100,30,{priority:1},'눈에 보이지 않는 속도로 덤벼든다. 반드시 먼저 공격할 수 있다.'],
 ['thundershock','전기쇼크','electric','special',40,100,30,{sec:{chance:10,status:'par'}},'전기 공격. 10% 확률로 상대를 마비시킨다.'],
 ['thunderwave','전기자석파','electric','status',0,90,20,{status:'par'},'약한 전기를 흘려 상대를 마비 상태로 만든다.'],
 ['doubleteam','그림자분신','normal','status',0,0,15,{selfStats:{eva:1}},'재빠르게 움직여 분신을 만들어 회피율을 1랭크 올린다.'],
 ['electroball','일렉트릭볼','electric','special',0,100,10,{powerFn:'electroball'},'전기 구슬을 던진다. 상대보다 빠를수록 위력이 커진다(40~150).'],
 ['spark','스파크','electric','physical',65,100,20,{sec:{chance:30,status:'par'}},'전기를 두르고 돌진한다. 30% 확률로 마비.'],
 ['agility','고속이동','psychic','status',0,0,30,{selfStats:{spe:2}},'몸의 힘을 빼고 스피드를 2랭크 올린다.'],
 ['irontail','아이언테일','steel','physical',100,75,15,{sec:{chance:30,foeStats:{def:-1}}},'단단한 꼬리로 내리친다. 30% 확률로 상대의 방어를 1랭크 떨어뜨린다.'],
 ['slam','힘껏치기','normal','physical',80,75,20,{},'긴 꼬리나 덩굴로 힘껏 내리친다.'],
 ['thunderbolt','10만볼트','electric','special',90,100,15,{sec:{chance:10,status:'par'}},'강한 전격을 날린다. 10% 확률로 마비.'],
 ['discharge','방전','electric','special',80,100,15,{sec:{chance:30,status:'par'}},'번쩍이는 전기를 방출한다. 30% 확률로 마비.'],
 ['lightscreen','빛의장막','psychic','status',0,0,30,{screen:'lightscreen'},'5턴 동안 상대의 특수공격 데미지를 줄인다.'],
 ['reflect','리플렉터','psychic','status',0,0,20,{screen:'reflect'},'5턴 동안 상대의 물리공격 데미지를 줄인다.'],
 ['thunder','번개','electric','special',110,70,10,{sec:{chance:30,status:'par'}},'강렬한 번개를 떨어뜨린다. 30% 확률로 마비.'],
 ['volttackle','볼트태클','electric','physical',120,100,15,{recoil:1/3,sec:{chance:10,status:'par'}},'전기를 두르고 돌진한다. 준 데미지의 1/3을 반동으로 받는다. 10% 마비.'],
 ['watergun','물대포','water','special',40,100,25,{},'물을 세차게 뿜어 공격한다.'],
 ['withdraw','껍질에숨기','water','status',0,0,40,{selfStats:{def:1}},'껍질에 숨어 방어를 1랭크 올린다.'],
 ['bubblebeam','거품광선','water','special',65,100,20,{sec:{chance:10,foeStats:{spe:-1}}},'거품을 발사한다. 10% 확률로 상대의 스피드를 1랭크 떨어뜨린다.'],
 ['bite','물기','dark','physical',60,100,25,{sec:{chance:30,flinch:true}},'날카로운 이빨로 문다. 30% 확률로 상대를 풀죽게 한다.'],
 ['waterpulse','물의파동','water','special',60,100,20,{sec:{chance:20,confuse:true}},'물의 진동으로 공격한다. 20% 확률로 혼란.'],
 ['protect','방어','normal','status',0,0,10,{priority:4,protect:true},'그 턴 상대의 공격을 막는다. 연속으로 쓰면 실패하기 쉽다.'],
 ['detect','판별','fighting','status',0,0,5,{priority:4,protect:true},'상대의 공격을 꿰뚫어 보고 막는다. 연속으로 쓰면 실패하기 쉽다.'],
 ['aquatail','아쿠아테일','water','physical',90,90,10,{},'거친 파도처럼 꼬리를 휘둘러 공격한다.'],
 ['shellsmash','껍질깨기','normal','status',0,0,15,{selfStats:{def:-1,spd:-1,atk:2,spa:2,spe:2}},'껍질을 깨서 방어·특방을 1랭크 낮추고 공격·특공·스피드를 2랭크 올린다.'],
 ['irondefense','철벽','steel','status',0,0,15,{selfStats:{def:2}},'피부를 철처럼 단단하게 해 방어를 2랭크 올린다.'],
 ['hydropump','하이드로펌프','water','special',110,80,5,{},'대량의 물을 세찬 기세로 발사한다.'],
 ['vinewhip','덩굴채찍','grass','physical',45,100,25,{},'채찍 같은 덩굴로 내리친다.'],
 ['growth','성장','normal','status',0,0,20,{selfStats:{atk:1,spa:1}},'몸을 성장시켜 공격과 특수공격을 1랭크 올린다.'],
 ['leechseed','씨뿌리기','grass','status',0,90,10,{leechSeed:true},'씨앗을 심어 매 턴 상대의 HP를 1/8씩 빼앗아 회복한다. 풀타입에는 효과가 없다.'],
 ['razorleaf','잎날가르기','grass','physical',55,95,25,{crit:1},'잎사귀를 날려 벤다. 급소에 맞기 쉽다.'],
 ['poisonpowder','독가루','poison','status',0,75,35,{status:'psn',powder:true},'독가루를 흩뿌려 상대를 독 상태로 만든다.'],
 ['sleeppowder','수면가루','grass','status',0,75,15,{status:'slp',powder:true},'수면가루를 흩뿌려 상대를 잠재운다.'],
 ['seedbomb','씨폭탄','grass','physical',80,100,15,{},'단단한 껍질의 씨앗을 위에서 퍼붓는다.'],
 ['takedown','돌진','normal','physical',90,85,20,{recoil:1/4},'맹렬하게 부딪친다. 준 데미지의 1/4을 반동으로 받는다.'],
 ['synthesis','광합성','grass','status',0,0,5,{heal:0.5},'자신의 최대 HP의 절반을 회복한다.'],
 ['doubleedge','이판사판태클','normal','physical',120,100,15,{recoil:1/3},'목숨을 걸고 돌진한다. 준 데미지의 1/3을 반동으로 받는다.'],
 ['solarbeam','솔라빔','grass','special',120,100,10,{charge:'빛을 흡수했다!'},'1턴째에 빛을 모으고 2턴째에 빛의 다발을 발사한다.'],
 ['metalclaw','메탈클로','steel','physical',50,95,35,{sec:{chance:10,selfStats:{atk:1}}},'강철 손톱으로 할퀸다. 10% 확률로 자신의 공격이 1랭크 오른다.'],
 ['forcepalm','발경','fighting','physical',60,100,10,{sec:{chance:30,status:'par'}},'상대의 몸에 충격파를 보낸다. 30% 확률로 마비.'],
 ['bonerush','본러쉬','ground','physical',25,90,10,{multi:[2,5]},'뼈로 2~5회 연속으로 때린다.'],
 ['calmmind','명상','psychic','status',0,0,20,{selfStats:{spa:1,spd:1}},'마음을 가라앉혀 특수공격과 특수방어를 1랭크 올린다.'],
 ['swordsdance','칼춤','normal','status',0,0,20,{selfStats:{atk:2}},'싸움의 춤을 춰 공격을 2랭크 올린다.'],
 ['nastyplot','나쁜음모','dark','status',0,0,20,{selfStats:{spa:2}},'나쁜 생각을 해 특수공격을 2랭크 올린다.'],
 ['aurasphere','파동탄','fighting','special',80,0,20,{},'몸속에서 파동의 힘을 끌어내 발사한다. 반드시 명중한다.'],
 ['flashcannon','러스터캐논','steel','special',80,100,10,{sec:{chance:10,foeStats:{spd:-1}}},'빛의 에너지를 모아 발사한다. 10% 확률로 상대의 특방을 1랭크 떨어뜨린다.'],
 ['closecombat','인파이트','fighting','physical',120,100,5,{afterStats:{def:-1,spd:-1}},'몸을 사리지 않고 공격한다. 사용 후 자신의 방어·특방이 1랭크 떨어진다.'],
 ['dragonpulse','용의파동','dragon','special',85,100,10,{},'큰 입에서 충격파를 일으켜 공격한다.'],
 ['extremespeed','신속','normal','physical',80,100,5,{priority:2},'엄청난 속도로 돌진한다. 우선도 +2.'],
 ['confusion','염동력','psychic','special',50,100,25,{sec:{chance:10,confuse:true}},'약한 염동력으로 공격한다. 10% 확률로 혼란.'],
 ['amnesia','망각술','psychic','status',0,0,20,{selfStats:{spd:2}},'머리를 비워 특수방어를 2랭크 올린다.'],
 ['megapunch','메가톤펀치','normal','physical',80,85,20,{},'힘을 담은 펀치로 공격한다.'],
 ['psychic','사이코키네시스','psychic','special',90,100,10,{sec:{chance:10,foeStats:{spd:-1}}},'강한 염동력으로 공격한다. 10% 확률로 상대의 특방을 1랭크 떨어뜨린다.'],
 ['ancientpower','원시의힘','rock','special',60,100,5,{sec:{chance:10,selfStats:{atk:1,def:1,spa:1,spd:1,spe:1}}},'원시의 힘으로 공격한다. 10% 확률로 자신의 모든 능력이 1랭크 오른다.'],
 ['swift','스피드스타','normal','special',60,0,20,{},'별 모양 광선을 쏜다. 반드시 명중한다.'],
 ['barrier','배리어','psychic','status',0,0,20,{selfStats:{def:2}},'튼튼한 벽을 만들어 방어를 2랭크 올린다.'],
 ['psychocut','사이코커터','psychic','physical',70,100,20,{crit:1},'실체화한 마음의 칼날로 벤다. 급소에 맞기 쉽다.'],
 ['shadowball','섀도볼','ghost','special',80,100,15,{sec:{chance:20,foeStats:{spd:-1}}},'검은 그림자 덩어리를 던진다. 20% 확률로 상대의 특방을 1랭크 떨어뜨린다.'],
 ['recover','자기재생','normal','status',0,0,5,{heal:0.5},'세포를 재생시켜 최대 HP의 절반을 회복한다.'],
 ['icebeam','냉동빔','ice','special',90,100,10,{sec:{chance:10,status:'frz'}},'얼음 빔을 발사한다. 10% 확률로 얼린다.'],
 ['psystrike','사이코브레이크','psychic','special',100,100,10,{useDef:true},'염동력을 실체화해 공격한다. 상대의 특방이 아닌 방어로 데미지를 계산한다.'],
 ['hyperbeam','파괴광선','normal','special',150,90,5,{recharge:true},'강렬한 광선으로 공격한다. 다음 턴은 움직일 수 없다.'],
 ['dragonbreath','용의숨결','dragon','special',60,100,20,{sec:{chance:30,status:'par'}},'굉장한 숨결을 내뿜는다. 30% 확률로 마비.'],
 ['scaryface','겁나는얼굴','normal','status',0,100,10,{foeStats:{spe:-2}},'무서운 얼굴로 노려봐 상대의 스피드를 2랭크 떨어뜨린다.'],
 ['slash','베어가르기','normal','physical',70,100,20,{crit:1},'발톱이나 낫으로 벤다. 급소에 맞기 쉽다.'],
 ['powergem','파워젬','rock','special',80,100,20,{},'보석처럼 빛나는 광선으로 공격한다.'],
 ['dragonclaw','드래곤크루','dragon','physical',80,100,15,{},'날카로운 손톱으로 할퀸다.'],
 ['spacialrend','아공절단','dragon','special',100,95,5,{crit:1},'주위의 공간째로 상대를 찢는다. 급소에 맞기 쉽다.'],
 ['earthpower','대지의힘','ground','special',90,100,10,{sec:{chance:10,foeStats:{spd:-1}}},'발밑에서 대지의 힘을 방출한다. 10% 확률로 상대의 특방을 1랭크 떨어뜨린다.'],
 ['roaroftime','시간의포효','dragon','special',150,90,5,{recharge:true},'시간이 일그러질 정도의 힘으로 공격한다. 다음 턴은 움직일 수 없다.'],
 ['supersonic','초음파','normal','status',0,55,20,{confuse:true},'특수한 음파로 상대를 혼란시킨다.'],
 ['triattack','트라이어택','normal','special',80,100,10,{sec:{chance:20,tri:true}},'3가지 빛을 동시에 발사한다. 20% 확률로 마비·화상·얼음 중 하나.'],
 ['gyroball','자이로볼','steel','physical',0,100,5,{powerFn:'gyroball'},'몸을 고속 회전시켜 부딪친다. 자신이 상대보다 느릴수록 위력이 커진다(최대 150).'],
 ['screech','싫은소리','normal','status',0,85,40,{foeStats:{def:-2}},'싫은 소리를 내서 상대의 방어를 2랭크 떨어뜨린다.'],
 ['magnetrise','자기부상','electric','status',0,0,10,{magnetRise:true},'전기로 만든 자력으로 5턴 동안 공중에 떠서 땅타입 기술을 피한다.'],
 ['zapcannon','전자포','electric','special',120,50,5,{sec:{chance:100,status:'par'}},'대포 같은 전기를 발사한다. 맞으면 반드시 마비된다.'],
 ['thunderpunch','번개펀치','electric','physical',75,100,15,{sec:{chance:10,status:'par'}},'전기를 담은 펀치로 공격한다. 10% 확률로 마비.'],
 ['petaldance','꽃잎댄스','grass','special',120,100,10,{rampage:true},'2~3턴 동안 꽃잎을 흩뿌리며 공격한다. 끝나면 자신이 혼란에 빠진다.'],
 ['gigadrain','기가드레인','grass','special',75,100,10,{drain:0.5},'양분을 빼앗아 공격한다. 준 데미지의 절반만큼 HP를 회복한다.'],
 ['sludgebomb','오물폭탄','poison','special',90,100,10,{sec:{chance:30,status:'psn'}},'오물을 던져 공격한다. 30% 확률로 독.'],
 ['scratch','할퀴기','normal','physical',40,100,35,{},'단단하고 뾰족한 발톱으로 할퀴어 공격한다.'],
 ['smokescreen','연막','normal','status',0,100,20,{foeStats:{acc:-1}},'연기나 먹물을 뿜어 상대의 명중률을 1랭크 떨어뜨린다.'],
 ['bodyslam','누르기','normal','physical',85,100,15,{sec:{chance:30,status:'par'}},'온몸으로 덮쳐 누른다. 30% 확률로 마비.'],
 ['ember','불꽃세례','fire','special',40,100,25,{sec:{chance:10,status:'brn'}},'작은 불꽃을 날린다. 10% 확률로 화상.'],
 ['firefang','불꽃엄니','fire','physical',65,95,15,{sec:{chance:10,status:'brn'}},'불꽃을 두른 이빨로 문다. 10% 확률로 화상.'],
 ['firepunch','불꽃펀치','fire','physical',75,100,15,{sec:{chance:10,status:'brn'}},'불꽃을 담은 펀치로 공격한다. 10% 확률로 화상.'],
 ['flamethrower','화염방사','fire','special',90,100,15,{sec:{chance:10,status:'brn'}},'세찬 불꽃을 내뿜는다. 10% 확률로 화상.'],
 ['fireblast','불대문자','fire','special',110,85,5,{sec:{chance:10,status:'brn'}},'大자 모양의 맹렬한 불꽃으로 태운다. 10% 확률로 화상.'],
 ['heatwave','열풍','fire','special',95,90,10,{sec:{chance:10,status:'brn'}},'뜨거운 숨결을 내뿜는다. 10% 확률로 화상.'],
 ['inferno','연옥','fire','special',100,50,5,{sec:{chance:100,status:'brn'}},'거센 불꽃으로 감싼다. 맞으면 반드시 화상.'],
 ['flareblitz','플레어드라이브','fire','physical',120,100,15,{recoil:1/3,sec:{chance:10,status:'brn'}},'불꽃을 두르고 돌진한다. 준 데미지의 1/3을 반동으로 받는다. 10% 화상.'],
 ['lavaplume','분연','fire','special',80,100,15,{sec:{chance:30,status:'brn'}},'시뻘건 불꽃을 뿜어낸다. 30% 확률로 화상.'],
 ['eruption','분화','fire','special',150,100,5,{powerFn:'hpscale'},'분노를 폭발시켜 공격한다. 자신의 HP가 적을수록 위력이 약해진다(최대 150).'],
 ['wingattack','날개치기','flying','physical',60,100,35,{},'커다란 날개를 펼쳐 부딪친다.'],
 ['airslash','에어슬래시','flying','special',75,95,15,{sec:{chance:30,flinch:true}},'공기의 칼날로 벤다. 30% 확률로 상대를 풀죽게 한다.'],
 ['hurricane','폭풍','flying','special',110,70,10,{sec:{chance:30,confuse:true}},'세찬 바람으로 휘감는다. 30% 확률로 혼란.'],
 ['dragonascent','화룡점정','flying','physical',120,100,5,{afterStats:{def:-1,spd:-1}},'하늘 높이에서 급강하해 부딪친다. 사용 후 자신의 방어·특방이 1랭크 떨어진다.'],
 ['dracometeor','용성군','dragon','special',130,90,5,{afterStats:{spa:-2}},'하늘에서 유성을 떨어뜨린다. 사용 후 자신의 특수공격이 2랭크 떨어진다.'],
 ['outrage','역린','dragon','physical',120,100,10,{rampage:true},'2~3턴 동안 날뛰며 공격한다. 끝나면 자신이 혼란에 빠진다.'],
 ['dragondance','용의춤','dragon','status',0,0,20,{selfStats:{atk:1,spe:1}},'신비한 춤을 춰 공격과 스피드를 1랭크 올린다.'],
 ['crunch','깨물어부수기','dark','physical',80,100,15,{sec:{chance:20,foeStats:{def:-1}}},'날카로운 이빨로 깨물어 부순다. 20% 확률로 상대의 방어를 1랭크 떨어뜨린다.'],
 ['earthquake','지진','ground','physical',100,100,10,{},'지진의 충격으로 공격한다.'],
 ['precipiceblades','단애의칼','ground','physical',120,85,10,{},'대지의 힘을 칼날로 바꿔 공격한다.'],
 ['bulkup','벌크업','fighting','status',0,0,20,{selfStats:{atk:1,def:1}},'근육을 부풀려 공격과 방어를 1랭크 올린다.'],
 ['stoneedge','스톤에지','rock','physical',100,80,5,{crit:1},'뾰족한 바위로 찌른다. 급소에 맞기 쉽다.'],
 ['originpulse','근원의파동','water','special',110,85,10,{},'무수한 푸른 빛의 파동으로 공격한다.'],
 ['waterspout','해수스파우팅','water','special',150,100,5,{powerFn:'hpscale'},'바닷물을 뿜어 공격한다. 자신의 HP가 적을수록 위력이 약해진다(최대 150).'],
 ['struggle','발버둥','typeless','physical',50,0,1,{struggle:true},'쓸 수 있는 기술이 없을 때 발버둥친다. 최대 HP의 1/4을 반동으로 받는다.']
];
PP.MOVES = {};
MOVE_ROWS.forEach(function (r) {
  var m = { id:r[0], name:r[1], type:r[2], cat:r[3], power:r[4], acc:r[5], pp:r[6], priority:0, desc:r[8] };
  var x = r[7]; Object.keys(x).forEach(function (k) { m[k] = x[k]; });
  m.target = (m.cat !== 'status' || m.foeStats || m.status || m.confuse || m.leechSeed) ? 'foe' : 'self';
  PP.MOVES[m.id] = m;
});

/* ───────────── 포켓몬 ───────────── */
function S(id, name, types, b, ls, o) {
  var s = { evolvedOnly:!!o.evolvedOnly, baseSpecies:o.baseSpecies || null, innateBoost:o.innateBoost || null, id:id, name:name, types:types, base:{ hp:b[0], atk:b[1], def:b[2], spa:b[3], spd:b[4], spe:b[5] },
    learnset:ls, legendary:!!o.legendary, rarity:o.rarity, catchRate:o.catchRate, growth:o.growth, baseExp:o.baseExp,
    color:o.color, color2:o.color2, dex:o.dex, desc:o.desc };
  return s;
}
PP.SPECIES = {
  pikachu: S('pikachu','피카츄',['electric'],[35,55,40,50,50,90],
    [[1,'thundershock'],[1,'growl'],[1,'tailwhip'],[1,'quickattack'],[4,'thunderwave'],[8,'doubleteam'],[12,'electroball'],[16,'spark'],[20,'agility'],[24,'irontail'],[28,'slam'],[32,'thunderbolt'],[36,'discharge'],[40,'lightscreen'],[44,'thunder'],[50,'volttackle']],
    { rarity:1, catchRate:190, growth:'mf', baseExp:112, color:'#f5c84c', color2:'#e0533d', dex:25, desc:'볼에 전기 주머니가 있는 쥐 포켓몬.' }),
  squirtle: S('squirtle','꼬부기',['water'],[44,48,65,50,64,43],
    [[1,'tackle'],[1,'tailwhip'],[3,'watergun'],[4,'withdraw'],[9,'bubblebeam'],[12,'bite'],[15,'waterpulse'],[18,'protect'],[24,'aquatail'],[27,'shellsmash'],[30,'irondefense'],[33,'hydropump']],
    { rarity:1, catchRate:45, growth:'ms', baseExp:63, color:'#7cc8ea', color2:'#b9773e', dex:7, desc:'등껍질에 숨어 몸을 지키는 꼬마거북 포켓몬.' }),
  bulbasaur: S('bulbasaur','이상해씨',['grass','poison'],[45,49,49,65,65,45],
    [[1,'tackle'],[1,'growl'],[3,'vinewhip'],[5,'growth'],[9,'leechseed'],[12,'razorleaf'],[15,'poisonpowder'],[15,'sleeppowder'],[18,'seedbomb'],[21,'takedown'],[27,'synthesis'],[33,'doubleedge'],[36,'solarbeam']],
    { rarity:1, catchRate:45, growth:'ms', baseExp:64, color:'#8fd3b6', color2:'#5aa864', dex:1, desc:'등에 식물의 씨앗을 짊어진 씨앗 포켓몬.' }),
  lucario: S('lucario','루카리오',['fighting','steel'],[70,110,70,115,70,90],
    [[1,'quickattack'],[1,'metalclaw'],[1,'detect'],[1,'forcepalm'],[15,'bonerush'],[20,'calmmind'],[24,'nastyplot'],[29,'swordsdance'],[33,'aurasphere'],[37,'flashcannon'],[42,'closecombat'],[47,'dragonpulse'],[51,'extremespeed']],
    { rarity:3, catchRate:45, growth:'ms', baseExp:184, color:'#4a7fc8', color2:'#2e2e3a', dex:448, desc:'파동을 읽어 상대의 생각을 알아내는 파동 포켓몬.' }),
  mew: S('mew','뮤',['psychic'],[100,100,100,100,100,100],
    [[1,'pound'],[1,'confusion'],[1,'amnesia'],[1,'reflect'],[10,'megapunch'],[20,'ancientpower'],[30,'psychic'],[40,'nastyplot'],[50,'aurasphere'],[60,'shadowball']],
    { legendary:true, rarity:4, catchRate:45, growth:'ms', baseExp:300, color:'#f6b3cf', color2:'#2e6fb6', dex:151, desc:'모든 포켓몬의 유전자를 가졌다는 신종 포켓몬.' }),
  mewtwo: S('mewtwo','뮤츠',['psychic'],[106,110,90,154,90,130],
    [[1,'confusion'],[1,'swift'],[1,'barrier'],[1,'amnesia'],[15,'psychocut'],[22,'shadowball'],[29,'recover'],[36,'psychic'],[43,'calmmind'],[50,'aurasphere'],[57,'icebeam'],[64,'psystrike'],[70,'hyperbeam']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:340, color:'#ddd3e8', color2:'#9a6cc0', dex:150, desc:'유전자 조작으로 만들어진 유전 포켓몬.' }),
  palkia: S('palkia','펄기아',['water','dragon'],[90,120,100,150,120,100],
    [[1,'dragonbreath'],[1,'scaryface'],[1,'waterpulse'],[1,'ancientpower'],[10,'slash'],[20,'powergem'],[30,'dragonclaw'],[40,'spacialrend'],[46,'dragonpulse'],[50,'earthpower'],[60,'aquatail'],[70,'hydropump']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:340, color:'#f1e9f1', color2:'#d98fb2', dex:484, desc:'공간을 일그러뜨리는 능력을 가진 공간 포켓몬.' }),
  dialga: S('dialga','디아루가',['steel','dragon'],[100,120,120,150,100,90],
    [[1,'dragonbreath'],[1,'scaryface'],[1,'metalclaw'],[1,'ancientpower'],[10,'slash'],[20,'powergem'],[30,'dragonclaw'],[40,'roaroftime'],[46,'dragonpulse'],[50,'earthpower'],[60,'flashcannon'],[66,'irontail']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:340, color:'#4f6fa8', color2:'#a6ecf8', dex:483, desc:'시간을 다루는 힘을 가진 시간 포켓몬.' }),
  magnezone: S('magnezone','자포코일',['electric','steel'],[70,70,115,130,90,60],
    [[1,'tackle'],[1,'thundershock'],[1,'supersonic'],[1,'thunderwave'],[1,'triattack'],[12,'electroball'],[16,'gyroball'],[20,'spark'],[24,'screech'],[28,'magnetrise'],[32,'flashcannon'],[36,'discharge'],[44,'lightscreen'],[52,'zapcannon']],
    { rarity:2, catchRate:30, growth:'mf', baseExp:268, color:'#aeb6bf', color2:'#5f9fe0', dex:462, desc:'특수한 자기장을 받아 진화한 자기장 포켓몬.' }),
  charmander: S('charmander','파이리',['fire'],[39,52,43,60,50,65],
    [[1,'scratch'],[1,'growl'],[4,'ember'],[8,'smokescreen'],[12,'dragonbreath'],[17,'firefang'],[20,'slash'],[24,'flamethrower'],[28,'scaryface'],[36,'inferno'],[40,'flareblitz']],
    { rarity:1, catchRate:45, growth:'ms', baseExp:62, color:'#f08a3c', color2:'#f5d27a', dex:4, desc:'꼬리 끝의 불꽃으로 기분과 건강 상태를 알 수 있는 도롱뇽 포켓몬.' }),
  rayquaza: S('rayquaza','레쿠쟈',['dragon','flying'],[105,150,90,150,90,95],
    [[1,'dragonbreath'],[1,'scaryface'],[1,'ancientpower'],[9,'crunch'],[18,'airslash'],[27,'extremespeed'],[36,'dragondance'],[45,'dragonpulse'],[50,'dragonascent'],[54,'outrage'],[60,'dracometeor'],[66,'hurricane'],[75,'hyperbeam']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:340, color:'#3f8f55', color2:'#f2d34a', dex:384, desc:'오존층에 살며 하늘을 날아다닌다는 천공 포켓몬.' }),
  kyogre: S('kyogre','가이오가',['water'],[100,100,90,150,140,90],
    [[1,'waterpulse'],[1,'scaryface'],[1,'ancientpower'],[9,'bodyslam'],[18,'icebeam'],[27,'calmmind'],[36,'originpulse'],[45,'thunder'],[54,'waterspout']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:335, color:'#3f6fc8', color2:'#d94b4b', dex:382, desc:'큰비를 내려 바다를 넓혔다고 전해지는 해저 포켓몬.' }),
  groudon: S('groudon','그란돈',['ground'],[100,150,140,100,90,90],
    [[1,'scaryface'],[1,'ancientpower'],[1,'lavaplume'],[9,'bodyslam'],[18,'earthpower'],[27,'earthquake'],[36,'bulkup'],[45,'precipiceblades'],[54,'firepunch'],[63,'stoneedge'],[72,'eruption']],
    { legendary:true, rarity:5, catchRate:3, growth:'slow', baseExp:335, color:'#c8443a', color2:'#3a3a40', dex:383, desc:'햇살을 강하게 해 대륙을 넓혔다고 전해지는 대륙 포켓몬.' })
};

/* 진화형 (덤불·보상에 등장하지 않음: evolvedOnly, rarity 0) */
var SP = PP.SPECIES;
function cloneLs(id) { return SP[id].learnset.map(function (e) { return e.slice(); }); }
SP.raichu = S('raichu','라이츄',['electric'],[60,90,55,90,80,110], [[1,'thunderpunch']].concat(cloneLs('pikachu')),
  { evolvedOnly:true, rarity:0, catchRate:75, growth:'mf', baseExp:243, color:'#e8964a', color2:'#f5d76e', dex:26, desc:'몸에 전기가 쌓이면 꼬리로 땅에 흘려보내는 쥐 포켓몬.' });
SP.wartortle = S('wartortle','어니부기',['water'],[59,63,80,65,80,58],
  [[1,'tackle'],[1,'tailwhip'],[3,'watergun'],[4,'withdraw'],[9,'bubblebeam'],[12,'bite'],[15,'waterpulse'],[20,'protect'],[30,'aquatail'],[35,'shellsmash'],[40,'irondefense'],[45,'hydropump']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:142, color:'#8fb6e8', color2:'#b9773e', dex:8, desc:'털로 덮인 꼬리는 장수의 상징인 거북 포켓몬.' });
SP.blastoise = S('blastoise','거북왕',['water'],[79,83,100,85,105,78],
  [[1,'flashcannon'],[1,'tackle'],[1,'tailwhip'],[3,'watergun'],[4,'withdraw'],[9,'bubblebeam'],[12,'bite'],[15,'waterpulse'],[20,'protect'],[33,'aquatail'],[39,'shellsmash'],[46,'irondefense'],[53,'hydropump']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:265, color:'#5b8fd6', color2:'#9b6a3c', dex:9, desc:'등껍질의 분사구에서 물을 쏘아내는 껍질 포켓몬.' });
SP.ivysaur = S('ivysaur','이상해풀',['grass','poison'],[60,62,63,80,80,60],
  [[1,'tackle'],[1,'growl'],[3,'vinewhip'],[5,'growth'],[9,'leechseed'],[12,'razorleaf'],[15,'poisonpowder'],[15,'sleeppowder'],[20,'seedbomb'],[25,'takedown'],[35,'synthesis'],[45,'doubleedge'],[50,'solarbeam']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:142, color:'#7fc3b0', color2:'#e57fa0', dex:2, desc:'등의 봉오리가 커지면 두 다리로 서지 못하게 되는 씨앗 포켓몬.' });
SP.venusaur = S('venusaur','이상해꽃',['grass','poison'],[80,82,83,100,100,80],
  [[1,'petaldance'],[1,'tackle'],[1,'growl'],[3,'vinewhip'],[5,'growth'],[9,'leechseed'],[12,'razorleaf'],[15,'poisonpowder'],[15,'sleeppowder'],[20,'seedbomb'],[25,'takedown'],[37,'synthesis'],[44,'gigadrain'],[48,'sludgebomb'],[51,'doubleedge'],[58,'solarbeam']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:263, color:'#6fb8a0', color2:'#e05a7a', dex:3, desc:'꽃에서 퍼지는 향기로 마음을 달래는 씨앗 포켓몬.' });
SP.dialga_origin = S('dialga_origin','디아루가(오리진폼)',['steel','dragon'],[100,100,120,150,120,90], cloneLs('dialga'),
  { evolvedOnly:true, baseSpecies:'dialga', legendary:true, rarity:0, catchRate:3, growth:'slow', baseExp:340, color:'#3e5a8f', color2:'#c9b65a', dex:483, desc:'금강보주의 힘으로 본래 모습이 된 디아루가. 강철·드래곤 기술 위력 1.2배.', innateBoost:{ types:['steel','dragon'], mult:1.2 } });
SP.palkia_origin = S('palkia_origin','펄기아(오리진폼)',['water','dragon'],[90,100,100,150,120,120], cloneLs('palkia'),
  { evolvedOnly:true, baseSpecies:'palkia', legendary:true, rarity:0, catchRate:3, growth:'slow', baseExp:340, color:'#e9dcec', color2:'#c46c9b', dex:484, desc:'백옥보주의 힘으로 본래 모습이 된 펄기아. 물·드래곤 기술 위력 1.2배.', innateBoost:{ types:['water','dragon'], mult:1.2 } });

SP.charmeleon = S('charmeleon','리자드',['fire'],[58,64,58,80,65,80],
  [[1,'scratch'],[1,'growl'],[1,'ember'],[1,'smokescreen'],[12,'dragonbreath'],[19,'firefang'],[24,'slash'],[30,'flamethrower'],[37,'scaryface'],[48,'inferno'],[54,'flareblitz']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:142, color:'#d8553a', color2:'#f0d8a0', dex:5, desc:'날카로운 발톱을 휘두르는 화염 포켓몬. 싸움을 좋아하는 거친 성격.' });
SP.charizard = S('charizard','리자몽',['fire','flying'],[78,84,78,109,85,100],
  [[1,'airslash'],[1,'dragonclaw'],[1,'heatwave'],[1,'wingattack'],[1,'scratch'],[1,'growl'],[1,'ember'],[1,'smokescreen'],[12,'dragonbreath'],[19,'firefang'],[24,'slash'],[30,'flamethrower'],[39,'scaryface'],[46,'fireblast'],[54,'inferno'],[62,'flareblitz']],
  { evolvedOnly:true, rarity:0, catchRate:45, growth:'ms', baseExp:267, color:'#e8803a', color2:'#3f8fa0', dex:6, desc:'하늘을 날며 바위도 녹이는 뜨거운 불꽃을 내뿜는 화염 포켓몬.' });
SP.kyogre_primal = S('kyogre_primal','원시가이오가',['water'],[100,150,90,180,160,90], cloneLs('kyogre'),
  { evolvedOnly:true, baseSpecies:'kyogre', legendary:true, rarity:0, catchRate:3, growth:'slow', baseExp:347, color:'#2e5bb8', color2:'#7fe8f0', dex:382, desc:'자연의 에너지로 원시회귀한 가이오가. 물 기술 위력 1.2배.', innateBoost:{ types:['water'], mult:1.2 } });
SP.groudon_primal = S('groudon_primal','원시그란돈',['ground','fire'],[100,180,160,150,90,90], cloneLs('groudon'),
  { evolvedOnly:true, baseSpecies:'groudon', legendary:true, rarity:0, catchRate:3, growth:'slow', baseExp:347, color:'#b8302a', color2:'#f5b83a', dex:383, desc:'자연의 에너지로 원시회귀한 그란돈. 땅·불꽃 기술 위력 1.2배.', innateBoost:{ types:['ground','fire'], mult:1.2 } });

PP.SPECIES_LIST = Object.keys(PP.SPECIES);
PP.WILD_LIST = PP.SPECIES_LIST.filter(function (id) { return !PP.SPECIES[id].evolvedOnly; });
PP.LEGEND_LIST = PP.WILD_LIST.filter(function (id) { return PP.SPECIES[id].legendary; });

/* 진화 (포켓코인만 소모 — 포켓몬GO 방식) */
PP.EVOLUTIONS = {
  pikachu:   [{ to:'raichu', coins:80 }],
  squirtle:  [{ to:'wartortle', coins:50 }],
  wartortle: [{ to:'blastoise', coins:150 }],
  bulbasaur: [{ to:'ivysaur', coins:50 }],
  ivysaur:   [{ to:'venusaur', coins:150 }],
  dialga:    [{ to:'dialga_origin', coins:400 }],
  palkia:    [{ to:'palkia_origin', coins:400 }],
  charmander:[{ to:'charmeleon', coins:50 }],
  charmeleon:[{ to:'charizard', coins:150 }],
  kyogre:    [{ to:'kyogre_primal', coins:400 }],
  groudon:   [{ to:'groudon_primal', coins:400 }]
};

/* ───────────── 아이템 ───────────── */
function I(id, name, kind, desc, x) { var o = { id:id, name:name, kind:kind, desc:desc }; Object.keys(x || {}).forEach(function (k) { o[k] = x[k]; }); return o; }
PP.ITEMS = {
  potion:       I('potion','상처약','heal','포켓몬의 HP를 20 회복한다.',{ heal:20, color:'#9b6fc4' }),
  superpotion:  I('superpotion','좋은상처약','heal','포켓몬의 HP를 60 회복한다.',{ heal:60, color:'#e8894a' }),
  hyperpotion:  I('hyperpotion','고급상처약','heal','포켓몬의 HP를 120 회복한다.',{ heal:120, color:'#e866a0' }),
  fullrestore:  I('fullrestore','풀회복약','heal','HP를 모두 회복하고 상태 이상도 고친다.',{ heal:9999, cure:true, color:'#f2c94c' }),
  revive:       I('revive','기력의조각','revive','기절한 포켓몬을 HP 절반으로 되살린다.',{ revive:0.5, color:'#f5d04a' }),
  maxrevive:    I('maxrevive','기력의덩어리','revive','기절한 포켓몬을 HP 전부로 되살린다.',{ revive:1, color:'#f5b82e' }),
  rarecandy:    I('rarecandy','이상한사탕','levelup','포켓몬의 레벨이 1 오른다.',{ levels:1, color:'#6fa8e0' }),
  candybag:     I('candybag','이상한사탕 꾸러미','levelup','이상한사탕 3개 묶음. 레벨이 3 오른다.',{ levels:3, color:'#6fa8e0' }),
  ether:        I('ether','PP에이드','pp','포켓몬의 모든 기술의 PP를 10씩 회복한다.',{ pp:10, color:'#5fb4d8' }),
  fullheal:     I('fullheal','만병통치제','cure','포켓몬의 모든 상태 이상을 고친다.',{ cure:true, color:'#f0d860' }),
  pokeball:     I('pokeball','몬스터볼','ball','야생 포켓몬에게 던져서 잡는 볼.',{ ballMult:1, color:'#e0533d' }),
  greatball:    I('greatball','슈퍼볼','ball','몬스터볼보다 잡기 쉬운 볼.',{ ballMult:1.5, color:'#4a86d8' }),
  ultraball:    I('ultraball','하이퍼볼','ball','슈퍼볼보다 더 잘 잡히는 성능 좋은 볼.',{ ballMult:2, color:'#2e2e3a' }),
  masterball:   I('masterball','마스터볼','ball','어떤 야생 포켓몬이라도 반드시 잡을 수 있는 최고 성능의 볼.',{ ballMult:255, master:true, color:'#8a4fb8' }),
  adamantorb:   I('adamantorb','금강옥','hold','디아루가에게 지니게 하면 강철·드래곤 기술의 위력이 1.2배.',{ boostTypes:['steel','dragon'], mult:1.2, species:'dialga', color:'#a9c4e8' }),
  lustrousorb:  I('lustrousorb','백옥','hold','펄기아에게 지니게 하면 물·드래곤 기술의 위력이 1.2배.',{ boostTypes:['water','dragon'], mult:1.2, species:'palkia', color:'#f4d6e4' }),
  metalcoat:    I('metalcoat','금속코트','hold','지니게 하면 강철타입 기술의 위력이 1.2배.',{ boostTypes:['steel'], mult:1.2, color:'#a9aec4' }),
  lightball:    I('lightball','전기구슬','hold','피카츄에게 지니게 하면 공격과 특수공격이 2배.',{ species:'pikachu', statMult:2, color:'#f5c84c' }),
  mysticwater:  I('mysticwater','신비의물방울','hold','지니게 하면 물타입 기술의 위력이 1.2배.',{ boostTypes:['water'], mult:1.2, color:'#5f9fe0' }),
  miracleseed:  I('miracleseed','기적의씨','hold','지니게 하면 풀타입 기술의 위력이 1.2배.',{ boostTypes:['grass'], mult:1.2, color:'#7cbf5a' }),
  twistedspoon: I('twistedspoon','휘어진스푼','hold','지니게 하면 에스퍼타입 기술의 위력이 1.2배.',{ boostTypes:['psychic'], mult:1.2, color:'#c9a96e' }),
  blackbelt:    I('blackbelt','검은띠','hold','지니게 하면 격투타입 기술의 위력이 1.2배.',{ boostTypes:['fighting'], mult:1.2, color:'#2e2e3a' }),
  enhance_ticket: I('enhance_ticket','확정강화권','enhance','다음 강화가 100% 성공한다. 코인과 기력의조각 없이 이것만으로 강화할 수 있다.',{ color:'#e8b04a' }),
  legend_ticket: I('legend_ticket','전설 확정권','legend','포켓몬 얻기에서 코인 대신 쓰면 덤불 3개에 모두 전설의 포켓몬이 숨는다. 배틀해서 볼로 잡아야 한다!',{ color:'#c9a2f0' }),
  lifeorb:      I('lifeorb','생명의구슬','hold','공격 기술의 위력이 1.3배가 되지만, 공격할 때마다 HP가 최대 HP의 1/10 줄어든다.',{ finalMult:1.3, color:'#b0306a' })
};

PP.GACHA = {
  normal: { price:20, name:'일반 뽑기', pool:[
    ['potion',30],['superpotion',18],['hyperpotion',9],['fullrestore',4],['revive',10],['maxrevive',3],
    ['rarecandy',9],['ether',8],['fullheal',8],['enhance_ticket',1]] },
  special: { price:40, name:'스페셜 뽑기', pool:[
    ['adamantorb',6],['lustrousorb',6],['metalcoat',9],['lightball',8],['mysticwater',9],['miracleseed',9],
    ['twistedspoon',9],['blackbelt',9],['lifeorb',7],['rarecandy',14],['candybag',8],['enhance_ticket',5],['legend_ticket',1]] },
  ball: { price:30, name:'볼 뽑기', pool:[['pokeball',60],['greatball',28],['ultraball',11],['masterball',1]] }
};
PP.rollGacha = function (kind, rand) {
  rand = rand || Math.random;
  var g = PP.GACHA[kind] || PP.GACHA.normal, tot = 0, i;
  for (i = 0; i < g.pool.length; i++) tot += g.pool[i][1];
  var x = rand() * tot;
  for (i = 0; i < g.pool.length; i++) { x -= g.pool[i][1]; if (x < 0) return g.pool[i][0]; }
  return g.pool[g.pool.length - 1][0];
};

/* ───────────── 강화 ───────────── */
var ENH_RATE = [1.00, 0.95, 0.90, 0.85, 0.80, 0.70, 0.60, 0.50, 0.40, 0.30];
var ENH_SHARD = [0, 0, 0, 0, 0, 1, 1, 2, 2, 3];
PP.ENHANCE = {
  max: 10,
  shardItem: 'revive',
  statBonus: 0.04,
  cost: function (enh) { return 20 + 15 * (enh | 0); },
  rate: function (enh) { enh = enh | 0; return enh >= 10 ? 0 : ENH_RATE[Math.max(0, enh)]; },
  shards: function (enh) { enh = enh | 0; return enh >= 10 ? 0 : ENH_SHARD[Math.max(0, enh)]; }
};
/* 강화 한도 (등급별): 일반 +5 · 희귀 +7 · 전설 +10. 진화형은 처음 종(진화 전)의 희귀도로 판단, 전설은 legendary면 모두 */
PP.ENHANCE_TIERS = { normal:{ max:5, name:'일반' }, rare:{ max:7, name:'희귀' }, legend:{ max:10, name:'전설' } };
PP.enhanceTier = function (speciesId) {
  var sp = PP.SPECIES[speciesId]; if (!sp) return 'normal';
  if (sp.legendary) return 'legend';
  var base = speciesId, guard = 0;
  while (PP.EVOLUTIONS_FROM && PP.EVOLUTIONS_FROM[base] && guard++ < 5) base = PP.EVOLUTIONS_FROM[base];
  return (PP.SPECIES[base].rarity | 0) >= 3 ? 'rare' : 'normal';
};
PP.ENHANCE.maxFor = function (speciesId) { return Math.min(PP.ENHANCE.max, PP.ENHANCE_TIERS[PP.enhanceTier(speciesId)].max); };
// 한도를 넘은 강화를 한도로 내리고 환불 계산 (코인 = 1.2 × 그 단계들의 강화 비용 합, 기력의조각은 100%). 한도 안이면 null.
PP.enhanceRefund = function (mon) {
  var cap = PP.ENHANCE.maxFor(mon.species), e = mon.enh | 0;
  if (e <= cap) return null;
  var cost = 0, shards = 0;
  for (var k = cap; k < e; k++) { cost += PP.ENHANCE.cost(k); shards += ENH_SHARD[Math.min(9, k)] | 0; }
  mon.enh = cap; PP.recalc(mon);
  return { from:e, to:cap, coins:Math.round(1.2 * cost), shards:shards, shardItem:PP.ENHANCE.shardItem };
};
PP.tryEnhance = function (mon, rand, opt) {
  rand = rand || Math.random; opt = opt || {};
  var e = mon.enh | 0, nm = monName(mon), cap = PP.ENHANCE.maxFor(mon.species);
  if (e >= cap) return { ok:false, enh:e, capped:true, msg: '이 포켓몬은 +' + cap + '까지만 강화할 수 있어요' };
  if (opt.ticket || rand() < PP.ENHANCE.rate(e)) {
    mon.enh = e + 1; PP.recalc(mon);
    return { ok:true, enh:mon.enh, ticket:!!opt.ticket, msg: (opt.ticket ? '확정강화권 사용! ' : '') + '강화 성공! ' + nm + ' +' + mon.enh + '!' };
  }
  mon.enh = e;
  return { ok:false, enh:e, msg: '강화 실패... ' + J(nm, '은는') + ' +' + e + ' 그대로다.' };
};

/* ───────────── 포켓몬 생성 / 성장 ───────────── */
function expAtGroup(g, n) {
  if (n <= 1) return 0;
  if (g === 'mf') return n * n * n;
  if (g === 'slow') return Math.floor(5 * n * n * n / 4);
  return Math.max(0, Math.floor(6 * n * n * n / 5 - 15 * n * n + 100 * n - 140)); // ms
}
PP.expAt = function (speciesId, level) { return expAtGroup(PP.SPECIES[speciesId].growth, level); };
PP.expProgress = function (mon) {
  if (mon.level >= 100) return { cur:0, need:0, ratio:1 };
  var a = PP.expAt(mon.species, mon.level), b = PP.expAt(mon.species, mon.level + 1);
  var cur = Math.max(0, mon.exp - a), need = b - a;
  return { cur:cur, need:need, ratio: need ? Math.min(1, cur / need) : 1 };
};

function calcStats(mon) {
  var s = PP.SPECIES[mon.species], L = mon.level, iv = mon.ivs || {}, mul = 1 + PP.ENHANCE.statBonus * (mon.enh | 0);
  var st = {};
  ['atk','def','spa','spd','spe'].forEach(function (k) {
    st[k] = Math.floor((Math.floor((2 * s.base[k] + (iv[k] | 0)) * L / 100) + 5) * mul);
  });
  var hp = Math.floor((Math.floor((2 * s.base.hp + (iv.hp | 0)) * L / 100) + L + 10) * mul);
  return { stats:st, maxHp:hp };
}
PP.recalc = function (mon) {
  if (mon.enh == null) mon.enh = 0;
  var ratio = mon.maxHp ? mon.hp / mon.maxHp : 1;
  var r = calcStats(mon);
  mon.stats = r.stats; mon.maxHp = r.maxHp;
  mon.hp = (mon.hp != null && mon.hp <= 0 && mon.maxHp) ? 0 : Math.max(1, Math.min(r.maxHp, Math.round(ratio * r.maxHp)));
  return mon;
};
function movesAt(speciesId, level) {
  var list = [];
  PP.SPECIES[speciesId].learnset.forEach(function (e) {
    if (e[0] <= level) { var i = list.indexOf(e[1]); if (i >= 0) list.splice(i, 1); list.push(e[1]); }
  });
  var pick = list.slice(-4);
  // 공격기가 2개 미만이면 가장 오래된 변화기를 그 레벨까지 배운 최신 공격기(자속 우선)로 교체
  var types = PP.SPECIES[speciesId].types;
  function dmg(id) { return PP.MOVES[id].cat !== 'status'; }
  var pool = list.filter(function (id) { return dmg(id) && pick.indexOf(id) < 0; }).reverse();
  pool.sort(function (a, b) { return (types.indexOf(PP.MOVES[b].type) >= 0 ? 1 : 0) - (types.indexOf(PP.MOVES[a].type) >= 0 ? 1 : 0); });
  while (pick.filter(dmg).length < 2 && pool.length) {
    var si = -1; for (var k = 0; k < pick.length; k++) if (!dmg(pick[k])) { si = k; break; }
    if (si < 0) break;
    pick.splice(si, 1); pick.push(pool.shift());
  }
  return pick;
}
function mkMove(id) { var m = PP.MOVES[id]; return { id:id, pp:m.pp, maxPp:m.pp }; }
PP.makeMon = function (speciesId, level, rand) {
  rand = rand || Math.random;
  if (!PP.SPECIES[speciesId]) throw new Error('알 수 없는 포켓몬: ' + speciesId);
  level = Math.max(1, Math.min(100, level | 0 || 5));
  var ivs = {};
  ['hp','atk','def','spa','spd','spe'].forEach(function (k) { ivs[k] = Math.floor(rand() * 32); });
  var mon = { uid: 'm' + Math.floor(rand() * 2176782336).toString(36) + Math.floor(rand() * 46656).toString(36),
    species:speciesId, level:level, exp:PP.expAt(speciesId, level), hp:0, maxHp:0, stats:null,
    moves: movesAt(speciesId, level).map(mkMove), status:null, item:null, ivs:ivs, enh:0 };
  var r = calcStats(mon); mon.stats = r.stats; mon.maxHp = r.maxHp; mon.hp = r.maxHp;
  return mon;
};
PP.gainExp = function (mon, amount) {
  var res = { levels:0, learned:[] };
  if (mon.level >= 100) return res;
  mon.exp = (mon.exp || PP.expAt(mon.species, mon.level)) + Math.max(0, Math.floor(amount || 0));
  while (mon.level < 100 && mon.exp >= PP.expAt(mon.species, mon.level + 1)) {
    mon.level++; res.levels++;
    var oldMax = mon.maxHp, oldHp = mon.hp; PP.recalc(mon);
    mon.hp = oldHp > 0 ? Math.max(1, Math.min(mon.maxHp, oldHp + Math.max(0, mon.maxHp - oldMax))) : 0;
    PP.SPECIES[mon.species].learnset.forEach(function (e) {
      if (e[0] !== mon.level) return;
      if (mon.moves.some(function (m) { return m.id === e[1]; })) return;
      if (mon.moves.length >= 4) mon.moves.shift();
      mon.moves.push(mkMove(e[1])); res.learned.push(e[1]);
    });
  }
  if (mon.level >= 100) mon.exp = PP.expAt(mon.species, 100);
  return res;
};
PP.expForWin = function (m) {
  var s = PP.SPECIES[m.species];
  return Math.max(1, Math.floor(s.baseExp * m.level / 7));
};

/* ───────────── 한국어 조사 ───────────── */
function hasBatchim(w) {
  w = stripParen(w);
  var c = w.charCodeAt(w.length - 1);
  if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 !== 0;
  return /[013678lmnr]$/i.test(w);
}
function stripParen(w) { w = String(w); return w.replace(/\([^)]*\)$/, '') || w; }
function J(w, p) { // p: '은는' | '이가' | '을를' | '과와'
  return w + (hasBatchim(w) ? p[0] : p[1]);
}
function JR(w) { // 으로/로 (받침 없음·ㄹ받침 → 로)
  var full = String(w); w = stripParen(w);
  var c = w.charCodeAt(w.length - 1);
  if (c >= 0xAC00 && c <= 0xD7A3) { var jj = (c - 0xAC00) % 28; return full + (jj === 0 || jj === 8 ? '로' : '으로'); }
  var d = w.slice(-1);
  if (/[0-9]/.test(d)) return full + ('036'.indexOf(d) >= 0 ? '으로' : '로');
  return full + '(으)로';
}
PP.josaRo = JR;
function monName(m) { return m.nick || PP.SPECIES[m.species].name; }
PP.josa = J;

/* ───────────── 아이템 적용 (공통) ───────────── */
function applyItem(mon, it) {
  var nm = monName(mon), r = { ok:false, msg:'하지만 효과가 없었다...', healed:0, cured:false };
  if (!it) return r;
  if (it.kind === 'heal') {
    if (mon.hp <= 0) { r.msg = '기절한 포켓몬에게는 쓸 수 없다.'; return r; }
    var canCure = it.cure && mon.status;
    if (mon.hp >= mon.maxHp && !canCure) return r;
    var before = mon.hp; mon.hp = Math.min(mon.maxHp, mon.hp + it.heal); r.healed = mon.hp - before;
    if (canCure) { mon.status = null; mon.sleepTurns = 0; r.cured = true; }
    r.ok = true;
    r.msg = r.healed > 0 ? (nm + '의 HP가 ' + r.healed + ' 회복되었다!') : (J(nm, '은는') + ' 상태 이상이 나았다!');
    return r;
  }
  if (it.kind === 'revive') {
    if (mon.hp > 0) { r.msg = '기절하지 않은 포켓몬에게는 쓸 수 없다.'; return r; }
    mon.hp = Math.max(1, Math.floor(mon.maxHp * it.revive)); mon.status = null; r.healed = mon.hp; r.ok = true;
    r.msg = J(nm, '은는') + ' 기운을 되찾았다!'; return r;
  }
  if (it.kind === 'pp') {
    var any = false;
    mon.moves.forEach(function (m) { if (m.pp < m.maxPp) { m.pp = Math.min(m.maxPp, m.pp + it.pp); any = true; } });
    if (!any) return r;
    r.ok = true; r.msg = nm + '의 기술 PP가 회복되었다!'; return r;
  }
  if (it.kind === 'cure') {
    if (mon.hp <= 0 || !mon.status) return r;
    mon.status = null; mon.sleepTurns = 0; r.cured = true; r.ok = true;
    r.msg = J(nm, '은는') + ' 상태 이상이 나았다!'; return r;
  }
  return r;
}
PP.canUseItem = function (mon, itemId) {
  var it = PP.ITEMS[itemId]; if (!it || !mon) return false;
  if (it.kind === 'heal') return mon.hp > 0 && (mon.hp < mon.maxHp || !!(it.cure && mon.status));
  if (it.kind === 'revive') return mon.hp <= 0;
  if (it.kind === 'pp') return mon.moves.some(function (m) { return m.pp < m.maxPp; });
  if (it.kind === 'cure') return mon.hp > 0 && !!mon.status;
  if (it.kind === 'levelup') return mon.level < 100;
  if (it.kind === 'hold') return true;
  return false;
};
PP.useItemOutside = function (mon, itemId) {
  var it = PP.ITEMS[itemId];
  if (!it) return { ok:false, msg:'알 수 없는 아이템이다.' };
  var nm = monName(mon);
  if (it.kind === 'ball') return { ok:false, msg:'볼은 야생 포켓몬과의 배틀에서만 쓸 수 있다.' };
  if (it.kind === 'hold') {
    var prev = mon.item; mon.item = itemId;
    return { ok:true, prev:prev, msg: J(nm, '은는') + ' ' + J(it.name, '을를') + ' 지녔다.' };
  }
  if (it.kind === 'levelup') {
    if (mon.level >= 100) return { ok:false, msg:'더 이상 레벨이 오르지 않는다.' };
    var tot = { levels:0, learned:[] };
    for (var i = 0; i < (it.levels || 1) && mon.level < 100; i++) {
      var g = PP.gainExp(mon, PP.expAt(mon.species, mon.level + 1) - mon.exp);
      tot.levels += g.levels; tot.learned = tot.learned.concat(g.learned);
    }
    var msg = nm + '의 레벨이 ' + JR(String(mon.level)) + ' 올랐다!';
    tot.learned.forEach(function (id) { msg += ' ' + J(nm, '은는') + ' ' + J(PP.MOVES[id].name, '을를') + ' 배웠다!'; });
    return { ok:true, msg:msg, levels:tot.levels, learned:tot.learned };
  }
  var r = applyItem(mon, it);
  return { ok:r.ok, msg:r.msg };
};

/* ───────────── 배틀 ───────────── */
function rnd(b) {
  var t = (b.rng = (b.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rint(b, n) { return Math.floor(rnd(b) * n); }
function zeroStages() { return { atk:0, def:0, spa:0, spd:0, spe:0, acc:0, eva:0 }; }
function act(b, s) { var A = b.sides[s]; return A.team[A.active]; }
function spc(m) { return PP.SPECIES[m.species]; }
function stageMul(x) { return x >= 0 ? (2 + x) / 2 : 2 / (2 - x); }
function accMul(x) { x = Math.max(-6, Math.min(6, x)); return x >= 0 ? (3 + x) / 3 : 3 / (3 - x); }
function nm(b, s) { var m = act(b, s); return (b.wild && s === 1 ? '야생 ' : '') + monName(m); }
function txt(b, ev, msg) { ev.push({ t:'text', msg:msg }); b.log.push(msg); if (b.log.length > 300) b.log.splice(0, b.log.length - 300); }
function alive(A) { return A.team.some(function (m) { return m.hp > 0; }); }
function switchTargets(b, s) {
  var A = b.sides[s], r = [];
  A.team.forEach(function (m, i) { if (m.hp > 0 && i !== A.active) r.push(i); });
  return r;
}
function effSpeed(b, s) {
  var A = b.sides[s], m = act(b, s);
  var v = Math.floor(m.stats.spe * stageMul(A.stages.spe));
  if (m.status === 'par') v = Math.floor(v / 2);
  return v;
}

function clampInt(v, lo, hi, def) { v = Math.floor(Number(v)); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def; }
// 외부(온라인 상대·저장 데이터)에서 온 mon 정리: 값 범위 검증 + 능력치는 항상 다시 계산
function sanitizeMon(m) {
  if (!m || typeof m !== 'object' || !Object.prototype.hasOwnProperty.call(PP.SPECIES, m.species)) throw new Error('잘못된 포켓몬 데이터');
  var oldHp = m.hp, oldMax = m.maxHp;
  var o = { uid: String(m.uid == null ? '' : m.uid).replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 32) || 'm0',
    species:m.species, level:clampInt(m.level, 1, 100, 5), exp:0, hp:null, maxHp:0, stats:null, moves:[], status:null, item:null,
    ivs:{}, enh:clampInt(m.enh, 0, PP.ENHANCE.maxFor(m.species), 0) };
  ['hp','atk','def','spa','spd','spe'].forEach(function (k) { o.ivs[k] = clampInt(m.ivs && m.ivs[k], 0, 31, 0); });
  o.exp = Math.max(PP.expAt(o.species, o.level), Math.min(o.level < 100 ? PP.expAt(o.species, o.level + 1) - 1 : PP.expAt(o.species, 100), clampInt(m.exp, 0, 1e9, 0)));
  if (typeof m.nick === 'string' && m.nick) o.nick = m.nick.replace(/[<>&"'`]/g, '').slice(0, 12);
  var it = m.item && Object.prototype.hasOwnProperty.call(PP.ITEMS, m.item) && PP.ITEMS[m.item];
  if (it && it.kind === 'hold') o.item = it.id;
  var r = calcStats(o); o.stats = r.stats; o.maxHp = r.maxHp;
  if (oldHp == null || !isFinite(Number(oldHp))) o.hp = o.maxHp;
  else if (Number(oldHp) <= 0) o.hp = 0;
  else o.hp = Math.max(1, Math.min(o.maxHp, (oldMax > 0 && oldMax !== o.maxHp) ? Math.round(o.maxHp * Number(oldHp) / oldMax) : Math.floor(Number(oldHp))));
  var seen = {};
  (Array.isArray(m.moves) ? m.moves : []).forEach(function (x) {
    if (!x || !Object.prototype.hasOwnProperty.call(PP.MOVES, x.id) || x.id === 'struggle' || seen[x.id] || o.moves.length >= 4) return;
    seen[x.id] = 1; var mx = PP.MOVES[x.id].pp;
    o.moves.push({ id:x.id, pp:clampInt(x.pp, 0, mx, mx), maxPp:mx });
  });
  if (!o.moves.length) o.moves = movesAt(o.species, o.level).map(mkMove);
  if (o.hp > 0 && ['par','brn','psn','tox','slp','frz'].indexOf(m.status) >= 0) o.status = m.status;
  if (o.status === 'slp') o.sleepTurns = clampInt(m.sleepTurns, 1, 3, 1);
  return o;
}
PP.sanitizeMon = function (m) { return sanitizeMon(JSON.parse(JSON.stringify(m))); };

PP.newBattle = function (opts) {
  var b = { turn:0, wild:!!opts.wild, sides:[], rng:((opts.seed >>> 0) || 0x1234567) | 0,
    needSwitch:[false,false], over:false, winner:null, reason:null, log:[], runAttempts:0, caught:null };
  for (var s = 0; s < 2; s++) {
    var src = opts.sides[s];
    var team = JSON.parse(JSON.stringify(src.team || [])).map(sanitizeMon);
    var a = 0; for (var i = 0; i < team.length; i++) if (team[i].hp > 0) { a = i; break; }
    b.sides.push({ name: src.name || (s === 0 ? '나' : '상대'), team:team, active:a, stages:zeroStages(), volatile:{},
      screens:{ reflect:0, lightscreen:0 }, kos:0 });
  }
  if (!alive(b.sides[0]) || !alive(b.sides[1])) {
    b.over = true; b.winner = alive(b.sides[0]) ? 0 : (alive(b.sides[1]) ? 1 : null); b.reason = 'ko';
  }
  return b;
};

function endBattle(b, ev, winner, reason) {
  if (b.over) return;
  b.over = true; b.winner = winner; b.reason = reason; b.needSwitch = [false, false];
  var e = { t:'end', winner:winner, reason:reason };
  ev.push(e);
}
function checkEnd(b, ev, lastActor) {
  if (b.over) return true;
  var a0 = alive(b.sides[0]), a1 = alive(b.sides[1]);
  if (a0 && a1) return false;
  // 둘 다 전멸: 공격한 쪽 승리, 턴 끝(독 등)이면 나중에 쓰러진 쪽 승리(먼저 쓰러진 쪽 패배)
  var w = a0 ? 0 : (a1 ? 1 : (lastActor != null ? lastActor : (b.lastFaint != null ? b.lastFaint : 0)));
  if (b.wild && !a1 && a0) txt(b, ev, '야생 포켓몬과의 승부에서 이겼다!');
  else if (!b.wild) txt(b, ev, J(b.sides[w].name, '이가') + ' 승부에서 이겼다!');
  else txt(b, ev, '눈앞이 깜깜해졌다...');
  endBattle(b, ev, w, 'ko');
  return true;
}

// 데미지를 입힘. 기절 시 이벤트까지 처리. 반환: 실제 데미지
function hurt(b, ev, s, amount, info) {
  var m = act(b, s);
  if (m.hp <= 0) return 0;
  var d = Math.max(1, Math.min(m.hp, Math.floor(amount)));
  m.hp -= d;
  ev.push({ t:'damage', side:s, hp:m.hp, maxHp:m.maxHp, eff:(info && info.eff != null) ? info.eff : 1, crit:!!(info && info.crit), amount:d, reason:(info && info.reason) || 'move' });
  if (m.hp <= 0) faint(b, ev, s);
  return d;
}
function faint(b, ev, s) {
  var m = act(b, s);
  m.hp = 0; m.status = null; m.sleepTurns = 0;
  ev.push({ t:'faint', side:s });
  txt(b, ev, J(nm(b, s), '은는') + ' 쓰러졌다!');
  b.sides[1 - s].kos++;
  b.lastFaint = s;
  b.sides[s].volatile = {};
}
function heal(b, ev, s, amount) {
  var m = act(b, s);
  if (m.hp <= 0) return 0;
  var h = Math.min(m.maxHp - m.hp, Math.floor(amount));
  if (h <= 0) return 0;
  m.hp += h;
  ev.push({ t:'heal', side:s, hp:m.hp, maxHp:m.maxHp, amount:h });
  return h;
}

var STATUS_MSG = { par:'마비되어 기술이 나오기 어려워졌다!', brn:'화상을 입었다!', psn:'독에 걸렸다!', tox:'맹독을 입었다!', slp:'잠들어 버렸다!', frz:'얼어붙었다!' };
function canStatus(b, s, st) {
  var m = act(b, s), t = spc(m).types;
  if (m.hp <= 0 || m.status) return false;
  if (st === 'par' && t.indexOf('electric') >= 0) return false;
  if (st === 'brn' && t.indexOf('fire') >= 0) return false;
  if ((st === 'psn' || st === 'tox') && (t.indexOf('poison') >= 0 || t.indexOf('steel') >= 0)) return false;
  if (st === 'frz' && t.indexOf('ice') >= 0) return false;
  return true;
}
function setStatus(b, ev, s, st) {
  var m = act(b, s);
  m.status = st;
  if (st === 'slp') m.sleepTurns = 1 + rint(b, 3);
  if (st === 'tox') b.sides[s].volatile.toxic = 1;
  ev.push({ t:'status', side:s, status:st });
  txt(b, ev, J(nm(b, s), '은는') + ' ' + STATUS_MSG[st]);
}
function cureStatus(b, ev, s, msg) {
  var m = act(b, s);
  m.status = null; m.sleepTurns = 0;
  ev.push({ t:'status', side:s, status:null });
  if (msg) txt(b, ev, msg);
}
function changeStats(b, ev, s, changes) {
  var A = b.sides[s], any = false;
  if (act(b, s).hp <= 0) return false;
  Object.keys(changes).forEach(function (k) {
    var c = changes[k], cur = A.stages[k], n = Math.max(-6, Math.min(6, cur + c)), d = n - cur;
    var who = nm(b, s) + '의 ' + PP.STAT_KO[k];
    if (d === 0) { txt(b, ev, J(who, '은는') + (c > 0 ? ' 더 이상 올라가지 않는다!' : ' 더 이상 떨어지지 않는다!')); return; }
    A.stages[k] = n; any = true;
    ev.push({ t:'stat', side:s, stat:k, change:d });
    var a = Math.abs(d);
    txt(b, ev, J(who, '이가') + ' ' + (a >= 3 ? '매우 크게 ' : a === 2 ? '크게 ' : '') + (d > 0 ? '올랐다!' : '떨어졌다!'));
  });
  return any;
}
function confuse(b, ev, s) {
  var v = b.sides[s].volatile;
  if (act(b, s).hp <= 0 || v.confused > 0) return false;
  v.confused = 2 + rint(b, 4);
  txt(b, ev, J(nm(b, s), '은는') + ' 혼란에 빠졌다!');
  return true;
}

function movePower(b, s, mv, atkMon, defMon) {
  if (mv.powerFn === 'hpscale') { var hm = atkMon || act(b, s); return Math.max(1, Math.floor(150 * Math.max(0, hm.hp) / Math.max(1, hm.maxHp))); }
  if (mv.powerFn) {
    var us = atkMon ? Math.max(1, atkMon.stats.spe) : Math.max(1, effSpeed(b, s));
    var ts = defMon ? Math.max(1, defMon.stats.spe) : Math.max(1, effSpeed(b, 1 - s));
    if (mv.powerFn === 'electroball') {
      var r = us / ts;
      return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40;
    }
    if (mv.powerFn === 'gyroball') return Math.min(150, Math.floor(25 * ts / us) + 1);
  }
  return mv.power;
}

// 데미지 계산 (rng 미사용). o: { crit, roll, atkMon, defMon (기본은 현재 액티브), defSide }
function calcDamage(b, s, mv, o) {
  o = o || {};
  var A = b.sides[s], D = b.sides[1 - s];
  var am = o.atkMon || act(b, s), dm = o.defMon || act(b, 1 - s);
  var useAStages = !o.atkMon || o.atkMon === act(b, s);
  var useDStages = !o.defMon || o.defMon === act(b, 1 - s);
  var type = mv.type;
  var eff = type === 'typeless' ? 1 : PP.typeEff(type, spc(dm).types);
  if (type === 'ground' && useDStages && D.volatile.magnetRise > 0) eff = 0;
  if (!eff) return { dmg:0, eff:0 };
  var power = movePower(b, s, mv, o.atkMon && !useAStages ? am : null, o.defMon && !useDStages ? dm : null);
  var it = am.item && PP.ITEMS[am.item];
  var asp = spc(am);
  if (asp.innateBoost && asp.innateBoost.types.indexOf(type) >= 0) power = Math.floor(power * asp.innateBoost.mult);
  else if (it && it.boostTypes && it.boostTypes.indexOf(type) >= 0 && (!it.species || it.species === am.species || it.species === asp.baseSpecies)) power = Math.floor(power * it.mult);
  var phys = mv.cat === 'physical';
  var ak = phys ? 'atk' : 'spa', dk = (phys || mv.useDef) ? 'def' : 'spd';
  var as = useAStages ? A.stages[ak] : 0, ds = useDStages ? D.stages[dk] : 0;
  if (o.crit) { if (as < 0) as = 0; if (ds > 0) ds = 0; }
  var a = Math.floor(am.stats[ak] * stageMul(as)), d = Math.max(1, Math.floor(dm.stats[dk] * stageMul(ds)));
  if (it && it.statMult && it.species === am.species) a *= it.statMult;
  var dmg = Math.floor(Math.floor(Math.floor(2 * am.level / 5 + 2) * power * a / d) / 50) + 2;
  if (o.crit) dmg = Math.floor(dmg * 1.5);
  dmg = Math.floor(dmg * (o.roll == null ? 1 : o.roll));
  if (type !== 'typeless' && spc(am).types.indexOf(type) >= 0) dmg = Math.floor(dmg * 1.5);
  dmg = Math.floor(dmg * eff);
  if (phys && am.status === 'brn') dmg = Math.floor(dmg / 2);
  if (!o.crit && useDStages && ((phys && D.screens.reflect > 0) || (!phys && D.screens.lightscreen > 0))) dmg = Math.floor(dmg / 2);
  if (it && it.finalMult) dmg = Math.floor(dmg * it.finalMult);
  return { dmg:Math.max(1, dmg), eff:eff };
}
PP.calcDamage = function (b, side, moveId, o) { return calcDamage(b, side, PP.MOVES[moveId], o); };
var CRIT = [1 / 24, 1 / 8, 1 / 2, 1];

function lockedSlot(b, s) {
  var v = b.sides[s].volatile;
  if (v.charging != null) return v.charging;
  if (v.rampSlot != null) return v.rampSlot;
  if (v.recharge) return v.rechargeSlot != null ? v.rechargeSlot : 0;
  return null;
}
function hasPP(m) { return m.moves.some(function (x) { return x.pp > 0; }); }

PP.validActions = function (b, side) {
  var res = { moves:[false,false,false,false], switches:[], canItem:false, mustSwitch:false, locked:null, struggle:false,
    canBall: b.wild && side === 0, canRun: b.wild && side === 0, waiting:false };
  if (b.over) return res;
  if (b.needSwitch[side]) { res.mustSwitch = true; res.switches = switchTargets(b, side); return res; }
  if (b.needSwitch[1 - side]) { res.waiting = true; return res; }
  var A = b.sides[side], m = act(b, side), v = A.volatile, ls = lockedSlot(b, side);
  if (ls != null) { res.locked = v.recharge ? 'recharge' : (v.rampSlot != null ? 'rampage' : 'charge'); res.moves[Math.min(ls, m.moves.length - 1)] = true; return res; }
  m.moves.forEach(function (x, i) { res.moves[i] = x.pp > 0; });
  if (!hasPP(m)) { res.struggle = true; res.moves[0] = true; }
  res.switches = switchTargets(b, side);
  res.canItem = true;
  return res;
};

function normAction(b, s, a) {
  var m = act(b, s), ls = lockedSlot(b, s);
  a = a || {};
  if (a.type === 'forfeit' || a.type === 'run' || a.type === 'ball') return a;   // 기술이 고정된 턴에도 기권·도망·볼은 됨 (BUG-U8)
  if (ls != null) return { type:'move', slot:ls, locked:true };
  if (a.type === 'item' && PP.ITEMS[a.item]) return { type:'item', item:a.item, target:(a.target == null ? b.sides[s].active : a.target) };
  if (a.type === 'switch' && switchTargets(b, s).indexOf(a.index) >= 0) return { type:'switch', index:a.index };
  if (!hasPP(m)) return { type:'move', slot:0, struggle:true };
  if (a.type === 'move' && m.moves[a.slot] && m.moves[a.slot].pp > 0) return { type:'move', slot:a.slot };
  for (var i = 0; i < m.moves.length; i++) if (m.moves[i].pp > 0) return { type:'move', slot:i };
  return { type:'move', slot:0, struggle:true };
}

function doSwitch(b, ev, s, idx, withdraw) {
  var A = b.sides[s];
  if (withdraw && act(b, s).hp > 0) txt(b, ev, J(monName(act(b, s)), '은는') + ' 돌아왔다!');
  A.active = idx; A.stages = zeroStages(); A.volatile = {};
  var m = act(b, s);
  if (m.status === 'tox') A.volatile.toxic = 1;
  ev.push({ t:'switch', side:s, index:idx });
  txt(b, ev, J(A.name, '은는') + ' ' + J(monName(m), '을를') + ' 내보냈다!');
}
PP.forceSwitch = function (b, side, index) {
  var ev = [];
  if (b.over || !b.needSwitch[side]) return ev;
  var t = switchTargets(b, side);
  if (!t.length) { b.needSwitch[side] = false; return ev; }
  if (t.indexOf(index) < 0) index = t[0];
  doSwitch(b, ev, side, index, false);
  b.needSwitch[side] = false;
  return ev;
};

function doItem(b, ev, s, a) {
  var A = b.sides[s], it = PP.ITEMS[a.item];
  txt(b, ev, J(A.name, '은는') + ' ' + J(it.name, '을를') + ' 사용했다!');
  if (['heal','revive','pp','cure'].indexOf(it.kind) < 0) { txt(b, ev, '지금은 쓸 수 없다!'); return; }
  var tgt = A.team[a.target] ? a.target : A.active, mon = A.team[tgt];
  var isActive = tgt === A.active;
  var hadStatus = mon.status;
  var r = applyItem(mon, it);
  txt(b, ev, r.msg);
  if (!r.ok) return;
  if (isActive) {
    if (r.healed > 0) ev.push({ t:'heal', side:s, hp:mon.hp, maxHp:mon.maxHp, amount:r.healed });
    if (r.cured && hadStatus) ev.push({ t:'status', side:s, status:null });
    if (it.id === 'fullrestore' && A.volatile.confused) A.volatile.confused = 0;
  }
}
var SHAKE_MSG = ['앗! 포켓몬이 볼에서 나와 버렸다!', '아아! 조금만 더 하면 됐는데!', '아깝다! 거의 잡았는데!', '으악! 잡았다고 생각했는데!'];
function doBall(b, ev, s, a) {
  var A = b.sides[s], it = PP.ITEMS[a.item];
  if (!it || it.kind !== 'ball') { txt(b, ev, '볼이 아니다!'); return false; }
  if (!b.wild || s !== 0) { txt(b, ev, '트레이너의 포켓몬은 잡을 수 없다!'); return false; }
  var w = act(b, 1);
  txt(b, ev, J(A.name, '은는') + ' ' + J(it.name, '을를') + ' 던졌다!');
  var caught = false, shakes = 0;
  if (it.master) { caught = true; shakes = 3; }
  else {
    var rate = spc(w).catchRate;
    var x = Math.floor(((3 * w.maxHp - 2 * w.hp) * rate * it.ballMult) / (3 * w.maxHp));
    if (w.status === 'slp' || w.status === 'frz') x = Math.floor(x * 2);
    else if (w.status) x = Math.floor(x * 1.5);
    x = Math.max(1, x);
    if (x >= 255) { caught = true; shakes = 3; }
    else {
      var bb = Math.floor(1048560 / Math.floor(Math.sqrt(Math.floor(Math.sqrt(Math.floor(16711680 / x))))));
      var n = 0;
      for (var i = 0; i < 4; i++) { if (rint(b, 65536) < bb) n++; else break; }
      caught = n === 4; shakes = Math.min(3, n);
    }
  }
  ev.push({ t:'ball', item:it.id, shakes:shakes, caught:caught });
  if (caught) {
    txt(b, ev, '신난다! ' + J(monName(w), '을를') + ' 잡았다!');
    b.caught = JSON.parse(JSON.stringify(w));
    endBattle(b, ev, 0, 'caught');
    return true;
  }
  txt(b, ev, SHAKE_MSG[shakes]);
  return false;
}

function useMove(b, ev, s, a, ctx) {
  var A = b.sides[s], D = b.sides[1 - s], m = act(b, s), v = A.volatile;
  ctx.moved[s] = true;
  var name = nm(b, s);
  if (v.recharge) { v.recharge = false; v.rechargeSlot = null; txt(b, ev, J(name, '은는') + ' 공격의 반동으로 움직일 수 없다!'); return; }
  var wasCharging = v.charging != null, wasRamp = v.rampSlot != null;
  function cancel() { v.charging = null; v.rampSlot = null; v.rampLeft = 0; }
  if (m.status === 'slp') {
    if (m.sleepTurns > 0) { m.sleepTurns--; txt(b, ev, J(name, '은는') + ' 쿨쿨 잠들어 있다.'); cancel(); return; }
    cureStatus(b, ev, s, J(name, '은는') + ' 눈을 떴다!');
  }
  if (m.status === 'frz') {
    if (rnd(b) < 0.2) cureStatus(b, ev, s, name + '의 얼음이 녹았다!');
    else { txt(b, ev, J(name, '은는') + ' 꽁꽁 얼어서 움직일 수 없다!'); cancel(); return; }
  }
  if (v.flinch) { txt(b, ev, J(name, '은는') + ' 풀이 죽어 기술을 쓸 수 없다!'); cancel(); return; }
  if (v.confused > 0) {
    v.confused--;
    if (v.confused === 0) txt(b, ev, name + '의 혼란이 풀렸다!');
    else {
      txt(b, ev, J(name, '은는') + ' 혼란에 빠져 있다!');
      if (rnd(b) < 1 / 3) {
        txt(b, ev, '영문도 모른 채 자신을 공격했다!');
        var st = m.stats, roll = (85 + rint(b, 16)) / 100;
        var dd = Math.floor(Math.floor(Math.floor(2 * m.level / 5 + 2) * 40 * Math.floor(st.atk * stageMul(A.stages.atk)) / Math.max(1, Math.floor(st.def * stageMul(A.stages.def)))) / 50) + 2;
        hurt(b, ev, s, Math.floor(dd * roll), { reason:'confusion' });
        cancel(); return;
      }
    }
  }
  if (m.status === 'par' && rnd(b) < 0.25) { txt(b, ev, J(name, '은는') + ' 몸이 저려서 움직일 수 없다!'); cancel(); return; }

  var mv, slot = a.slot;
  if (a.struggle || !m.moves[slot]) {
    mv = PP.MOVES.struggle;
    txt(b, ev, name + '에게는 쓸 수 있는 기술이 없다!');
  } else {
    mv = PP.MOVES[m.moves[slot].id];
    if (!wasCharging && !wasRamp) m.moves[slot].pp = Math.max(0, m.moves[slot].pp - 1);
  }
  if (!mv.protect) v.protectCount = 0;
  v.lastMove = mv.id;
  ev.push({ t:'move', side:s, move:mv.id, name:mv.name, type:mv.type });
  txt(b, ev, name + '의 ' + mv.name + '!');

  if (mv.charge && !wasCharging) { v.charging = slot; txt(b, ev, J(name, '은는') + ' ' + mv.charge); return; }
  v.charging = null;
  var rampEnd = false;
  if (mv.rampage) {
    if (!wasRamp) { v.rampSlot = slot; v.rampLeft = 1 + rint(b, 2); }
    else v.rampLeft--;
    if (v.rampLeft <= 0) { v.rampSlot = null; v.rampLeft = 0; rampEnd = true; }
  }

  /* 자신 대상 변화기 */
  if (mv.target === 'self') { selfMove(b, ev, s, mv); return; }

  var dm = act(b, 1 - s), fname = nm(b, 1 - s);
  if (dm.hp <= 0) { txt(b, ev, '하지만 상대가 없다!'); cancel(); return; }
  if (D.volatile.protect) { txt(b, ev, J(fname, '은는') + ' 공격으로부터 몸을 지켰다!'); cancel(); return; }

  // 타입 무효
  var eff, dTypes = spc(dm).types;
  if (mv.cat === 'status') {
    eff = 1;
    if ((mv.powder || mv.leechSeed) && dTypes.indexOf('grass') >= 0) eff = 0;
    if (mv.status === 'par' && mv.type === 'electric' && PP.typeEff('electric', dTypes) === 0) eff = 0;
  } else {
    eff = mv.type === 'typeless' ? 1 : PP.typeEff(mv.type, dTypes);
    if (mv.type === 'ground' && D.volatile.magnetRise > 0) eff = 0;
  }
  if (eff === 0) { txt(b, ev, fname + '에게는 효과가 없는 것 같다...'); cancel(); return; }

  // 명중
  if (mv.acc > 0) {
    var hit = mv.acc * accMul(A.stages.acc - D.stages.eva);
    if (rnd(b) * 100 >= hit) { txt(b, ev, '하지만 ' + fname + '에게는 맞지 않았다!'); cancel(); return; }
  }

  if (mv.cat === 'status') { foeStatusMove(b, ev, s, mv); return; }

  /* 공격 기술 */
  var hits = 1;
  if (mv.multi) { var r = rnd(b); hits = r < 0.35 ? 2 : r < 0.70 ? 3 : r < 0.85 ? 4 : 5; }
  var total = 0, n = 0, lastEff = 1;
  for (var h = 0; h < hits; h++) {
    if (act(b, 1 - s).hp <= 0 || m.hp <= 0) break;
    var cs = Math.min(3, mv.crit || 0), crit = rnd(b) < CRIT[cs];
    var roll = (85 + rint(b, 16)) / 100;
    var res = calcDamage(b, s, mv, { crit:crit, roll:roll });
    lastEff = res.eff;
    if (crit) txt(b, ev, '급소에 맞았다!');
    // 기절 이벤트가 효과 메시지보다 뒤에 나오도록 hurt 대신 직접 처리
    var tm = act(b, 1 - s), d = Math.max(1, Math.min(tm.hp, res.dmg));
    tm.hp -= d; total += d; n++;
    ev.push({ t:'damage', side:1 - s, hp:tm.hp, maxHp:tm.maxHp, eff:res.eff, crit:crit, amount:d, reason:'move' });
    if (tm.hp <= 0) break;
  }
  if (lastEff > 1) txt(b, ev, '효과가 굉장했다!');
  else if (lastEff < 1) txt(b, ev, '효과가 별로인 듯하다...');
  if (mv.multi) txt(b, ev, n + '번 맞았다!');
  var target = act(b, 1 - s);
  if (target.hp <= 0) faint(b, ev, 1 - s);
  // 불꽃 기술에 맞으면 얼음이 녹는다
  if (mv.type === 'fire' && total > 0 && target.hp > 0 && target.status === 'frz') cureStatus(b, ev, 1 - s, nm(b, 1 - s) + '의 얼음이 녹았다!');

  // 추가 효과
  if (mv.sec && target.hp > 0 && rnd(b) * 100 < mv.sec.chance) {
    var sc = mv.sec;
    if (sc.status && canStatus(b, 1 - s, sc.status)) setStatus(b, ev, 1 - s, sc.status);
    if (sc.tri) { var pick = ['par','brn','frz'][rint(b, 3)]; if (canStatus(b, 1 - s, pick)) setStatus(b, ev, 1 - s, pick); }
    if (sc.confuse) confuse(b, ev, 1 - s);
    if (sc.flinch && !ctx.moved[1 - s]) D.volatile.flinch = true;
    if (sc.foeStats) changeStats(b, ev, 1 - s, sc.foeStats);
    if (sc.selfStats && m.hp > 0) changeStats(b, ev, s, sc.selfStats);
  }
  // 반동/자신 효과
  if (m.hp > 0 && mv.recoil && total > 0) { txt(b, ev, J(name, '은는') + ' 반동으로 데미지를 입었다!'); hurt(b, ev, s, Math.max(1, Math.floor(total * mv.recoil)), { reason:'recoil' }); }
  if (m.hp > 0 && mv.struggle) { txt(b, ev, J(name, '은는') + ' 반동으로 데미지를 입었다!'); hurt(b, ev, s, Math.max(1, Math.floor(m.maxHp / 4)), { reason:'recoil' }); }
  if (m.hp > 0 && mv.drain && total > 0) { if (heal(b, ev, s, Math.max(1, Math.floor(total * mv.drain)))) txt(b, ev, JR(fname) + '부터 체력을 흡수했다!'); }
  if (m.hp > 0 && mv.afterStats) changeStats(b, ev, s, mv.afterStats);
  if (m.hp > 0 && rampEnd) { txt(b, ev, J(name, '은는') + ' 지쳐서 혼란에 빠졌다!'); var cv = v.confused; v.confused = 0; if (!confuse(b, ev, s)) v.confused = cv; }
  if (m.hp > 0 && mv.recharge) { v.recharge = true; v.rechargeSlot = slot; }
  if (m.hp > 0 && total > 0 && !mv.struggle && m.item === 'lifeorb') {
    txt(b, ev, J(name, '은는') + ' 생명이 조금 깎였다!');
    hurt(b, ev, s, Math.max(1, Math.floor(m.maxHp / 10)), { reason:'lifeorb' });
  }
}

function selfMove(b, ev, s, mv) {
  var A = b.sides[s], v = A.volatile, m = act(b, s), name = nm(b, s);
  if (mv.selfStats) { changeStats(b, ev, s, mv.selfStats); return; }
  if (mv.heal) {
    if (m.hp >= m.maxHp) { txt(b, ev, '하지만 ' + name + '의 HP는 가득 차 있다!'); return; }
    heal(b, ev, s, Math.ceil(m.maxHp * mv.heal)); txt(b, ev, J(name, '은는') + ' 체력을 회복했다!'); return;
  }
  if (mv.protect) {
    var c = v.protectCount || 0;
    if (rnd(b) < 1 / Math.pow(3, c)) { v.protect = true; v.protectCount = c + 1; txt(b, ev, J(name, '은는') + ' 방어 태세에 들어갔다!'); }
    else { v.protectCount = 0; txt(b, ev, '하지만 실패하고 말았다!'); }
    return;
  }
  if (mv.screen) {
    if (A.screens[mv.screen] > 0) { txt(b, ev, '하지만 실패하고 말았다!'); return; }
    A.screens[mv.screen] = 5;
    txt(b, ev, mv.screen === 'reflect' ? A.name + ' 쪽은 리플렉터로 물리공격에 강해졌다!' : A.name + ' 쪽은 빛의장막으로 특수공격에 강해졌다!');
    return;
  }
  if (mv.magnetRise) {
    if (v.magnetRise > 0) { txt(b, ev, '하지만 실패하고 말았다!'); return; }
    v.magnetRise = 5; txt(b, ev, J(name, '은는') + ' 전자기력으로 떠올랐다!'); return;
  }
  txt(b, ev, '하지만 아무 일도 일어나지 않았다!');
}
function foeStatusMove(b, ev, s, mv) {
  var D = b.sides[1 - s], fname = nm(b, 1 - s);
  if (mv.status) {
    if (act(b, 1 - s).status) { txt(b, ev, J(fname, '은는') + ' 이미 ' + PP.STATUS_KO[act(b, 1 - s).status] + ' 상태다!'); return; }
    if (!canStatus(b, 1 - s, mv.status)) { txt(b, ev, fname + '에게는 효과가 없는 것 같다...'); return; }
    setStatus(b, ev, 1 - s, mv.status); return;
  }
  if (mv.confuse) { if (!confuse(b, ev, 1 - s)) txt(b, ev, J(fname, '은는') + ' 이미 혼란 상태다!'); return; }
  if (mv.leechSeed) {
    if (D.volatile.seeded) { txt(b, ev, '하지만 실패하고 말았다!'); return; }
    D.volatile.seeded = true; txt(b, ev, fname + '에게 씨앗을 심었다!'); return;
  }
  if (mv.foeStats) { changeStats(b, ev, 1 - s, mv.foeStats); return; }
}

function speedOrder(b) {
  var s0 = effSpeed(b, 0), s1 = effSpeed(b, 1);
  if (s0 !== s1) return s0 > s1 ? [0, 1] : [1, 0];
  return rnd(b) < 0.5 ? [0, 1] : [1, 0];
}

function endOfTurn(b, ev) {
  var order = speedOrder(b);
  for (var k = 0; k < 2 && !b.over; k++) {
    var s = order[k], A = b.sides[s], m = act(b, s), v = A.volatile;
    if (m.hp <= 0) continue;
    if (v.seeded) {
      var fm = act(b, 1 - s);
      if (fm.hp > 0) {
        var d = hurt(b, ev, s, Math.max(1, Math.floor(m.maxHp / 8)), { reason:'leechseed' });
        txt(b, ev, '씨뿌리기가 ' + nm(b, s) + '의 체력을 빼앗는다!');
        heal(b, ev, 1 - s, d);
        if (checkEnd(b, ev, 1 - s)) return;
      }
    }
    if (m.hp > 0 && (m.status === 'brn' || m.status === 'psn' || m.status === 'tox')) {
      var amt, msg;
      if (m.status === 'brn') { amt = Math.floor(m.maxHp / 16); msg = ' 화상 데미지를 입었다!'; }
      else if (m.status === 'psn') { amt = Math.floor(m.maxHp / 8); msg = ' 독 데미지를 입었다!'; }
      else { var n = v.toxic || 1; amt = Math.floor(m.maxHp * n / 16); v.toxic = Math.min(15, n + 1); msg = ' 독 데미지를 입었다!'; }
      txt(b, ev, J(nm(b, s), '은는') + msg);
      hurt(b, ev, s, Math.max(1, amt), { reason:m.status });
      if (checkEnd(b, ev, 1 - s)) return;
    }
    if (v.magnetRise > 0) { v.magnetRise--; if (v.magnetRise === 0 && m.hp > 0) txt(b, ev, nm(b, s) + '의 자기부상 효과가 사라졌다!'); }
  }
  for (var s2 = 0; s2 < 2; s2++) {
    var S2 = b.sides[s2];
    ['reflect','lightscreen'].forEach(function (k2) {
      if (S2.screens[k2] > 0) { S2.screens[k2]--; if (S2.screens[k2] === 0) txt(b, ev, S2.name + ' 쪽의 ' + (k2 === 'reflect' ? '리플렉터' : '빛의장막') + '가 사라졌다!'); }
    });
    S2.volatile.flinch = false; S2.volatile.protect = false;
  }
}

PP.resolveTurn = function (b, actions) {
  var ev = [];
  if (b.over) return ev;
  actions = actions || [];
  if (b.needSwitch[0] || b.needSwitch[1]) {
    for (var q = 0; q < 2; q++) if (b.needSwitch[q]) {
      var fa = actions[q];
      ev = ev.concat(PP.forceSwitch(b, q, fa && fa.type === 'switch' ? fa.index : -1));
    }
    return ev;
  }
  b.turn++;
  var acts = [normAction(b, 0, actions[0]), normAction(b, 1, actions[1])];
  var ctx = { moved:[false,false] };
  // 항복
  for (var s = 0; s < 2; s++) if (acts[s].type === 'forfeit') {
    txt(b, ev, J(b.sides[s].name, '은는') + ' 항복했다!');
    endBattle(b, ev, 1 - s, 'forfeit'); return ev;
  }
  // 도망
  for (s = 0; s < 2; s++) if (acts[s].type === 'run') {
    if (b.wild && s === 0) {
      var sa = effSpeed(b, 0), sb = Math.max(1, effSpeed(b, 1));
      b.runAttempts++;
      var ok = sa >= sb || rint(b, 256) < Math.floor(sa * 128 / sb) + 30 * (b.runAttempts - 1);
      if (ok) { txt(b, ev, '무사히 도망쳤다!'); endBattle(b, ev, null, 'run'); return ev; }
      txt(b, ev, '도망칠 수 없었다!');
    } else txt(b, ev, '승부 도중에 도망칠 수 없다!');
    ctx.moved[s] = true;
  }
  // 교체 · 아이템 · 볼 (기술보다 먼저)
  var order = speedOrder(b);
  for (var k = 0; k < 2; k++) {
    s = order[k]; var a = acts[s];
    if (a.type === 'switch') { doSwitch(b, ev, s, a.index, true); ctx.moved[s] = true; }
    else if (a.type === 'item') { doItem(b, ev, s, a); ctx.moved[s] = true; }
    else if (a.type === 'ball') { ctx.moved[s] = true; if (doBall(b, ev, s, a)) return ev; }
  }
  // 기술
  var movers = [0, 1].filter(function (x) { return acts[x].type === 'move'; });
  var pri = movers.map(function (x) {
    var m = act(b, x), sl = acts[x];
    var mv = sl.struggle || !m.moves[sl.slot] ? PP.MOVES.struggle : PP.MOVES[m.moves[sl.slot].id];
    if (sl.locked && b.sides[x].volatile.recharge) return { s:x, p:0 };
    return { s:x, p:mv.priority || 0 };
  });
  var tie = rnd(b);
  pri.sort(function (x, y) {
    if (x.p !== y.p) return y.p - x.p;
    var a1 = effSpeed(b, x.s), a2 = effSpeed(b, y.s);
    if (a1 !== a2) return a2 - a1;
    return tie < 0.5 ? x.s - y.s : y.s - x.s;
  });
  for (k = 0; k < pri.length; k++) {
    if (b.over) break;
    s = pri[k].s;
    if (act(b, s).hp <= 0) continue;
    useMove(b, ev, s, acts[s], ctx);
    if (checkEnd(b, ev, s)) break;
  }
  if (!b.over) { endOfTurn(b, ev); checkEnd(b, ev, null); }
  if (!b.over) {
    for (s = 0; s < 2; s++) b.needSwitch[s] = act(b, s).hp <= 0 && alive(b.sides[s]);
  }
  return ev;
};

/* ───────────── 성과 ───────────── */
PP.performance = function (b, side) {
  var A = b.sides[side], F = b.sides[1 - side];
  var hp = 0, max = 0, al = 0;
  A.team.forEach(function (m) { hp += m.hp; max += m.maxHp; if (m.hp > 0) al++; });
  var ko = F.team.filter(function (m) { return m.hp <= 0; }).length;
  if (b.over && b.reason === 'forfeit' && b.winner != null && b.winner !== side) { hp = 0; al = 0; }   // 기권한 쪽은 전멸한 것으로 계산 (BUG-E5)
  var p = 0.4 * (max ? hp / max : 0) + 0.25 * (A.team.length ? al / A.team.length : 0) + 0.35 * (F.team.length ? ko / F.team.length : 0);
  return Math.round(Math.max(0, Math.min(1, p)) * 1000) / 1000;
};

/* ───────────── AI ───────────── */
function aiRand(b, side) {
  var st = (b.rng ^ Math.imul(side + 1, 0x9E3779B1) ^ Math.imul(b.turn + 7, 7919)) | 0;
  return function () {
    var t = (st = (st + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 예상 데미지 (평균, 최소)
function estimate(b, s, mv, atkMon, defMon) {
  if (mv.cat === 'status') return { avg:0, min:0, eff:1 };
  var o = { atkMon:atkMon, defMon:defMon };
  o.roll = 0.85; var lo = calcDamage(b, s, mv, o);
  if (!lo.eff) return { avg:0, min:0, eff:0 };
  o.roll = 1; var hi = calcDamage(b, s, mv, o);
  var cc = CRIT[Math.min(3, mv.crit || 0)];
  var hits = mv.multi ? 3.1 : 1;
  var acc = mv.acc > 0 ? mv.acc / 100 : 1;
  var avg = (lo.dmg + hi.dmg) / 2 * (1 + cc * 0.5) * hits;
  if (mv.charge) avg *= 0.55;
  return { avg:avg * acc, raw:avg, min:lo.dmg * (mv.multi ? 2 : 1), eff:lo.eff, acc:acc };
}
function bestVs(b, s, atkMon, defMon) {
  var best = { avg:0, min:0, eff:0, mv:null };
  atkMon.moves.forEach(function (x) {
    if (x.pp <= 0) return;
    var mv = PP.MOVES[x.id], e = estimate(b, s, mv, atkMon, defMon);
    if (e.avg > best.avg) { best = e; best.mv = mv; }
  });
  return best;
}
function scoreMove(b, s, slot, level) {
  var A = b.sides[s], D = b.sides[1 - s], m = act(b, s), dm = act(b, 1 - s);
  var mv = PP.MOVES[m.moves[slot].id], v = A.volatile, hpR = m.hp / m.maxHp;
  if (mv.cat !== 'status') {
    var e = estimate(b, s, mv);
    if (!e.eff) return 0;
    var sc = Math.min(1, e.avg / Math.max(1, dm.hp)) * 100;
    if (level !== 'normal' && e.min >= dm.hp) sc += 60 + (mv.priority > 0 ? 40 : 0) + e.acc * 20;
    if (mv.recharge && e.min < dm.hp) sc *= 0.75;
    if (mv.recoil && hpR < 0.3) sc *= 0.8;
    if (mv.afterStats && level === 'hard') sc *= 0.95;
    if (level === 'normal') sc *= (e.eff > 1 ? 1.25 : 1);
    return sc + 1;
  }
  var t = spc(dm).types;
  if (mv.status) {
    if (dm.status || !canStatus(b, 1 - s, mv.status)) return 0;
    if (mv.status === 'par' && PP.typeEff('electric', t) === 0) return 0;
    if (mv.powder && t.indexOf('grass') >= 0) return 0;
    return (mv.status === 'slp' ? 45 : mv.status === 'par' ? 35 : 30) * (mv.acc ? mv.acc / 100 : 1) * (dm.hp / dm.maxHp > 0.3 ? 1 : 0.3);
  }
  if (mv.confuse) return D.volatile.confused ? 0 : 18;
  if (mv.leechSeed) return (D.volatile.seeded || t.indexOf('grass') >= 0) ? 0 : 30;
  if (mv.foeStats) { var k = Object.keys(mv.foeStats)[0]; return D.stages[k] > -2 ? 14 : 1; }
  if (mv.selfStats) {
    var ks = Object.keys(mv.selfStats).filter(function (x) { return mv.selfStats[x] > 0; });
    var room = ks.some(function (x) { return A.stages[x] < 2; });
    if (!room) return 1;
    var threat = bestVs(b, 1 - s, dm, m);
    var safe = threat.avg < m.hp * 0.35;
    return hpR > 0.5 ? (level === 'hard' ? (safe ? 55 : 12) : 28) : 4;
  }
  if (mv.heal) return hpR < 0.4 ? 70 : hpR < 0.65 ? 30 : 0;
  if (mv.protect) {
    if (v.protectCount > 0) return 0;
    var dot = D.volatile.seeded || dm.status === 'psn' || dm.status === 'tox' || dm.status === 'brn';
    return level === 'hard' && dot ? 25 : 4;
  }
  if (mv.screen) return A.screens[mv.screen] > 0 ? 0 : 18;
  if (mv.magnetRise) {
    if (v.magnetRise > 0) return 0;
    var hasGround = dm.moves.some(function (x) { return PP.MOVES[x.id].type === 'ground'; });
    return hasGround ? 35 : 3;
  }
  return 2;
}
function matchup(b, s, mon) {
  var dm = act(b, 1 - s);
  var mine = bestVs(b, s, mon, dm), theirs = bestVs(b, 1 - s, dm, mon);
  return Math.min(1, mine.avg / Math.max(1, dm.hp)) - Math.min(1, theirs.avg / Math.max(1, mon.hp));
}
function pickSwitch(b, s, level, r, list) {
  if (!list.length) return -1;
  if (level === 'easy') return list[Math.floor(r() * list.length)];
  var A = b.sides[s], best = list[0], bs = -1e9;
  list.forEach(function (i) {
    var mon = A.team[i], sc;
    if (level === 'normal') {
      var dm = act(b, 1 - s);
      sc = bestVs(b, s, mon, dm).eff * 2 - bestVs(b, 1 - s, dm, mon).eff + mon.hp / mon.maxHp + r() * 0.5;
    } else sc = matchup(b, s, mon) + 0.2 * mon.hp / mon.maxHp;
    if (sc > bs) { bs = sc; best = i; }
  });
  return best;
}
PP.aiChoose = function (b, side, level, rand) {
  level = level || 'normal';
  var r = rand || aiRand(b, side);
  var va = PP.validActions(b, side);
  if (b.over) return { type:'move', slot:0 };
  if (va.mustSwitch) return { type:'switch', index:pickSwitch(b, side, level, r, va.switches) };
  var first = va.moves.indexOf(true);
  if (va.waiting || va.locked || va.struggle) return { type:'move', slot:Math.max(0, first) };
  var slots = []; va.moves.forEach(function (ok, i) { if (ok) slots.push(i); });
  if (!slots.length) return { type:'move', slot:0 };
  if (level === 'easy') return { type:'move', slot:slots[Math.floor(r() * slots.length)] };
  var scores = slots.map(function (i) { return { slot:i, sc:scoreMove(b, side, i, level) }; });
  if (level === 'hard') {
    var A = b.sides[side], m = act(b, side), dm = act(b, 1 - side);
    var myBest = 0; scores.forEach(function (x) { myBest = Math.max(myBest, x.sc); });
    var threat = bestVs(b, 1 - side, dm, m);
    var canKO = scores.some(function (x) { return x.sc >= 60; });
    var foeFaster = effSpeed(b, 1 - side) > effSpeed(b, side);
    var inDanger = threat.min >= m.hp && (foeFaster || (threat.mv && threat.mv.priority > 0));
    var weak = myBest < 25;
    if (!canKO && (inDanger || weak) && va.switches.length && m.hp / m.maxHp > 0.25) {
      var cur = matchup(b, side, m), bi = -1, bv = cur + 0.35;
      va.switches.forEach(function (i) {
        var mon = A.team[i], mt = matchup(b, side, mon);
        var takes = bestVs(b, 1 - side, dm, mon).avg / Math.max(1, mon.hp);
        if (takes < 0.6 && mt > bv) { bv = mt; bi = i; }
      });
      if (bi >= 0 && r() < 0.85) return { type:'switch', index:bi };
    }
    scores.forEach(function (x) { x.sc *= 0.92 + r() * 0.16; });
  } else {
    if (r() < 0.25) {
      var pos = scores.filter(function (x) { return x.sc > 0; });
      if (pos.length) return { type:'move', slot:pos[Math.floor(r() * pos.length)].slot };
    }
    scores.forEach(function (x) { x.sc *= 0.85 + r() * 0.3; });
  }
  scores.sort(function (x, y) { return y.sc - x.sc; });
  return { type:'move', slot:scores[0].slot };
};

PP.EVOLUTIONS_FROM = {};
Object.keys(PP.EVOLUTIONS).forEach(function (k) { PP.EVOLUTIONS[k].forEach(function (e) { PP.EVOLUTIONS_FROM[e.to] = k; }); });
PP.canEvolve = function (mon, coins) {
  coins = coins == null ? Infinity : coins;
  return (PP.EVOLUTIONS[mon.species] || []).map(function (e) {
    var ok = coins >= e.coins;
    return { to:e.to, name:PP.SPECIES[e.to].name, coins:e.coins, ok:ok, reason: ok ? '' : '포켓코인이 ' + (e.coins - coins) + ' 부족하다.' };
  });
};
PP.evolve = function (mon, to) {
  var list = PP.EVOLUTIONS[mon.species] || [];
  if (!list.some(function (e) { return e.to === to; })) return { ok:false, msg:'이 포켓몬은 그렇게 진화할 수 없다.', learned:[] };
  var from = monName(mon);
  var oldMax = mon.maxHp, oldHp = mon.hp;
  mon.species = to;
  if ((mon.enh | 0) > PP.ENHANCE.maxFor(to)) mon.enh = PP.ENHANCE.maxFor(to);   // (같은 계열은 등급이 같아 실제로는 안 일어남)
  PP.recalc(mon);
  mon.hp = oldHp > 0 ? Math.max(1, Math.min(mon.maxHp, oldHp + Math.max(0, mon.maxHp - oldMax))) : 0;
  var learned = [], oldIds = PP.SPECIES[PP.EVOLUTIONS_FROM[to] || to].learnset.map(function (e) { return e[1]; });
  var cand = PP.SPECIES[to].learnset.slice().sort(function (x, y) { return (oldIds.indexOf(x[1]) >= 0 ? 1 : 0) - (oldIds.indexOf(y[1]) >= 0 ? 1 : 0); });
  cand.forEach(function (e) {
    if (mon.moves.length >= 4) return;
    if (((e[0] === 1 && oldIds.indexOf(e[1]) < 0) || e[0] === mon.level) && !mon.moves.some(function (m) { return m.id === e[1]; })) {
      // 진화 기술(이전 종이 배우지 않는 1레벨 기술) 또는 현재 레벨 기술
      mon.moves.push(mkMove(e[1])); learned.push(e[1]);
    }
  });
  var nn = PP.SPECIES[to].name;
  var msg = '축하합니다! ' + J(from, '은는') + ' ' + JR(nn) + ' 진화했다!';
  learned.forEach(function (id) { msg += ' ' + J(nn, '은는') + ' ' + J(PP.MOVES[id].name, '을를') + ' 배웠다!'; });
  return { ok:true, msg:msg, learned:learned, from:from, to:to };
};

PP.VERSION = '1.1';
})();

/* ───────────── 그림 (간단 대체용 — art.js가 덮어씀) ───────────── */
(function () {
var root = (typeof window !== 'undefined') ? window : globalThis;
var PP = root.PP;
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
PP.art = function (speciesId, o) {
  o = o || {};
  var s = PP.SPECIES[speciesId] || { name:'?', color:'#ccc', color2:'#999' }, z = o.size || 160;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="' + z + '" height="' + z + '">' +
    '<circle cx="104" cy="106" r="72" fill="#2b2622" opacity=".18"/>' +
    '<circle cx="100" cy="100" r="72" fill="' + s.color + '" stroke="#2b2622" stroke-width="5"/>' +
    '<circle cx="' + (o.flip ? 70 : 130) + '" cy="70" r="16" fill="' + s.color2 + '" stroke="#2b2622" stroke-width="3"/>' +
    '<text x="100" y="112" text-anchor="middle" font-size="30" font-family="Jua, sans-serif" fill="#2b2622">' + esc(s.name) + '</text></svg>';
};
PP.itemArt = function (itemId, size) {
  var it = PP.ITEMS[itemId] || { name:'?', color:'#ccc' }, z = size || 48;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="' + z + '" height="' + z + '">' +
    '<circle cx="25" cy="26" r="19" fill="#2b2622" opacity=".18"/>' +
    '<circle cx="24" cy="24" r="19" fill="' + (it.color || '#ccc') + '" stroke="#2b2622" stroke-width="3"/>' +
    '<text x="24" y="30" text-anchor="middle" font-size="16" font-family="Jua, sans-serif" fill="#2b2622">' + esc(it.name.charAt(0)) + '</text></svg>';
};
PP.bushArt = function (size) {
  var z = size || 140;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" width="' + z + '" height="' + z + '">' +
    '<ellipse cx="74" cy="92" rx="58" ry="38" fill="#2b2622" opacity=".18"/>' +
    '<ellipse cx="70" cy="88" rx="58" ry="38" fill="#5aa864" stroke="#2b2622" stroke-width="4"/>' +
    '<circle cx="45" cy="70" r="26" fill="#6fbf6a" stroke="#2b2622" stroke-width="4"/>' +
    '<circle cx="90" cy="66" r="30" fill="#7cc870" stroke="#2b2622" stroke-width="4"/></svg>';
};
})();
