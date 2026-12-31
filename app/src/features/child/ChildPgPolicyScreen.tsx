import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useRoute, type RouteProp} from '@react-navigation/native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import type {ChildParams} from '../../navigation/childParams';
import {
  getPgPolicyTab,
  PG_POLICY_TABS,
  type PgPolicyTabId,
} from '../../shared/pgPolicyContent';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {GhdsBackBar} from '../../ui/ghds/GhdsBackBar';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  HybridHairline,
  HybridText,
} from '../../ui/hybrid/HybridPrimitives';
import {StageAScreen} from '../../ui/stageA/Primitives';
import {HanjiSpreadTransitionView} from '../../ui/tactile/HanjiSpreadTransitionView';

export interface ChildPgPolicyScreenProps {
  readonly initialTab?: PgPolicyTabId;
}

/**
 * 토스페이먼츠 PG 심사 선행 정책 인앱 뷰어 (ChildStack 전용 · GHDS v2.0 G3-S3).
 * - 이중 카드 박스 제거 → 보더리스 단일 원장(0.5pt 헤어라인 구분).
 * - 교환·환불(전자상거래법 제17조 제2항), 제작·배송(₩14,900 / ₩22,900 / ₩45,000),
 *   약관·개인정보(국외 이전 제28조의8), 사업자 정보(사전 고지 대괄호 플레이스홀더 6종) 100% 보존.
 */
