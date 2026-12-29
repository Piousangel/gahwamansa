import React from 'react';
import Svg, {Circle, Path, Rect} from 'react-native-svg';
import {hybridColors} from '../../theme/hybridTokens';

/**
 * 가화만사성 하이브리드 Gate 0 — 만년필 가변 획 + 밀랍 방점 커스텀 SVG 아이콘 패밀리.
 * - Gate 0 Option B 정본 10종+(ico-b-*) 1:1 실코드 이식.
 * - viewBox="0 0 28 28", 순수 fill 기반 가변 획 Path + 밀랍 방점 Circle/Rect만 사용.
 * - 균일 1.5px 범용 와이어프레임(Lucide/Feather류) 0%.
 */
export interface HybridIconProps {
  readonly size?: number;
  readonly color?: string;
  readonly accentColor?: string;
  readonly testID?: string;
}

const DEFAULT_INK = hybridColors.espresso;
const DEFAULT_WAX = hybridColors.waxAccent;

/** 1. 음성 파형 (ico-b-wave) */
export function VoiceWave({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M4.2 14.4c1.8-4.8 3.6-5.6 5.2-1.1 1.4 4 2.8 4.4 4.3-2.6 1.5-7 3.1-6.8 4.6 1.8 1.2 6.8 2.9 6.6 4.7 1.3.2-.6 1.1-.3.8.5-2.1 6.2-4.6 6.8-6.4-1.2-1.4-6.4-2.1-6.2-3.4.3-1.5 7.4-4 7.8-5.8 2.2-1.1-3.3-2.1-2.9-3.2-.1-.3.6-1.1.2-.8-.5z"
        fill={color}
      />
      <Circle cx={22.8} cy={8.2} r={2.1} fill={accentColor} />
    </Svg>
  );
}

/** 2. 0.85x 또렷 듣기 귀 (ico-b-ear) */
export function ClarityEar({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M14.1 5.2c4.4 0 7.4 3.2 7.2 7.6-.2 3.2-2.1 5.3-3.8 7-1.1 1.1-1.9 2.3-3.4 2.8-2.1.6-4.2-.6-4.3-2.6-.1-.8 1.2-.9 1.4-.1.3 1.1 1.4 1.5 2.5 1.1.9-.3 1.5-1.2 2.5-2.3 1.5-1.7 3.1-3.4 3.2-6 .2-3.3-1.9-5.6-5.3-5.6-2.9 0-5.1 2-5.4 4.8-.1.7-1.5.6-1.5-.3.3-3.7 3.1-6.4 6.9-6.4z"
        fill={color}
      />
      <Path
        d="M13.8 9.2c2.1 0 3.5 1.5 3.4 3.5-.1 1.6-1 2.7-2.2 3.6-.5.4-1.3-.3-.8-.9.9-.8 1.5-1.6 1.5-2.7.1-1.2-.7-2.1-1.9-2.1-1 0-1.8.7-2 1.6-.2.6-1.3.4-1.2-.3.3-1.6 1.6-2.7 3.2-2.7z"
        fill={color}
      />
      <Circle cx={23.2} cy={11.2} r={2} fill={accentColor} />
    </Svg>
  );
}

/** 3. 따뜻한 마음 전하기 (ico-b-heart) */
export function WarmHeart({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M14.1 23.4c-.4 0-.8-.2-1.2-.5-3.6-2.6-8.4-6.3-8.4-10.9 0-3.3 2.4-5.6 5.4-5.6 2 0 3.5 1 4.2 2.5.8-1.5 2.3-2.5 4.2-2.5 3 0 5.3 2.3 5.3 5.5 0 3.7-3.1 7.2-6.6 9.8-.6.4-1.4-.5-.8-1.1 3-2.4 5.3-5.2 5.3-8.5 0-2.2-1.4-3.7-3.4-3.7-1.6 0-2.9 1-3.4 2.7-.2.7-1.2.7-1.4 0-.5-1.7-1.8-2.7-3.4-2.7-2 0-3.5 1.6-3.5 3.8 0 3.7 4 6.9 7.6 9.5.6.4.6 1.7.1 1.7z"
        fill={color}
      />
      <Circle cx={14.1} cy={13.4} r={1.9} fill={accentColor} />
    </Svg>
  );
}

