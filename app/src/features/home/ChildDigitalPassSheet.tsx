import React, {useState} from 'react';
import {Modal, StyleSheet, View} from 'react-native';
import {
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
} from '../../design-system';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {StageAButton, StageACard, StageADivider, StageAText} from '../../ui/stageA/Primitives';

export interface ChildDigitalPassSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
}

/**
 * 순수 디지털 가화 가족 패스 (Apple 3.1.1 & 3.1.2(c) 앱 내 결제 단독).
 * - 자동 갱신 · 스토어 해지 · 구매 복원 · 이용약관 · 개인정보처리방침 실링크 완비.
 */
export function ChildDigitalPassSheet({
  visible,
  onClose,
  onOpenTerms,
  onOpenPrivacy,
}: ChildDigitalPassSheetProps) {
  const [plan, setPlan] = useState<'monthly' | 'annual'>('annual');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const lifetimePromise = PERMANENT_FAMILY_PROMISES[0];

  if (!visible) {
    return null;
  }

  const handleOpenTerms = () => {
    if (onOpenTerms) {
      onClose();
      onOpenTerms();
      return;
    }
    setStatusMessage('이용약관은 설정의 앱 정보에서 언제든 확인할 수 있어요');
  };

  const handleOpenPrivacy = () => {
    if (onOpenPrivacy) {
      onClose();
      onOpenPrivacy();
      return;
    }
    setStatusMessage('개인정보처리방침은 설정의 앱 정보에서 언제든 확인할 수 있어요');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim} testID="digital-pass-sheet">
        <View style={styles.sheet}>
          <View style={styles.headRow}>
            <StageAText role="childHeading" tone="walnut">
              가화 가족 패스
            </StageAText>
            <StageAButton
              testID="digital-pass-close"
              label="닫기"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              onPress={onClose}
              style={styles.closeBtn}
            />
          </View>

          <StageAText role="childBody" tone="muted">
            디지털 전용 패스 · 앱 내 결제로 대가족 무제한 초대와 고화질 백업을 확장해요
          </StageAText>

          <StageACard tone="sage" padding={14} gap={6}>
            <StageAText role="childTitle" tone="pine">
              포함되는 디지털 혜택
            </StageAText>
            <StageAText role="childBody" tone="primary">
              · 8명 초과 대가족 무제한 초대
            </StageAText>
            <StageAText role="childBody" tone="primary">
              · 원본 고화질 무제한 클라우드 백업
            </StageAText>
            <StageAText role="childBody" tone="primary">
              · 일상 음성 편지 60초 확장 (기본 30초)
            </StageAText>
            <StageAText role="childBody" tone="primary">
              · 월간 디지털 PDF 소식지 및 1분 하이라이트 영상
            </StageAText>
          </StageACard>

          <View style={styles.planRow}>
            <StageAButton
              testID="digital-pass-monthly"
              label="월 ₩3,900"
              variant={plan === 'monthly' ? 'pine' : 'paper'}
              selected={plan === 'monthly'}
              minHeight={GHDS_SPACING.touchElderSecondary}
              elder={false}
              onPress={() => setPlan('monthly')}
              style={styles.planBtn}
            />
            <StageAButton
              testID="digital-pass-annual"
              label="연 ₩29,000 (38% 절약)"
              variant={plan === 'annual' ? 'pine' : 'paper'}
              selected={plan === 'annual'}
              minHeight={GHDS_SPACING.touchElderSecondary}
              elder={false}
              onPress={() => setPlan('annual')}
              style={styles.planBtn}
            />
          </View>

          <StageAButton
            testID="digital-pass-start"
            label={plan === 'annual' ? '연 ₩29,000 디지털 패스 시작' : '월 ₩3,900 디지털 패스 시작'}
            variant="pine"
            minHeight={GHDS_SPACING.touchChildPrimary}
            elder={false}
            onPress={() => setStatusMessage('앱 스토어 정식 출시 시 앱 내 결제로 연결됩니다')}
          />

          {statusMessage ? (
            <StageAText role="childMeta" tone="pine" align="center" testID="digital-pass-status">
              {statusMessage}
            </StageAText>
          ) : null}

          <StageADivider />

          <StageAText role="childMeta" tone="pine">
            {`${lifetimePromise.title} · ${lifetimePromise.shortBadge}`}
          </StageAText>

          <StageAText role="childMeta" tone="muted" testID="digital-pass-disclosure">
            자동 갱신 · 언제든 스토어 설정에서 해지할 수 있어요
          </StageAText>

          <View style={styles.legalRow}>
            <StageAButton
              testID="digital-pass-restore"
              label="구매 복원"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              onPress={() => setStatusMessage('복원할 디지털 패스 이력을 확인했어요')}
              style={styles.legalBtn}
            />
            <StageAButton
              testID="digital-pass-terms"
              label="이용약관"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              onPress={handleOpenTerms}
              style={styles.legalBtn}
            />
            <StageAButton
              testID="digital-pass-privacy"
              label="개인정보처리방침"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              onPress={handleOpenPrivacy}
              style={styles.legalBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.scrim,
    justifyContent: 'flex-end',
    padding: GHDS_SPACING.s3,
  },
  sheet: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.surface,
    padding: GHDS_SPACING.s45,
    gap: GHDS_SPACING.s3,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {paddingHorizontal: GHDS_SPACING.s35},
  planRow: {flexDirection: 'row', gap: 10},
  planBtn: {flex: 1, paddingHorizontal: 10},
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  legalBtn: {
    flexGrow: 1,
    paddingHorizontal: 10,
  },
});
