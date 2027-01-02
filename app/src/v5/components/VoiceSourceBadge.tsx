/**
 * 가화만사성 v5.0 음성 출처 배지 (VoiceSourceBadge).
 * - 실제 가족 육성 재생 시: 가족 이름 배지 (예: "큰딸 지은 목소리")
 * - AI 보이스(큐레이션 42클립 / 0.88x 동적 음성) 재생 시: "따뜻한 AI 안내 음성"
 * - 어르신·자녀 모두가 혼동 없이 따뜻하게 구분할 수 있도록 은은한 한지 톤으로 표시한다.
 */
import React from 'react';
import {StyleSheet, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import type {VoiceBadgeMeta} from '../voice/aiDisclosure';
import {KoText as Text} from './KoText';

export interface VoiceSourceBadgeProps {
  readonly badge: VoiceBadgeMeta;
  readonly testID?: string;
}

export function VoiceSourceBadge({
  badge,
  testID = 'voice-source-badge',
}: VoiceSourceBadgeProps) {
  const isFamily = badge.kind === 'family';
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={badge.label}
      style={[styles.pill, isFamily ? styles.pillFamily : styles.pillAi]}>
      <View
        style={[styles.dot, isFamily ? styles.dotFamily : styles.dotAi]}
        accessible={false}
      />
      <Text style={[styles.label, isFamily ? styles.labelFamily : styles.labelAi]}>
        {badge.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 5,
    borderRadius: GHDS_RADIUS.capsule,
  },
  pillFamily: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
  },
  pillAi: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotFamily: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  dotAi: {
    backgroundColor: GHDS_COLORS.hanji.voiceAmberCore,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
  labelFamily: {
    color: GHDS_COLORS.hanji.textAccent,
  },
  labelAi: {
    color: GHDS_COLORS.hanji.textSecondary,
  },
});
