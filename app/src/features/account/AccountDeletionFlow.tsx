/**
 * 자녀 전용 계정 탈퇴 플로우 모달 (Apple App Store Guideline 5.1.1(v) 필수 대응).
 * - 오직 ChildStack에서만 마운트된다 (ParentStack 도달 경로 0%).
 * - 1단계: 삭제되는 데이터 범위(계정 정보·가족방 연결·개인 설정) 명확한 한국어 안내
 * - 2단계: 명시적 확인 체크 + "탈퇴" 확인 입력 후 Supabase RPC/Edge Function 실행
 * - 3단계: 완료 피드백 + 로컬 세션 정리
 */
import React, {useEffect, useState} from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {Field} from '../../ui/ds';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  ACCOUNT_DELETION_CONFIRM_KEYWORD,
  ACCOUNT_DELETION_DATA_SCOPES,
  executeChildAccountDeletion,
  type AccountDeletionApiLike,
  type AccountDeletionResult,
  type ExecuteAccountDeletionOptions,
} from './accountDeletionService';

export interface AccountDeletionFlowProps {
  readonly visible: boolean;
  readonly api?: AccountDeletionApiLike | null;
  readonly deletionOptions?: Omit<ExecuteAccountDeletionOptions, 'api'>;
  readonly onClose: () => void;
  readonly onCompleted?: (result: AccountDeletionResult) => void;
}

type FlowStep = 'notice' | 'confirm' | 'completed';

