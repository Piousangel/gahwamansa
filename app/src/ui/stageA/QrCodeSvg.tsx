import React from 'react';
import {StyleSheet, View} from 'react-native';
import Svg, {Rect} from 'react-native-svg';
import type {QrMatrixResult} from '../../shared/qrMatrixCore';
import {stageAColors} from './stageATokens';

export interface QrCodeSvgProps {
  readonly qr: QrMatrixResult;
  readonly size?: number;
  readonly fgColor?: string;
  readonly bgColor?: string;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
}

/**
 * ISO/IEC 18004 QR 매트릭스 벡터 렌더러 (외부 CDN/네트워크 0%).
 * - ISO/IEC 18004 표준 Quiet Zone 4모듈 보장, crisp 정사각 <Rect> 배치로 인쇄물·멀티 디코더 즉시 스캔 가능.
 */
export function QrCodeSvg({
  qr,
  size = 96,
  fgColor = stageAColors.standbyBg,
  bgColor = stageAColors.card,
  testID,
  accessibilityLabel,
}: QrCodeSvgProps) {
  const qz = Math.max(4, qr.quietZone);
  const totalModules = qr.size + qz * 2;
  const darkRects: {x: number; y: number; key: string}[] = [];

  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        darkRects.push({x: c + qz, y: r + qz, key: `${r}-${c}`});
      }
    }
  }

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `목소리 QR 코드 (${qr.data})`}
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          backgroundColor: bgColor,
          borderColor: stageAColors.border,
        },
      ]}>
      <Svg width={size - 2} height={size - 2} viewBox={`0 0 ${totalModules} ${totalModules}`}>
        <Rect x={0} y={0} width={totalModules} height={totalModules} fill={bgColor} />
        {darkRects.map(rect => (
          <Rect key={rect.key} x={rect.x} y={rect.y} width={1} height={1} fill={fgColor} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
