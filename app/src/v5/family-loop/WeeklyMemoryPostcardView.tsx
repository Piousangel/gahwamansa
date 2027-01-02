/**
 * 가화만사성 v5.0 1탭 "이번 주 가족 목소리 추억 엽서" 한지 공유 카드 컴포넌트.
 * - 브랜드 컬러 SSOT 준수: 한지(#F5EFE6) · 동백(#B84A39) · 묵색(#241F1C) · 송림(#3B4A34, 8.81:1 AAA).
 * - 어르신 2.0x 초접근성: 56dp+ 터치 타깃, 고정 height/lineHeight/numberOfLines 제거, 큰 글씨 세로 전환.
 * - 중복 탭 방지(G-E08) + 민감 정보(전화번호/토큰) 0건 안전 공유 브리지 연동.
 */
import React, {useCallback, useMemo, useRef, useState} from 'react';
import {Pressable, StyleSheet, View, useWindowDimensions} from 'react-native';
import Svg, {Circle, Ellipse, Path, Rect, Text as SvgText} from 'react-native-svg';
import {KoText as Text} from '../components/KoText';
import {createDuplicateTapGuard} from './edgeDefenseMatrix';
import {
  buildWeeklyFamilyPostcard,
  shareWeeklyFamilyPostcard,
  type BuildWeeklyPostcardInput,
  type PostcardShareBridge,
  type SeasonalCamelliaSeal,
  type ShareWeeklyPostcardResult,
  type WeeklyFamilyPostcardData,
} from './weeklyFamilyPostcardCard';

const HANJI_BG = '#F5EFE6';
const HANJI_CARD = '#FAF6F0';
const HANJI_MAT = '#EBE2D5';
const CAMELLIA_PRIMARY = '#B84A39';
const INK_PRIMARY = '#241F1C';
const INK_SECONDARY = '#433931';
const PINE_ACCENT = '#3B4A34';
const TEXT_ON_ACCENT = '#FAF6F0';

function CamelliaSealSvg({seal}: {readonly seal: SeasonalCamelliaSeal}) {
  return (
    <Svg
      testID="weekly-postcard-camellia-seal"
      width={50}
      height={50}
      viewBox="0 0 64 64"
      accessible
      accessibilityLabel={seal.sealTitleKo}>
      {/* 전통 동백 낙관 테두리 */}
      <Rect
        x={4}
        y={4}
        width={56}
        height={56}
        rx={12}
        fill={HANJI_BG}
        stroke={seal.camelliaHex}
        strokeWidth={2.5}
      />
      {/* 송림 동백 잎 두 장 */}
      <Ellipse
        cx={19}
        cy={21}
        rx={8}
        ry={4.5}
        transform="rotate(-28 19 21)"
        fill={seal.pineHex}
      />
      <Ellipse
        cx={45}
        cy={21}
        rx={8}
        ry={4.5}
        transform="rotate(28 45 21)"
        fill={seal.pineHex}
      />
      {/* 동백 꽃잎 */}
      <Circle cx={32} cy={22} r={8.5} fill={seal.camelliaHex} />
      <Circle cx={26} cy={25} r={5.5} fill={seal.camelliaHex} />
      <Circle cx={38} cy={25} r={5.5} fill={seal.camelliaHex} />
      <Circle cx={32} cy={23} r={2.8} fill="#F3C978" />
      {/* 계절 한자/한글 낙관 도장 */}
      <Path d="M14 38 H50" stroke={seal.camelliaHex} strokeWidth={1.2} opacity={0.45} />
      <SvgText
        x={32}
        y={52}
        textAnchor="middle"
        fontSize={seal.sealCharacter.length > 1 ? 11 : 13}
        fontWeight="700"
        fill={seal.camelliaHex}>
        {seal.sealCharacter}
      </SvgText>
    </Svg>
  );
}

export interface WeeklyMemoryPostcardViewProps {
  readonly card?: WeeklyFamilyPostcardData;
  readonly input?: BuildWeeklyPostcardInput;
  readonly shareBridge?: PostcardShareBridge;
  readonly onShared?: (result: ShareWeeklyPostcardResult) => void;
  readonly testID?: string;
}