export function ChildPgPolicyScreen({initialTab}: ChildPgPolicyScreenProps) {
  const route = useRoute<RouteProp<ChildParams, 'PgPolicy'>>();
  const routeTab = route.params?.initialTab;
  const [activeTabId, setActiveTabId] = useState<PgPolicyTabId>(
    initialTab ?? routeTab ?? 'refund',
  );
  const [transitionDirection, setTransitionDirection] = useState<HanjiTransitionDirection>('open');

  useEffect(() => {
    const next = initialTab ?? routeTab;
    if (next) {
      setTransitionDirection('open');
      setActiveTabId(next);
    }
  }, [initialTab, routeTab]);

  const activeTab = getPgPolicyTab(activeTabId);
  const activeTabIndex = Math.max(
    0,
    PG_POLICY_TABS.findIndex(tab => tab.id === activeTab.id),
  );

  const handleSelectTab = (nextId: PgPolicyTabId) => {
    const nextIdx = PG_POLICY_TABS.findIndex(tab => tab.id === nextId);
    setTransitionDirection(
      nextIdx > activeTabIndex ? 'next' : nextIdx < activeTabIndex ? 'prev' : 'open',
    );
    setActiveTabId(nextId);
  };

  const header = (
    <View style={styles.headerWrap}>
      <GhdsBackBar audience="child" />
      <HybridText variant="eyebrow">가화만사성 · 전자상거래 정책 안내</HybridText>
      <HybridText variant="sectionHeading" accessibilityRole="header">
        환불·배송·사업자 정책 안내
      </HybridText>
    </View>
  );

  return (
    <StageAScreen
      testID="child-pg-policy-screen"
      header={header}
      contentPadding={GHDS_SPACING.screenPadX}
      gap={GHDS_SPACING.s4}>
      <View style={styles.tabsRow} testID="pg-policy-tabs">
        {PG_POLICY_TABS.map(tab => {
          const selected = tab.id === activeTab.id;
          return (
            <GhdsPressable
              key={tab.id}
              testID={`pg-policy-tab-${tab.id}`}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{selected}}
              onPress={() => handleSelectTab(tab.id)}
              style={[styles.tabBtn, selected ? styles.tabBtnActive : styles.tabBtnInactive]}>
              <GhdsText
                role="childMetaLabel"
                tone={selected ? 'onAccent' : 'primary'}
                align="center">
                {tab.label}
              </GhdsText>
            </GhdsPressable>
          );
        })}
      </View>

      <HanjiSpreadTransitionView
        testID="pg-policy-hanji-transition"
        transitionKey={activeTab.id}
        direction={transitionDirection}
        pageIndex={activeTabIndex}
        totalPages={PG_POLICY_TABS.length}
        contentStyle={styles.panelStack}>
        <View testID="pg-policy-ledger" style={styles.ledgerSurface}>
          <View testID="pg-policy-card-stack" style={styles.panelStack}>
            <View testID={`pg-policy-panel-${activeTab.id}`} style={styles.ledgerSection}>
              <HybridText variant="eyebrow">{activeTab.eyebrow}</HybridText>
              <HybridText
                testID="pg-policy-active-title"
                variant="sectionHeading"
                accessibilityRole="header">
                {activeTab.title}
              </HybridText>
              <GhdsText role="childSubtitle" tone="primary">
                {activeTab.lead}
              </GhdsText>
            </View>

            {activeTab.sections.map(section => (
              <View
                key={section.id}
                testID={`pg-policy-section-${section.id}`}
                style={styles.ledgerSection}>
                <HybridHairline />
                <HybridText variant="cardTitle" accessibilityRole="header">
                  {section.heading}
                </HybridText>

                {section.summary ? (
                  <GhdsText role="childBody" tone="secondary">
                    {section.summary}
                  </GhdsText>
                ) : null}

                {section.bullets && section.bullets.length > 0 ? (
                  <View style={styles.bulletList}>
                    {section.bullets.map(bullet => (
                      <View key={bullet} style={styles.bulletRow}>
                        <View style={styles.bulletDot} accessible={false} />
                        <GhdsText role="childBody" tone="primary" style={styles.bulletText}>
                          {bullet}
                        </GhdsText>
                      </View>
                    ))}
                  </View>
                ) : null}

                {section.rows && section.rows.length > 0 ? (
                  <View style={styles.infoList}>
                    {section.rows.map((row, idx) => (
                      <View key={row.label} style={styles.infoBlock}>
                        {idx > 0 ? <HybridHairline /> : null}
                        <View style={styles.infoRow}>
                          <GhdsText role="childMetaLabel" tone="accent">
                            {row.label}
                          </GhdsText>
                          <GhdsText role="childBody" tone="primary">
                            {row.value}
                          </GhdsText>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </HanjiSpreadTransitionView>

      <View style={styles.footerNoteWrap} testID="pg-policy-footer-note">
        <GhdsText role="childCaption" tone="secondary" align="center">
          어르신 전용 액자 화면에는 상품 안내나 결제 창을 노출하지 않으며, 모든 실물 소책자는 비정기 단권 주문형으로만 제공됩니다.
        </GhdsText>
      </View>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    gap: GHDS_SPACING.s1,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.touchGapMin,
  },
  tabBtn: {
    width: '48%',
    flexGrow: 0,
    minHeight: GHDS_SPACING.touchChildMin,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: GHDS_COLORS.hanji.textPrimary,
    borderWidth: 0,
  },
  tabBtnInactive: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderWidth: 0,
  },
  ledgerSurface: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.surface,
    padding: GHDS_SPACING.s5,
  },
  panelStack: {
    gap: GHDS_SPACING.s4,
  },
  ledgerSection: {
    gap: GHDS_SPACING.s3,
  },
  bulletList: {
    gap: GHDS_SPACING.s3,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: GHDS_SPACING.s2,
  },
  bulletDot: {
    width: 6,
    minHeight: 6,
    borderRadius: GHDS_RADIUS.edgeCue,
    backgroundColor: GHDS_COLORS.hanji.accentWarmDot,
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
  },
  infoList: {
    gap: GHDS_SPACING.s3,
  },
  infoBlock: {
    gap: GHDS_SPACING.s3,
  },
  infoRow: {
    gap: GHDS_SPACING.s1,
  },
  footerNoteWrap: {
    paddingTop: GHDS_SPACING.s2,
    paddingBottom: GHDS_SPACING.s8,
    paddingHorizontal: GHDS_SPACING.s2,
  },
});
