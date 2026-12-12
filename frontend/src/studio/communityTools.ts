import { cane,pool,dome } from './facility';
// Names match existing stock records. Aliases only filter the picker.
type Tool = { english: string; aliases?: string[]; note:string };
export const communityTools: Record<string,Tool> = {
  [cane]:{english:'Single-point walking stick',aliases:['한 점 지팡이','cane','지팡이'],note:'전문가가 맞춘 개인용 한 개만 등록합니다. 사용자 이름 대신 기구 표식과 손잡이 높이, 사용할 손을 입력하세요.'},
  [pool]:{english:'Pool walking lane with handrail',aliases:['수영장','수중 걷기','아쿠아워킹'],note:'수심이 일정하고 전 구간에 고정 난간이 있는 실내 풀 구간을 하나씩 등록하세요. 실제 수심과 개별 허용 범위를 대조합니다.'},
  [dome]:{english:'Dome balance trainer',aliases:['BOSU','보수볼','밸런스 돔'],note:'시설용 BOSU Pro의 돔 위에서만 서기를 지원합니다. 같은 장소에 고정 난간을 등록하세요.'},
  '서스펜션 트레이너': {english:'Suspension trainer', aliases:['TRX','티알엑스','서스펜션 스트랩'], note:'실내 시설에서 사용할 수 있는 모델을 등록하고 같은 장소에 전용 고정점을 추가하세요.'},
  '서스펜션 전용 고정점': {english:'Suspension anchor', aliases:['TRX 앵커','서스펜션 앵커'], note:'시설에서 서스펜션용으로 확인한 고정점 한 곳씩 등록하세요. 문·임시 고정과 일반 밴드 고정점은 제외합니다.'},
  '무반발 슬램볼': {english:'No-bounce slam ball', aliases:['슬램볼','슬램 볼','무반동 슬램볼','Dead ball'], note:'바닥 슬램용 무반발 제품만 등록하세요. 일반 메디슨볼의 무게만으로는 용도를 알 수 없습니다.'},
  '폼롤러': {english:'Foam roller', aliases:['폼롤','폼 롤라'], note:'등 받침용은 길이와 형태를 확인하세요. 짧은 롤러로 머리까지 받칠 수 있는지 구분하세요.'},
  '미니짐볼': {english:'Mini stability ball', aliases:['미니볼','미니 소프트볼','Mini ball','Pilates ball'], note:'등을 받칠 작은 공입니다. 지름·공기압과 미끄러짐을 확인하세요. 대형 짐볼과 구분하세요.'},
  '필라테스 링': {english:'Pilates ring', aliases:['매직서클','Magic circle','Fitness circle'], note:'양손으로 잡을 수 있는 링입니다. 손잡이와 링 상태를 확인하세요.'},
  '요가링': {english:'Yoga ring', aliases:['종아리링'], note:'형태와 제품 용도를 기록하세요. 필라테스 링이나 요가 휠과 구분하세요.'},
  '요가 블록': {english:'Yoga block', aliases:['요가브릭','Yoga brick'], note:'받치는 부위와 닿는 면에 따라 높이가 달라집니다. 높이와 안정성을 기록하세요.'},
  '요가 스트랩': {english:'Yoga strap', aliases:['요가벨트','Yoga belt'], note:'닿기 어려운 부위를 잇는 비탄성 끈입니다. 길이와 잡는 위치를 확인하세요.'},
  '슬라이더': {english:'Gliding disc', aliases:['슬라이딩 디스크','Slider','Gliding disk'], note:'미끄러지는 면과 바닥 재질, 지지할 쪽과 이동 공간을 확인하세요.'},
  '발목 중량 커프': {english:'Ankle weight', aliases:['발목 모래주머니','Ankle cuff'], note:'발목에 착용할 쪽, 개당 무게와 고정 상태를 확인하세요.'},
  '손목 중량 커프': {english:'Wrist weight', aliases:['손목 모래주머니','Wrist cuff'], note:'손목에 착용할 쪽, 개당 무게와 고정 상태를 확인하세요.'},
  '악력기': {english:'Hand gripper', aliases:['Hand grip'], note:'두 손잡이가 벌어진 간격과 사용할 저항 설정을 각각 적으세요. 악력 측정값이나 제품의 전체 조절 범위는 입력하지 마세요.'},
  '손가락 운동 고리': {english:'Finger exercise band', aliases:['손가락밴드','Finger loop'], note:'엄지를 포함해 손가락을 하나씩 끼우는 제품입니다. 손바닥으로 쥐는 링과 구분하고 제품에 표시된 크기와 저항 등급을 적으세요.'},
  '밸런스 패드': {english:'Balance pad', aliases:['균형패드','Foam pad'], note:'가로·세로·두께를 따로 적으세요. 이 동작은 같은 장소에 고정 난간과 현장 지도자가 필요합니다.'},
  '표시 콘': {english:'Training cone', aliases:['고깔','라바콘','마커콘','Marker cone'], note:'왕복 걷기는 콘 2개와 현장 지도자가 필요합니다. 실제 간격과 돌아설 공간은 운동마다 확인하세요.'},
};
export function communityTool(name:string): Tool | undefined {
  return Object.hasOwn(communityTools,name) ? communityTools[name] : undefined;
}
const otherNames:Record<string,string> = {
  의자:'chair', 매트:'mat', 자전거:'bike bicycle', 밴드:'resistance band', 스텝박스:'step box', 메디슨볼:'medicine ball',
  덤벨:'dumbbell', 바벨:'barbell', 머신:'machine', '레그 프레스 머신':'leg press machine', '힙 쓰러스트 머신':'hip thrust machine',
  '체스트 프레스 머신':'chest press machine', '시티드 로우 머신':'seated row machine',
  케틀벨:'kettlebell', 물병:'water bottle', 평밴드:'flat band', 벤치:'bench', '의자 등받이':'chair back', 난간:'rail', 벽:'wall',
  '미니 루프':'mini loop', '튜빙 밴드':'tube band tubing', 짐볼:'stability ball gym ball', 수건:'towel', 탁자:'table',
  운동봉:'exercise stick', '치료용 퍼티':'therapy putty', '그립 보조장갑':'grip gloves',
};
const normalize = (value:string) => value.normalize('NFKC').toLowerCase().replace(/[\s._-]/g,'');
export function matchesTool(name:string, query:string) {
  const item=communityTool(name);
  const terms=item ? [item.english,...(item.aliases??[])] : [otherNames[name]??''];
  const key=normalize(query);
  return !!key && [name,...terms].some(term=>normalize(term).includes(key));
}
