/**
 * 가화만사성 v5.0 종이 일력 조용한 안부 체크인 저장소.
 * - 오늘 날짜를 찢는 행동 1회만으로 조용한 안부 타임스탬프({ dateKey, tornAtIso })를 멱등 기록한다.
 * - 독촉 푸시 0% (pushNagging: false, silentCheckin: true).
 */
import {defaultStore} from '../../lib/kvStore';

export interface DailyCheckinRecord {
  readonly dateKey: string;
  readonly tornAtIso: string;
  readonly silentCheckin: true;
  readonly pushNagging: false;
}

export interface CheckinStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface SeasonalGreeting {
  readonly seasonLabel: string;
  readonly greetingText: string;
  readonly studioAudioUri: string;
}

const STORAGE_PREFIX = 'gahwa:v5:daily_checkin:';

export function formatDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatWeekdayKo(date: Date = new Date()): string {
  const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'] as const;
  return days[date.getDay()] ?? '오늘';
}

export const DAILY_GREETING_CLIPS: readonly SeasonalGreeting[] = [
  {
    seasonLabel: '봄날 한지 일력',
    greetingText: '어머니, 봄바람처럼 포근하고 상쾌한 아침이에요',
    studioAudioUri: 'v5_greeting_spring_morning.m4a',
  },
  {
    seasonLabel: '여름 한지 일력',
    greetingText: '어머니, 시원한 물 한 잔으로 건강하게 시작하는 아침이에요',
    studioAudioUri: 'v5_greeting_summer_morning.m4a',
  },
  {
    seasonLabel: '가을 한지 일력',
    greetingText: '어머니, 맑은 가을 하늘처럼 평안하고 기분 좋은 아침이에요',
    studioAudioUri: 'v5_greeting_autumn_morning.m4a',
  },
  {
    seasonLabel: '겨울 한지 일력',
    greetingText: '어머니, 따뜻한 차 한 잔과 함께 포근한 아침 맞이하세요',
    studioAudioUri: 'v5_greeting_winter_morning.m4a',
  },
  {
    seasonLabel: '오후 안부 인사',
    greetingText: '어머니, 포근한 오후예요. 잠깐 기지개 한 번 켜시고 물도 한 모금 드세요.',
    studioAudioUri: 'v5_greeting_afternoon_warm.m4a',
  },
  {
    seasonLabel: '저녁 안부 인사',
    greetingText: '어머니, 오늘 하루도 참 수고 많으셨어요. 편안하고 따뜻한 저녁 보내세요.',
    studioAudioUri: 'v5_greeting_evening_rest.m4a',
  },
] as const;

export function getSeasonalMorningGreeting(date: Date = new Date()): SeasonalGreeting {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) {
    return DAILY_GREETING_CLIPS[0];
  }
  if (month >= 6 && month <= 8) {
    return DAILY_GREETING_CLIPS[1];
  }
  if (month >= 9 && month <= 11) {
    return DAILY_GREETING_CLIPS[2];
  }
  return DAILY_GREETING_CLIPS[3];
}

/**
 * 시간대별 6종 보이스팩 인사 클립 선택:
 * - 오전(00:00~11:59): 계절별 아침 인사 (greet_01..04)
 * - 오후(12:00~17:59): 오후 안부 인사 (greet_05)
 * - 저녁(18:00~23:59): 저녁 안부 인사 (greet_06)
 */
export function getDailyGreetingForTime(date: Date = new Date()): SeasonalGreeting {
  const hour = date.getHours();
  if (hour >= 18) {
    return DAILY_GREETING_CLIPS[5];
  }
  if (hour >= 12) {
    return DAILY_GREETING_CLIPS[4];
  }
  return getSeasonalMorningGreeting(date);
}

export const defaultCheckinStorage: CheckinStorage = {
  getItem: key => defaultStore().getItem(key),
  setItem: (key, value) => defaultStore().setItem(key, value),
};

export function createMemoryCheckinStorage(): CheckinStorage {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
  };
}

function isValidRecord(value: unknown, expectedDateKey: string): value is DailyCheckinRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    obj.dateKey === expectedDateKey &&
    typeof obj.tornAtIso === 'string' &&
    obj.tornAtIso.length > 0 &&
    obj.silentCheckin === true &&
    obj.pushNagging === false
  );
}

export async function loadDailyCheckin(
  storage: CheckinStorage = defaultCheckinStorage,
  date: Date = new Date(),
): Promise<DailyCheckinRecord | null> {
  const dateKey = formatDateKey(date);
  try {
    const raw = await storage.getItem(`${STORAGE_PREFIX}${dateKey}`);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isValidRecord(parsed, dateKey) ? parsed : null;
  } catch {
    return null;
  }
}

export async function recordDailyTearOff(
  storage: CheckinStorage = defaultCheckinStorage,
  date: Date = new Date(),
): Promise<{readonly created: boolean; readonly record: DailyCheckinRecord}> {
  const existing = await loadDailyCheckin(storage, date);
  if (existing) {
    return {created: false, record: existing};
  }
  const dateKey = formatDateKey(date);
  const record: DailyCheckinRecord = {
    dateKey,
    tornAtIso: date.toISOString(),
    silentCheckin: true,
    pushNagging: false,
  };
  await storage.setItem(`${STORAGE_PREFIX}${dateKey}`, JSON.stringify(record));
  return {created: true, record};
}
