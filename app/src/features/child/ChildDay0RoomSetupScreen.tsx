import React, {useMemo, useState} from 'react';
import {Share, StyleSheet, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import type {FamilyRoomProfile, FamilySyncAdapter} from '../../lib/familySyncCore';
import {getSharedFamilySyncAdapter} from '../../lib/syncConfig';
import {
  buildChildInviteShareMessage,
  formatSeniorInviteCode,
} from '../../shared/inviteCodeFlow';
import {generateQrMatrix} from '../../shared/qrMatrixCore';
import {copyText} from '../../ui/clipboard';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridTextInput,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {StageAScreen} from '../../ui/stageA/Primitives';
import {QrCodeSvg} from '../../ui/stageA/QrCodeSvg';

const ELDER_TITLE_OPTIONS = ['엄마', '어머니', '아빠', '아버지', '할머니', '할아버지'] as const;

export interface ChildDay0RoomSetupScreenProps {
  readonly syncAdapter?: FamilySyncAdapter;
  readonly signedInProvider?: 'apple' | 'kakao' | 'google';
  readonly quickSetup?: boolean;
  readonly onCompleteFirstPhoto?: () => void;
  readonly onEnterDemoTour?: () => void;
  readonly onBack?: () => void;
}

/**
 * Day 0 자녀 새 가족 방 만들기 화면 (10초 가족 방 생성 · 6자리 초대 번호 발급 · 1탭 초대장 복사).
 * - Sign in with Apple / 소셜 로그인 직후 10초 내 호칭만으로 가족 방을 개설하거나 성함·배송지를 함께 입력할 수 있다.
 * - 6자리 초대 번호 + QR + 카카오톡·문자용 따뜻한 초대장 1탭 복사 및 시스템 공유를 즉시 제공한다.
 */
export function ChildDay0RoomSetupScreen({
  syncAdapter,
  signedInProvider,
  quickSetup = false,
  onCompleteFirstPhoto,
  onEnterDemoTour,
  onBack,
}: ChildDay0RoomSetupScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const existingProfile = adapter.getSnapshot().familyProfile;
  const [elderName, setElderName] = useState(existingProfile?.elderName ?? '');
  const [elderTitle, setElderTitle] = useState<string>(existingProfile?.elderTitle ?? '어머니');
  const [shippingAddress, setShippingAddress] = useState(existingProfile?.shippingAddress ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [createdProfile, setCreatedProfile] = useState<FamilyRoomProfile | null>(existingProfile);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const qrMatrix = useMemo(() => {
    if (!createdProfile) {
      return null;
    }
    return generateQrMatrix(`https://gahwamansa.com/c#${createdProfile.inviteCode}`);
  }, [createdProfile]);

  const inviteShareText = useMemo(() => {
    if (!createdProfile) {
      return '';
    }
    return buildChildInviteShareMessage({
      code: createdProfile.inviteCode,
      parentTitle: createdProfile.elderTitle,
    });
  }, [createdProfile]);

  const handleCreateRoom = async () => {
    const cleanName = elderName.trim();
    if (!cleanName) {
      setFormError('어르신 성함을 입력해 주세요');
      return;
    }
    setFormError(null);
    const profile = await adapter.createFamilyRoom?.({
      elderName: cleanName,
      elderTitle,
      shippingAddress: shippingAddress.trim(),
    });
    if (profile) {
      setCreatedProfile(profile);
      setCopiedInvite(false);
    }
  };

  const handleQuickCreateRoom = async () => {
    setFormError(null);
    const resolvedName = elderName.trim() || elderTitle;
    const profile = await adapter.createFamilyRoom?.({
      elderName: resolvedName,
      elderTitle,
      shippingAddress: shippingAddress.trim(),
    });
    if (profile) {
      setCreatedProfile(profile);
      setCopiedInvite(false);
    }
  };

  const handleCopyInviteMessage = () => {
    if (!createdProfile || !inviteShareText) {
      return;
    }
    copyText(inviteShareText);
    setCopiedInvite(true);
    setShareNotice('따뜻한 초대장을 복사했어요 · 카카오톡이나 문자에 바로 붙여 넣어 주세요');
  };

  const handleShareInvite = async () => {
    if (!createdProfile || !inviteShareText) {
      return;
    }
    copyText(inviteShareText);
    setCopiedInvite(true);
    try {
      await Share.share({
        message: inviteShareText,
        title: `${createdProfile.familyName} 초대 번호`,
      });
      setShareNotice('초대 번호와 링크를 공유했어요');
    } catch {
      setShareNotice('초대 번호와 링크를 클립보드에 복사했어요');
    }
  };

  const handleReissueCode = () => {
    const nextCode = adapter.reissueInviteCode?.();
    if (nextCode) {
      const updated = adapter.getSnapshot().familyProfile;
      if (updated) {
        setCreatedProfile(updated);
      }
      setCopiedInvite(false);
      setShareNotice('새 6자리 초대 번호를 발급했어요');
    }
  };

  const header = (
    <View style={styles.headerRow}>
      <View style={styles.headerBrandRow}>
        <BrandSymbol size={30} />
        <HybridText variant="sectionHeading" accessibilityRole="header">
          새 가족 방 만들기
        </HybridText>
      </View>
      {onBack ? (
        <HybridCapsule
          testID="day0-setup-back-btn"
          variant="childTopPill"
          label="닫기"
          onPress={onBack}
        />
      ) : null}
    </View>
  );

  return (
    <StageAScreen
      testID="child-day0-room-setup"
      header={header}
      contentPadding={GHDS_SPACING.screenPadX}
      gap={GHDS_SPACING.s4}>
      {!createdProfile ? (
        <View style={styles.formStack}>
          <HybridToneSurface padding={GHDS_SPACING.s4} gap={GHDS_SPACING.s35}>
            <HybridText testID="day0-apple-quick-badge" variant="eyebrow">
              {signedInProvider === 'apple'
                ? 'Apple 로그인 완료 · 10초 가족 방 만들기'
                : quickSetup
                  ? '10초 가족 방 개설 · 6자리 초대 번호 즉시 발급'
                  : '10초 가족 방 개설 · 6자리 초대 번호 발급'}
            </HybridText>
            <HybridText variant="cardTitle">
              호칭만 고르거나 성함을 적어 주시면 10초 만에 우리 집 전용 액자를 열어 드려요
            </HybridText>

            <View style={styles.fieldGroup}>
              <HybridText variant="cardMeta">어르신 성함</HybridText>
              <HybridTextInput
                testID="day0-elder-name-input"
                value={elderName}
                onChangeText={text => {
                  setElderName(text);
                  setFormError(null);
                }}
                hintText="예: 김순자"
                accessibilityLabel="어르신 성함 입력"
              />
            </View>

            <View style={styles.fieldGroup}>
              <HybridText variant="cardMeta">부르는 호칭</HybridText>
              <View style={styles.titleChips}>
                {ELDER_TITLE_OPTIONS.map(title => {
                  const selected = elderTitle === title;
                  return (
                    <HybridCapsule
                      key={title}
                      testID={`day0-title-${title}`}
                      variant={selected ? 'pillTerracotta' : 'pill'}
                      selected={selected}
                      label={title}
                      onPress={() => setElderTitle(title)}
                    />
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <HybridText variant="cardMeta">종이 소식지 배송지 (선택 · 나중에 변경 가능)</HybridText>
              <HybridTextInput
                testID="day0-shipping-address-input"
                value={shippingAddress}
                onChangeText={setShippingAddress}
                hintText="예: 서울시 종로구 효자로 12길 34"
                accessibilityLabel="종이 소식지 배송지 입력"
              />
            </View>

            {formError ? (
              <HybridText
                testID="day0-form-error"
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.statusError}
                accessibilityLiveRegion="polite">
                {formError}
              </HybridText>
            ) : null}

            <HybridCapsule
              testID="day0-quick-create-room-btn"
              variant="wax"
              icon="family"
              label={`${elderTitle} 가족 방 10초 만에 바로 만들기`}
              onPress={() => {
                handleQuickCreateRoom().catch(() => {});
              }}
            />

            <HybridCapsule
              testID="day0-create-room-btn"
              variant="espresso"
              icon="family"
              label="우리 가족 방 만들고 초대 번호 받기"
              onPress={() => {
                handleCreateRoom().catch(() => {});
              }}
            />
          </HybridToneSurface>

          <HybridToneSurface tone="pressed" padding={GHDS_SPACING.s35} gap={GHDS_SPACING.s2}>
            <HybridText variant="cardMeta">
              먼저 샘플 가족으로 기능을 체험해 보고 싶다면 둘러보기 체험을 열어 보세요
            </HybridText>
            <HybridCapsule
              testID="day0-enter-demo-tour-btn"
              variant="hanjiPill"
              icon="book"
              label="둘러보기 체험 먼저 보기"
              onPress={() => {
                adapter.enterDemoTourMode?.();
                onEnterDemoTour?.();
              }}
            />
          </HybridToneSurface>
        </View>
      ) : (
        <View testID="day0-created-card" style={styles.formStack}>
          <HybridToneSurface padding={GHDS_SPACING.s45} gap={GHDS_SPACING.s35}>
            <HybridText variant="eyebrow">가족 방 개설 완료 · 무로그인 페어링</HybridText>
            <HybridText variant="sectionHeading" testID="day0-family-name-heading">
              {createdProfile.familyName}
            </HybridText>
            <HybridText variant="cardBody">
              어르신 휴대폰에서는 로그인이나 비밀번호 없이 아래 6자리 번호 또는 QR만으로 바로 연결돼요
            </HybridText>

            <View style={styles.codeBox}>
              <HybridText
                testID="day0-invite-code-display"
                variant="b1Headline"
                align="center">
                {formatSeniorInviteCode(createdProfile.inviteCode)}
              </HybridText>
              {qrMatrix ? (
                <View style={styles.qrWrap}>
                  <QrCodeSvg
                    testID="day0-invite-qr"
                    qr={qrMatrix}
                    size={132}
                    accessibilityLabel={`${createdProfile.familyName} 어르신 연결 QR 코드`}
                  />
                </View>
              ) : null}
            </View>

            {inviteShareText ? (
              <HybridToneSurface
                testID="day0-invite-message-preview"
                tone="pressed"
                padding={GHDS_SPACING.s35}
                gap={GHDS_SPACING.s2}>
                <HybridText variant="eyebrow">카카오톡 · 문자용 따뜻한 초대장</HybridText>
                <HybridText variant="cardMeta">{inviteShareText}</HybridText>
              </HybridToneSurface>
            ) : null}

            <HybridCapsule
              testID="day0-copy-invite-btn"
              variant="wax"
              icon="book"
              label={
                copiedInvite
                  ? '따뜻한 초대장 복사 완료'
                  : '카카오톡 · 문자용 초대장 1탭 복사'
              }
              onPress={handleCopyInviteMessage}
            />

            <HybridCapsule
              testID="day0-share-invite-btn"
              variant="espresso"
              icon="send"
              label="카카오톡 · 문자로 1탭 초대 공유"
              onPress={() => {
                handleShareInvite().catch(() => {});
              }}
            />

            <HybridCapsule
              testID="day0-reissue-invite-btn"
              variant="hanjiPill"
              label="새 6자리 번호 다시 발급"
              onPress={handleReissueCode}
            />

            {shareNotice ? (
              <HybridText
                testID="day0-share-notice"
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.textAccent}
                align="center"
                accessibilityLiveRegion="polite">
                {shareNotice}
              </HybridText>
            ) : null}

            <HybridHairline />

            <HybridText variant="cardBody">
              이제 어르신 액자를 반갑게 채울 첫 사진 1장과 15초 목소리를 바로 보내 보세요
            </HybridText>

            <HybridCapsule
              testID="day0-send-first-photo-btn"
              variant="espresso"
              icon="camera"
              label="첫 사진 1장 · 15초 목소리 보내기"
              onPress={() => onCompleteFirstPhoto?.()}
            />
          </HybridToneSurface>
        </View>
      )}
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: GHDS_SPACING.touchChildMin,
    gap: GHDS_SPACING.s2,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  formStack: {
    gap: GHDS_SPACING.s4,
  },
  fieldGroup: {
    gap: GHDS_SPACING.s2,
  },
  titleChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  codeBox: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
  },
  qrWrap: {
    padding: GHDS_SPACING.s2,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.surface,
  },
});
