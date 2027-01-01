import React from 'react';
import {StyleSheet, View} from 'react-native';
import {
  BookBookmark,
  BookOpenText,
  CaretLeft,
  CaretRight,
  CheckCircle,
  DotsThreeOutline,
  Ear,
  GearSix,
  Heart,
  ImageSquare,
  Images,
  Microphone,
  MoonStars,
  PaperPlaneTilt,
  Pause,
  PencilSimpleLine,
  Play,
  SlidersHorizontal,
  UserPlus,
  UsersThree,
  Waveform,
  X,
  type IconWeight,
} from 'phosphor-react-native';
import {hybridColors} from '../../theme/hybridTokens';

/**
 * 가화만사성 v4 — phosphor-react-native 기반 상용 1등 앱급 아이콘 시스템.
 * - 기존 수작업 5줄 raw SVG 아이콘 전면 폐기 → 검증된 인기 OSS `phosphor-react-native` 단일화.
 * - 활성·히어로 상태: `weight="fill"` 또는 `weight="duotone"` (테라코타 #762A18 · 차콜 #1D1814 조화).
 * - 비활성·보조 상태: `weight="regular"` (일관된 깔끔한 스트로크).
 */
export type HybridIconWeight = IconWeight;

export interface HybridIconProps {
  readonly size?: number;
  readonly color?: string;
  readonly accentColor?: string;
  readonly weight?: HybridIconWeight;
  readonly testID?: string;
}

const DEFAULT_INK = hybridColors.espresso;

function wrapIcon(node: React.ReactNode, testID?: string) {
  if (!testID) {
    return <>{node}</>;
  }
  return (
    <View testID={testID} style={styles.iconBox} accessible={false}>
      {node}
    </View>
  );
}

/** 1. 음성 파형 */
export function VoiceWave({
  size = 24,
  color = DEFAULT_INK,
  weight = 'bold',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Waveform size={size} color={color} weight={weight} />, testID);
}

/** 2. 0.85x 또렷 듣기 귀 */
export function ClarityEar({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Ear size={size} color={color} weight={weight} />, testID);
}

/** 3. 따뜻한 마음 전하기 */
export function WarmHeart({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Heart size={size} color={color} weight={weight} />, testID);
}

/** 4. 목소리 답장·녹음 마이크 */
export function VoiceMic({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Microphone size={size} color={color} weight={weight} />, testID);
}

/** 5. 다음 장 */
export function PageTurn({
  size = 24,
  color = DEFAULT_INK,
  weight = 'bold',
  testID,
}: HybridIconProps) {
  return wrapIcon(<CaretRight size={size} color={color} weight={weight} />, testID);
}

/** 5b. 이전/뒤로 */
export function BackTurn({
  size = 24,
  color = DEFAULT_INK,
  weight = 'bold',
  testID,
}: HybridIconProps) {
  return wrapIcon(<CaretLeft size={size} color={color} weight={weight} />, testID);
}

/** 6. 어르신 사진책 */
export function PhotoBook({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<BookOpenText size={size} color={color} weight={weight} />, testID);
}

/** 7. 야간 탁상 액자 달빛 */
export function NightMoon({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<MoonStars size={size} color={color} weight={weight} />, testID);
}

/** 8. 우리 가족 */
export function FamilyGroup({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<UsersThree size={size} color={color} weight={weight} />, testID);
}

/** 9. 종이 소식지 */
export function PaperMagazine({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<BookBookmark size={size} color={color} weight={weight} />, testID);
}

/** 10. 설정 */
export function PlumSettings({
  size = 24,
  color = DEFAULT_INK,
  weight = 'regular',
  testID,
}: HybridIconProps) {
  return wrapIcon(<GearSix size={size} color={color} weight={weight} />, testID);
}

/** 11. 재생 */
export function PlayInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'fill',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Play size={size} color={color} weight={weight} />, testID);
}

