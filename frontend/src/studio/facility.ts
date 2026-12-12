import type { SideDose, SideType } from './sideDose';

export const cane='개인용 한점 지팡이';
export const pool='난간 수중 보행 구간';
export const dome='반구형 균형기구';
export const facilityChoices={
  caneHand:['왼손','오른손'],
  domeModel:['BOSU Pro Balance Trainer','기타 모델'],
  surface:['돔이 위','평평한 판이 위'],
};
export const facilities={
  cane:{
    id:'cane-walk',equipment:cane,question:'지팡이 보행 · 맞춤과 동반 확인',
    rule:'확인한 손과 높이를 유지하고 동반자와 함께 지정 구간만 걸으세요. 휘청이거나 지팡이가 미끄러지면 멈추고 도움을 받으세요.',
    match:/지팡이|보행기(?!능|록|준|술|간|초)|보행보조기|목발|워커|cane|walkingstick|walker|crutch/,
    allowed:/걷|보행|walk/,
    outside:/계단|경사|회전|방향전환|장애물넘|왕복|표시콘|콘사이|실외|야외|뒤로|[234]발|다점|네점|두점|세점|세발|네발|사발|삼발|[234]점|삼점지팡이|사점|두개|두손|양손|목발|네다리|보행기(?!능|록|준|술|간|초)|워커|quad|walker|crutch|stairs|독립보행|혼자|동반자?없이|지팡이(?:를)?(?:없이|미사용|사용하지않|사용안|제외|놓고)|바닥이젖|다리넷|콘을?돌|단독|보조없이|부축없이|대여|공유|돌려쓰/,
    limit:'전문가가 맞춘 개인용 한점 지팡이 하나로 동반자와 평탄한 실내 직선 구간을 걷는 경우만 지원합니다.',
  },
  water:{
    id:'pool-walk',equipment:pool,question:'수중 걷기 · 수심과 입퇴수 확인',
    rule:'지도자와 난간을 잡고 지정 구간만 걸으세요. 발이 뜨거나 어지럽거나 불편하면 멈추고 즉시 알리세요.',
    match:/수중|물속|물안에서|풀에서|풀장|수영장|아쿠아워|poolwalk|waterwalk|aquaticwalk/,
    allowed:/걷|보행|walk|워킹/,
    outside:/수영(?!장)|잠수|부유|부력|물에떠|난간을?잡지(?:않|말)|난간없이|지도자없이|혼자서|혼자걷|무감독|난간없|난간미설치|난간을?놓|지팡이|뒤로|옆으로|후진|잠기|점프|깊은물|바다|강물|계곡|야외|실외|가변수심|수심이?(?:바뀌|변|달라|깊어|일정하지않)|수심변동|경사바닥|outdoor|조깅|달리|running|deepwater|swim(?!mingpool)/,
    limit:'수심이 일정하고 전 구간에 난간이 있는 시설 풀에서 지도자와 함께 앞으로 걷는 활동만 지원합니다.',
  },
  dome:{
    id:'dome-stand', equipment:dome, question:'반구형 균형기구 · 모델과 지지 확인',
    rule:'지도자와 돔 위에 양발로 서고 눈을 뜬 채 양손으로 고정 난간을 잡으세요. 휘청이거나 어지러우면 멈추고 도움을 받으세요.',
    match:/bosu|보수볼|보수돔|보수프로|보수밸런스|보수위|반구형균형|밸런스돔|균형돔/,
    allowed:/서기|서서|스탠딩|stance|stand/,
    outside:/평(?:평한)?판|평평한면|플랫폼|뒤집|도립|돔이?아래|돔이?밑|보수홈|bosuhome|이동식난간|이동난간|가변난간|난간을?잡지(?:않|말)|지도자없이|혼자서|혼자실시|무감독|한발|외발|한쪽발|한손|한쪽손|한팔|덤벨|바벨|추가중량|눈을?감|눈감|패드|점프|뛰|스쿼트|손을?떼|난간(?:을)?(?:놓|없이)|지지없이|맨손|platform|inverted|jump|singleleg|eyesclosed|squat|homebalance/,
    limit:'BOSU Pro의 돔을 위로 두고 양손으로 고정 난간을 잡는 양발 서기만 지원합니다.',
  },
};
export type Facility=keyof typeof facilities;
export function facility(type?:SideType) {
  return type && Object.hasOwn(facilities,type) ? facilities[type as Facility] : undefined;
}
const key=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/확인한\s*발\s*간격/g,'발간격').replace(/[\s_-]/g,'')
  .replace(/(?:점프|한발|반동|눈감기|보수볼|bosu)(?:을|를)?(?:사용)?(?:금지|제외|하지않|하지마|대신|미사용|없이)/g,'');
