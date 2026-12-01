/* eslint-env jest */
// 3단계 코스(사진 → 고르기 → 낱말)를 전제로 쓴 화면 시험을 3단계 경로에 고정한다.
// 스위치 fiveSteps 는 기본 켬(오너 승인 O-11)이고 fake 서버는 0061·0067 표지를 주므로, 그대로 두면 4단계로 돈다.
// 3단계 경로(스위치 끔 = 서버 표지 없음과 같은 화면 — fiveStepsActive 한 곳)에서 단언을 그대로 지키게 파일 맨 위에서 부른다.
// 기본 켬 + 표지 유무(3단계 폴백·4단계)는 __tests__/fiveStepsOff.test.tsx 가 고정한다. 새 시험은 되도록 4단계(기본)로 쓴다.
import {resetFeaturesForTest, setFeature} from '../src/lib/features';

export function pinThreeStepCourse() {
  beforeEach(() => {
    setFeature('fiveSteps', false);
  });
  afterEach(() => {
    resetFeaturesForTest();
  });
}
