import React, {useState} from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import type {FamilyMemberRecord} from '../../lib/familySyncCore';
import {buildChildInviteShareMessage} from '../../shared/inviteCodeFlow';
import {copyText} from '../../ui/clipboard';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
} from '../../ui/hybrid/HybridPrimitives';
import {useSafeInsetsOptional} from '../../ui/safeInsets';

export interface ChildFamilyInviteSheetProps {
  readonly visible: boolean;
  readonly members: readonly FamilyMemberRecord[];
  readonly inviteCode?: string;
  readonly parentTitle?: string;
  readonly onClose: () => void;
  readonly onCopiedInvite?: () => void;
  readonly onOpenInviteFlow?: () => void;
}

/**
 * 자녀 초대 4/8 가족 참여 현황 바텀시트 (G3-05 · A-H02).
 * - 최대 8명 가족 함께 무료 1회 안내 + 가족 릴레이 참여 현황 + 초대 링크 복사 / 6자리 초대 번호 발급 통합.
 * - 보더리스 1레벨 원장(중첩 박스 0건, 헤어라인 구분).
 */
export function ChildFamilyInviteSheet({
  visible,
  members,
  inviteCode,
  parentTitle,
  onClose,
  onCopiedInvite,
  onOpenInviteFlow,
}: ChildFamilyInviteSheetProps) {
  const insets = useSafeInsetsOptional();
  const [copiedLocal, setCopiedLocal] = useState(false);

  if (!visible) {
    return null;
  }

  const handleCopyInvite = () => {
    if (!inviteCode) {
      return;
    }
    const shareText = buildChildInviteShareMessage({
      code: inviteCode,
      parentTitle,
    });
    if (shareText && copyText(shareText)) {
      setCopiedLocal(true);
      onCopiedInvite?.();
    }
  };

  const handleOpenFlow = () => {
    setCopiedLocal(false);
    onClose();
    onOpenInviteFlow?.();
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
          testID="child-invite-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="가족 초대 시트 닫기"
          style={styles.backdropTap}
          onPress={onClose}
        />
        <View
          testID="child-family-invite-sheet"
          style={[
            styles.sheet,
            {paddingBottom: Math.max(GHDS_SPACING.s6, insets.bottom + GHDS_SPACING.s4)},
          ]}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleCol}>
              <HybridText variant="sectionHeading" accessibilityRole="header">
                {`우리 집 가족 · ${members.length}/8`}
              </HybridText>
              <HybridText
                testID="child-invite-sheet-free-notice"
                variant="eyebrow">
                최대 8명 가족 함께 무료
              </HybridText>
            </View>
            <HybridCapsule
              testID="child-invite-sheet-close"
              variant="ghost"
              label="닫기"
              onPress={onClose}
            />
          </View>

          <HybridHairline />

          <ScrollView
            contentContainerStyle={styles.memberList}
            showsVerticalScrollIndicator={false}>
            {members.map((member, idx) => {
              const countLabel = `이번 주 ${member.sentCountThisWeek}장`;
              const showStatusLine =
                member.statusText.trim().length > 0 && member.statusText.trim() !== countLabel;
              return (
                <View key={member.id}>
                  {idx > 0 ? <HybridHairline /> : null}
                  <View
                    testID={`child-invite-sheet-member-${member.id}`}
                    style={styles.memberRow}>
                    <View style={styles.memberNameCol}>
                      <HybridText variant="cardTitle">
                        {`${member.roleLabel} ${member.name}`}
                      </HybridText>
                      {showStatusLine ? (
                        <HybridText variant="cardMeta">{member.statusText}</HybridText>
                      ) : null}
                    </View>
                    <HybridText
                      variant="cardMeta"
                      colorOverride={
                        member.isNextTurn
                          ? GHDS_COLORS.hanji.textAccent
                          : GHDS_COLORS.hanji.textSecondary
                      }>
                      {countLabel}
                    </HybridText>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <HybridHairline />

          <View style={styles.actionsCol}>
            {inviteCode ? (
              <>
                <HybridText
                  testID="child-invite-sheet-code"
                  variant="eyebrow"
                  align="center">
                  {`현재 6자리 초대 번호 · ${inviteCode.slice(0, 3)}-${inviteCode.slice(3)}`}
                </HybridText>
                <HybridCapsule
                  testID="child-invite-sheet-copy-btn"
                  variant="espresso"
                  icon="send"
                  label={copiedLocal ? '초대 링크 복사됨' : '초대 링크 복사하기'}
                  onPress={handleCopyInvite}
                />
              </>
            ) : null}
            <HybridCapsule
              testID="child-invite-sheet-issue-btn"
              variant={inviteCode ? 'pressed' : 'espresso'}
              icon="family"
              label={inviteCode ? '6자리 초대 번호 보기' : '6자리 초대 번호 만들기'}
              onPress={handleOpenFlow}
            />
          </View>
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
    paddingTop: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s35,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  memberList: {
    gap: GHDS_SPACING.s1,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s2,
  },
  memberNameCol: {
    flex: 1,
    gap: 2,
  },
  actionsCol: {
    gap: GHDS_SPACING.s3,
  },
});
