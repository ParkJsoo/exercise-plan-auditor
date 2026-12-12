import type { SideType } from './sideDose';
import type { Card } from './model';

// These variants are opt-in. Their equipment does not establish the person's ability.
type EverydayCard = Card & { units: number; seat?: boolean; sideType?:SideType; checks: string[]; compare: string[] };
export const everydayCards: EverydayCard[] = [
  { id:'kb-deadlift', name:'케틀벨 양손 데드리프트', purpose:'엉덩관절 펴기', kind:'resistance',
    equipment:'케틀벨', units:1, compare:['dumbbell-hinge','barbell-rdl'],
    instructions:'엉덩이를 뒤로 보내 케틀벨 하나를 양손으로 잡습니다. 몸 가까이 두고 일어선 뒤 반동 없이 천천히 내려놓습니다.',
    checks:['양손으로 손잡이 잡기','확인한 높이에서 들어 올리고 내려놓기'] },
  { id:'kb-goblet', name:'케틀벨 고블릿 스쿼트', purpose:'하체 밀기', kind:'resistance',
    equipment:'케틀벨', units:1, compare:['squat','goblet-squat','ball-squat'],
    instructions:'케틀벨 하나를 양손으로 가슴 가까이 잡습니다. 발을 안정적으로 딛고 확인한 범위까지 앉았다 일어납니다.',
    checks:['양손으로 가슴 앞에 들고 유지하기','선 채로 시작해 앉았다 일어나기'] },
  { id:'flat-pull-apart', name:'평밴드 양손 벌리기', purpose:'어깨 수평 벌리기', kind:'resistance',
    equipment:'평밴드', units:1, compare:[],
    instructions:'서서 어깨 높이에 양팔을 펴고 확인한 간격으로 밴드를 잡습니다. 양옆으로 벌린 뒤 천천히 돌아옵니다.',
    checks:['서서 양팔을 벌릴 공간','정한 간격으로 양손 잡기'] },
  { id:'tube-curl', name:'발 고정 튜빙 컬', purpose:'팔꿈치 굽히기', kind:'resistance',
    equipment:'튜빙 밴드', units:1, compare:['bottle-curl'],
    instructions:'서서 발 아래 튜빙을 고정하고 손잡이를 양손에 잡습니다. 팔꿈치를 옆구리에 두고 반동 없이 두 팔을 함께 굽혔다 천천히 폅니다.',
    checks:['선 자세에서 발 아래 튜빙 고정','양쪽 손잡이 잡기'] },
  { id:'chair-calf-raise', name:'의자 지지 양발 뒤꿈치 들기', purpose:'발목 아래로 펴기', kind:'resistance',
    equipment:'의자', units:1, compare:[],
    instructions:'움직이지 않는 의자 뒤에 서서 양손으로 등받이를 짚습니다. 양발 뒤꿈치를 함께 천천히 들었다 내립니다.',
    checks:['바퀴 없이 밀리지 않는 의자와 견고한 등받이','서서 양손으로 등받이를 짚고 양발로 지지하기'] },
  { id:'bottle-curl', name:'양손 물병 컬', purpose:'팔꿈치 굽히기', kind:'resistance',
    equipment:'물병', units:2, compare:['tube-curl'],
    instructions:'서서 같은 무게의 물병을 한 손에 한 병씩 잡습니다. 팔꿈치를 몸 옆에 두고 두 팔을 함께 굽혔다 천천히 폅니다.',
    checks:['두 병의 실제 무게가 각각 등록한 kg과 일치','서서 한 손에 한 병씩 잡기'] },
  { id:'seated-band-press', name:'앉은 밴드 가슴 밀기', purpose:'상체 밀기', kind:'resistance',
    equipment:'평밴드', units:1, seat:true, compare:['wall-push','machine-chest-press'],
    instructions:'안정된 의자에 앉아 날개뼈 아래로 평밴드를 등 뒤에 두릅니다. 양손으로 잡고 앞으로 밀었다 천천히 돌아옵니다.',
    checks:['움직이지 않는 의자에서 앉은 자세 유지','등받이에 걸리지 않는 등 뒤 밴드 경로','양손 잡기와 앞으로 밀 공간'] },
];
export const manualCards: EverydayCard[] = [
  ...everydayCards,
  { id:'seated-knee', name:'앉은 무릎 펴기', purpose:'무릎 펴기', kind:'resistance', sideType:'knee',
    equipment:'의자', units:1, compare:[],
    instructions:'안정된 의자에 앉아 한 다리씩 확인한 범위까지 무릎을 폅니다. 정한 시간만큼 유지하고 천천히 발을 내려놓습니다.',
    checks:['안정된 의자에서 앉은 자세 유지','다리를 뻗을 앞쪽 공간','추가 중량 없이 수행'] },
  { id:'loop-steps', name:'미니 루프 옆걸음', purpose:'옆으로 이동', kind:'resistance', sideType:'steps',
    equipment:'미니 루프', units:1, compare:[],
    instructions:'정한 위치에 루프를 두르고 가볍게 앉은 자세를 유지합니다. 옆으로 한 발을 내딛고 다른 발을 따라 옮기면 한 걸음입니다. 밴드의 긴장을 유지합니다.',
    checks:['양옆 이동 공간과 바닥 상태','착용 위치에서 긴장과 자세 유지'] },
  { id:'bench-row', name:'벤치 지지 한 팔 덤벨 로우', purpose:'상체 당기기', kind:'resistance', sideType:'row',
    equipment:'덤벨', units:1, compare:[],
    instructions:'표시된 쪽 손에 덤벨을 들고 반대쪽 손과 무릎은 벤치에 댑니다. 몸통을 돌리지 않고 옆구리 쪽으로 당긴 뒤 천천히 내립니다.',
    checks:['벤치가 흔들리지 않고 지지할 공간 확보','운동하는 팔 반대편 손과 무릎 지지','수행할 쪽의 무게와 잡기 확인'] },
  { id:'front-wall-raise', name:'정면 벽 팔 올리기', purpose:'어깨 앞으로 올리기', kind:'resistance', sideType:'wall',
    equipment:'벽', units:1, compare:[],
    instructions:'벽을 마주 보고 서서 정한 팔의 손을 벽에 댑니다. 확인한 높이까지 앞쪽으로 밀어 올린 뒤 천천히 돌아옵니다.',
    checks:['벽을 마주 보고 설 공간과 손이 닿는 벽면','선택한 팔과 도달 범위 확인'] },
];
export const supportFor = (id:string) => everyday(id)?.seat ? '의자' : id==='bench-row' ? '벤치' : undefined;
export const movementName = (name:string) => name.normalize('NFC').replace(/\s+/g,'')
  .replace(/^(?:[-•·*①-⑳]|\d+[.)、]|\(\d+\)|\[\d+\])+/,'')
  .replace('앉아무릎펴기','앉은무릎펴기').replace('정면벽에팔올리기','정면벽팔올리기');
export function everyday(id: string, name = '') {
  const key = movementName(name);
  return manualCards.find(c => c.id === id) ?? (key ? manualCards.find(c => movementName(c.name) === key) : undefined);
}
export function comparable(from: string, to: string) {
  const a = everyday(from), b = everyday(to);
  return (!a || a.compare.includes(to)) && (!b || b.compare.includes(from));
}
export const inventoryHint = '회원 정보에서 장소별 장비 관리를 시작한 뒤 필요한 규격과 수량을 등록하세요.';
export const timingHint = '직접 입력한 총시간에는 준비·전환과 휴식이 포함됩니다. 나머지는 운동 전환 30초와 휴식을 더하고 저항운동은 반복당 3초로 계산합니다.';

export const sideTimingHint = '좌우 운동은 입력한 동작·유지·휴식·준비·이동·보조 시간을 더합니다. 양팔 동시는 한 번만 셉니다.';
