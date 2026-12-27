// 오늘의 인사 도장(GreetingStamp) 로컬 상태 공유 저장소(어르신 홈 1탭 도장 → 자녀 홈 상태 배지 즉시 반영).
// 운영/Staging DB 접촉 0건, 순수 메모리 + 선택 구독 패턴.
import type {GahwaStampId} from './gahwaContentPack';

let currentStamp: {dateKst: string; stampId: GahwaStampId} | null = null;
const listeners = new Set<() => void>();

export function getTodayGreetingStamp(dateKst: string): GahwaStampId | null {
  return currentStamp && currentStamp.dateKst === dateKst ? currentStamp.stampId : null;
}

export function setTodayGreetingStamp(dateKst: string, stampId: GahwaStampId) {
  currentStamp = {dateKst, stampId};
  listeners.forEach(l => l());
}

export function subscribeGreetingStamp(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGreetingStampForTest() {
  currentStamp = null;
  listeners.forEach(l => l());
}