export function AccountDeletionFlow({
  visible,
  api,
  deletionOptions,
  onClose,
  onCompleted,
}: AccountDeletionFlowProps) {
  const [step, setStep] = useState<FlowStep>('notice');
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorResult, setErrorResult] = useState<AccountDeletionResult | null>(null);
  const [doneResult, setDoneResult] = useState<AccountDeletionResult | null>(null);

  useEffect(() => {
    if (!visible) {
      setStep('notice');
      setAcknowledged(false);
      setConfirmInput('');
      setBusy(false);
      setErrorResult(null);
      setDoneResult(null);
    }
  }, [visible]);

  if (!visible) {
    return null;
  }

  const canSubmit =
    !busy && acknowledged && confirmInput.trim() === ACCOUNT_DELETION_CONFIRM_KEYWORD;

  const runDeletion = async (cleanupLocalOnlyOnOffline = false) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setErrorResult(null);
    try {
      const result = await executeChildAccountDeletion({
        ...deletionOptions,
        api,
        cleanupLocalOnlyOnOffline,
      });
      if (result.ok) {
        setDoneResult(result);
        setStep('completed');
      } else {
        setErrorResult(result);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    if (busy) {
      return;
    }
    onClose();
  };

  const handleFinish = () => {
    if (doneResult) {
      onCompleted?.(doneResult);
    }
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.scrim} testID="account-deletion-modal">
        <View style={styles.sheet}>
          <ScrollView
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}>
            <View style={styles.headRow}>
              <GhdsText role="childTitle" tone="primary" accessibilityRole="header">
                {step === 'completed' ? '계정 탈퇴 완료' : '계정 탈퇴 안내'}
              </GhdsText>
              {step !== 'completed' ? (
                <GhdsPressable
                  testID="account-deletion-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel="계정 탈퇴 닫기"
                  disabled={busy}
                  onPress={handleClose}
                  style={styles.closeBtn}>
                  <GhdsText role="childCaption" tone="primary">
                    닫기
                  </GhdsText>
                </GhdsPressable>
              ) : null}
            </View>

            {step === 'notice' ? (
              <View testID="account-deletion-step-notice" style={styles.section}>
                <GhdsText role="childBody" tone="secondary">
                  계정을 탈퇴하면 아래 데이터가 즉시 삭제되며, 삭제 후에는 되돌릴 수 없어요.
                </GhdsText>

                {ACCOUNT_DELETION_DATA_SCOPES.map(item => (
                  <View
                    key={item.id}
                    testID={`account-deletion-scope-${item.id}`}
                    style={styles.scopeCard}>
                    <GhdsText role="childTitle" tone="primary">
                      {item.title}
                    </GhdsText>
                    <GhdsText role="childCaption" tone="secondary">
                      {item.description}
                    </GhdsText>
                  </View>
                ))}

                <GhdsText role="childCaption" tone="secondary">
                  스토어에서 이용 중인 정기 구독이 있다면 탈퇴 전 기기 스토어 설정에서 자동 갱신 해지도 함께 확인해 주세요.
                </GhdsText>

                <GhdsPressable
                  testID="account-deletion-next-btn"
                  accessibilityRole="button"
                  accessibilityLabel="안내를 확인했고 탈퇴 확인 단계로 이동"
                  onPress={() => setStep('confirm')}
                  style={styles.dangerBtn}>
                  <GhdsText role="childTitle" tone="onAccent">
                    삭제 범위 확인 · 다음 단계로
                  </GhdsText>
                </GhdsPressable>

                <GhdsPressable
                  testID="account-deletion-cancel-btn"
                  accessibilityRole="button"
                  accessibilityLabel="취소하고 돌아가기"
                  onPress={handleClose}
                  style={styles.secondaryBtn}>
                  <GhdsText role="childBody" tone="primary">
                    취소하고 돌아가기
                  </GhdsText>
                </GhdsPressable>
              </View>
            ) : null}

            {step === 'confirm' ? (
              <View testID="account-deletion-step-confirm" style={styles.section}>
                <GhdsText role="childBody" tone="primary">
                  계정 정보, 가족방 연결, 개인 설정이 영구 삭제되는 점을 확인해 주세요.
                </GhdsText>

                <GhdsPressable
                  testID="account-deletion-confirm-check"
                  accessibilityRole="checkbox"
                  accessibilityState={{checked: acknowledged}}
                  accessibilityLabel="삭제 후 복구 불가 안내에 동의합니다"
                  onPress={() => setAcknowledged(prev => !prev)}
                  style={[
                    styles.checkRow,
                    acknowledged ? styles.checkRowChecked : null,
                  ]}>
                  <GhdsText role="childTitle" tone="primary">
                    {acknowledged ? '☑' : '☐'}
                  </GhdsText>
                  <GhdsText role="childCaption" tone="primary" style={styles.checkLabel}>
                    삭제된 계정 정보·가족방 연결·개인 설정은 복구할 수 없음을 이해했습니다.
                  </GhdsText>
                </GhdsPressable>

                <Field
                  testID="account-deletion-confirm-input"
                  label={`확인을 위해 아래 칸에 "${ACCOUNT_DELETION_CONFIRM_KEYWORD}"를 입력해 주세요.`}
                  value={confirmInput}
                  onChangeText={setConfirmInput}
                  editable={!busy}
                />

                {errorResult ? (
                  <View
                    testID="account-deletion-error"
                    accessibilityLiveRegion="polite"
                    style={styles.errorBox}>
                    <GhdsText role="childCaption" tone="error">
                      {errorResult.userMessage}
                    </GhdsText>
                    {errorResult.status === 'offline' ? (
                      <GhdsPressable
                        testID="account-deletion-local-cleanup-btn"
                        accessibilityRole="button"
                        accessibilityLabel="이 기기 로그인 정보 먼저 정리하기"
                        disabled={busy}
                        onPress={() => {
                          runDeletion(true).catch(() => {});
                        }}
                        style={styles.secondaryBtn}>
                        <GhdsText role="childCaption" tone="primary">
                          이 기기 로그인 세션만 먼저 정리하기
                        </GhdsText>
                      </GhdsPressable>
                    ) : null}
                  </View>
                ) : null}

                <GhdsPressable
                  testID="account-deletion-submit-btn"
                  accessibilityRole="button"
                  accessibilityLabel="계정 탈퇴 완료하기"
                  disabled={!canSubmit}
                  onPress={() => {
                    runDeletion(false).catch(() => {});
                  }}
                  style={[
                    styles.dangerBtn,
                    !canSubmit ? styles.btnDisabled : null,
                  ]}>
                  <GhdsText role="childTitle" tone="onAccent">
                    {busy ? '계정 탈퇴 처리 중...' : '계정 탈퇴 완료하기'}
                  </GhdsText>
                </GhdsPressable>

                <GhdsPressable
                  testID="account-deletion-back-btn"
                  accessibilityRole="button"
                  accessibilityLabel="이전 안내로 돌아가기"
                  disabled={busy}
                  onPress={() => setStep('notice')}
                  style={styles.secondaryBtn}>
                  <GhdsText role="childBody" tone="primary">
                    이전 안내로 돌아가기
                  </GhdsText>
                </GhdsPressable>
              </View>
            ) : null}

            {step === 'completed' ? (
              <View testID="account-deletion-done" style={styles.section}>
                <View style={styles.doneBanner}>
                  <GhdsText role="childTitle" tone="accent">
                    계정 탈퇴가 완료되었어요
                  </GhdsText>
                  <GhdsText role="childBody" tone="primary">
                    {doneResult?.userMessage ??
                      '계정 정보·가족방 연결·개인 설정이 안전하게 정리되었어요.'}
                  </GhdsText>
                </View>

                <GhdsPressable
                  testID="account-deletion-finish-btn"
                  accessibilityRole="button"
                  accessibilityLabel="처음 화면으로 이동"
                  onPress={handleFinish}
                  style={styles.primaryBtn}>
                  <GhdsText role="childTitle" tone="onAccent">
                    처음 화면으로
                  </GhdsText>
                </GhdsPressable>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.scrim,
    justifyContent: 'center',
    padding: GHDS_SPACING.s4,
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s4,
  },
  sheetContent: {
    gap: GHDS_SPACING.s3,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  closeBtn: {
    minHeight: 40,
    paddingHorizontal: GHDS_SPACING.s3,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    gap: GHDS_SPACING.s3,
  },
  scopeCard: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: 4,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: GHDS_SPACING.s2,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
  },
  checkRowChecked: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
  },
  checkLabel: {
    flex: 1,
  },
  errorBox: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderWidth: 1,
    borderColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s2,
  },
  doneBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s2,
  },
  primaryBtn: {
    minHeight: GHDS_SPACING.touchChildPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
  },
  dangerBtn: {
    minHeight: GHDS_SPACING.touchChildPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
  },
});
