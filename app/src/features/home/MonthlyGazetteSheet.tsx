// B-5 자녀 전용 월간 가족 소식지 PDF 2쪽 A4 4~6컷 펼침면 미리보기 카드 & 시트.
// - ChildStack 전용(ParentStack 0% 침투).
// - DS v4 + v5.1 규칙 준수: ui/ds 만 사용(하드코딩 hex/fontSize/height 0, radiusAlias 0, R-04 굵기 상한 준수).
import React, {type RefObject} from 'react';
import {Share, StyleSheet, useWindowDimensions, View} from 'react-native';
import {copy} from '../../copy/copy';
import {keepTail} from '../../lib/keepTail';
import {getBundledPhotoByIndex} from '../../ui/assets/bundledPhotos';
import {Icon} from '../../ui/assets/icons';
import {AudienceProvider, Button, PolaroidPhotoCard, Sheet, Text, type ButtonHandle} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';

const h = copy.child.home;

export type GazetteStoryCut = {
  key: string;
  dateLabel: string;
  title: string;
  quote: string;
  photoIndex: number;
};

export function MonthlyGazettePreviewCard({
  issueTitle,
  storyCount,
  onOpen,
  buttonRef,
  testID = 'monthly-gazette-preview-card',
}: {
  issueTitle: string;
  storyCount: number;
  onOpen: () => void;
  buttonRef?: RefObject<ButtonHandle | null>;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.previewCard}>
      <View style={styles.previewHead}>
        <View style={styles.badge}>
          <Text role="sub" tone="done">
            {h.gazette_badge}
          </Text>
        </View>
        <Text role="sub" tone="muted">
          {`${issueTitle} · 이야기 ${Math.max(1, storyCount)}건`}
        </Text>
      </View>

      <View style={styles.miniSpread}>
        <PolaroidPhotoCard
          source={getBundledPhotoByIndex(0)}
          alt={h.gazette_badge}
          compactThumb
          testID={`${testID}-thumb`}
        />
        <View style={styles.miniCopy}>
          <Text role="bodyLg">{keepTail(h.gazette_title)}</Text>
          <Text role="sub" tone="muted">
            {keepTail(h.gazette_sub)}
          </Text>
        </View>
      </View>

      <View style={styles.ctaPill}>
        <Button
          testID={`${testID}-cta`}
          kind="text"
          size="dock"
          align="start"
          icon="icon-photo"
          label={h.gazette_cta}
          onPress={onOpen}
          buttonRef={buttonRef}
        />
      </View>
    </View>
  );
}

export function MonthlyGazetteSheet({
  visible,
  issueTitle,
  cuts,
  onClose,
  onOpenPaid,
  returnFocusRef,
  testID = 'monthly-gazette-sheet',
}: {
  visible: boolean;
  issueTitle: string;
  cuts: readonly GazetteStoryCut[];
  onClose: () => void;
  onOpenPaid?: () => void;
  returnFocusRef: RefObject<unknown>;
  testID?: string;
}) {
  const {width, fontScale} = useWindowDimensions();
  const stack = fontScale >= 1.5 || width <= 340;
  const shownCuts = cuts.slice(0, 4);
  const leftCuts = shownCuts.slice(0, 2);
  const rightCuts = shownCuts.slice(2, 4);

  const shareSummary = () => {
    const lines = [
      `[${issueTitle} · ${h.gazette_sheet_title}]`,
      ...shownCuts.map(c => `- ${c.dateLabel}: ${c.title} (${c.quote})`),
    ].join('\n');
    Share.share({message: lines}).catch(() => {});
  };

  return (
    <AudienceProvider value="child">
      <Sheet
        testID={testID}
        visible={visible}
        title={h.gazette_sheet_title}
        sub={h.gazette_sheet_sub}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
        footer={
          <View style={styles.footer}>
            <Button
              testID={`${testID}-share`}
              kind="primary"
              accent="blue"
              size="dock"
              label={h.gazette_share}
              onPress={shareSummary}
            />
            {onOpenPaid ? (
              <Button
                testID={`${testID}-vault`}
                kind="secondary"
                size="dock"
                label={h.gazette_vault_cta}
                onPress={() => {
                  onClose();
                  onOpenPaid();
                }}
              />
            ) : null}
          </View>
        }>
        <View style={styles.stage} testID={`${testID}-stage`}>
          <View style={styles.issueBar}>
            <Text role="body">{issueTitle}</Text>
            <View style={styles.badge}>
              <Text role="sub" tone="done">
                {`A4 2쪽 · ${shownCuts.length}컷`}
              </Text>
            </View>
          </View>

          <View style={stack ? styles.spreadCol : styles.spreadRow} testID={`${testID}-spread`}>
            <View style={styles.page} testID={`${testID}-page-left`}>
              {leftCuts.map(cut => (
                <View key={cut.key} style={styles.cutCard}>
                  <PolaroidPhotoCard
                    source={getBundledPhotoByIndex(cut.photoIndex)}
                    alt={cut.title}
                    glassChip={cut.dateLabel}
                    caption={cut.title}
                    testID={`${testID}-cut-${cut.key}`}
                  />
                  <Text role="sub" tone="muted">
                    {cut.quote}
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={stack ? styles.spineH : styles.spineV}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />

            <View style={styles.page} testID={`${testID}-page-right`}>
              {rightCuts.map(cut => (
                <View key={cut.key} style={styles.cutCard}>
                  <PolaroidPhotoCard
                    source={getBundledPhotoByIndex(cut.photoIndex)}
                    alt={cut.title}
                    glassChip={cut.dateLabel}
                    caption={cut.title}
                    testID={`${testID}-cut-${cut.key}`}
                  />
                  <Text role="sub" tone="muted">
                    {cut.quote}
                  </Text>
                </View>
              ))}
              <View style={styles.pageFoot}>
                <Icon name="icon-mail" size={16} color={ds.color.info} />
                <Text role="sub" tone="muted">
                  {h.gazette_badge}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 10,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 14,
    gap: 10,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  previewHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  miniSpread: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  miniCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  stage: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row + 8,
    borderWidth: 1.5,
    borderColor: ds.color.line,
    padding: 12,
    gap: 10,
  },
  issueBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  spreadRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  spreadCol: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  page: {
    flex: 1,
    minWidth: 0,
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 4,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    padding: 10,
    gap: 10,
  },
  spineV: {
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ds.color.lineSoft,
  },
  spineH: {
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ds.color.lineSoft,
  },
  cutCard: {
    gap: 4,
  },
  pageFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderColor: ds.color.lineGhost,
    paddingTop: 8,
  },
  footer: {
    alignSelf: 'stretch',
    gap: 8,
  },
  ctaPill: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.actionBlueSoft,
    borderRadius: ds.radius.row + 6,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.actionBlue,
    borderBottomColor: ds.color.actionBlueLip,
    paddingHorizontal: 14,
  },
});