const types=Object.keys(facilities) as Facility[];
export const facilityQuestions=Object.fromEntries(types.flatMap(t=>[
  [t,facilities[t].question],[t+'Outside',facilities[t].equipment+' 변형 · 지원 범위 밖'],
]));
const omitUnusedAid=(text:string)=>text.replace(/(?:지팡이|보행기|보행보조기|목발|워커)(?:를|을)?(?:사용)?(?:없이|미사용|제외|금지|사용하지않)/g,'');
export function facilitySource(value:string) {
  const text=omitUnusedAid(key(value));
  const matches=types.filter(t=>facilities[t].match.test(text));
  const first=matches[0];
  if (!first) return;
  const entry=facilities[first];
  return matches.length===1 && (entry.allowed.test(text) || text===key(entry.question)) &&
    !entry.outside.test(text) && !text.includes('지원범위밖') ? first : first+'Outside';
}
export function facilityVariant(name:string) {
  const source=facilitySource(name);
  return source && (facilities[source as Facility]?.id ?? 'unsupported-'+source);
}
export function facilityLimit(variant?:string) {
  const type=types.find(t=>variant==='unsupported-'+t+'Outside');
  return type && facilities[type].limit;
}
// Free text can flag conflicts. It never satisfies the structured site checks.
export function facilityConflict(type:SideType|undefined,value?:string) {
  if (!value) return;
  const text=key(value);
  if(type==='water' && /수심(?:이|은|약|:)?\d|\d(?:cm|m|미터|센티)수심/.test(text))
    return '수심 수치는 구간 수심과 개인 허용 수심 입력칸에서만 관리하세요.';
  for(const t of types){
    const entry=facilities[t];
    const check=t==='cane' && type!==t ? omitUnusedAid(text) : text;
    if (type===t ? entry.outside.test(check) : entry.match.test(check)) return entry.limit;
  }
}

export function outsideDepth(type:SideType|undefined,dose?:SideDose,depth?:number|null) {
  if(type==='water' && depth!=null && dose?.minDepth!=null && dose.maxDepth!=null &&
    (depth<dose.minDepth || depth>dose.maxDepth))
    return '선택한 구간의 수심 '+depth+' cm가 개인 허용 범위 밖입니다. 다른 구간을 선택하세요.';
}

export function facilityAlternative(type:SideType|undefined,text:string) {
  if (type==='cane' && /^(?:지팡이|동반자|동행)(?:가|이)?(?:없으면|어려우면|없을때)(?:생략|쉽니다|생략합니다)[.!]?$/.test(key(text))) return;
  if (/^(?:수영장(?:이)?(?:휴무|휴장|미운영)(?:시|이면)?|난간이?없으면|수중운동을?)(?:생략|건너뜁니다|쉽니다|생략합니다)[.!]?$/.test(key(text))) return;
  return facilityConflict(undefined,text) || facilityConflict(type,text);
}

export function caneConflict(type:SideType|undefined,hand:string|undefined,values:(string|undefined)[]){
  if(type!=='cane') return;
  const text=values.map(v=>key(v??'')).join(' ');
  if(hand && (hand==='왼손'?/오른(?:쪽)?손|(?:우측|오른쪽)(?:손|지팡이)|지팡이(?:는|를)?(?:우측|오른쪽)/:/왼(?:쪽)?손|(?:좌측|왼쪽)(?:손|지팡이)|지팡이(?:는|를)?(?:좌측|왼쪽)/).test(text))
    return '사용할 손이 개인용 지팡이 설정과 다릅니다. 직접 확인한 쪽을 대조하세요.';
  if(/(?:손잡이|높이)\D{0,5}\d/.test(text)) return '높이는 개인용 지팡이의 손잡이 높이 입력칸에서 관리하세요.';
}

export function assistanceConflict(dose:SideDose|undefined, ...directions:string[]){
  const role=key(dose?.companion??'');
  const needs=[dose?.gait,...directions].some(v=>/(?:부축|신체보조|직접보조|부축도움)(?:이|가|은|는)?(?:필수|필요|요구|받아)/.test(key(v??'')));
  return needs && /(?:관찰|감독|말로|구두안내|안내|동행|지켜보기)만|부축(?:은|이)?(?:불가|없이)|추가보조없음/.test(role);
}
export const assistanceMessage='확인한 보행 방법에는 직접 보조가 필요합니다. 관찰만 가능한 동반자로 진행할 수 없습니다.';
