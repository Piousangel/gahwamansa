import React from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {selectSundayStoryWeek} from '../../shared/sundayStoryEngine';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {useSafeInsetsOptional} from '../../ui/safeInsets';

export interface ParentMoreSheetProps {
  readonly visible: boolean;
  readonly isLinked?: boolean;
  readonly onClose: () => void;
  readonly onOpenSundayInterview?: (week?: number) => void;
  readonly onOpenConnect?: () => void;
  readonly onSwitchToChild?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onResetRole?: () => void;
}

/**
 * 어르신 거실 액자 전용 더보기 시트 (G3-S2 · ParentStack 100% 비-상업).
 * - 일요일 이야기 남기기 · 가족 번호로 연결하기 · 자녀 화면으로 바꾸기 3대 핵심 경로를
 *   큰 글씨(20pt+)와 넉넉한 터치 영역(56~64dp)으로 단정하게 제공한다.
 * - 어르신 전용 순수 가족 경로만 단정하게 제공한다.
 */
export function ParentMoreSheet({
  visible,
  isLinked = false,
  onClose,
  onOpenSundayInterview,
  onOpenConnect,
  onSwitchToChild,
  onOpenSettings,
  onResetRole,
}: ParentMoreSheetProps) {
  const insets = useSafeInsetsOptional();
  const thisWeekSelection = selectSundayStoryWeek();

  if (!visible) {
    return null;
  }

  const runAndClose = (fn?: () => void) => {
    onClose();
    fn?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <GhdsPressable
          testID="parent-more-backdrop"
          accessibilityRole="button"
          accessibilityLabel="더보기 닫기"
          style={styles.backdropTap}
          onPress={onClose}
        />
        <View
          testID="parent-more-sheet"
          style={[
            styles.sheet,
            {paddingBottom: Math.max(GHDS_SPACING.s6, insets.bottom + GHDS_SPACING.s4)},
          ]}>
          <View style={styles.sheetHeader}>
            <HybridText variant="sectionHeading" accessibilityRole="header">
              더보기
            </HybridText>
            <HybridCapsule
              testID="parent-more-close"
              variant="elderTopPill"
              label="닫기"
              onPress={onClose}
            />
          </View>

          <HybridHairline />

          <ScrollView
            contentContainerStyle={styles.sheetBody}
            showsVerticalScrollIndicator={false}>
            <View style={styles.menuGroup}>
              <HybridText
                testID="living-frame-sunday-badge"
                variant="b2Body"
                colorOverride={GHDS_COLORS.hanji.textAccent}>
                {`이번 주 일요일 이야기 · ${thisWeekSelection.seasonLabel}`}
              </HybridText>
              <HybridText variant="b2Body">
                {thisWeekSelection.story.parentQuestion}
              </HybridText>
              <HybridCapsule
                testID="living-frame-sunday-btn"
                variant="espresso"
                icon="book"
                label="일요일 이야기 남기기"
                onPress={() => runAndClose(() => onOpenSundayInterview?.(thisWeekSelection.week))}
                style={styles.primaryMenuBtn}
              />
            </View>

            {!isLinked && onOpenConnect ? (
              <>
                <HybridHairline />
                <HybridToneSurface
                  testID="living-frame-connect-bridge"
                  tone="pressed"
                  padding={GHDS_SPACING.s4}
                  gap={GHDS_SPACING.touchGapMin}>
                  <HybridText testID="living-frame-connect-guide" variant="b2Body">
                    가족에게 받은 6자리 번호로 바로 연결해 우리 집 사진을 받아 보세요
                  </HybridText>
                  <HybridCapsule
                    testID="living-frame-connect-btn"
                    variant="espresso"
                    icon="family"
                    label="가족 번호로 연결하기"
                    onPress={() => runAndClose(onOpenConnect)}
                    style={styles.primaryMenuBtn}
                  />
                </HybridToneSurface>
              </>
            ) : null}

            {onSwitchToChild ? (
              <>
                <HybridHairline />
                <View style={styles.menuGroup}>
                  <GhdsText role="elderMeta" tone="secondary">
                    자녀 화면으로 이동
                  </GhdsText>
                  <HybridCapsule
                    testID="living-frame-switch-child-btn"
                    variant="pressed"
                    icon="family"
                    label="자녀 화면으로 바꾸기"
                    onPress={() => runAndClose(onSwitchToChild)}
                    style={styles.primaryMenuBtn}
                  />
                </View>
              </>
            ) : null}

            {onOpenSettings || onResetRole ? (
              <>
                <HybridHairline />
                <View style={styles.secondaryRow}>
                  {onOpenSettings ? (
                    <HybridCapsule
                      testID="living-frame-settings-btn"
                      variant="elderHanji"
                      icon="settings"
                      label="설정"
                      onPress={() => runAndClose(onOpenSettings)}
                      style={styles.secondaryBtn}
                    />
                  ) : null}
                  {onResetRole ? (
                    <HybridCapsule
                      testID="living-frame-reset-role-btn"
                      variant="elderHanji"
                      icon="back"
                      label="처음 화면으로"
                      onPress={() => runAndClose(onResetRole)}
                      style={styles.secondaryBtn}
                    />
                  ) : null}
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: GHDS_COLORS.hanji.scrim,
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderTopLeftRadius: GHDS_RADIUS.sheet,
    borderTopRightRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s35,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.touchGapMin,
  },
  sheetBody: {
    gap: GHDS_SPACING.s4,
    paddingBottom: GHDS_SPACING.s2,
  },
  menuGroup: {
    gap: GHDS_SPACING.touchGapMin,
  },
  primaryMenuBtn: {
    minHeight: GHDS_SPACING.touchElderRecord,
    width: '100%',
  },
  secondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.touchGapMin,
  },
  secondaryBtn: {
    flexGrow: 1,
    minWidth: 140,
  },
});
