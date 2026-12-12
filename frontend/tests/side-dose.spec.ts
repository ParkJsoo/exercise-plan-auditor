import {expect,test} from '@playwright/test';
import {measureDose,secondsLabel,type SideDose} from '../src/studio/sideDose';
const row={sets:2,reps:8,hold:1};
const pair:SideDose={mode:'leftFirst',left:row,right:row,motion:2,rest:15,transition:10,assistance:5};

test('측별 계산은 순차·동시 수행과 유지·세트 사이 휴식·전환을 구분한다',()=>{
  expect(measureDose('wall',pair)).toMatchObject({seconds:141,sets:4,count:32,breakdown:{active:64,hold:32,rest:30}});
  const both:SideDose={...pair,mode:'together',left:undefined,right:undefined,both:row};
  expect(measureDose('wall',both)).toMatchObject({seconds:78,sets:2,count:16,breakdown:{active:32,hold:16,rest:15}});
  for (const type of ['knee','steps','row'] as const)
    expect(measureDose(type,both).issues[0].status).toBe('unsupported');
  expect(measureDose('wall',{...both,left:row}).issues[0].status).toBe('conflict');
});
test('측별 계산은 방향별 다른 걸음 수와 순서를 보존하고 45분에서 1초 초과를 반올림하지 않는다',()=>{
  const d:SideDose={...pair,mode:'rightFirst',right:{sets:1,reps:6,hold:0},transition:2620};
  const result=measureDose('steps',d);
  expect(result.summary).toBe('오른쪽 방향 1세트 × 6걸음\n왼쪽 방향 2세트 × 8걸음');
  expect(result).toMatchObject({seconds:2700,sets:3,count:22});
  expect(secondsLabel(result.seconds!)).toBe('45분');
  expect(secondsLabel(measureDose('steps',{...d,assistance:6}).seconds!)).toBe('45분 1초');
});
test('측별 계산은 누락·0·음수·소수 및 계산 범위 초과를 구분한다',()=>{
  for (const key of ['motion','rest','transition','assistance'] as const) {
    const result=measureDose('row',{...pair,[key]:null});
    expect(result.seconds).toBeNull();
    expect(result.issues).toContainEqual(expect.objectContaining({field:key,status:'unknown'}));
    expect(measureDose('row',{...pair,[key]:0}).seconds===null).toBe(key==='motion');
  }
  for(const hold of [null,-1,0.5]) expect(measureDose('knee',{...pair,left:{...row,hold}}).seconds).toBeNull();
  expect(measureDose('row',{...pair,mode:undefined}).seconds).toBeNull();
  expect(measureDose('row',{...pair,right:{...row,reps:Number.MAX_SAFE_INTEGER}}).seconds).toBeNull();
});

test('좌우 운동 · 한쪽마다 한 세트라면 좌우 전환 중의 휴식을 세트 사이 휴식으로 중복 표시하지 않는다',async()=>{
  const {sideMovement}=await import('../src/studio/sideMovement');
  const one={sets:1,reps:5,hold:0};
  const d={...pair,left:one,right:one,rest:60,transition:0,assistance:0};
  const invalid=sideMovement('knee',d);
  expect(invalid.seconds).toBeNull();
  expect(invalid.issues).toContainEqual(expect.objectContaining({field:'rest',status:'conflict'}));
  expect(sideMovement('knee',{...d,rest:0,transition:60})).toMatchObject({seconds:80,rest:'없음'});
});
