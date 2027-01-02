/**
 * 가화만사성 v5.0 G-S5 Pod 검증 테스트 (v5PodUi.test.ts).
 * - WCAG AAA(>= 7.0:1) 실측 대비비 검증 (#241F1C on #F5EFE6, #3B4A34 on #F5EFE6 / #FAF6F0 8.81:1)
 * - 어르신 56dp+ 초대형 터치 타깃 & font_scale 2.0 가변 줄높이/패딩(0px 클리핑) 검증
 * - 어르신 UI 금지어(결제/구독/가격/치매/오답경고/영어 기술용어) 0건 & ParentStack 오염 0% 검증
 * - 자녀(ChildStack) 전용 에디토리얼 타임라인 & 10초 가족 초대장 UI 로직 검증
 */
declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

import {
  MIN_SENIOR_BODY_SP,
  MIN_SENIOR_PRIMARY_CTA_DP,
  MIN_SENIOR_TOUCH_DP,
  SENIOR_AAA_COLOR_PAIRS,
  SENIOR_MAX_FONT_SCALE,
  SENIOR_PALETTE,
  WCAG_AAA_MIN_CONTRAST_RATIO,
  auditAllSeniorColorPairs,
  computeContrastRatio,
  computeRelativeLuminance,
  computeSeniorScaledMetrics,
  ensureSeniorTouchTarget,
  parseHexColor,
  shouldStackSeniorHeader,
  validateWcagAaaContrast,
} from '../v5/ui/seniorAccessibilityTokens';
import {SENIOR_PRIMARY_BUTTON_TONES} from '../v5/ui/SeniorPrimaryButton';
import {DEFAULT_SENIOR_BACK_LABEL} from '../v5/ui/SeniorLargeBackHeader';
import {
  CHILD_EDITORIAL_TIMELINE_STACK_SCOPE,
  TIMELINE_KIND_META,
  buildEditorialTimelineSummary,
  formatTimelineDuration,
  type ChildTimelineItem,
} from '../v5/ui/ChildEditorialTimelineCard';
import {
  CHILD_INVITE_SHARE_STACK_SCOPE,
  buildChildInviteCopyPayload,
  buildOneTapSeniorInviteUrl,
  formatInviteCodeDisplay,
  normalizeSixDigitInviteCode,
} from '../v5/ui/ChildInviteShareCard';

