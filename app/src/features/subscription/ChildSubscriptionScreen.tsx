/**
 * 자녀 전용 가족 구독 화면 (ChildSubscriptionScreen).
 * - 오직 ChildStack에서만 접근 가능하며 어르신 화면(ParentStack)에서는 도달 경로 0%.
 * - 월 ₩2,900 가족 최대 5명 공유 + 구매 복원(Apple 3.1.1) + 자동갱신 해지 안내(Apple 3.1.2) + 약관/개인정보처리방침 열람 완비.
 */
import React, {useMemo, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  CHILD_SUBSCRIPTION_MAX_FAMILY_MEMBERS,
  CHILD_SUBSCRIPTION_PLANS,
  getAutoRenewalDisclosure,
  purchaseChildSubscription,
  restoreChildPurchases,
  type ChildBillingOptions,
  type ChildSubscriptionPlanId,
} from './childSubscriptionService';

export interface ChildSubscriptionScreenProps {
  readonly billingOptions?: ChildBillingOptions;
  readonly onBack?: () => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
}

export function ChildSubscriptionScreen({
  billingOptions,
  onBack,
  onOpenTerms,
  onOpenPrivacy,
}: ChildSubscriptionScreenProps) {
  const [selectedPlan, setSelectedPlan] = useState<ChildSubscriptionPlanId>('monthly');
  const [busyAction, setBusyAction] = useState<'purchase' | 'restore' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [entitlementActive, setEntitlementActive] = useState(false);

  const renewal = useMemo(
    () => getAutoRenewalDisclosure(billingOptions?.platform),
    [billingOptions?.platform],
  );
  const activePlan = CHILD_SUBSCRIPTION_PLANS[selectedPlan];

  const handlePurchase = async () => {
    if (busyAction) {
      return;
    }
    setBusyAction('purchase');
    try {
      const res = await purchaseChildSubscription(selectedPlan, billingOptions);
      if (res.entitlementActive) {
        setEntitlementActive(true);
      }
      setStatusMessage(res.userMessage);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    if (busyAction) {
      return;
    }
    setBusyAction('restore');
    try {
      const res = await restoreChildPurchases(billingOptions);
      if (res.entitlementActive) {
        setEntitlementActive(true);
      }
      setStatusMessage(res.userMessage);
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenTerms = () => {
    if (onOpenTerms) {
      onOpenTerms();
      return;
    }
    setStatusMessage('이용약관은 자녀 설정의 앱 정보에서 언제든 확인하실 수 있어요.');
  };

  const handleOpenPrivacy = () => {
    if (onOpenPrivacy) {
      onOpenPrivacy();
      return;
    }
    setStatusMessage('개인정보처리방침은 자녀 설정의 앱 정보에서 언제든 확인하실 수 있어요.');
  };

  return (
    <SafeAreaView
      testID="child-subscription-screen"
      edges={['top', 'bottom']}
      style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <GhdsText role="childTitle" tone="primary" accessibilityRole="header">
            가족 구독 관리
          </GhdsText>
          {onBack ? (
            <GhdsPressable
              testID="child-subscription-back-btn"
              accessibilityRole="button"
              accessibilityLabel="이전 화면으로 돌아가기"
              onPress={onBack}
              style={styles.backBtn}>
              <GhdsText role="childCaption" tone="primary">
                돌아가기
              </GhdsText>
            </GhdsPressable>
          ) : null}
        </View>

        {/* 부모님 화면 영구 무료 안내 */}
        <View testID="child-subscription-parent-free-card" style={styles.freeBanner}>
          <GhdsText role="childTitle" tone="accent">
            부모님 화면은 평생 무료예요
          </GhdsText>
          <GhdsText role="childBody" tone="primary">
            부모님 기기에서는 어떤 결제 안내나 이용 제한도 절대 나타나지 않아요. 가족 추억 영구 보관과 공유 확장은 자녀 화면에서만 선택할 수 있어요.
          </GhdsText>
        </View>

        {/* 요금제 선택 카드: ₩2,900/월 · 가족 최대 5명 공유 */}
        <View testID="child-subscription-plan-card" style={styles.card}>
          <GhdsText role="childTitle" tone="primary">
            {`가족 추억록 구독 · 최대 ${CHILD_SUBSCRIPTION_MAX_FAMILY_MEMBERS}명 공유`}
          </GhdsText>
          <GhdsText role="childCaption" tone="secondary">
            {activePlan.perPersonMonthlyHint}
          </GhdsText>

          <View style={styles.planRow}>
            <GhdsPressable
              testID="child-subscription-plan-monthly"
              accessibilityRole="button"
              accessibilityLabel="월 2900원 가족 구독 선택"
              onPress={() => setSelectedPlan('monthly')}
              style={[
                styles.planChip,
                selectedPlan === 'monthly' ? styles.planChipActive : null,
              ]}>
              <GhdsText
                role="childTitle"
                tone={selectedPlan === 'monthly' ? 'onAccent' : 'primary'}>
                {CHILD_SUBSCRIPTION_PLANS.monthly.displayPrice}
              </GhdsText>
              <GhdsText
                role="childCaption"
                tone={selectedPlan === 'monthly' ? 'onAccent' : 'secondary'}>
                가족 5명 공유
              </GhdsText>
            </GhdsPressable>

            <GhdsPressable
              testID="child-subscription-plan-annual"
              accessibilityRole="button"
              accessibilityLabel="연 24900원 가족 구독 선택"
              onPress={() => setSelectedPlan('annual')}
              style={[
                styles.planChip,
                selectedPlan === 'annual' ? styles.planChipActive : null,
              ]}>
              <GhdsText
                role="childTitle"
                tone={selectedPlan === 'annual' ? 'onAccent' : 'primary'}>
                {CHILD_SUBSCRIPTION_PLANS.annual.displayPrice}
              </GhdsText>
              <GhdsText
                role="childCaption"
                tone={selectedPlan === 'annual' ? 'onAccent' : 'secondary'}>
                연간 할인 · 5명 공유
              </GhdsText>
            </GhdsPressable>
          </View>

          <View style={styles.benefitList}>
            <GhdsText role="childBody" tone="primary">
              · 부모님 60초 목소리 엽서 기간 제한 없이 영구 보관
            </GhdsText>
            <GhdsText role="childBody" tone="primary">
              · 부모님과 형제자매 포함 가족 최대 5명 함께 공유
            </GhdsText>
            <GhdsText role="childBody" tone="primary">
              · 목소리 오디오 ZIP 소장 파일 내려받기 지원
            </GhdsText>
            <GhdsText role="childBody" tone="primary">
              · 해지 후에도 즉시 삭제하지 않고 90일간 안전 보관
            </GhdsText>
          </View>

          <GhdsPressable
            testID="child-subscription-purchase-btn"
            accessibilityRole="button"
            accessibilityLabel={`${activePlan.displayPrice} 구독 시작하기`}
            disabled={busyAction !== null}
            onPress={() => {
              handlePurchase().catch(() => {});
            }}
            style={styles.primaryBtn}>
            <GhdsText role="childTitle" tone="onAccent">
              {busyAction === 'purchase'
                ? '스토어 연결 중...'
                : entitlementActive
                  ? '가족 추억록 이용 중'
                  : `${activePlan.displayPrice} 구독 시작하기`}
            </GhdsText>
          </GhdsPressable>
        </View>

        {statusMessage ? (
          <View
            testID="child-subscription-status"
            accessibilityLiveRegion="polite"
            style={styles.statusBanner}>
            <GhdsText role="childBody" tone="accent" align="center">
              {statusMessage}
            </GhdsText>
          </View>
        ) : null}

        {/* Apple 3.1.1 구매 복원 + 이용약관 / 개인정보처리방침 */}
        <View style={styles.card}>
          <GhdsText role="childTitle" tone="primary">
            구매 복원 및 약관 안내
          </GhdsText>
          <View style={styles.legalRow}>
            <GhdsPressable
              testID="child-subscription-restore-btn"
              accessibilityRole="button"
              accessibilityLabel="구매 복원"
              disabled={busyAction !== null}
              onPress={() => {
                handleRestore().catch(() => {});
              }}
              style={styles.secondaryBtn}>
              <GhdsText role="childCaption" tone="primary">
                {busyAction === 'restore' ? '복원 확인 중...' : '구매 복원'}
              </GhdsText>
            </GhdsPressable>

            <GhdsPressable
              testID="child-subscription-terms-btn"
              accessibilityRole="button"
              accessibilityLabel="이용약관 보기"
              onPress={handleOpenTerms}
              style={styles.secondaryBtn}>
              <GhdsText role="childCaption" tone="primary">
                이용약관
              </GhdsText>
            </GhdsPressable>

            <GhdsPressable
              testID="child-subscription-privacy-btn"
              accessibilityRole="button"
              accessibilityLabel="개인정보처리방침 보기"
              onPress={handleOpenPrivacy}
              style={styles.secondaryBtn}>
              <GhdsText role="childCaption" tone="primary">
                개인정보처리방침
              </GhdsText>
            </GhdsPressable>
          </View>

          {/* Apple 3.1.2 자동 갱신 및 해지 안내 */}
          <View testID="child-subscription-renewal-notice" style={styles.noticeBox}>
            <GhdsText role="childCaption" tone="secondary">
              {renewal.summary}
            </GhdsText>
            <GhdsText role="childCaption" tone="secondary">
              {renewal.cancellationSteps}
            </GhdsText>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s4,
    paddingBottom: GHDS_SPACING.s8,
    gap: GHDS_SPACING.s4,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  backBtn: {
    minHeight: 44,
    paddingHorizontal: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  freeBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s2,
  },
  card: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
  },
  planRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  planChip: {
    flexGrow: 1,
    minWidth: 132,
    minHeight: 64,
    borderRadius: GHDS_RADIUS.tile,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  planChipActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  benefitList: {
    gap: GHDS_SPACING.s1,
  },
  primaryBtn: {
    minHeight: GHDS_SPACING.touchChildPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
  },
  statusBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  secondaryBtn: {
    flexGrow: 1,
    minHeight: 44,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noticeBox: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s2,
  },
});
