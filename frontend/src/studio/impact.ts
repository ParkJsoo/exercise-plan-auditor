import type { SideType } from './sideDose';

// Recognize a bounded set of movement descriptions, never infer consent or a dose.
export const impactQuestions = {
  jump:'점프 · 양발 착지 방식 확인',
  slam:'투척 · 바닥 슬램 여부 확인',
  outside:'점프·투척 변형 · 지원 범위 밖',
};
export const impactLimit='제자리 맨몸 양발 점프 후 멈추기와 무반발 슬램볼 양손 바닥 내리치기만 지원합니다. 다른 동작은 실행 목록에서 제외하세요.';

export function impactVariant(value:string, selected?:'jump'|'slam') {
  const key=value.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'')
    .replace(/벽에서떨어[진져]|최대한(?=조용|부드럽|천천히)/g,'')
    .replace(/(?:연속점프|반동점프|점프|투척|던지기?|슬램볼?|패스|반동|중량|덤벨|바벨|박스|한발|공전달|받기)(?:는|를|은|을)?(?:사용|추가)?(?:없이|없는|없음|금지|제외|불가|생략|하지않|하지마|지않|지마|안함|대신)/g,'');
  const jump=selected==='jump' || /점프|점핑|jump|뛰어오르/.test(key);
  const slam=selected==='slam' || /슬램|slam|투척|던[지져짐진질집졌]|throw|월볼|wallball|패스|(?:공|볼)(?:을)?전달|(?:공|볼).{0,32}내리치/.test(key);
  if (!jump && !slam) return;
  if (jump && slam || key.includes('지원범위밖')) return 'outside';
  if (jump) return /박스|스텝|한발|한쪽발|외발|드롭|반동|연속|한다리|최대|덤벨|바벨|중량|메디[슨신]볼|[0-9](kg|킬로)|box|drop|singleleg|weighted|depth|rebound|멀리뛰|옆으로/.test(key) ? 'outside' : 'jump';
  return /스쿼트|squat|벽|패스|파트너|회전|월볼|리바운드|받기|(?:공|볼)(?:을)?전달|wall|partner|pass|rebound|rotational/.test(key) ? 'outside' : 'slam';
}

// A method or load can contradict a card even if its title is unchanged.
export function impactMismatch(type:SideType|undefined, value:string) {
  const expected=type==='jump' || type==='slam' ? type : undefined;
  return impactVariant(value,expected)!==expected;
}
export const impactCorrection='점프·투척 방식과 선택한 동작이 다릅니다. 수행 설명과 부하를 대조하고 해당 운동 카드를 선택하세요.';
