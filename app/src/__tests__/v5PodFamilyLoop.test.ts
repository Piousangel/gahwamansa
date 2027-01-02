declare const __dirname: string;
const fs: {
  readdirSync(p: string): string[];
  readFileSync(p: string, e: 'utf8'): string;
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

import React from 'react';
import {StyleSheet} from 'react-native';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {
  ALL_GAHWA_EDGE_ERROR_CODES,
  GAHWA_EDGE_DEFENSE_MATRIX,
  MANUAL_RETRY_LABEL_KO,
  MIN_REQUIRED_VOICE_STORAGE_BYTES,
  SEASONAL_CAMELLIA_SEALS,
  WARM_CHECKIN_TEMPLATES,
  WeeklyMemoryPostcardView,
  buildWeeklyFamilyPostcard,
  checkStorageHeadroom,
  classifyRawErrorToEdgeCode,
  coalesceOvernightCarryovers,
  computeExponentialBackoffMs,
  containsSensitivePiiOrToken,
  createDuplicateTapGuard,
  createMemoryZeroLossStorage,
  createQuietNightCheckInScheduler,
  createZeroLossVoiceQueue,
  getEdgeDefenseGuide,
  hasGuiltOrRoboticTone,
  hasTechnicalJargonInUserCopy,
  isQuietNightWindow,
  resolveLowSpecFallbackProfile,
  resolveNextAllowedDeliveryTime,
  resolvePostcardSeason,
  scheduleFamilyCheckInNotification,
  shareWeeklyFamilyPostcard,
} from '../v5/family-loop';

const FAMILY_LOOP_DIR = path.resolve(__dirname, '../v5/family-loop');

describe('v5 Pod G-S6: 야간무방해 알림 · 0유실 오프라인 큐 · 주간 추억 엽서 · G-E01~E10 방어 매트릭스', () => {
  describe('1. 야간 무방해 가족 안부 알림 스케줄러 (21:00~08:00 엄격 보호 → 다음 날 08:30 이월)', () => {
    test('21:00~07:59 구간은 즉시 발송을 금지하고 다음 아침 08:30으로 자동 이월하며 08:00~20:59는 즉시 허용한다', () => {
      const beforeQuiet = new Date(2027, 0, 2, 20, 59, 0);
      expect(isQuietNightWindow(beforeQuiet)).toBe(false);
      expect(resolveNextAllowedDeliveryTime(beforeQuiet).deferred).toBe(false);

      const atNightStart = new Date(2027, 0, 2, 21, 0, 0);
      expect(isQuietNightWindow(atNightStart)).toBe(true);
      const from21 = resolveNextAllowedDeliveryTime(atNightStart);
      expect(from21.deferred).toBe(true);
      expect(from21.reason).toBe('quiet_night_carryover_0830');
      expect(from21.deliverAt.getFullYear()).toBe(2027);
      expect(from21.deliverAt.getMonth()).toBe(0);
      expect(from21.deliverAt.getDate()).toBe(3);
      expect(from21.deliverAt.getHours()).toBe(8);
      expect(from21.deliverAt.getMinutes()).toBe(30);

      const lateNight = new Date(2027, 0, 3, 2, 40, 0);
      expect(isQuietNightWindow(lateNight)).toBe(true);
      const from0240 = resolveNextAllowedDeliveryTime(lateNight);
      expect(from0240.deferred).toBe(true);
      expect(from0240.deliverAt.getDate()).toBe(3);
      expect(from0240.deliverAt.getHours()).toBe(8);
      expect(from0240.deliverAt.getMinutes()).toBe(30);

      const beforeWake = new Date(2027, 0, 3, 7, 59, 0);
      expect(isQuietNightWindow(beforeWake)).toBe(true);
      expect(resolveNextAllowedDeliveryTime(beforeWake).deliverAt.getHours()).toBe(8);
      expect(resolveNextAllowedDeliveryTime(beforeWake).deliverAt.getMinutes()).toBe(30);

      const morningOpen = new Date(2027, 0, 3, 8, 0, 0);
      expect(isQuietNightWindow(morningOpen)).toBe(false);
      expect(resolveNextAllowedDeliveryTime(morningOpen).deferred).toBe(false);
    });

    test('야간 구간 peekDue는 항상 빈 배열을 반환하며, 밤사이 여러 건의 안부는 아침 08:30에 따뜻한 1통으로 합쳐진다', () => {
      const scheduler = createQuietNightCheckInScheduler();
      const first = scheduler.schedule({
        id: 'n1',
        requestedAt: new Date(2027, 0, 2, 22, 10, 0),
        senderName: '큰딸 지현',
      });
      const second = scheduler.schedule({
        id: 'n2',
        requestedAt: new Date(2027, 0, 3, 1, 25, 0),
        senderName: '작은아들 민수',
      });

      expect(first.deliveryStatus).toBe('deferred_to_0830');
      expect(second.deliveryStatus).toBe('deferred_to_0830');

      // 새벽 03:00 및 아침 07:50에는 절대 알림 발송 0건
      expect(scheduler.peekDue(new Date(2027, 0, 3, 3, 0, 0))).toEqual([]);
      expect(scheduler.peekDue(new Date(2027, 0, 3, 7, 50, 0))).toEqual([]);

      // 아침 08:30이 되면 2건이 따뜻한 1통의 아침 안부로 정돈되어 전달
      const dueAt0830 = scheduler.peekDue(new Date(2027, 0, 3, 8, 30, 0));
      expect(dueAt0830).toHaveLength(1);
      expect(dueAt0830[0].mergedCount).toBe(2);
      expect(dueAt0830[0].originalIds).toEqual(['n1', 'n2']);
      expect(hasGuiltOrRoboticTone(dueAt0830[0].title)).toBe(false);
      expect(hasGuiltOrRoboticTone(dueAt0830[0].body)).toBe(false);

      // 명시적 병합 헬퍼 검증
      const coalesced = coalesceOvernightCarryovers([first, second]);
      expect(coalesced).toHaveLength(1);
      expect(coalesced[0].mergedCount).toBe(2);
    });

    test('모든 안부 알림 템플릿과 생성 문구는 죄책감·재촉·기계어·영어 기술용어가 0건이다', () => {
      for (const tpl of WARM_CHECKIN_TEMPLATES) {
        expect(tpl.guiltFree).toBe(true);
        expect(tpl.naggingFree).toBe(true);
        expect(hasGuiltOrRoboticTone(tpl.title)).toBe(false);
        expect(hasGuiltOrRoboticTone(tpl.body)).toBe(false);
      }

      // 재촉/영어 문자열이 외부 입력으로 들어와도 따뜻한 기본 문구로 안전 폴백
      const sanitized = scheduleFamilyCheckInNotification({
        requestedAt: new Date(2027, 0, 2, 14, 0, 0),
        senderName: 'SystemBot',
        customWarmLine: '빨리 지금 당장 확인하세요 HTTP error',
      });
      expect(sanitized.senderLabel).toBe('우리 가족');
      expect(hasGuiltOrRoboticTone(sanitized.body)).toBe(false);
    });
  });

  describe('2. 0-유실 오프라인 목소리 녹음 자동 재전송 큐 (지수 백오프 · 멱등성 · 절대 미삭제)', () => {
    test('오프라인 저장 → 앱 재시작 복원 → 온라인 복귀 자동 업로드 및 idempotencyKey 중복 전송 0건을 보장한다', async () => {
      const storage = createMemoryZeroLossStorage();
      let online = false;
      let clockMs = 1_700_000_000_000;

      const queueA = createZeroLossVoiceQueue({
        storage,
        isOnline: () => online,
        now: () => clockMs,
      });

      const uploadedKeys: string[] = [];
      const uploader = async (
        _record: unknown,
        ctx: {readonly idempotencyKey: string; readonly attempt: number},
      ) => {
        uploadedKeys.push(ctx.idempotencyKey);
      };

      const enqueued = await queueA.enqueue(
        {
          id: 'voice-01',
          promptId: 'rem-01-first-paycheck',
          audioUri: 'file:///docs/voice-01.m4a',
          durationSec: 75, // 60초 상한 자동 클램핑 검증
          recordedAtIso: '2027-01-02T10:00:00.000Z',
          idempotencyKey: 'idem-voice-01',
        },
        uploader,
      );

      expect(enqueued.outcome).toBe('queued_offline');
      expect(enqueued.record.durationSec).toBe(60);
      expect(uploadedKeys).toEqual([]);

      // 앱 재시작 시뮬레이션: 같은 storage로 새 큐 인스턴스 생성
      const queueB = createZeroLossVoiceQueue({
        storage,
        isOnline: () => online,
        now: () => clockMs,
      });
      const preservedBeforeOnline = await queueB.listPreserved();
      expect(preservedBeforeOnline).toHaveLength(1);
      expect(preservedBeforeOnline[0].audioUri).toBe('file:///docs/voice-01.m4a');

      // 온라인 복귀 후 자동 업로드
      online = true;
      clockMs += 5_000;
      const restored = await queueB.handleNetworkRestored(uploader, clockMs);
      expect(restored.sentIds).toEqual(['voice-01']);
      expect(restored.preservedCount).toBe(0);
      expect(uploadedKeys).toEqual(['idem-voice-01']);

      // 같은 idempotencyKey 재전송 시도 → 중복 업로드 0건
      const duplicate = await queueB.enqueue(
        {
          id: 'voice-01-dup',
          promptId: 'rem-01-first-paycheck',
          audioUri: 'file:///docs/voice-01.m4a',
          durationSec: 42,
          recordedAtIso: '2027-01-02T10:00:00.000Z',
          idempotencyKey: 'idem-voice-01',
        },
        uploader,
      );
      expect(duplicate.outcome).toBe('deduplicated_already_sent');
      expect(uploadedKeys).toEqual(['idem-voice-01']);
    });

    test('지수 백오프를 준수하며, 최대 재시도 초과 시에도 절대 삭제하지 않고 "다시 보내기" 상태로 보존한 뒤 수동 재전송에 성공한다', async () => {
      expect(computeExponentialBackoffMs(1)).toBe(2_000);
      expect(computeExponentialBackoffMs(2)).toBe(4_000);
      expect(computeExponentialBackoffMs(3)).toBe(8_000);
      expect(computeExponentialBackoffMs(10)).toBe(60_000);

      const storage = createMemoryZeroLossStorage();
      let clockMs = 1_700_000_000_000;
      const queue = createZeroLossVoiceQueue({
        storage,
        isOnline: () => true,
        now: () => clockMs,
        backoff: {baseDelayMs: 2_000, maxDelayMs: 16_000, maxAutoRetries: 3},
      });

      const alwaysFail = async () => {
        throw new Error('weak_signal');
      };

      // 1차 시도 실패 → 2초 뒤 재시도 예약
      const first = await queue.enqueue(
        {
          id: 'voice-weak-signal',
          promptId: 'rem-03-spring-picnic',
          audioUri: 'file:///docs/voice-weak.m4a',
          durationSec: 38,
          recordedAtIso: '2027-01-02T11:00:00.000Z',
          idempotencyKey: 'idem-weak-01',
        },
        alwaysFail,
      );
      expect(first.outcome).toBe('queued_offline');
      expect(first.record.attemptCount).toBe(1);
      expect(first.record.nextRetryAtMs).toBe(clockMs + 2_000);

      // 백오프 경과 전(+1초) flush는 스킵되어야 함
      const tooEarly = await queue.flush(alwaysFail, {nowMs: clockMs + 1_000});
      expect(tooEarly.skippedBackoffIds).toEqual(['voice-weak-signal']);

      // 2차 시도 실패(+2초) → 4초 뒤 재시도 예약
      clockMs += 2_000;
      await queue.flush(alwaysFail, {nowMs: clockMs});
      const afterSecond = await queue.listPreserved();
      expect(afterSecond[0].attemptCount).toBe(2);
      expect(afterSecond[0].nextRetryAtMs).toBe(clockMs + 4_000);

      // 3차 시도 실패(+4초) → 최대 재시도(3회) 초과 → 삭제하지 않고 '다시 보내기' 보존!
      clockMs += 4_000;
      const exhausted = await queue.flush(alwaysFail, {nowMs: clockMs});
      expect(exhausted.movedToManualRetryIds).toEqual(['voice-weak-signal']);
      expect(exhausted.preservedCount).toBe(1);

      const manualItems = await queue.listManualRetryItems();
      expect(manualItems).toHaveLength(1);
      expect(manualItems[0].status).toBe('manual_retry_needed');
      expect(manualItems[0].manualRetryLabel).toBe(MANUAL_RETRY_LABEL_KO);
      expect(manualItems[0].audioUri).toBe('file:///docs/voice-weak.m4a');
      expect(manualItems[0].preservedForever).toBe(true);

      const summary = await queue.getSummary();
      expect(summary.manualRetryCount).toBe(1);
      expect(summary.totalPreservedCount).toBe(1);
      expect(summary.bannerMessageKo).toContain('다시 보내기');

      // 사용자가 "다시 보내기" 버튼으로 수동 재전송 → 동일 idempotencyKey로 업로드 성공
      const seenKeys: string[] = [];
      const manualSuccess = await queue.retryManualItem(
        'voice-weak-signal',
        async (_rec, ctx) => {
          seenKeys.push(ctx.idempotencyKey);
        },
        clockMs + 10_000,
      );
      expect(manualSuccess.sentIds).toEqual(['voice-weak-signal']);
      expect(manualSuccess.preservedCount).toBe(0);
      expect(seenKeys).toEqual(['idem-weak-01']);
    });
  });

  describe('3. 1탭 "이번 주 가족 목소리 추억 엽서" 공유 카드 & PII/토큰 0건 검증', () => {
    test('계절 동백 낙관 4계절과 전화번호·이메일·JWT·Bearer 토큰 자동 차단을 보장한다', async () => {
      expect(resolvePostcardSeason(new Date(2027, 3, 15))).toBe('spring');
      expect(resolvePostcardSeason(new Date(2027, 6, 15))).toBe('summer');
      expect(resolvePostcardSeason(new Date(2027, 9, 15))).toBe('autumn');
      expect(resolvePostcardSeason(new Date(2027, 0, 2))).toBe('winter');
      expect(SEASONAL_CAMELLIA_SEALS.winter.paperBgHex).toBe('#F5EFE6');
      expect(SEASONAL_CAMELLIA_SEALS.winter.camelliaHex).toBe('#B84A39');
      expect(SEASONAL_CAMELLIA_SEALS.winter.inkHex).toBe('#241F1C');
      expect(SEASONAL_CAMELLIA_SEALS.winter.pineHex).toBe('#3B4A34');

      const card = buildWeeklyFamilyPostcard({
        familyName: '김씨네 010-1234-5678',
        weekLabelKo: '1월 첫째 주',
        parentVoiceCount: 4,
        childVoiceCount: 5,
        totalDurationSec: 215,
        warmHighlightQuote:
          '오늘 눈이 참 곱게 왔어 연락처 01098765432 test@example.com Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456 https://api.gahwa.kr/v1?token=secret123',
        referenceDate: new Date(2027, 0, 2),
      });

      expect(card.totalVoiceCount).toBe(9);
      expect(card.totalDurationLabelKo).toBe('총 3분 35초의 목소리');
      expect(card.seal.season).toBe('winter');
      expect(containsSensitivePiiOrToken(card.familyNameKo)).toBe(false);
      expect(containsSensitivePiiOrToken(card.warmHighlightQuoteKo)).toBe(false);
      expect(containsSensitivePiiOrToken(card.sharePayload.message)).toBe(false);
      expect(card.sharePayload.message).not.toContain('010-1234-5678');
      expect(card.sharePayload.message).not.toContain('01098765432');
      expect(card.sharePayload.message).not.toContain('test@example.com');
      expect(card.sharePayload.message).not.toContain('eyJhbGci');
      expect(card.sharePayload.message).not.toContain('secret123');

      const sharedPayloads: Array<{title?: string; message: string}> = [];
      const shareResult = await shareWeeklyFamilyPostcard(card, async payload => {
        sharedPayloads.push(payload);
        return {action: 'sharedAction'};
      });
      expect(shareResult.status).toBe('shared');
      expect(sharedPayloads).toHaveLength(1);
      expect(containsSensitivePiiOrToken(sharedPayloads[0].message)).toBe(false);
    });

    test('WeeklyMemoryPostcardView는 2.0x 큰 글씨와 56dp+ 1탭 공유 버튼을 깨짐 없이 렌더링하고 안전 공유를 실행한다', async () => {
      const dimSpy = jest
        .spyOn(require('react-native'), 'useWindowDimensions')
        .mockReturnValue({width: 360, height: 780, scale: 2.625, fontScale: 2.0});

      const shareMock = jest.fn(async () => ({action: 'sharedAction'}));
      const onShared = jest.fn();

      try {
        const {getByTestId, getByText} = render(
          React.createElement(WeeklyMemoryPostcardView, {
            input: {
              familyName: '우리 가족',
              weekLabelKo: '1월 첫째 주',
              parentVoiceCount: 3,
              childVoiceCount: 4,
              totalDurationSec: 185,
              warmHighlightQuote: '목소리 들으니 오늘 하루가 참 든든하구나',
              season: 'winter',
            },
            shareBridge: shareMock,
            onShared,
          }),
        );

        expect(getByTestId('weekly-memory-postcard-view')).toBeTruthy();
        expect(getByTestId('weekly-postcard-camellia-seal')).toBeTruthy();
        expect(getByText('7통')).toBeTruthy();

        const headerStyle = StyleSheet.flatten(
          getByTestId('weekly-postcard-header-row').props.style,
        );
        expect(headerStyle.flexDirection).toBe('column');

        const shareBtn = getByTestId('weekly-postcard-share-btn');
        const shareBtnStyle = StyleSheet.flatten(shareBtn.props.style);
        expect(shareBtnStyle.minHeight).toBeGreaterThanOrEqual(56);
        expect(shareBtnStyle.height).toBeUndefined();

        const titleNode = getByTestId('weekly-postcard-title');
        const titleStyle = StyleSheet.flatten(titleNode.props.style);
        expect(titleStyle.lineHeight).toBeUndefined();
        expect(titleNode.props.numberOfLines).toBeUndefined();

        fireEvent.press(shareBtn);
        await waitFor(() => {
          expect(shareMock).toHaveBeenCalledTimes(1);
          expect(onShared).toHaveBeenCalledTimes(1);
        });
        expect(getByTestId('weekly-postcard-feedback')).toBeTruthy();
      } finally {
        dimSpy.mockRestore();
      }
    });
  });

  describe('4. G-E01~G-E10 10대 예외 완전 방어 매트릭스 (영어 에러코드·기술용어 0건)', () => {
    test('G-E01~G-E10 10종 모두 쉬운 한국어 안내와 복구 액션 코드를 갖추며 영어 에러코드/기술용어 노출이 0건이다', () => {
      expect(ALL_GAHWA_EDGE_ERROR_CODES).toEqual([
        'G-E01',
        'G-E02',
        'G-E03',
        'G-E04',
        'G-E05',
        'G-E06',
        'G-E07',
        'G-E08',
        'G-E09',
        'G-E10',
      ]);

      for (const code of ALL_GAHWA_EDGE_ERROR_CODES) {
        const guide = getEdgeDefenseGuide(code);
        expect(guide).toBe(GAHWA_EDGE_DEFENSE_MATRIX[code]);
        expect(guide.code).toBe(code);
        expect(guide.preservesUserData).toBe(true);
        expect(guide.blocksParentFlow).toBe(false);
        expect(guide.primaryActionCode.length).toBeGreaterThan(0);

        const userFacingTexts = [
          guide.titleKo,
          guide.bodyKo,
          guide.primaryActionLabelKo,
          ...(guide.secondaryActionLabelKo ? [guide.secondaryActionLabelKo] : []),
        ];

        for (const copy of userFacingTexts) {
          expect(copy.trim().length).toBeGreaterThan(0);
          expect(hasTechnicalJargonInUserCopy(copy)).toBe(false);
          expect(copy).not.toMatch(/[A-Za-z]/);
          expect(copy).not.toContain(code);
        }
      }
    });

    test('저수준 예외 분류기·저장공간 사전 감지(G-E06)·중복 탭 가드(G-E08)·저사양 폴백(G-E10)이 정확히 동작한다', () => {
      expect(classifyRawErrorToEdgeCode({kind: 'offline'})).toBe('G-E01');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'RECORD_AUDIO permission denied'})).toBe('G-E02');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'max_duration 60s limit reached'})).toBe('G-E03');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'invite code expired'})).toBe('G-E04');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'phone_call audio session interrupted'})).toBe('G-E05');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'ENOSPC no space left on storage'})).toBe('G-E06');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'offline queue retry limit reached'})).toBe('G-E07');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'duplicate submit double tap'})).toBe('G-E08');
      expect(classifyRawErrorToEdgeCode({httpStatus: 401, rawMessage: 'jwt token expired'})).toBe('G-E09');
      expect(classifyRawErrorToEdgeCode({rawMessage: 'low memory OOM device'})).toBe('G-E10');

      // G-E06 저장공간 부족 사전 감지
      const lowSpace = checkStorageHeadroom(MIN_REQUIRED_VOICE_STORAGE_BYTES - 1);
      expect(lowSpace.ok).toBe(false);
      expect(lowSpace.edgeGuide?.code).toBe('G-E06');
      expect(checkStorageHeadroom(MIN_REQUIRED_VOICE_STORAGE_BYTES * 2).ok).toBe(true);

      // G-E08 중복 탭 전송 방지
      const guard = createDuplicateTapGuard(1_500);
      expect(guard.tryAcquire('send-voice', 10_000).allowed).toBe(true);
      const blocked = guard.tryAcquire('send-voice', 10_500);
      expect(blocked.allowed).toBe(false);
      expect(blocked.edgeGuide?.code).toBe('G-E08');
      expect(guard.tryAcquire('send-voice', 12_000).allowed).toBe(true);

      // G-E10 저사양 기기 안전 폴백
      const lite = resolveLowSpecFallbackProfile({totalMemoryMb: 2048});
      expect(lite.liteModeActive).toBe(true);
      expect(lite.disableHeavyTransitions).toBe(true);
      expect(lite.edgeGuide?.code).toBe('G-E10');
      expect(resolveLowSpecFallbackProfile({totalMemoryMb: 6144}).liteModeActive).toBe(false);
    });
  });

  describe('5. ParentStack 무결제·무치매진단·무상업 정적 가드', () => {
    test('app/src/v5/family-loop/ 전체 파일에 결제·구독·업그레이드·치매·StoreKit·RevenueCat 문자열이 0건이다', () => {
      const FORBIDDEN_PARENT_LITERALS = [
        '₩2,900',
        '₩24,900',
        '결제',
        '구독',
        '업그레이드',
        '치매',
        '유료',
        '가격',
        '진단',
        '잠금 해제',
        'Sign in with Apple',
        'StoreKit',
        'RevenueCat',
      ];

      const files = fs
        .readdirSync(FAMILY_LOOP_DIR)
        .filter(name => /\.tsx?$/.test(name));
      expect(files.length).toBeGreaterThanOrEqual(6);

      const violations: string[] = [];
      for (const file of files) {
        const content = fs.readFileSync(path.join(FAMILY_LOOP_DIR, file), 'utf8');
        for (const forbidden of FORBIDDEN_PARENT_LITERALS) {
          if (content.includes(forbidden)) {
            violations.push(`${file}:${forbidden}`);
          }
        }
      }
      expect(violations).toEqual([]);
    });
  });
});
