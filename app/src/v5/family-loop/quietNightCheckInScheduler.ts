/**
 * 가화만사성 v5.0 가족 안부 알림 스케줄러 (야간 무방해 21:00~08:00 엄격 보호).
 * - 어르신 수면 시간(21:00 ~ 다음 날 08:00 직전)에는 어떠한 안부 알림도 즉시 발송하지 않고
 *   다음 아침 08:30으로 자동 이월한다.
 * - 죄책감·재촉·기계어·영어 기술용어·상업 문구 0%의 다정한 한국어 안부 문구만 사용한다.
 */

export const QUIET_NIGHT_START_HOUR = 21;
export const QUIET_NIGHT_END_HOUR = 8;
export const QUIET_NIGHT_CARRYOVER_HOUR = 8;
export const QUIET_NIGHT_CARRYOVER_MINUTE = 30;

export type CheckInSlot = 'morning' | 'afternoon' | 'evening' | 'overnight_carryover';

export interface QuietNightPolicy {
  readonly quietStartHour: number;
  readonly quietEndHour: number;
  readonly carryoverHour: number;
  readonly carryoverMinute: number;
}

export const DEFAULT_QUIET_NIGHT_POLICY: QuietNightPolicy = {
  quietStartHour: QUIET_NIGHT_START_HOUR,
  quietEndHour: QUIET_NIGHT_END_HOUR,
  carryoverHour: QUIET_NIGHT_CARRYOVER_HOUR,
  carryoverMinute: QUIET_NIGHT_CARRYOVER_MINUTE,
} as const;

export interface WarmCheckInTemplate {
  readonly id: string;
  readonly slot: CheckInSlot;
  readonly title: string;
  readonly body: string;
  readonly voiceClipCategory: 'greet_01' | 'greet_05' | 'greet_06';
  readonly guiltFree: true;
  readonly naggingFree: true;
}

export const WARM_CHECKIN_TEMPLATES: readonly WarmCheckInTemplate[] = [
  {
    id: 'checkin-morning-warm',
    slot: 'morning',
    title: '포근한 아침 인사드려요',
    body: '따뜻한 물 한 잔 드시고 천천히 하루를 열어보세요. 오늘도 평안하시길 바라요.',
    voiceClipCategory: 'greet_01',
    guiltFree: true,
    naggingFree: true,
  },
  {
    id: 'checkin-afternoon-gentle',
    slot: 'afternoon',
    title: '포근한 오후 안부 전해요',
    body: '잠시 어깨 한 번 펴시고, 생각날 때 가족 소식을 천천히 둘러보셔도 좋아요.',
    voiceClipCategory: 'greet_05',
    guiltFree: true,
    naggingFree: true,
  },
  {
    id: 'checkin-evening-rest',
    slot: 'evening',
    title: '오늘 하루도 참 고생 많으셨어요',
    body: '따끈한 저녁 드시고 편안하게 쉬세요. 내일 아침 또 다정히 인사드릴게요.',
    voiceClipCategory: 'greet_06',
    guiltFree: true,
    naggingFree: true,
  },
  {
    id: 'checkin-overnight-carryover',
    slot: 'overnight_carryover',
    title: '간밤에 푹 주무셨나요',
    body: '밤사이 가족이 남긴 따뜻한 안부가 아침 햇살과 함께 조용히 도착했어요.',
    voiceClipCategory: 'greet_01',
    guiltFree: true,
    naggingFree: true,
  },
] as const;

const GUILT_NAGGING_OR_ROBOTIC_PATTERNS: readonly RegExp[] = [
  /왜\s*안/,
  /아직도/,
  /빨리/,
  /지금\s*당장/,
  /미응답/,
  /미확인/,
  /독촉/,
  /경고/,
  /실패/,
  /오류/,
  /에러/,
  /시스템/,
  /푸시/,
  /알림\s*권한/,
  /[A-Za-z]{2,}/,
];

export function hasGuiltOrRoboticTone(text: string): boolean {
  return GUILT_NAGGING_OR_ROBOTIC_PATTERNS.some(pattern => pattern.test(text));
}