/** 12. 잠시 멈추기 */
export function PauseInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'fill',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Pause size={size} color={color} weight={weight} />, testID);
}

/** 13. 편지 보내기 */
export function SendInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<PaperPlaneTilt size={size} color={color} weight={weight} />, testID);
}

/** 14. 확인·완료 */
export function CheckInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'fill',
  testID,
}: HybridIconProps) {
  return wrapIcon(<CheckCircle size={size} color={color} weight={weight} />, testID);
}

/** 15. 사진첩 고르기 */
export function CameraInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<ImageSquare size={size} color={color} weight={weight} />, testID);
}

/** 16. 원고 다듬기 */
export function EditInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<PencilSimpleLine size={size} color={color} weight={weight} />, testID);
}

/** 17. 가족 앨범 */
export function PhotoAlbum({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<Images size={size} color={color} weight={weight} />, testID);
}

/** 18. 더보기 슬라이더 */
export function MoreSliders({
  size = 24,
  color = DEFAULT_INK,
  weight = 'regular',
  testID,
}: HybridIconProps) {
  return wrapIcon(<SlidersHorizontal size={size} color={color} weight={weight} />, testID);
}

/** 19. 더보기 점 */
export function MoreDots({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<DotsThreeOutline size={size} color={color} weight={weight} />, testID);
}

/** 20. 가족 초대 */
export function InviteUser({
  size = 24,
  color = DEFAULT_INK,
  weight = 'duotone',
  testID,
}: HybridIconProps) {
  return wrapIcon(<UserPlus size={size} color={color} weight={weight} />, testID);
}

/** 21. 닫기 */
export function CloseInk({
  size = 24,
  color = DEFAULT_INK,
  weight = 'bold',
  testID,
}: HybridIconProps) {
  return wrapIcon(<X size={size} color={color} weight={weight} />, testID);
}

export type HybridIconName =
  | 'wave'
  | 'ear'
  | 'heart'
  | 'mic'
  | 'next'
  | 'back'
  | 'book'
  | 'moon'
  | 'family'
  | 'magazine'
  | 'settings'
  | 'play'
  | 'pause'
  | 'send'
  | 'check'
  | 'camera'
  | 'edit'
  | 'album'
  | 'more'
  | 'dots'
  | 'invite'
  | 'close';

export const HYBRID_EDITORIAL_ICON_NAMES: readonly HybridIconName[] = [
  'wave',
  'ear',
  'heart',
  'mic',
  'next',
  'back',
  'book',
  'moon',
  'family',
  'magazine',
  'settings',
  'play',
  'pause',
  'send',
  'check',
  'camera',
  'edit',
  'album',
  'more',
  'dots',
  'invite',
  'close',
] as const;

export function HybridIcon({
  name,
  size = 24,
  color = DEFAULT_INK,
  accentColor,
  weight,
  testID,
}: HybridIconProps & {readonly name: HybridIconName}) {
  switch (name) {
    case 'wave':
      return <VoiceWave size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'ear':
      return <ClarityEar size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'heart':
      return <WarmHeart size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'mic':
      return <VoiceMic size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'next':
      return <PageTurn size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'back':
      return <BackTurn size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'book':
      return <PhotoBook size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'moon':
      return <NightMoon size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'family':
      return <FamilyGroup size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'magazine':
      return <PaperMagazine size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'settings':
      return <PlumSettings size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'play':
      return <PlayInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'pause':
      return <PauseInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'send':
      return <SendInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'check':
      return <CheckInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'camera':
      return <CameraInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'edit':
      return <EditInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'album':
      return <PhotoAlbum size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'more':
      return <MoreSliders size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'dots':
      return <MoreDots size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'invite':
      return <InviteUser size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
    case 'close':
      return <CloseInk size={size} color={color} accentColor={accentColor} weight={weight} testID={testID} />;
  }
}

const styles = StyleSheet.create({
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
