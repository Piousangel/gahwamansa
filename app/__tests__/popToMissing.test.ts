// D-07(기기 대기열): "popTo 대상이 스택에 없을 때" — 단계 화면·기록·연결 화면이 popTo('CourseHome') 으로 코스 홈에 돌아간다.
// 알림·재설정 등으로 코스 홈이 스택에 없을 때도 빈 화면·크래시 없이 지금 화면이 코스 홈으로 바뀌어야 한다.
// 이 동작은 React Navigation 7 StackRouter 의 것이라(routers 7.6.6 POP_TO: 없으면 지금 화면을 빼고 새로 넣음),
// 라이브러리를 올리다 바뀌면 여기서 알 수 있게 라우터 수준에서 고정한다.
import {StackActions, StackRouter} from '@react-navigation/native';

const routeNames = ['Connect', 'CourseHome', 'SundayInterview', 'ParentSettings'];
const routeParamList = {Connect: undefined, CourseHome: undefined, SundayInterview: undefined, ParentSettings: undefined};
const router = StackRouter({});
const options = {routeNames, routeParamList, routeGetIdList: {}};

function stackOf(...names: string[]) {
  let s = router.getInitialState({...options, routeNames: [names[0], ...routeNames.filter(n => n !== names[0])]});
  for (const name of names.slice(1)) {
    s = router.getStateForAction(s, StackActions.push(name), options) as typeof s;
  }
  return s;
}

test('가족 액자(CourseHome)가 스택에 있으면 그 위 화면을 모두 걷어 내고 같은 화면으로 돌아간다(다시 마운트하지 않음)', () => {
  const s = stackOf('CourseHome', 'ParentSettings', 'Connect');
  const home = s.routes[0].key;
  const next = router.getStateForAction(s, StackActions.popTo('CourseHome'), options);
  expect(next?.routes.map(r => r.name)).toEqual(['CourseHome']);
  expect(next?.routes[0].key).toBe(home);
  expect(next?.index).toBe(0);
});

test('가족 액자(CourseHome)가 스택에 없으면 지금 화면이 가족 액자로 바뀐다(빈 화면·처리 안 됨 없음)', () => {
  const s = stackOf('SundayInterview');
  const next = router.getStateForAction(s, StackActions.popTo('CourseHome'), options);
  expect(next).not.toBeNull();
  expect(next?.routes.map(r => r.name)).toEqual(['CourseHome']);
  expect(next?.index).toBe(0);
});

test('아래에 다른 화면이 있고 가족 액자만 없으면 그 화면은 남기고 맨 위만 가족 액자로 바꾼다', () => {
  const s = stackOf('Connect', 'SundayInterview');
  const next = router.getStateForAction(s, StackActions.popTo('CourseHome'), options);
  expect(next?.routes.map(r => r.name)).toEqual(['Connect', 'CourseHome']);
  expect(next?.index).toBe(1);
});
