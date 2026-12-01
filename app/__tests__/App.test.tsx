import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders correctly', async () => {
  let root: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(() => {
    root = ReactTestRenderer.create(<App />);
  });
  // 대기열 76: 언마운트하지 않으면 앱이 붙은 채로 남아 react-navigation useLinking 의 진짜 1초 타이머가 워커 종료를 붙잡았다
  // (이 파일은 짧아서 워커의 마지막 스위트가 되기 쉽고, jest-worker 는 종료를 500ms만 기다린다 → 'A worker process has failed to exit gracefully').
  // 언마운트하면 그 효과의 정리 함수가 타이머를 지운다
  await ReactTestRenderer.act(() => {
    root?.unmount();
  });
});