export function isQuietNightWindow(
  date: Date,
  policy: QuietNightPolicy = DEFAULT_QUIET_NIGHT_POLICY,
): boolean {
  const hour = date.getHours();
  if (policy.quietStartHour > policy.quietEndHour) {
    return hour >= policy.quietStartHour || hour < policy.quietEndHour;
  }
  return hour >= policy.quietStartHour && hour < policy.quietEndHour;
}

export interface DeliveryTimeResolution {
  readonly deliverAt: Date;
  readonly deferred: boolean;
  readonly reason: 'immediate' | 'quiet_night_carryover_0830';
}

/**
 * 요청 시각이 야간 무방해 구간(21:00~08:00)이면 다음 아침 08:30:00.000으로 이월한다.
 * - 21:00 ~ 23:59 → 다음 날 08:30
 * - 00:00 ~ 07:59 → 당일 아침 08:30
 * - 08:00 ~ 20:59 → 즉시 발송 허용
 */
export function resolveNextAllowedDeliveryTime(
  requestedAt: Date,
  policy: QuietNightPolicy = DEFAULT_QUIET_NIGHT_POLICY,
): DeliveryTimeResolution {
  const requestedCopy = new Date(requestedAt.getTime());
  if (!isQuietNightWindow(requestedCopy, policy)) {
    return {
      deliverAt: requestedCopy,
      deferred: false,
      reason: 'immediate',
    };
  }

  const dayOffset = requestedCopy.getHours() >= policy.quietStartHour ? 1 : 0;
  const carryover = new Date(
    requestedCopy.getFullYear(),
    requestedCopy.getMonth(),
    requestedCopy.getDate() + dayOffset,
    policy.carryoverHour,
    policy.carryoverMinute,
    0,
    0,
  );

  return {
    deliverAt: carryover,
    deferred: true,
    reason: 'quiet_night_carryover_0830',
  };
}

export function selectWarmCheckInTemplate(
  date: Date,
  deferredByQuietNight: boolean,
): WarmCheckInTemplate {
  if (deferredByQuietNight) {
    return WARM_CHECKIN_TEMPLATES[3];
  }
  const hour = date.getHours();
  if (hour < 12) {
    return WARM_CHECKIN_TEMPLATES[0];
  }
  if (hour < 18) {
    return WARM_CHECKIN_TEMPLATES[1];
  }
  return WARM_CHECKIN_TEMPLATES[2];
}

export interface ScheduleCheckInInput {
  readonly id?: string;
  readonly requestedAt: Date;
  readonly senderName?: string;
  readonly customWarmLine?: string;
  readonly policy?: QuietNightPolicy;
}

export interface ScheduledCheckInNotification {
  readonly id: string;
  readonly requestedAtIso: string;
  readonly scheduledForIso: string;
  readonly scheduledForMs: number;
  readonly deferredByQuietNight: boolean;
  readonly deliveryStatus: 'deliver_now' | 'deferred_to_0830';
  readonly slot: CheckInSlot;
  readonly title: string;
  readonly body: string;
  readonly senderLabel: string;
  readonly silentDuringNight: true;
  readonly mergedCount: number;
  readonly originalIds: readonly string[];
}

function sanitizeSenderLabel(senderName?: string): string {
  const trimmed = senderName?.trim() ?? '';
  if (!trimmed || hasGuiltOrRoboticTone(trimmed)) {
    return '우리 가족';
  }
  return trimmed;
}

function formatDayStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function scheduleFamilyCheckInNotification(
  input: ScheduleCheckInInput,
): ScheduledCheckInNotification {
  const policy = input.policy ?? DEFAULT_QUIET_NIGHT_POLICY;
  const resolution = resolveNextAllowedDeliveryTime(input.requestedAt, policy);
  const template = selectWarmCheckInTemplate(resolution.deliverAt, resolution.deferred);
  const senderLabel = sanitizeSenderLabel(input.senderName);
  const safeCustomLine =
    input.customWarmLine && !hasGuiltOrRoboticTone(input.customWarmLine.trim())
      ? input.customWarmLine.trim()
      : null;

  const id =
    input.id?.trim() ||
    `checkin-${formatDayStamp(resolution.deliverAt)}-${resolution.deliverAt.getTime()}`;

  const body = safeCustomLine
    ? `${senderLabel}의 안부가 도착했어요. ${safeCustomLine}`
    : resolution.deferred
      ? `${senderLabel}이 간밤에 남긴 따뜻한 안부가 아침 햇살과 함께 도착했어요.`
      : template.body;

  return {
    id,
    requestedAtIso: input.requestedAt.toISOString(),
    scheduledForIso: resolution.deliverAt.toISOString(),
    scheduledForMs: resolution.deliverAt.getTime(),
    deferredByQuietNight: resolution.deferred,
    deliveryStatus: resolution.deferred ? 'deferred_to_0830' : 'deliver_now',
    slot: template.slot,
    title: template.title,
    body,
    senderLabel,
    silentDuringNight: true,
    mergedCount: 1,
    originalIds: [id],
  };
}

/**
 * 밤사이 여러 건의 안부가 이월된 경우 아침 08:30에 알림이 한꺼번에 울려 어르신이 놀라지 않도록
 * 같은 아침 이월 건을 따뜻한 1통의 아침 안부로 정돈한다.
 */
export function coalesceOvernightCarryovers(
  items: readonly ScheduledCheckInNotification[],
): readonly ScheduledCheckInNotification[] {
  const result: ScheduledCheckInNotification[] = [];
  const carryoverBuckets = new Map<number, ScheduledCheckInNotification[]>();

  for (const item of items) {
    if (!item.deferredByQuietNight) {
      result.push(item);
      continue;
    }
    const existing = carryoverBuckets.get(item.scheduledForMs) ?? [];
    existing.push(item);
    carryoverBuckets.set(item.scheduledForMs, existing);
  }

  for (const group of carryoverBuckets.values()) {
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }
    const first = group[0];
    const senders = Array.from(new Set(group.map(item => item.senderLabel)));
    const senderSummary =
      senders.length === 1 ? senders[0] : `${senders[0]} 외 가족들`;
    result.push({
      ...first,
      senderLabel: senderSummary,
      title: '간밤에 푹 주무셨나요',
      body: `${senderSummary}이 밤사이 남긴 따뜻한 안부 ${group.length}통이 아침 햇살과 함께 도착했어요.`,
      mergedCount: group.length,
      originalIds: group.flatMap(item => item.originalIds),
    });
  }

  return result.sort((a, b) => a.scheduledForMs - b.scheduledForMs);
}

export interface QuietNightCheckInScheduler {
  schedule(input: ScheduleCheckInInput): ScheduledCheckInNotification;
  peekDue(now: Date): readonly ScheduledCheckInNotification[];
  markDelivered(id: string): void;
  listPending(): readonly ScheduledCheckInNotification[];
}

export function createQuietNightCheckInScheduler(
  policy: QuietNightPolicy = DEFAULT_QUIET_NIGHT_POLICY,
): QuietNightCheckInScheduler {
  const pending = new Map<string, ScheduledCheckInNotification>();

  return {
    schedule(input: ScheduleCheckInInput): ScheduledCheckInNotification {
      const scheduled = scheduleFamilyCheckInNotification({
        ...input,
        policy: input.policy ?? policy,
      });
      pending.set(scheduled.id, scheduled);
      return scheduled;
    },

    peekDue(now: Date): readonly ScheduledCheckInNotification[] {
      // 야간 무방해 구간에는 어떤 경우에도 즉시 발송 목록을 내보내지 않는다.
      if (isQuietNightWindow(now, policy)) {
        return [];
      }
      const nowMs = now.getTime();
      const due = Array.from(pending.values()).filter(
        item => item.scheduledForMs <= nowMs,
      );
      return coalesceOvernightCarryovers(due);
    },

    markDelivered(id: string): void {
      pending.delete(id);
    },

    listPending(): readonly ScheduledCheckInNotification[] {
      return Array.from(pending.values()).sort(
        (a, b) => a.scheduledForMs - b.scheduledForMs,
      );
    },
  };
}
