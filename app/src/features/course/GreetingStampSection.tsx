// B-4 어르신 홈 3분 놀이 ③: 오늘 인사 도장 꾹 (30일치 정품 JSON stampSummaries 연동).
// - 포레스트 #14532D 3D 도장 연출 + 햅틱 피드백 + 로컬 공유 저장소(자녀 홈 상태 배지 즉시 연동).
// - ParentStack 전용: 결제·광고·유료 참조 0%.
import React, {useMemo, useSyncExternalStore} from 'react';
import {copy} from '../../copy/copy';
import {ELDER_PRIMARY_STAMP_IDS, getStampSummary, type GahwaStampId} from '../../shared/gahwaContentPack';
import {getTodayGreetingStamp, setTodayGreetingStamp, subscribeGreetingStamp} from '../../shared/greetingStampStore';
import {GreetingStampCard} from '../../ui/ds';
import {hapticConfirm} from '../../ui/haptic';
import {kstYmd} from './stamps';

const c = copy.course;

export function GreetingStampSection({
  testID = 'course-greeting-stamp',
  shared = false,
}: {
  testID?: string;
  shared?: boolean;
}) {
  const today = kstYmd();
  const selectedId = useSyncExternalStore(
    subscribeGreetingStamp,
    () => getTodayGreetingStamp(today),
    () => getTodayGreetingStamp(today),
  );

  const options = useMemo(
    () =>
      ELDER_PRIMARY_STAMP_IDS.map(id => {
        const s = getStampSummary(id);
        return {
          id: s.stampId,
          label: s.seniorButtonLabel,
          confirmMessage: s.seniorConfirmMessage,
        };
      }),
    [],
  );

  return (
    <GreetingStampCard
      testID={testID}
      title={c.stamp_card_title}
      subtitle={c.stamp_card_sub}
      options={options}
      selectedId={selectedId}
      sharedNote={shared ? c.shared_just_now : null}
      onSelect={id => {
        hapticConfirm();
        setTodayGreetingStamp(today, id as GahwaStampId);
      }}
    />
  );
}