/** 4. 목소리 답장 마이크 (ico-b-mic) */
export function VoiceMic({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M14 4.6c2.7 0 4.6 1.9 4.6 4.6v5.2c0 2.7-1.9 4.6-4.6 4.6s-4.6-1.9-4.6-4.6V9.2c0-2.7 1.9-4.6 4.6-4.6zm0 1.8c-1.5 0-2.5 1.1-2.5 2.7v5.3c0 1.6 1 2.7 2.5 2.7s2.5-1.1 2.5-2.7V9.1c0-1.6-1-2.7-2.5-2.7z"
        fill={color}
      />
      <Path
        d="M7.2 13.8c.1 3.9 2.9 6.6 6.8 6.6s6.7-2.7 6.8-6.6c0-.7 1.4-.7 1.4 0-.1 4.4-3.1 7.6-7.3 8v2.1h2.7c.6 0 .6 1.3 0 1.3h-7.2c-.6 0-.6-1.3 0-1.3h2.7v-2.1c-4.2-.4-7.2-3.6-7.3-8 0-.7 1.4-.7 1.4 0z"
        fill={color}
      />
      <Circle cx={14} cy={11.2} r={1.6} fill={accentColor} />
    </Svg>
  );
}

/** 5. 책장 넘김 다음 장 (ico-b-next) */
export function PageTurn({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M5.4 17.6c2.5-4.3 7.6-6.2 14.5-5.2l-3.4-3.1c-.5-.5.2-1.5.9-1l5.6 4.7c.5.4.5 1.1 0 1.5l-5.2 4.9c-.6.5-1.4-.4-.9-1l3.1-3.3c-6-.9-10.3.7-12.7 4.4-.5.8-2.4-.9-1.9-1.9z"
        fill={color}
      />
      <Circle cx={7.4} cy={9.4} r={1.9} fill={accentColor} />
    </Svg>
  );
}

/** 5b. 책장 되돌림 이전/복귀 (ico-b-back) */
export function BackTurn({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M22.6 17.6c-2.5-4.3-7.6-6.2-14.5-5.2l3.4-3.1c.5-.5-.2-1.5-.9-1L5 13c-.5.4-.5 1.1 0 1.5l5.2 4.9c.6.5 1.4-.4.9-1L8 15.1c6-.9 10.3.7 12.7 4.4.5.8 2.4-.9 1.9-1.9z"
        fill={color}
      />
      <Circle cx={20.6} cy={9.4} r={1.8} fill={accentColor} />
    </Svg>
  );
}

/** 6. 린넨 포토북 + 리본 (ico-b-book) */
export function PhotoBook({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M4.6 7.4c3.6-1 7-.4 9.4 1.3 2.4-1.7 5.8-2.3 9.4-1.3.6.2.9.6.9 1.2v12.2c0 .7-.6 1.2-1.3 1-3.3-.9-6.3-.3-8.4 1.3-.4.3-.9.3-1.3 0-2.1-1.6-5.1-2.2-8.4-1.3-.7.2-1.3-.3-1.3-1V8.6c0-.6.3-1 1-1.2zm1.1 1.7v10.5c2.7-.5 5.4 0 7.4 1.3V10.4c-2-1.3-4.7-1.8-7.4-1.3zm16.6 10.5V9.1c-2.7-.5-5.4 0-7.4 1.3v10.5c2-1.3 4.7-1.8 7.4-1.3z"
        fill={color}
      />
      <Path d="M18.4 8.6v6.2l1.4-1.1 1.4 1.1V8.4z" fill={accentColor} />
    </Svg>
  );
}

/** 7. 야간 달빛 (ico-b-moon) */
export function NightMoon({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M13.6 5.2c.6 0 .8.8.3 1.2-2.4 2-3.4 5.3-2.1 8.4 1.3 3.1 4.6 4.8 8 4.4.7-.1 1 .8.5 1.3-1.8 1.8-4.3 2.7-7 2.5-4.7-.4-8.2-4.4-8-9.1.2-4.7 3.7-8.6 8.3-8.7zm-6.1 8.8c-.2 3.6 2.5 6.7 6.1 7 1.3.1 2.5-.1 3.6-.7-3-.3-5.8-2.1-7.1-5.1-1.1-2.5-.8-5.1.3-7.2-1.7 1.4-2.8 3.6-2.9 6z"
        fill={color}
      />
      <Circle cx={19.6} cy={9.6} r={2.1} fill={accentColor} />
    </Svg>
  );
}

