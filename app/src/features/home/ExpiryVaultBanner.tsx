// Studio OS v5 Wave 5 Stage 2: 자녀 지난 날(ChildReport) D-7 만료 보관 안내 배너 → 1탭 PaidSheet 연결.
// - 따뜻한 한지(noticeSoft)·숲초록(doneSoft/doneInk)·갈색(action) 톤만 사용(빨간 공포 경고·카운트다운 0%).
// - 무료 직접 저장 선택지를 영구 보관함과 동등하게 안내한다(인질극 0%).
// - ui/ds 토큰·컴포넌트만 사용(하드코딩 hex/fontSize/height 0, deprecatedColor/radiusAlias 0).
// - R-04 준수: 굵기 700 역할 0개 추가(ChildReport 상한 <= 3 보존), 48dp+ 터치 타깃, 200%/320dp 대응.
// - ParentStack 0% 침투(layerBaseline.test.ts 정적·동적 import BFS 가드 강제).
import React, {type RefObject} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import {AudienceProvider, Button, Text, type ButtonHandle} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {keepTail} from '../../lib/keepTail';
import type {ExpiryVaultBannerModel} from '../../shared/expiryVaultBanner';

export function ExpiryVaultBanner({
  model,
  onOpenPaid,
  buttonRef,
  testID = 'child-expiry-vault-banner',
}: {
  model: ExpiryVaultBannerModel;
  onOpenPaid: () => void;
  buttonRef?: RefObject<ButtonHandle | null>;
  testID?: string;
}) {
  const {fontScale, width} = useWindowDimensions();
  if (!model.visible) {
    return null;
  }
  const compact = fontScale >= 1.5 || width <= 340;

  return (
    <AudienceProvider value="child">
      <View testID={testID} style={styles.wrap}>
        <View style={styles.card}>
          <View testID={`${testID}-badge`} style={styles.badge}>
            {compact ? null : (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-info" size={18} color={ds.color.doneInk} />
              </View>
            )}
            <Text role="sub" tone="done">
              {model.badgeText}
            </Text>
          </View>

          <View style={styles.copyGroup} accessible accessibilityLabel={`${model.title}. ${model.body}`}>
            <Text testID={`${testID}-title`} role="bodyLg">
              {keepTail(model.title)}
            </Text>
            <Text testID={`${testID}-body`} role="sub" tone="muted">
              {keepTail(model.body)}
            </Text>
          </View>

          <Button
            testID={`${testID}-cta`}
            kind="text"
            size="dock"
            align="start"
            icon="icon-chevron-right"
            label={model.ctaLabel}
            accessibilityLabel={model.ctaLabel}
            accessibilityHint={model.title}
            onPress={onOpenPaid}
            buttonRef={buttonRef}
          />
        </View>
      </View>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    marginBottom: 10,
  },
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.noticeSoft,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.line,
    borderBottomColor: ds.color.cardLip,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  copyGroup: {
    alignSelf: 'stretch',
    gap: 4,
  },
});
