// KST 기준 날짜 유틸 (구형 stamps.ts · localStamps.ts 에서 날짜 함수만 안전 이관).
const DAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'] as const;
const kst = (now: Date) => new Date(now.getTime() + 9 * 3600e3);

export function kstDateLine(now: Date = new Date()): string {
  const d = kst(now);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${DAYS[d.getUTCDay()]}`;
}

export function historyDateLabel(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${DAYS[d.getUTCDay()]}`;
}

export function kstDayOfMonth(now: Date = new Date()): number {
  return kst(now).getUTCDate();
}

export function kstYmd(now: Date = new Date()): string {
  return kst(now).toISOString().slice(0, 10);
}

export const kstDate = kstYmd;

export function kstWeekdayIndex(now: Date = new Date()): number {
  return (kst(now).getUTCDay() + 6) % 7;
}

export function kstWeekStart(now: Date = new Date()): string {
  const d = kst(now);
  return new Date(d.getTime() - kstWeekdayIndex(now) * 86400e3).toISOString().slice(0, 10);
}

export function kstClockLabel(now: Date = new Date()): string {
  const d = kst(now);
  const hour24 = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const period = hour24 < 12 ? '오전' : '오후';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${period} ${hour12}:${String(minute).padStart(2, '0')}`;
}

/** Apple StandBy 야간 숙면 보호 시간대 (KST 23:00 ~ 06:30) */
export function isKstNightQuietHour(now: Date = new Date()): boolean {
  const d = kst(now);
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  return hour >= 23 || hour < 6 || (hour === 6 && minute < 30);
}
