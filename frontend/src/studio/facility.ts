import type { SideType } from './sideDose';

export const dome='반구형 균형기구';
export const facilityChoices={
  domeModel:['BOSU Pro Balance Trainer','기타 모델'],
  surface:['돔이 위','평평한 판이 위'],
};
export const facilities={
  dome:{
    id:'dome-stand', equipment:dome, question:'반구형 균형기구 · 모델과 지지 확인',
    rule:'지도자와 돔 위에 양발로 서고 눈을 뜬 채 양손으로 고정 난간을 잡으세요. 휘청이거나 어지러우면 멈추고 도움을 받으세요.',
    match:/bosu|보수볼|보수돔|보수프로|보수밸런스|보수위|반구형균형|밸런스돔|균형돔/,
    allowed:/서기|서서|스탠딩|stance|stand/,
    outside:/평(?:평한)?판|평평한면|플랫폼|뒤집|도립|돔이?아래|돔이?밑|보수홈|bosuhome|이동식난간|이동난간|가변난간|난간을?잡지않|지도자없이|혼자서|혼자실시|무감독|한발|외발|한쪽발|한손|한쪽손|한팔|덤벨|바벨|추가중량|눈을?감|눈감|패드|점프|뛰|스쿼트|손을?떼|난간(?:을)?(?:놓|없이)|지지없이|맨손|platform|inverted|jump|singleleg|eyesclosed|squat|homebalance/,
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
export function facilitySource(value:string) {
  const text=key(value);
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
  for(const t of types){
    const entry=facilities[t];
    if (type===t ? entry.outside.test(text) : entry.match.test(text)) return entry.limit;
  }
}