/** 8. 우리 가족 (ico-b-family) */
export function FamilyGroup({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M10.4 6.2c2.1 0 3.7 1.7 3.7 3.8s-1.6 3.8-3.7 3.8S6.7 12.1 6.7 10s1.6-3.8 3.7-3.8zm0 1.7c-1.1 0-1.9.9-1.9 2.1s.8 2.1 1.9 2.1 1.9-.9 1.9-2.1-.8-2.1-1.9-2.1z"
        fill={color}
      />
      <Path
        d="M4.8 21.8c.6-4.2 3.1-6.5 6.3-6.5 2.7 0 4.8 1.6 5.7 4.4.4-1.5 1.6-2.6 3.2-2.6 2.1 0 3.4 1.6 3.8 4.6.1.7-1.4.9-1.6.2-.3-2.1-1.1-3.1-2.2-3.1-1.1 0-2 1-2.2 3.1-.1.8-1.5.8-1.7.1-.6-3-2.2-4.7-4.8-4.7-2.4 0-4.2 1.7-4.8 4.8-.1.7-1.8.5-1.7-.3z"
        fill={color}
      />
      <Circle cx={19.8} cy={11.6} r={2.3} fill={accentColor} />
    </Svg>
  );
}

/** 9. 종이 소식지 (ico-b-magazine) */
export function PaperMagazine({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M6.4 5.2h12.8c1.5 0 2.6 1.1 2.6 2.6v12.8c0 1.4-1.1 2.5-2.5 2.5H7.2c-1.4 0-2.5-1.1-2.5-2.5V7.8c0-1.5 1.1-2.6 1.7-2.6zm.2 2.4v12.8c0 .5.4.9.9.9h11.6c.5 0 .9-.4.9-.9V7.8c0-.5-.4-.9-.9-.9H7.5c-.5 0-.9.3-.9.7z"
        fill={color}
      />
      <Path
        d="M9.4 15.2h7.6c.5 0 .5 1.4 0 1.4H9.4c-.5 0-.5-1.4 0-1.4zm0 3.1h4.8c.5 0 .5 1.4 0 1.4H9.4c-.5 0-.5-1.4 0-1.4z"
        fill={color}
      />
      <Circle cx={15.8} cy={10.8} r={2.2} fill={accentColor} />
    </Svg>
  );
}

/** 10. 매화 설정 (ico-b-settings) */
export function PlumSettings({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M14 5.2c1.9 0 3.3 1.4 3.3 3.1 1.6-.6 3.4.3 3.9 2 .5 1.6-.3 3.3-1.8 4 1.1 1.3.9 3.4-.5 4.4-1.3 1-3.1.9-4.3-.2-1.2 1.1-3 1.2-4.3.2-1.4-1-1.6-3.1-.5-4.4-1.5-.7-2.3-2.4-1.8-4 .5-1.7 2.3-2.6 3.9-2 0-1.7 1.4-3.1 2.1-3.1zm0 1.7c-.8 0-1.4.7-1.4 1.6 0 .5-.5.9-1 .7-.9-.3-1.8.2-2.1 1-.3.9.2 1.8 1 2.1.5.2.7.8.3 1.2-.6.7-.5 1.8.3 2.4.7.6 1.8.5 2.4-.3.3-.4 1-.4 1.3 0 .6.8 1.7.9 2.4.3.8-.6.9-1.7.3-2.4-.4-.4-.2-1 .3-1.2.8-.3 1.3-1.2 1-2.1-.3-.8-1.2-1.3-2.1-1-.5.2-1-.2-1-.7 0-.9-.6-1.6-1.7-1.6z"
        fill={color}
      />
      <Circle cx={14} cy={14} r={2.2} fill={accentColor} />
    </Svg>
  );
}

/** 11. 만년필 잠시 멈추기 (pause) */
export function PauseInk({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Rect x={7.4} y={6.2} width={4.2} height={15.6} rx={2.1} fill={color} />
      <Rect x={16.4} y={6.2} width={4.2} height={15.6} rx={2.1} fill={color} />
      <Circle cx={14} cy={22.4} r={1.6} fill={accentColor} />
    </Svg>
  );
}