export function WeeklyMemoryPostcardView({
  card,
  input,
  shareBridge,
  onShared,
  testID = 'weekly-memory-postcard-view',
}: WeeklyMemoryPostcardViewProps) {
  const {fontScale} = useWindowDimensions();
  const isLargeFontScale = fontScale >= 1.5;

  const resolvedCard = useMemo<WeeklyFamilyPostcardData>(() => {
    if (card) {
      return card;
    }
    return buildWeeklyFamilyPostcard(
      input ?? {
        parentVoiceCount: 0,
        childVoiceCount: 0,
      },
    );
  }, [card, input]);

  const [isSharing, setIsSharing] = useState(false);
  const [feedbackKo, setFeedbackKo] = useState<string | null>(null);
  const tapGuardRef = useRef(createDuplicateTapGuard(1_500));

  const handlePressShare = useCallback(async () => {
    const acquired = tapGuardRef.current.tryAcquire('weekly-postcard-share');
    if (!acquired.allowed) {
      setFeedbackKo(
        acquired.edgeGuide?.bodyKo ?? '이미 가족에게 정성껏 보내고 있어요.',
      );
      return;
    }

    setIsSharing(true);
    try {
      const result = await shareWeeklyFamilyPostcard(resolvedCard, shareBridge);
      setFeedbackKo(result.feedbackKo);
      onShared?.(result);
    } finally {
      setIsSharing(false);
      tapGuardRef.current.release('weekly-postcard-share');
    }
  }, [onShared, resolvedCard, shareBridge]);

  return (
    <View testID={testID} style={styles.outerPaper}>
      <View style={styles.cardSurface}>
        <View
          testID="weekly-postcard-header-row"
          style={[
            styles.headerRow,
            isLargeFontScale && styles.headerColumnLargeFont,
          ]}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.weekBadgeText}>{resolvedCard.weekLabelKo}</Text>
            <Text
              testID="weekly-postcard-title"
              style={styles.cardTitleText}
              accessibilityRole="header">
              {resolvedCard.cardTitleKo}
            </Text>
            <Text style={styles.familyNameText}>{resolvedCard.familyNameKo}</Text>
          </View>
          <View style={styles.sealWrap}>
            <CamelliaSealSvg seal={resolvedCard.seal} />
            <Text style={styles.sealCaptionText}>{resolvedCard.seal.sealTitleKo}</Text>
          </View>
        </View>

        <View
          testID="weekly-postcard-stats-row"
          style={[
            styles.statsRow,
            isLargeFontScale && styles.statsColumnLargeFont,
          ]}>
          <View style={styles.statBox}>
            <Text style={styles.statLabelText}>주고받은 목소리</Text>
            <Text testID="weekly-postcard-voice-count" style={styles.statValueText}>
              {resolvedCard.totalVoiceCount}통
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabelText}>함께한 시간</Text>
            <Text style={styles.statMetaText}>{resolvedCard.totalDurationLabelKo}</Text>
          </View>
        </View>

        <View style={styles.quoteBox}>
          <Text style={styles.quoteHeadingText}>이번 주 따뜻한 한마디</Text>
          <Text testID="weekly-postcard-quote" style={styles.quoteBodyText}>
            “{resolvedCard.warmHighlightQuoteKo}”
          </Text>
          <Text style={styles.sealSubCaptionText}>
            {resolvedCard.seal.stampCaptionKo}
          </Text>
        </View>

        <Pressable
          testID="weekly-postcard-share-btn"
          accessibilityRole="button"
          accessibilityLabel="이번 주 가족 목소리 추억 엽서 나누기"
          accessibilityState={{busy: isSharing, disabled: isSharing}}
          disabled={isSharing}
          onPress={handlePressShare}
          style={({pressed}) => [
            styles.shareButton,
            pressed && styles.shareButtonPressed,
          ]}>
          <Text style={styles.shareButtonText}>
            {isSharing ? '추억 엽서를 준비하고 있어요' : '가족에게 추억 엽서 나누기'}
          </Text>
        </Pressable>

        {feedbackKo ? (
          <View
            testID="weekly-postcard-feedback"
            accessibilityLiveRegion="polite"
            style={styles.feedbackBox}>
            <Text style={styles.feedbackText}>{feedbackKo}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerPaper: {
    backgroundColor: HANJI_BG,
    padding: 8,
    borderRadius: 18,
  },
  cardSurface: {
    backgroundColor: HANJI_CARD,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
    borderWidth: 1.5,
    borderColor: HANJI_MAT,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  headerColumnLargeFont: {
    flexDirection: 'column',
  },
  headerTextWrap: {
    flexShrink: 1,
    gap: 2,
  },
  weekBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: PINE_ACCENT,
  },
  cardTitleText: {
    fontSize: 19,
    fontWeight: '800',
    color: INK_PRIMARY,
  },
  familyNameText: {
    fontSize: 15,
    fontWeight: '600',
    color: INK_SECONDARY,
  },
  sealWrap: {
    alignItems: 'center',
    gap: 2,
  },
  sealCaptionText: {
    fontSize: 12,
    fontWeight: '700',
    color: CAMELLIA_PRIMARY,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statsColumnLargeFont: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  statBox: {
    backgroundColor: HANJI_BG,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minWidth: 132,
    flexGrow: 1,
    gap: 2,
  },
  statLabelText: {
    fontSize: 13,
    fontWeight: '600',
    color: INK_SECONDARY,
  },
  statValueText: {
    fontSize: 19,
    fontWeight: '800',
    color: PINE_ACCENT,
  },
  statMetaText: {
    fontSize: 16,
    fontWeight: '700',
    color: INK_PRIMARY,
  },
  quoteBox: {
    backgroundColor: HANJI_BG,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 3,
  },
  quoteHeadingText: {
    fontSize: 13,
    fontWeight: '700',
    color: PINE_ACCENT,
  },
  quoteBodyText: {
    fontSize: 16,
    fontWeight: '600',
    color: INK_PRIMARY,
  },
  sealSubCaptionText: {
    fontSize: 13,
    fontWeight: '500',
    color: INK_SECONDARY,
  },
  shareButton: {
    width: '100%',
    alignSelf: 'stretch',
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: CAMELLIA_PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareButtonPressed: {
    opacity: 0.9,
  },
  shareButtonText: {
    fontSize: 17,
    fontWeight: '800',
    color: TEXT_ON_ACCENT,
    textAlign: 'center',
  },
  feedbackBox: {
    backgroundColor: HANJI_MAT,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  feedbackText: {
    fontSize: 16,
    fontWeight: '600',
    color: INK_PRIMARY,
  },
});
