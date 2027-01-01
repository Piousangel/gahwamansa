import React from 'react';
import {Linking, StyleSheet, View} from 'react-native';
import {GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {HybridCapsule, HybridText, HybridToneSurface} from '../hybrid/HybridPrimitives';

export type ElderPermissionKind = 'microphone' | 'gallery' | 'notifications';

export interface ElderPermissionGuideCardProps {
  readonly permission: ElderPermissionKind;
  readonly onRetry?: () => void;
  readonly onDismiss?: () => void;
}

const PERMISSION_COPY: Readonly<
  Record<ElderPermissionKind, {readonly title: string; readonly body: string}>
> = {
  microphone: {
    title: '목소리를 담으려면 마이크 권한이 필요해요',
    body: '아래 버튼을 눌러 휴대폰 설정에서 마이크를 켜 주시면 바로 목소리를 남길 수 있어요',
  },
  gallery: {
    title: '사진을 고르려면 사진첩 권한이 필요해요',
    body: '아래 버튼을 눌러 휴대폰 설정에서 사진 접근을 켜 주시면 가족 사진을 바로 올릴 수 있어요',
  },
  notifications: {
    title: '새 사진 소식을 받으려면 알림을 켜 주세요',
    body: '알림이 꺼져 있어도 앱을 열면 사진과 목소리를 언제든 볼 수 있어요',
  },
};

/**
 * G-E06: 마이크/갤러리/알림 권한 거부 시 크래시 0 + 큰 글씨 쉬운 한국어 안내 + 시스템 설정 이동 카드.
 */
export function ElderPermissionGuideCard({
  permission,
  onRetry,
  onDismiss,
}: ElderPermissionGuideCardProps) {
  const copySpec = PERMISSION_COPY[permission];

  const handleOpenSettings = () => {
    try {
      const maybePromise = Linking.openSettings?.();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // 미지원 환경 무크래시 가드
    }
  };

  return (
    <HybridToneSurface
      testID={`permission-guide-${permission}`}
      tone="pressed"
      padding={GHDS_SPACING.s45}
      gap={GHDS_SPACING.s3}
      style={styles.card}>
      <HybridText
        testID="permission-guide-title"
        variant="sectionHeading"
        accessibilityRole="header">
        {copySpec.title}
      </HybridText>
      <HybridText testID="permission-guide-body" variant="b2Body">
        {copySpec.body}
      </HybridText>
      <View style={styles.actions}>
        <HybridCapsule
          testID="permission-guide-open-settings"
          variant="espresso"
          icon="settings"
          label="휴대폰 설정 열기"
          onPress={handleOpenSettings}
          style={styles.primaryBtn}
        />
        {onRetry ? (
          <HybridCapsule
            testID="permission-guide-retry"
            variant="elderLinen"
            label="다시 확인하기"
            onPress={onRetry}
            style={styles.secondaryBtn}
          />
        ) : null}
        {onDismiss ? (
          <HybridCapsule
            testID="permission-guide-dismiss"
            variant="ghost"
            label="나중에 하기"
            onPress={onDismiss}
          />
        ) : null}
      </View>
    </HybridToneSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: GHDS_RADIUS.tile,
    borderWidth: 1,
    borderColor: 'rgba(29, 24, 20, 0.08)',
  },
  actions: {
    gap: GHDS_SPACING.s2,
  },
  primaryBtn: {
    minHeight: GHDS_SPACING.touchElderPrimary,
  },
  secondaryBtn: {
    minHeight: GHDS_SPACING.touchElderSecondary,
  },
});
