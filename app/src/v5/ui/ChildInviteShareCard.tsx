/**
 * @childStackOnly
 * 가화만사성 v5.0 자녀 10초 가족 초대장 UI 카드 (ChildInviteShareCard).
 * - ChildStack 전용 모듈! ParentStack에서 절대 import하지 않는다.
 * - 6자리 초대코드 대형 가독 표시(3+3 그룹핑) + 어르신 무가입 1탭 링크 자동 포함
 *   + 1탭 초대 문구 복사 + 카카오톡·문자 공유 브리지를 제공한다.
 */
import React, {useCallback, useMemo, useState} from 'react';
import {
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {hybridTypography} from '../../theme/typography';
import {copyText} from '../../ui/clipboard';
import {triggerTactileHaptic} from '../../ui/haptic';
import {KoText} from '../components/KoText';
import {SENIOR_PALETTE} from './seniorAccessibilityTokens';

export const CHILD_INVITE_SHARE_STACK_SCOPE = 'ChildStack' as const;

export const ALLOWED_CHILD_INVITE_HOSTS: ReadonlySet<string> = new Set([
  'gahwamansa.com',
  'www.gahwamansa.com',
]);

export const DEFAULT_CHILD_INVITE_HOST = 'gahwamansa.com' as const;

export type ChildInviteShareChannel = 'kakao' | 'sms' | 'copy';

export interface ChildInviteSharePayload {
  readonly code: string;
  readonly formattedCode: string;
  readonly oneTapUrl: string;
  readonly shareMessage: string;
  readonly smsUrl: string;
}

export interface ChildInviteShareResult {
  readonly channel: ChildInviteShareChannel;
  readonly ok: boolean;
  readonly payload: ChildInviteSharePayload;
}

export interface ChildInviteShareCardProps {
  readonly inviteCode: string;
  readonly parentTitle?: string;
  readonly expiryLabel?: string;
  readonly linkHost?: string;
  readonly onCopyText?: (text: string) => boolean;
  readonly onShareKakao?: (payload: ChildInviteSharePayload) => Promise<boolean> | boolean;
  readonly onShareSms?: (payload: ChildInviteSharePayload) => Promise<boolean> | boolean;
  readonly onShareComplete?: (result: ChildInviteShareResult) => void;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const ALLOWED_TITLES = new Set([
  '엄마',
  '아빠',
  '어머니',
  '아버지',
  '할머니',
  '할아버지',
  '부모님',
]);

/**
 * 6자리 숫자 초대코드를 정규화한다(유효하지 않으면 null).
 */
export function normalizeSixDigitInviteCode(rawCode: string): string | null {
  if (typeof rawCode !== 'string') {
    return null;
  }
  const digits = rawCode.replace(/[\s\-·]/g, '');
  if (!/^\d{6}$/.test(digits)) {
    return null;
  }
  return digits;
}

/**
 * 6자리 초대코드를 대형 가독 표시용 '482 - 915' 형식으로 포맷한다.
 */
export function formatInviteCodeDisplay(rawCode: string): string {
  const digits = normalizeSixDigitInviteCode(rawCode);
  if (!digits) {
    return '--- - ---';
  }
  return `${digits.slice(0, 3)} - ${digits.slice(3)}`;
}

function resolveSafeInviteHost(rawHost?: string): string {
  if (!rawHost) {
    return DEFAULT_CHILD_INVITE_HOST;
  }
  const cleaned = rawHost
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
  return ALLOWED_CHILD_INVITE_HOSTS.has(cleaned) ? cleaned : '';
}

/**
 * 허용 도메인 화이트리스트 기반 어르신 무가입 1탭 초대 링크를 생성한다.
 * - 비허용 도메인이나 6자리 외 코드는 Fail-Closed로 빈 문자열을 반환한다.
 */
export function buildOneTapSeniorInviteUrl(
  rawCode: string,
  rawHost?: string,
): string {
  const digits = normalizeSixDigitInviteCode(rawCode);
  if (!digits) {
    return '';
  }
  const host = resolveSafeInviteHost(rawHost);
  if (!host) {
    return '';
  }
  return `https://${host}/c#${digits}`;
}

/**
 * 1탭 복사 · 카카오톡 · 문자 공유용 초대장 페이로드를 생성한다.
 */
export function buildChildInviteCopyPayload(params: {
  readonly inviteCode: string;
  readonly parentTitle?: string;
  readonly expiryLabel?: string;
  readonly linkHost?: string;
  readonly platformOs?: string;
}): ChildInviteSharePayload {
  const digits = normalizeSixDigitInviteCode(params.inviteCode) ?? '';
  const formattedCode = formatInviteCodeDisplay(params.inviteCode);
  const oneTapUrl = buildOneTapSeniorInviteUrl(params.inviteCode, params.linkHost);
  const safeTitle =
    params.parentTitle && ALLOWED_TITLES.has(params.parentTitle.trim())
      ? params.parentTitle.trim()
      : '부모님';

  if (!digits || !oneTapUrl) {
    return {
      code: '',
      formattedCode: '--- - ---',
      oneTapUrl: '',
      shareMessage: '',
      smsUrl: '',
    };
  }

  const lines = [
    `${safeTitle}, 우리 집 사진과 목소리를 나누는 가화만사성 초대장이에요.`,
    '별도 회원가입 없이 아래 링크를 한 번만 눌러 바로 연결하실 수 있어요.',
    `무가입 1탭 연결: ${oneTapUrl}`,
    `초대 번호: ${formattedCode}`,
  ];
  if (params.expiryLabel && params.expiryLabel.trim().length > 0) {
    lines.push(`유효 기간: ${params.expiryLabel.trim()}`);
  }

  const shareMessage = lines.join('\n');
  const os = params.platformOs ?? Platform.OS;
  const sep = os === 'ios' ? '&' : '?';
  const smsUrl = `sms:${sep}body=${encodeURIComponent(shareMessage)}`;

  return {
    code: digits,
    formattedCode,
    oneTapUrl,
    shareMessage,
    smsUrl,
  };
}

export function ChildInviteShareCard({
  inviteCode,
  parentTitle = '부모님',
  expiryLabel,
  linkHost,
  onCopyText = copyText,
  onShareKakao,
  onShareSms,
  onShareComplete,
  style,
  testID = 'child-invite-share-card',
}: ChildInviteShareCardProps) {
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const payload = useMemo(
    () =>
      buildChildInviteCopyPayload({
        inviteCode,
        parentTitle,
        expiryLabel,
        linkHost,
      }),
    [expiryLabel, inviteCode, linkHost, parentTitle],
  );

  const isValid = Boolean(payload.code && payload.oneTapUrl);

  const handleCopy = useCallback(() => {
    if (!isValid) {
      return;
    }
    triggerTactileHaptic('tap');
    const ok = onCopyText(payload.shareMessage);
    setStatusNotice(
      ok
        ? '초대 문구와 무가입 1탭 링크를 복사했어요.'
        : '복사를 완료하지 못했어요. 아래 공유 버튼을 눌러 주세요.',
    );
    onShareComplete?.({channel: 'copy', ok, payload});
  }, [isValid, onCopyText, onShareComplete, payload]);

  const handleShareKakao = useCallback(async () => {
    if (!isValid) {
      return;
    }
    triggerTactileHaptic('tap');
    let ok = false;
    try {
      if (onShareKakao) {
        ok = Boolean(await onShareKakao(payload));
      } else {
        const res = await Share.share({
          title: '가화만사성 가족 초대장',
          message: payload.shareMessage,
          url: payload.oneTapUrl,
        });
        ok = res.action !== Share.dismissedAction;
      }
    } catch {
      ok = false;
    }
    setStatusNotice(
      ok
        ? '카카오톡 공유 화면을 열었어요.'
        : '공유 창을 열지 못했어요. 초대 문구 복사로 전달해 보세요.',
    );
    onShareComplete?.({channel: 'kakao', ok, payload});
  }, [isValid, onShareComplete, onShareKakao, payload]);

  const handleShareSms = useCallback(async () => {
    if (!isValid) {
      return;
    }
    triggerTactileHaptic('tap');
    let ok = false;
    try {
      if (onShareSms) {
        ok = Boolean(await onShareSms(payload));
      } else if (payload.smsUrl) {
        const canOpen = await Linking.canOpenURL(payload.smsUrl);
        if (canOpen) {
          await Linking.openURL(payload.smsUrl);
          ok = true;
        } else {
          const res = await Share.share({
            title: '가화만사성 문자 초대장',
            message: payload.shareMessage,
          });
          ok = res.action !== Share.dismissedAction;
        }
      }
    } catch {
      ok = false;
    }
    setStatusNotice(
      ok
        ? '문자 앱에 초대 문구를 채워 열었어요.'
        : '문자 앱을 열지 못했어요. 초대 문구 복사로 전달해 보세요.',
    );
    onShareComplete?.({channel: 'sms', ok, payload});
  }, [isValid, onShareComplete, onShareSms, payload]);

  return (
    <View testID={testID} style={[styles.card, style]}>
      <View style={styles.headerBlock}>
        <View style={styles.badgeRow}>
          <View style={styles.camelliaDot} />
          <KoText style={[hybridTypography.sansSemiBold(), styles.kickerText]}>
            10초 가족 초대장 · 어르신 회원가입 없음
          </KoText>
        </View>
        <KoText style={[hybridTypography.serifBold(), styles.headlineText]}>
          {`${parentTitle}께 초대 번호를 보내세요`}
        </KoText>
        <KoText style={[hybridTypography.sansRegular(), styles.helperText]}>
          보내드린 링크를 부모님이 한 번만 누르면 별도 가입 없이 바로 우리 집이 연결됩니다.
        </KoText>
      </View>

      {/* 6자리 초대코드 대형 가독 표시 */}
      <View style={styles.codeSurface}>
        <KoText style={[hybridTypography.sansMedium(), styles.codeCaption]}>
          6자리 가족 초대 번호
        </KoText>
        <KoText
          testID={`${testID}-code`}
          accessibilityLabel={`가족 초대 번호 ${payload.code.split('').join(' ')}`}
          style={[hybridTypography.sansBold(), styles.codeDisplay]}>
          {payload.formattedCode}
        </KoText>
        {expiryLabel ? (
          <KoText style={[hybridTypography.sansMedium(), styles.expiryText]}>
            {expiryLabel}
          </KoText>
        ) : null}
      </View>

      {/* 어르신 무가입 1탭 링크 미리보기 */}
      {payload.oneTapUrl ? (
        <View style={styles.linkPreviewBox}>
          <KoText style={[hybridTypography.sansSemiBold(), styles.linkPreviewLabel]}>
            어르신 무가입 1탭 링크
          </KoText>
          <KoText
            testID={`${testID}-one-tap-url`}
            style={[hybridTypography.sansRegular(), styles.linkPreviewUrl]}>
            {payload.oneTapUrl}
          </KoText>
        </View>
      ) : null}

      {/* 1탭 초대 문구 복사 */}
      <Pressable
        testID={`${testID}-copy-button`}
        accessibilityRole="button"
        accessibilityLabel="초대 문구 한 번에 복사하기"
        disabled={!isValid}
        onPress={handleCopy}
        style={({pressed}) => [
          styles.copyButton,
          pressed && styles.copyButtonPressed,
          !isValid && styles.disabledButton,
        ]}>
        <KoText style={[hybridTypography.sansBold(), styles.copyButtonText]}>
          초대 문구 한 번에 복사
        </KoText>
      </Pressable>

      {/* 카카오톡 / 문자 공유 브리지 */}
      <View style={styles.shareBridgeRow}>
        <Pressable
          testID={`${testID}-kakao-button`}
          accessibilityRole="button"
          accessibilityLabel="카카오톡으로 초대장 보내기"
          disabled={!isValid}
          onPress={handleShareKakao}
          style={({pressed}) => [
            styles.sharePrimaryButton,
            pressed && styles.sharePrimaryPressed,
            !isValid && styles.disabledButton,
          ]}>
          <KoText style={[hybridTypography.sansBold(), styles.sharePrimaryText]}>
            카카오톡으로 보내기
          </KoText>
        </Pressable>

        <Pressable
          testID={`${testID}-sms-button`}
          accessibilityRole="button"
          accessibilityLabel="문자로 초대장 보내기"
          disabled={!isValid}
          onPress={handleShareSms}
          style={({pressed}) => [
            styles.shareSecondaryButton,
            pressed && styles.shareSecondaryPressed,
            !isValid && styles.disabledButton,
          ]}>
          <KoText style={[hybridTypography.sansBold(), styles.shareSecondaryText]}>
            문자로 보내기
          </KoText>
        </Pressable>
      </View>

      {statusNotice ? (
        <KoText
          testID={`${testID}-status`}
          accessibilityLiveRegion="polite"
          style={[hybridTypography.sansMedium(), styles.statusNoticeText]}>
          {statusNotice}
        </KoText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: SENIOR_PALETTE.hanjiCard,
    borderRadius: 20,
    padding: 22,
    gap: 16,
  },
  headerBlock: {
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  camelliaDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: SENIOR_PALETTE.camelliaPoint,
  },
  kickerText: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.camelliaDeepInk,
  },
  headlineText: {
    fontSize: 22,
    lineHeight: 31,
    color: SENIOR_PALETTE.inkPrimary,
  },
  helperText: {
    fontSize: 15,
    lineHeight: 23,
    color: SENIOR_PALETTE.inkSecondary,
  },
  codeSurface: {
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
  },
  codeCaption: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.inkSecondary,
  },
  codeDisplay: {
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: 3,
    color: SENIOR_PALETTE.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  expiryText: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.pineAccent,
  },
  linkPreviewBox: {
    backgroundColor: SENIOR_PALETTE.hanjiBackground,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4,
  },
  linkPreviewLabel: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.pineAccent,
  },
  linkPreviewUrl: {
    fontSize: 14,
    lineHeight: 20,
    color: SENIOR_PALETTE.inkPrimary,
  },
  copyButton: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
    borderWidth: 1.5,
    borderColor: SENIOR_PALETTE.camelliaPoint,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  copyButtonPressed: {
    backgroundColor: SENIOR_PALETTE.hanjiPressed,
  },
  copyButtonText: {
    fontSize: 16,
    lineHeight: 22,
    color: SENIOR_PALETTE.inkPrimary,
  },
  shareBridgeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sharePrimaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: SENIOR_PALETTE.camelliaDeepCta,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  sharePrimaryPressed: {
    backgroundColor: SENIOR_PALETTE.camelliaDeepInk,
  },
  sharePrimaryText: {
    fontSize: 15,
    lineHeight: 21,
    color: SENIOR_PALETTE.onDarkText,
    textAlign: 'center',
  },
  shareSecondaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: SENIOR_PALETTE.pineAccent,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  shareSecondaryPressed: {
    backgroundColor: SENIOR_PALETTE.inkPrimary,
  },
  shareSecondaryText: {
    fontSize: 15,
    lineHeight: 21,
    color: SENIOR_PALETTE.onDarkText,
    textAlign: 'center',
  },
  disabledButton: {
    opacity: 0.45,
  },
  statusNoticeText: {
    fontSize: 14,
    lineHeight: 20,
    color: SENIOR_PALETTE.pineAccent,
    textAlign: 'center',
  },
});