const UI_DIR = path.resolve(__dirname, '../v5/ui');

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('G-S5 Pod: 어르신 2.0x 초접근성 + WCAG AAA + 자녀 에디토리얼/초대 UI', () => {
  describe('1. WCAG AAA(>= 7.0:1) 실측 대비비 검증', () => {
    test('핵심 브랜드 색상 쌍(#241F1C on #F5EFE6, #3B4A34 on #F5EFE6 / #FAF6F0 8.81:1)이 WCAG AAA >= 7.0:1을 충족한다', () => {
      expect(WCAG_AAA_MIN_CONTRAST_RATIO).toBe(7.0);
      expect(parseHexColor('#F5EFE6')).toEqual({r: 245, g: 239, b: 230});
      expect(computeRelativeLuminance('#FFFFFF')).toBeCloseTo(1.0, 4);
      expect(computeRelativeLuminance('#000000')).toBeCloseTo(0.0, 4);

      const inkOnHanji = validateWcagAaaContrast('#241F1C', '#F5EFE6');
      expect(inkOnHanji.passesAAA).toBe(true);
      expect(inkOnHanji.ratio).toBeGreaterThanOrEqual(14.0);

      const pineOnHanji = validateWcagAaaContrast('#3B4A34', '#F5EFE6');
      expect(pineOnHanji.passesAAA).toBe(true);
      expect(pineOnHanji.ratio).toBeGreaterThanOrEqual(8.2);

      const pineOnCard = validateWcagAaaContrast('#3B4A34', '#FAF6F0');
      expect(pineOnCard.passesAAA).toBe(true);
      expect(pineOnCard.ratio).toBeCloseTo(8.81, 2);

      const lowContrast = validateWcagAaaContrast('#9A958E', '#F5EFE6');
      expect(lowContrast.passesAAA).toBe(false);
      expect(lowContrast.ratio).toBeLessThan(WCAG_AAA_MIN_CONTRAST_RATIO);
    });

    test('등록된 전체 어르신 색상 쌍과 SeniorPrimaryButton 모든 톤이 WCAG AAA >= 7.0:1을 통과한다', () => {
      const audit = auditAllSeniorColorPairs(SENIOR_AAA_COLOR_PAIRS);
      expect(audit.allPassed).toBe(true);
      for (const item of audit.results) {
        expect(item.ratio).toBeGreaterThanOrEqual(WCAG_AAA_MIN_CONTRAST_RATIO);
      }

      for (const tone of Object.values(SENIOR_PRIMARY_BUTTON_TONES)) {
        const normalRatio = computeContrastRatio(tone.textColor, tone.backgroundColor);
        const pressedRatio = computeContrastRatio(tone.textColor, tone.pressedBackgroundColor);
        expect(normalRatio).toBeGreaterThanOrEqual(WCAG_AAA_MIN_CONTRAST_RATIO);
        expect(pressedRatio).toBeGreaterThanOrEqual(WCAG_AAA_MIN_CONTRAST_RATIO);
      }
    });
  });

  describe('2. 56dp+ 터치 타깃 & font_scale 2.0 가변 줄높이/패딩(0px 클리핑) 검증', () => {
    test('최소 터치 타깃 56dp+ 및 기본 본문 >= 20sp 규격이 강제된다', () => {
      expect(MIN_SENIOR_TOUCH_DP).toBe(56);
      expect(MIN_SENIOR_PRIMARY_CTA_DP).toBeGreaterThanOrEqual(56);
      expect(MIN_SENIOR_BODY_SP).toBeGreaterThanOrEqual(20);
      expect(SENIOR_MAX_FONT_SCALE).toBe(2.0);
      expect(DEFAULT_SENIOR_BACK_LABEL).toBe('← 돌아가기');

      expect(ensureSeniorTouchTarget(44, 44)).toEqual({
        width: 56,
        height: 56,
        minRequired: 56,
        valid: false,
      });
      expect(ensureSeniorTouchTarget(64, 120)).toEqual({
        width: 120,
        height: 64,
        minRequired: 56,
        valid: true,
      });
    });

    test('font_scale 1.0 -> 2.0 스케일 시 줄높이·수직 패딩·최소 터치 높이가 확장되고 0px 클리핑을 보장한다', () => {
      const m1 = computeSeniorScaledMetrics({baseFontSize: 16, fontScale: 1.0});
      const m2 = computeSeniorScaledMetrics({baseFontSize: 20, fontScale: 2.0});
      const mOverflow = computeSeniorScaledMetrics({baseFontSize: 20, fontScale: 3.5});

      // 16sp를 요청해도 어르신 본문 하한 20sp로 안전 보정
      expect(m1.baseFontSize).toBe(20);
      expect(m1.minTouchHeight).toBeGreaterThanOrEqual(56);
      expect(m1.lineHeight).toBeGreaterThanOrEqual(Math.ceil(20 * 1.45));

      // font_scale 2.0 확장
      expect(m2.fontScale).toBe(2.0);
      expect(m2.effectiveFontSize).toBe(40);
      expect(m2.lineHeightRatio).toBeGreaterThan(m1.lineHeightRatio);
      expect(m2.lineHeight).toBeGreaterThan(m1.lineHeight);
      expect(m2.verticalPadding).toBeGreaterThan(m1.verticalPadding);
      expect(m2.minTouchHeight).toBeGreaterThanOrEqual(68);
      expect(m2.allowVerticalWrap).toBe(true);
      expect(m2.maxFontSizeMultiplier).toBe(2.0);

      // 2.0x 상한 클램프
      expect(mOverflow.fontScale).toBe(2.0);

      // 큰 글씨 헤더 세로 전환 기준
      expect(shouldStackSeniorHeader(1.0)).toBe(false);
      expect(shouldStackSeniorHeader(1.4)).toBe(false);
      expect(shouldStackSeniorHeader(1.5)).toBe(true);
      expect(shouldStackSeniorHeader(2.0)).toBe(true);
    });

    test('SeniorPrimaryButton과 SeniorLargeBackHeader 소스에 한 줄 잘림(numberOfLines={1})이 없고 한지/동백 토큰을 사용한다', () => {
      const buttonSrc = fs.readFileSync(path.join(UI_DIR, 'SeniorPrimaryButton.tsx'), 'utf8');
      const headerSrc = fs.readFileSync(path.join(UI_DIR, 'SeniorLargeBackHeader.tsx'), 'utf8');

      expect(buttonSrc).not.toContain('numberOfLines={1}');
      expect(headerSrc).not.toContain('numberOfLines={1}');
      expect(headerSrc).toContain('SENIOR_PALETTE.hanjiBackground');
      expect(headerSrc).toContain('SENIOR_PALETTE.camelliaPoint');
      expect(SENIOR_PALETTE.hanjiBackground).toBe('#F5EFE6');
      expect(SENIOR_PALETTE.camelliaPoint).toBe('#B84A39');
    });
  });

  describe('3. 어르신 UI 금지어 0건 & ParentStack 오염 0% 경계 검증', () => {
    const SENIOR_MODULE_FILES = [
      'seniorAccessibilityTokens.ts',
      'SeniorPrimaryButton.tsx',
      'SeniorLargeBackHeader.tsx',
      'senior.ts',
    ];

    const FORBIDDEN_SENIOR_TERMS = [
      '₩2,900',
      '₩24,900',
      '결제',
      '구독',
      '업그레이드',
      '유료',
      '가격',
      '치매 점수',
      '치매',
      '진단',
      '잠금 해제',
      '오답',
      '틀렸습니다',
      'StoreKit',
      'RevenueCat',
      'Sign in with Apple',
      'Paywall',
      'Subscription',
    ];

    test('어르신 전담 파일 4종에서 결제·구독·가격·진단·오답경고·상업 용어 및 Child 모듈 import가 0건이다', () => {
      const violations: string[] = [];

      for (const fileName of SENIOR_MODULE_FILES) {
        const fullPath = path.join(UI_DIR, fileName);
        expect(fs.existsSync(fullPath)).toBe(true);
        const code = stripComments(fs.readFileSync(fullPath, 'utf8'));

        for (const term of FORBIDDEN_SENIOR_TERMS) {
          if (code.includes(term)) {
            violations.push(`${fileName}:term:${term}`);
          }
        }

        if (/from\s+['"][^'"]*(?:Child|child)['"]/.test(code)) {
          violations.push(`${fileName}:imports-child-module`);
        }
      }

      expect(violations).toEqual([]);
    });

    test('index.ts는 senior.ts와 child.ts를 명확히 분리 re-export한다', () => {
      const indexSrc = fs.readFileSync(path.join(UI_DIR, 'index.ts'), 'utf8');
      expect(indexSrc).toContain("from './senior'");
      expect(indexSrc).toContain("from './child'");
      expect(CHILD_EDITORIAL_TIMELINE_STACK_SCOPE).toBe('ChildStack');
      expect(CHILD_INVITE_SHARE_STACK_SCOPE).toBe('ChildStack');
    });
  });

  describe('4. 자녀(ChildStack) 에디토리얼 타임라인 & 10초 가족 초대장 검증', () => {
    test('ChildEditorialTimelineCard는 4대 부모님 순간(일력·단어톡·60초엽서·사진)을 모두 지원하고 요약을 집계한다', () => {
      expect(Object.keys(TIMELINE_KIND_META).sort()).toEqual([
        'calendar_tear',
        'family_photo',
        'voice_postcard_60s',
        'word_talk_voice',
      ]);
      expect(formatTimelineDuration(42)).toBe('0:42');
      expect(formatTimelineDuration(60)).toBe('1:00');
      expect(formatTimelineDuration(-5)).toBe('0:00');

      const sampleItems: ChildTimelineItem[] = [
        {
          id: 't1',
          kind: 'calendar_tear',
          dateLabel: '1월 2일',
          timeLabel: '오전 8:15',
          parentName: '어머니',
          title: '오늘의 한지 일력을 찢으셨어요',
          archived: false,
        },
        {
          id: 't2',
          kind: 'word_talk_voice',
          dateLabel: '1월 2일',
          timeLabel: '오전 9:10',
          parentName: '어머니',
          title: '손주 요즘 말 낭독 답장',
          wordBadge: '갓생',
          durationSec: 18,
          archived: true,
        },
        {
          id: 't3',
          kind: 'voice_postcard_60s',
          dateLabel: '1월 2일',
          timeLabel: '오후 2:30',
          parentName: '어머니',
          title: '봄날 소풍 추억 엽서',
          durationSec: 58,
          archived: true,
        },
        {
          id: 't4',
          kind: 'family_photo',
          dateLabel: '1월 2일',
          timeLabel: '오후 5:00',
          parentName: '아버지',
          title: '마당 동백꽃 사진',
          photoUri: 'file:///hanji-photo.jpg',
          photoCaption: '햇살이 좋아 한 장 남겼단다',
          archived: false,
        },
      ];

      expect(buildEditorialTimelineSummary(sampleItems)).toEqual({
        totalCount: 4,
        calendarCount: 1,
        wordVoiceCount: 1,
        postcardCount: 1,
        photoCount: 1,
        voiceTotalCount: 2,
        archivedCount: 2,
      });
    });

    test('ChildInviteShareCard는 6자리 초대코드 대형 포맷·무가입 1탭 링크·복사/SMS 페이로드를 생성하고 비허용 호스트를 Fail-Closed 차단한다', () => {
      expect(normalizeSixDigitInviteCode('482-915')).toBe('482915');
      expect(normalizeSixDigitInviteCode('12345')).toBeNull();
      expect(formatInviteCodeDisplay('482915')).toBe('482 - 915');
      expect(formatInviteCodeDisplay('bad')).toBe('--- - ---');

      expect(buildOneTapSeniorInviteUrl('482915')).toBe('https://gahwamansa.com/c#482915');
      expect(buildOneTapSeniorInviteUrl('482915', 'evil.example.com')).toBe('');
      expect(buildOneTapSeniorInviteUrl('12345', 'gahwamansa.com')).toBe('');

      const payload = buildChildInviteCopyPayload({
        inviteCode: '482915',
        parentTitle: '엄마',
        expiryLabel: '오늘 오후 6시까지',
        platformOs: 'android',
      });

      expect(payload.code).toBe('482915');
      expect(payload.formattedCode).toBe('482 - 915');
      expect(payload.oneTapUrl).toBe('https://gahwamansa.com/c#482915');
      expect(payload.shareMessage).toContain('엄마');
      expect(payload.shareMessage).toContain('별도 회원가입 없이');
      expect(payload.shareMessage).toContain('https://gahwamansa.com/c#482915');
      expect(payload.shareMessage).toContain('482 - 915');
      expect(payload.smsUrl.startsWith('sms:?body=')).toBe(true);

      const iosPayload = buildChildInviteCopyPayload({
        inviteCode: '482915',
        platformOs: 'ios',
      });
      expect(iosPayload.smsUrl.startsWith('sms:&body=')).toBe(true);

      const spoofed = buildChildInviteCopyPayload({
        inviteCode: '482915',
        linkHost: 'phishing.test',
      });
      expect(spoofed.oneTapUrl).toBe('');
      expect(spoofed.shareMessage).toBe('');
    });
  });
});
