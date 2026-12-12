import { facilities } from './facility';
import { anchor, trainer } from './suspension';
import type { SideType } from './sideDose';
import type { Card } from './model';

// These variants are opt-in. Their equipment does not establish the person's ability.
type EverydayCard = Card & { units: number; seat?: boolean; support?:string; english?:string; sideType?:SideType; checks: string[]; compare: string[] };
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
export const communityCards: EverydayCard[] = [
  { id:'pad-stand', name:'밸런스 패드 양발 서기', english:'Supported two-foot stance on a balance pad',
    purpose:'양발 지지와 균형 유지', kind:'mobility', sideType:'pad', equipment:'밸런스 패드', support:'난간', units:1, compare:[],
    instructions:'지도자와 함께 고정 난간을 양손으로 잡고 패드에 오릅니다. 눈을 뜨고 두 발을 벌려 선 뒤 난간을 잡은 채 내려옵니다. 휘청이거나 어지러우면 멈추고 도움을 요청합니다.',
    checks:['매번 현장 지도자가 곁에서 보조 가능','고정 난간을 오르내릴 때부터 끝까지 양손으로 잡기','패드와 바닥이 미끄러지지 않고 주변 공간 확보','눈을 뜨고 양발을 패드 안에 벌려 서고 내려오기'] },
  { id:'cone-walk', name:'표시 콘 사이 왕복 걷기', english:'Supervised out-and-back cone walk',
    purpose:'보행과 방향 전환', kind:'mobility', sideType:'cones', equipment:'표시 콘', units:2, compare:[],
    instructions:'지도자와 출발 콘 옆에서 반대편 콘까지 걸어가 돌아옵니다. 출발점에 돌아와 다음 출발 방향으로 서면 한 왕복입니다. 휘청이거나 어지러우면 멈추고 도움을 요청합니다.',
    checks:['매번 현장 지도자가 곁에서 보조 가능','평탄하고 미끄럽지 않은 바닥에 장애물과 교차 통행 없음','두 콘 양끝에 돌아설 여유 공간 확보','보행 보조기 없이 걷기와 방향 전환 및 정지 가능'] },
  { id:'hand-grip', name:'한 손 악력기 쥐기', english:'Single-hand gripper squeeze',
    purpose:'손으로 쥐고 풀기', kind:'resistance', sideType:'gripper', equipment:'악력기', units:1, compare:[],
    instructions:'표시한 손으로 한쪽 손잡이를 손바닥에 대고 다른 손잡이를 손가락으로 감쌉니다. 손목을 곧게 두고 정한 범위까지 쥔 뒤 튕기지 않게 천천히 풉니다. 통증이나 저림이 생기거나 손잡이가 미끄러지면 멈춥니다.',
    checks:['두 손잡이의 시작 간격이 선택한 손에 맞음','사용할 저항 설정과 손잡이 고정 상태 확인','손목을 곧게 두고 정한 범위에서 쥐고 천천히 풀기'] },
  { id:'finger-spread', name:'운동 고리로 다섯 손가락 벌리기', english:'Five-finger spread with finger loops',
    purpose:'엄지 포함 다섯 손가락 벌리기', kind:'resistance', sideType:'fingers', equipment:'손가락 운동 고리', units:1, compare:[],
    instructions:'엄지부터 새끼손가락까지 고리에 하나씩 끼우고 정한 만큼 천천히 벌렸다 모읍니다. 통증·저림이 있거나 고리가 조이거나 벗겨지면 멈춥니다.',
    checks:['엄지 포함 다섯 손가락을 각각 끼우는 제품','선택한 손에 고리가 조이거나 벗겨지지 않음','고리 손상과 저항을 확인하고 정한 범위에서 벌렸다 모으기'] },
  { id:'slider-lunge', name:'슬라이더 옆 런지', english:'Lateral lunge with a slider',
    purpose:'한쪽 다리 지지와 옆 이동', kind:'resistance', sideType:'slider', equipment:'슬라이더', units:1, compare:[],
    instructions:'표시한 발을 슬라이더에 올리고 반대 발로 지지합니다. 엉덩이를 뒤로 보내며 표시한 발을 옆으로 밉니다. 지지 무릎은 발 방향으로 두고 발을 다시 모읍니다. 미끄러짐을 조절하기 어려우면 멈춥니다.',
    checks:['슬라이더 사용 면과 바닥 재질이 맞고 옆 공간 확보','반대 발로 지지하고 무릎을 발 방향으로 유지','정한 거리까지 밀었다가 스스로 돌아오기'] },
  { id:'ankle-knee', name:'발목 중량 커프 앉은 무릎 펴기', english:'Seated knee extension with ankle weight',
    purpose:'무릎 펴기', kind:'resistance', sideType:'ankle', equipment:'발목 중량 커프', support:'의자', units:1, compare:[],
    instructions:'의자에 앉아 표시한 발목에 커프 한 개를 고정합니다. 반대 발을 바닥에 둔 채 표시한 다리의 무릎을 천천히 펴서 유지한 뒤 내립니다. 커프가 움직이거나 압박이 불편하면 멈춥니다.',
    checks:['안정된 의자에서 반대 발을 바닥에 지지','선택한 발목에 착용할 커프 한 개의 실제 무게와 고정 상태 확인','앞쪽 공간과 추가 중량을 착용하고 무릎을 펼 범위 확인'] },
  { id:'wrist-shrug', name:'손목 중량 커프 앉아 어깨 올리기', english:'Seated shoulder shrug with wrist weights',
    purpose:'양쪽 어깨 올리기', kind:'resistance', sideType:'wrist', equipment:'손목 중량 커프', support:'의자', units:2, compare:[],
    instructions:'양 손목에 같은 무게의 커프를 하나씩 고정합니다. 의자에 앉아 두 발을 바닥에 놓고 팔을 옆으로 내립니다. 팔꿈치를 편 채 양쪽 어깨를 함께 천천히 올렸다 내립니다. 커프가 밀리면 멈춥니다.',
    checks:['안정된 의자에서 양발 지지와 몸통 유지','두 손목에 착용한 커프의 개당 무게 일치와 체결 상태 확인','팔이 의자에 닿지 않고 팔꿈치를 편 채 양쪽 어깨 올리기'] },
  { id:'block-seat', name:'요가 블록에 앉아 다리 교차 자세 유지', english:'Block-supported easy seated pose',
    purpose:'앉은 자세 유지', kind:'mobility', sideType:'block', equipment:'요가 블록', support:'매트', units:1, compare:[],
    instructions:'매트에 블록의 가장 넓은 면을 대고 양쪽 엉덩이뼈를 받쳐 앉습니다. 정강이를 편하게 교차해 다리를 바닥에 두고 몸통을 세웁니다. 자세를 유지한 뒤 천천히 풉니다. 블록이 기울거나 눌리면 멈춥니다.',
    checks:['바닥에 앉고 일어나기','넓은 면을 아래로 놓았을 때 양쪽 엉덩이뼈를 안정적으로 지지','다리를 무리 없이 교차하고 몸통 세우기'] },
  { id:'strap-leg', name:'누워 요가 스트랩으로 허벅지 뒤 늘리기', english:'Supine hamstring stretch with yoga strap',
    purpose:'허벅지 뒤쪽 늘리기', kind:'mobility', sideType:'strap', equipment:'요가 스트랩', support:'매트', units:1, compare:[],
    instructions:'매트에 바로 누워 표시한 발바닥에 비탄성 스트랩을 걸고 양손으로 잡습니다. 반대 다리는 바닥에 편 채 표시한 다리를 들어 유지한 뒤 천천히 내립니다. 끈이 벗겨지거나 반대 다리가 들리면 멈춥니다.',
    checks:['바닥에 눕고 일어나기','늘어나지 않는 스트랩을 발바닥에 걸고 양손으로 잡기','반대 다리를 바닥에 둔 채 정한 범위까지 다리 들기'] },
  { id:'roller-open', name:'긴 폼롤러에 누워 가슴 펴기', english:'Chest stretch on a long foam roller',
    purpose:'가슴 앞쪽 늘리기', kind:'mobility', sideType:'roller', equipment:'폼롤러', support:'매트', units:1, compare:[],
    instructions:'매트 위에 롤러를 세로로 놓고 머리부터 엉덩이까지 받쳐 눕습니다. 무릎을 세우고 발바닥을 붙입니다. 팔꿈치를 굽힌 채 양팔을 옆으로 벌려 유지한 뒤 돌아옵니다. 롤러가 움직이면 멈춥니다.',
    checks:['바닥에 눕고 일어나기','머리와 엉덩이가 모두 받쳐지는 길이','발로 지지하고 롤러가 구르지 않게 균형 유지','양팔을 벌릴 공간과 어깨 움직임'] },
  { id:'mini-curl', name:'미니짐볼 등 지지 상체 말기', english:'Mini ball supported curl-up',
    purpose:'몸통 굽힘과 폄 조절', kind:'mobility', sideType:'miniBall', equipment:'미니짐볼', support:'매트', units:1, compare:[],
    instructions:'매트에서 등 중간을 공에 기대고 무릎을 세워 발을 골반 너비로 둡니다. 양손으로 머리를 받치고 몸통을 공에 따라 뒤로 폈다가 상체를 말아 돌아옵니다. 공이 밀리면 멈춥니다.',
    checks:['바닥에 앉고 일어나기','공의 손상 여부와 공기압 확인 후 미끄러짐 없이 등 지지','손으로 머리를 받친 채 몸통을 뒤로 펴고 앞으로 굽히기'] },
  { id:'circle-reach', name:'필라테스 링 들고 한 발 뒤로 뻗기', english:'Single-leg forward reach with Pilates ring',
    purpose:'한 발로 균형 유지', kind:'mobility', sideType:'reach', equipment:'필라테스 링', units:1, compare:[],
    instructions:'두 발을 모으고 양손으로 링을 앞으로 듭니다. 표시한 다리를 뒤로 뻗으며 몸통을 앞으로 기울입니다. 균형이 잡힌 범위에서만 팔을 내렸다 돌아옵니다. 흔들리면 두 발을 딛고 멈춥니다.',
    checks:['링 상태와 양손 잡기','손으로 짚지 않고 반대쪽 한 발로 균형 유지','몸통을 앞으로 기울이고 다리를 뒤로 뻗을 공간과 범위'] },
  { id:'yoga-arm', name:'의자 요가링 팔 뒤 늘리기', english:'Seated arm stretch with yoga ring',
    purpose:'위팔 뒤쪽 늘리기', kind:'mobility', sideType:'yogaRing', equipment:'요가링', support:'의자', units:1, compare:[],
    instructions:'안정된 의자에 앉아 표시한 팔을 머리 뒤로 굽혀 팔꿈치에 요가링을 겁니다. 정면을 보고 머리가 앞으로 밀리지 않게 반대 손으로 링을 당겨 유지한 뒤 천천히 풉니다. 팔꿈치가 눌리거나 미끄러지면 멈춥니다.',
    checks:['의자가 밀리지 않고 앉은 자세 유지','팔꿈치에 맞는 곡선형 링과 반대 손으로 잡기','머리 위치를 유지하며 팔을 머리 뒤로 올리기'] },
];
const supervision = ['매번 현장 지도자가 동작을 직접 관찰','한 번에 한 명만 사용하고 다른 사람의 진입 통제'];
export const impactCards: EverydayCard[] = [
  {id:'floor-slam', name:'양손 슬램볼 바닥 내리치기', english:'Two-handed overhead floor slam',
    purpose:'전신 힘 전달과 공 제어', kind:'resistance', sideType:'slam', equipment:'무반발 슬램볼', units:1, compare:[],
    instructions:'양손으로 공을 머리 위에서 앞쪽 바닥에 내리칩니다. 공이 멎으면 무릎과 엉덩이를 굽혀 주우세요. 공이 튀거나 사람이 들어오거나 아프면 멈추세요.',
    checks:[...supervision,'제조사가 바닥 슬램용 무반발 제품으로 명시','공 표면과 봉합부에 손상이나 미끄러짐 없음',
      '시설에서 해당 바닥에 이 공의 충격 허용','머리 위와 공이 떨어지고 구르는 구역까지 비움','준비운동 후 이 무게로 양손 들기와 회수를 통증 없이 제어']},
  {id:'jump-stick', name:'제자리 양발 점프 후 멈추기', english:'Two-foot jump and stick',
    purpose:'양발 착지 제어', kind:'resistance', sideType:'jump', equipment:'맨몸', units:0, compare:[],
    instructions:'정한 범위에서 양발로 제자리에서 뛰고 두 발로 동시에 부드럽게 착지합니다. 무릎을 발끝 방향으로 굽히고 엉덩이를 낮춰 균형을 잡습니다. 통증이 생기거나 휘청이거나 착지 제어가 어려워지면 중단하세요.',
    checks:[...supervision,'바닥이 평평하고 안정적이며 미끄럽지 않고 충격을 흡수','머리 위와 착지 지점 주변에 장애물 없음',
      '점프 허용 범위를 확인하고 준비운동 실시','통증이나 부종 없이 양발 착지와 멈추기를 직접 확인']},
];
const suspensionChecks=[...supervision,'이 모델의 실내 시설 사용과 해당 회원의 하중 조건 확인',
  '시설 점검 기록과 제조사 지침에 맞는 전용 고정점·연결 방식',
  '줄·손잡이·연결부에 마모나 손상, 날카로운 접촉면 없음',
  '매회 시작 전 지도자가 연결과 하중을 점검하고 흔들리면 중지하기로 함',
  '발이 미끄러지지 않고 기울이고 돌아올 공간 확보',
  '양손으로 잡고 양발을 바닥에 둔 채 이 설정에서 몸통과 줄의 장력 제어'];
