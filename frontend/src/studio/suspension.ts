import type { SideType } from './sideDose';

export const trainer='서스펜션 트레이너';
export const anchor='서스펜션 전용 고정점';
export const mounts=['시설 전용 고리 연결','시설 전용 바에 앵커 스트랩 연결'];
export const suspension=(type?:SideType)=>type==='suspensionRow' || type==='suspensionPress';
export const suspensionGear=(equipment:string)=>equipment===trainer || equipment===anchor;
export const leans=['가볍게 기울임','중간 기울임','크게 기울임','각도 측정'];
export const suspensionLimit='실내 시설 전용 고정점에서 두 발을 바닥에 둔 양손 로우와 체스트 프레스만 지원합니다. 고정 방식과 동작을 확인하세요.';
export const suspensionQuestions={
  suspensionRow:'서스펜션 로우 · 지지 방식 확인',
  suspensionPress:'서스펜션 체스트 프레스 · 지지 방식 확인',
  suspensionOther:'서스펜션 변형 · 지원 범위 밖',
};

// Names and method fields are hints for source comparison, never an equipment assignment.
const normalize=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'')
  .replace(/(?:trx|서스펜션(?:트레이너)?|문고정|발걸이|한팔|한손|회전)(?:을|를)?(?:사용)?(?:없이|미사용|제외|금지|하지않|하지마|대신)/g,'');
export const suspensionMention=(text:string)=>/trx|티알엑스|서스펜션|서스팬션|suspension/.test(normalize(text));
export const excludedMount=(text:string)=>/도어|^문$|문(?:틀|짝|에(?:연결|걸|고정|설치)|고정|걸이|앵커|손잡이)|door|임시고정|실외|야외|나뭇가지|나무기둥|밴드(?:용)?고정/.test(normalize(text).replace(/indoor|인도어/g,''));
export function suspensionVariant(text:string, selected?:SideType) {
  const key=normalize(text);
  if (!suspension(selected) && !suspensionMention(text)) return;
  const row=selected==='suspensionRow' || /로우|로잉|당기기|rows?/.test(key);
  const press=selected==='suspensionPress' || /체스트프레스|가슴밀기|chestpress/.test(key);
  if (row===press || excludedMount(key) ||
      /한팔|한손|한발|한쪽|싱글|원암|single|onearm|onehand|oneleg|feetins|footins|중량조끼|케틀벨|바벨|발걸이|발을?걸|발을?끼|발을?넣|발고리|발을?띄|매달|회전|점프|반동|플라이|푸시업|푸쉬업|pushup|탄성밴드|밴드로우|머신|덤벨|highrow|하이로우|지원범위밖/.test(key))
    return 'suspensionOther';
  if (row ? /등지고|앞으로기울/.test(key) : /고정점(?:을)?(?:향해|보고)|뒤로기울/.test(key)) return 'suspensionOther';
  return row?'suspensionRow':'suspensionPress';
}
export function suspensionMismatch(type:SideType|undefined, value:string) {
  return suspensionVariant(value,type)!==(suspension(type)?type:undefined);
}