/** 12. 만년필 편지 보내기 (send) */
export function SendInk({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M5.2 12.6L22 5.8c.9-.4 1.8.5 1.4 1.4l-6.8 16.8c-.4.9-1.7.8-2-.1l-2.1-6.2-6.2-2.1c-.9-.3-1-1.6-.1-2zm3.4.5l4.4 1.5c.4.1.8.5.9.9l1.5 4.4 5-12.3-11.8 5.5z"
        fill={color}
      />
      <Circle cx={19.4} cy={9.6} r={1.8} fill={accentColor} />
    </Svg>
  );
}

/** 13. 만년필 확인·완료 (check) */
export function CheckInk({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M6.4 14.8c-.7-.7.3-1.8 1.2-1.2l4.2 3.8 8.8-10.1c.7-.8 2 .2 1.3 1.1l-9.5 11.4c-.5.6-1.4.6-1.9.1l-4.1-5.1z"
        fill={color}
      />
      <Circle cx={21.2} cy={19.4} r={1.9} fill={accentColor} />
    </Svg>
  );
}

/** 14. 만년필 사진 고르기 (camera) */
export function CameraInk({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M10.2 6.2h7.6l1.6 2.4h2.8c1.4 0 2.6 1.2 2.6 2.6v9c0 1.4-1.2 2.6-2.6 2.6H5.8c-1.4 0-2.6-1.2-2.6-2.6v-9c0-1.4 1.2-2.6 2.6-2.6h2.8l1.6-2.4zm1 1.8l-1.4 2.2H5.9c-.6 0-1 .4-1 1v8.9c0 .6.4 1 1 1h16.2c.6 0 1-.4 1-1v-8.9c0-.6-.4-1-1-1h-3.9L16.8 8h-5.6z"
        fill={color}
      />
      <Path
        d="M14 11.4c2.4 0 4.3 1.9 4.3 4.3S16.4 20 14 20s-4.3-1.9-4.3-4.3 1.9-4.3 4.3-4.3zm0 1.8c-1.4 0-2.5 1.1-2.5 2.5s1.1 2.5 2.5 2.5 2.5-1.1 2.5-2.5-1.1-2.5-2.5-2.5z"
        fill={color}
      />
      <Circle cx={20.2} cy={12.2} r={1.5} fill={accentColor} />
    </Svg>
  );
}

/** 15. 만년필 원고 다듬기 (edit) */
export function EditInk({size = 24, color = DEFAULT_INK, accentColor = DEFAULT_WAX, testID}: HybridIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" testID={testID}>
      <Path
        d="M18.6 5.4c.8-.8 2.1-.8 2.9 0l1.1 1.1c.8.8.8 2.1 0 2.9L11.2 20.8l-5.4 1.4 1.4-5.4L18.6 5.4zm1.4 1.3c-.2-.2-.5-.2-.7 0l-9.9 9.9-.7 2.8 2.8-.7 9.9-9.9c.2-.2.2-.5 0-.7l-1.4-1.4z"
        fill={color}
      />
      <Circle cx={20.4} cy={21.4} r={1.9} fill={accentColor} />
    </Svg>
  );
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
  | 'pause'
  | 'send'
  | 'check'
  | 'camera'
  | 'edit';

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
  'pause',
  'send',
  'check',
  'camera',
  'edit',
] as const;

export function HybridIcon({
  name,
  size = 24,
  color = DEFAULT_INK,
  accentColor = DEFAULT_WAX,
  testID,
}: HybridIconProps & {readonly name: HybridIconName}) {
  switch (name) {
    case 'wave':
      return <VoiceWave size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'ear':
      return <ClarityEar size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'heart':
      return <WarmHeart size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'mic':
      return <VoiceMic size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'next':
      return <PageTurn size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'back':
      return <BackTurn size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'book':
      return <PhotoBook size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'moon':
      return <NightMoon size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'family':
      return <FamilyGroup size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'magazine':
      return <PaperMagazine size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'settings':
      return <PlumSettings size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'pause':
      return <PauseInk size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'send':
      return <SendInk size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'check':
      return <CheckInk size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'camera':
      return <CameraInk size={size} color={color} accentColor={accentColor} testID={testID} />;
    case 'edit':
      return <EditInk size={size} color={color} accentColor={accentColor} testID={testID} />;
  }
}