export const suspensionCards: EverydayCard[] = [
  {id:'suspension-row', name:'서스펜션 양손 로우', english:'Standing suspension low row',
    purpose:'상체 당기기', kind:'resistance', sideType:'suspensionRow', equipment:trainer, support:anchor, units:1, compare:[],
    instructions:'고정점을 보고 양손으로 잡아 뒤로 기울입니다. 몸을 곧게 유지하며 손잡이를 갈비뼈 쪽으로 당겼다가 천천히 돌아옵니다.',
    checks:[...suspensionChecks,'고정점을 보고 뒤로 기울여 당기기 확인']},
  {id:'suspension-press', name:'서스펜션 체스트 프레스', english:'Standing suspension chest press',
    purpose:'상체 밀기', kind:'resistance', sideType:'suspensionPress', equipment:trainer, support:anchor, units:1, compare:[],
    instructions:'고정점을 등지고 양손으로 잡아 앞으로 기울입니다. 몸을 곧게 유지하며 가슴을 손 사이로 내렸다가 밀어 돌아옵니다.',
    checks:[...suspensionChecks,'고정점을 등지고 줄이 팔에 쓸리지 않게 밀기 확인']},
];
export const facilityCards: EverydayCard[] = [
  {id:facilities.cane.id,name:'한점 지팡이 동반 직선 보행',english:'Accompanied straight walk with a fitted cane',purpose:'맞춤 보조기 보행',
    kind:'mobility',sideType:'cane',equipment:facilities.cane.equipment,units:1,compare:[],
    instructions:'동반자와 함께 확인한 지지 방법으로 출발해 표시선에서 멈춥니다.',
    checks:['전문가가 개인에게 맞춘 지팡이와 높이·사용 측 확인','해당 회원의 지지 범위와 체중 부하 및 보행 방법 확인',
      '손잡이·잠금과 고무 팁 마모 여부 및 신발 확인','평탄하고 건조한 실내 직선 통로와 쉴 곳 확보',
      '동반자가 매번 곁에서 필요한 보조를 제공할 수 있음','정지와 쉬는 위치 및 다음 출발점 이동 지원 확인']},
  {id:facilities.water.id,name:'수중 난간 잡고 앞으로 걷기',english:'Supervised forward pool walk',purpose:'물속에서 걷기',
    kind:'mobility',sideType:'water',equipment:facilities.water.equipment,units:1,compare:[],
    instructions:'발을 바닥에 딛고 표시선까지 앞으로 걸은 뒤 멈춥니다.',
    checks:['개별 수중 활동과 수심 범위 허용 확인','당일 풀 이용 조건과 이용자 상태를 매번 재확인하기로 함',
      '실내 풀의 지정 구간 전체에 고정 난간과 일정한 수심 확보','입수와 퇴수 경로 및 필요한 도움 확보',
      '머리를 물 밖에 두고 발을 바닥에 딛고 정지 가능','수중 활동 지도자가 매회 곁에서 보조',
      '시설의 구조 인력과 비상 대응 절차 확인','멈출 위치와 다음 출발점까지 이동 방법 확인']},

  {id:facilities.dome.id,name:'BOSU 돔 양발 서기',english:'Supported dome stance',purpose:'양발 균형 유지',
    kind:'mobility',sideType:'dome',equipment:facilities.dome.equipment,support:'난간',units:1,compare:[],
    instructions:'지도자가 곁에 있을 때 난간을 잡고 돔에 오릅니다. 정한 간격으로 서서 유지한 뒤 난간을 잡은 채 내려옵니다.',
    checks:['매회 지도자가 곁에서 직접 보조','제품 설명서와 회원의 사용·하중 조건 대조','돔이 위로 향하고 공기 주입 상태와 손상 여부 점검',
      '평평하고 건조한 바닥과 주변 여유 공간 확보','오르고 내릴 때까지 양손으로 고정 난간을 잡을 수 있음','눈을 뜨고 정한 간격으로 양발 지지와 내려오기 확인']},
];
export const manualCards: EverydayCard[] = [
  ...facilityCards,
  ...suspensionCards,
  ...impactCards,
  ...communityCards,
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
export const supportFor = (id:string) => everyday(id)?.support ?? (everyday(id)?.seat ? '의자' : id==='bench-row' ? '벤치' : undefined);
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
export const inventoryHint = '회원 정보에서 장소별 장비 관리를 시작한 뒤 장소를 확인하세요. 도구를 쓰면 규격과 수량도 등록하세요.';
export const timingHint = '직접 입력한 총시간에는 준비·전환과 휴식이 포함됩니다. 나머지는 운동 전환 30초와 휴식을 더하고 저항운동은 반복당 3초로 계산합니다.';

export const sideTimingHint = '실행량을 나누어 적은 운동은 입력한 동작·유지·휴식·준비·이동·보조 시간을 더합니다. 동시 동작은 한 번만 셉니다.';
