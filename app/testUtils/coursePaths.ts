/* eslint-env jest */
// 같은 시험을 두 코스 경로로 돈다(#312 리뷰 L3): 출시 기본값인 4단계(스위치 기본 켬 + fake 서버의 0061·0067 표지)와 3단계(스위치 끔 고정).
// 3단계만 전제로 쓴 스모크·복원력 시험이 출시 기본값이 아닌 길만 돌던 빈칸을 메운다. 단언은 단계 수에 달린 곳만 path 로 바꾼다.
//   describe.each(COURSE_PATHS)('$name', path => { useCoursePath(path); ... })
import {screen, waitFor} from '@testing-library/react-native';
import {isFeatureOn, resetFeaturesForTest, setFeature} from '../src/lib/features';
import type {StepName} from '../src/features/types';
import {press, pressCourseNext} from './flow';

export type CoursePath = {
  name: string;
  steps: 3 | 4;
  /** '둘 중 고르기' 앞에 끝내는 단계(4단계는 ② 떠올려 보기가 끼어 있다) */
  beforeQuestion: StepName[];
  /** 마지막 단계(낱말 쓰기) 앞에 끝내는 단계 전부 */
  beforeLast: StepName[];
};

export const COURSE_PATHS: CoursePath[] = [
  {name: '3단계(스위치 끔 고정)', steps: 3, beforeQuestion: ['photo'], beforeLast: ['photo', 'question']},
  {name: '4단계(출시 기본값, 0061·0067 표지)', steps: 4, beforeQuestion: ['photo', 'recall'], beforeLast: ['photo', 'recall', 'question']},
];

export function useCoursePath(path: CoursePath) {
  beforeEach(() => {
    if (path.steps === 3) {
      setFeature('fiveSteps', false);
    } else {
      // 4단계는 아무것도 바꾸지 않은 기본값 그대로여야 한다(기본 켬 O-11)
      expect(isFeatureOn('fiveSteps')).toBe(true);
    }
  });
  afterEach(() => {
    resetFeaturesForTest();
  });
}

/** 사진 보기를 마치고 코스 홈에 돌아온 뒤: 4단계면 ② 떠올려 보기를 넘어가 '둘 중 고르기' 차례로 만든다 */
export async function skipRecallIfFour(path: CoursePath) {
  if (path.steps === 3) {
    return;
  }
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('recall-question'));
  await press('오늘은 넘어갈게요');
  await waitFor(() => screen.getByTestId('date-line'));
}
