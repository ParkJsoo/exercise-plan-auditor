import { cane,pool, dome, facilityChoices } from './facility';
import { anchor, mounts, trainer } from './suspension';

// Settings for one equipment specification. Never infer resistance from a colour.
export type ToolSettings = {
  caneMark?:string; caneHand?:string; handleCm?:number|null;
  poolLane?:string; depthCm?:number|null;
  domeModel?:string; surface?:string;
  trainerModel?:string; anchorSite?:string; anchorMount?:string; anchorRecord?:string;
  padWidth?:number|null; padDepth?:number|null; padThickness?:number|null;
  gripSpan?:string; gripGrade?:string;
  fingerSize?:string; fingerGrade?:string;
  sliderSurface?:string;
  blockCm?:number|null; strapCm?:number|null;
  rollerCm?:number|null; miniBallCm?:number|null;
  puttyGrade?: string;
  loopGrade?: string; flatGrade?: string; tubeGrade?: string;
  bandGrade?: string; bandAnchor?: string;
  stepCm?: number | null; stepSupport?: string;
  ballKg?: number | null; barKg?: number | null;
};
export const TOOL_LABELS = {
  caneMark:'개인용 지팡이 표식',caneHand:'지팡이 잡는 손',handleCm:'손잡이 높이 (cm)',
  poolLane:'풀 구간 이름',depthCm:'구간 수심 (cm)',
  domeModel:'균형기구 모델',surface:'위로 향한 면',
  trainerModel:'서스펜션 제품 모델', anchorSite:'시설 내 고정점 위치·번호', anchorMount:'전용 고정점 연결 방식', anchorRecord:'시설 점검 근거 (내부 기록)',
  padWidth:'패드 가로 (cm)', padDepth:'패드 세로 (cm)', padThickness:'패드 두께 (cm)',
  gripSpan:'악력기 시작 간격 (단계 또는 길이와 단위)', gripGrade:'악력기 사용할 저항 설정',
  fingerSize:'손가락 고리 크기 (제품 표기)', fingerGrade:'손가락 고리 저항 등급',
  sliderSurface:'슬라이더 사용 면과 바닥 재질',
  blockCm:'요가 블록의 넓은 면을 바닥에 놓은 높이 (cm)', strapCm:'요가 스트랩 전체 길이 (cm)',
  rollerCm:'폼롤러 길이 (cm)', miniBallCm:'미니짐볼 지름 (cm)',
  puttyGrade: '치료용 퍼티 저항·제품 등급',
  loopGrade: '미니 루프 저항·제품 등급',
  flatGrade: '평밴드 저항·제품 등급', tubeGrade: '튜빙 저항·제품 등급',
  bandGrade: '밴드 저항·제품 등급', bandAnchor: '밴드 고정 위치·방법',
  stepCm: '스텝박스 높이 (cm)', stepSupport: '지지 방법 (없으면 무지지)',
  ballKg: '메디슨볼 무게 (kg)', barKg: '바 포함 총중량 (kg)',
} satisfies Record<keyof ToolSettings, string>;
export type ToolKey = keyof ToolSettings;
export function toolKeys(equipment: string): ToolKey[] {
  switch (equipment) {
    case cane: return ['caneMark','caneHand','handleCm'];
    case pool: return ['poolLane','depthCm'];
    case dome: return ['domeModel','surface'];
    case trainer: return ['trainerModel'];
    case anchor: return ['anchorSite','anchorMount','anchorRecord'];
    case '밸런스 패드': return ['padWidth','padDepth','padThickness'];
    case '악력기': return ['gripSpan','gripGrade'];
    case '손가락 운동 고리': return ['fingerSize','fingerGrade'];
    case '슬라이더': return ['sliderSurface'];
    case '요가 블록': return ['blockCm'];
    case '요가 스트랩': return ['strapCm'];
    case '폼롤러': return ['rollerCm'];
    case '미니짐볼': return ['miniBallCm'];
    case '치료용 퍼티': return ['puttyGrade'];
    case '미니 루프': return ['loopGrade'];
    case '평밴드': return ['flatGrade'];
    case '튜빙 밴드': return ['tubeGrade'];
    case '밴드': return ['bandGrade', 'bandAnchor'];
    case '스텝박스': return ['stepCm', 'stepSupport'];
    case '메디슨볼': return ['ballKg'];
    case '바벨': return ['barKg'];
    default: return [];
  }
}
export const isNumericToolKey = (key: ToolKey) => key==='handleCm' || key==='depthCm' || key==='padWidth' || key==='padDepth' || key==='padThickness' || key==='blockCm' || key==='strapCm' || key==='rollerCm' || key==='miniBallCm' || key === 'stepCm' || key === 'ballKg' || key === 'barKg';
// A dial's adjustment range does not specify the setting for this hand.
export function gripRange(value?:string) {
  return /\d\s*(?:kgf?|lbs?|mm|cm|단계|칸|킬로그램|파운드)?\s*(?:[-~〜–—−]|부터|에서|to)\s*\d/i.test(value?.normalize('NFKC') ?? '');
}
export function missingSettings(equipment: string, settings?: ToolSettings) {
  return toolKeys(equipment).filter(key => {
    const value = settings?.[key];
    if (key in facilityChoices) return !facilityChoices[key as keyof typeof facilityChoices].includes(String(value));
    if (key==='anchorMount' && !mounts.includes(String(value))) return true;
    if ((key==='gripGrade' || key==='gripSpan') && typeof value==='string' && gripRange(value)) return true;
    return isNumericToolKey(key) ? typeof value !== 'number' || !Number.isFinite(value) || value <= 0
      : typeof value !== 'string' || unresolved(value);
  });
}
export function settingsFor(equipment: string, settings?: ToolSettings): ToolSettings | undefined {
  const keys = toolKeys(equipment);
  if (!keys.length || !settings) return undefined;
  return Object.fromEntries(keys.filter(k => settings[k] != null).map(k => [k, settings[k]]));
}
export function differentSettings(equipment: string, planned?: ToolSettings, available?: ToolSettings) {
  return toolKeys(equipment).filter(key => planned?.[key] !== available?.[key]);
}
export function setupLabel(equipment: string, settings?: ToolSettings): string {
  if (!settings || missingSettings(equipment, settings).length) return '';
  switch (equipment) {
    case cane: return settings.caneMark+' · '+settings.caneHand+' · 손잡이 높이 '+settings.handleCm+' cm';
    case pool: return settings.poolLane+' · 수심 '+settings.depthCm+' cm';
    case dome: return settings.domeModel+' · '+settings.surface;
    case trainer: return settings.trainerModel!;
    // Inspection evidence stays in local records, never in the member-facing label.
    case anchor: return settings.anchorSite+' · '+settings.anchorMount;
    case '밸런스 패드': return '가로 '+settings.padWidth+' × 세로 '+settings.padDepth+' cm · 두께 '+settings.padThickness+' cm';
    case '악력기': return '시작 간격 '+settings.gripSpan+' · 저항 설정 '+settings.gripGrade;
    case '손가락 운동 고리': return '크기 '+settings.fingerSize+' · 저항 등급 '+settings.fingerGrade;
    case '슬라이더': return '사용 면과 바닥 '+settings.sliderSurface;
    case '요가 블록': return '넓은 면 아래 · 높이 '+settings.blockCm+' cm';
    case '요가 스트랩': return '전체 길이 '+settings.strapCm+' cm';
    case '폼롤러': return '길이 '+settings.rollerCm+' cm';
    case '미니짐볼': return '지름 '+settings.miniBallCm+' cm';
    case '밴드': return `저항 ${settings.bandGrade} · 고정 ${settings.bandAnchor}`;
    case '치료용 퍼티': return '퍼티 저항 ' + settings.puttyGrade;
    case '미니 루프': return '저항 ' + settings.loopGrade;
    case '평밴드': return '저항 ' + settings.flatGrade;
    case '튜빙 밴드': return '저항 ' + settings.tubeGrade;
    case '스텝박스': return `높이 ${settings.stepCm} cm · 지지 방법 ${settings.stepSupport}`;
    case '메디슨볼': return `공 ${settings.ballKg} kg`;
    case '바벨': return `바 포함 ${settings.barKg} kg`;
    default: return '';
  }
}

// Recognize explicit unanswered/deferred values only. This is not free-text medical interpretation.
export function unresolved(value: string): boolean {
  const text = value.trim().replace(/[.。!]+$/, '').trim();
  return !text || /^(?:아직\s*)?(?:미정|미확인|미결정|모름|알\s*수\s*없음|불명|보류|확인\s*필요|해당\s*없음|TBD|unknown|pending|-|\?)$/i.test(text) ||
    /^(?:(?:추후|차후|이후|나중에|다음에)\s*)?(?:(?:전문가|담당자|상담자)(?:가|와|에게|께서)?\s*)?(?:정함|정한다|결정|결정함|확인\s*예정|확인할\s*예정|결정\s*예정|정할\s*예정|확인\s*필요)$/.test(text);
}
