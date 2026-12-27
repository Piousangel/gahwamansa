// B-5 + v7 킬러 ①: 자녀 전용 월간 가족 소식지 2쪽 A4 펼침면 / 좁은 화면 2쪽 페이저 + 1탭 가족 단톡방 공유 카드.
// - ChildStack 전용(ParentStack 0% 침투, layerBaseline.test.ts MONETIZATION_MODULE_RE 가드).
// - DS v4 + v5.1 규칙 준수: ui/ds 만 사용(하드코딩 hex/fontSize/height 0, radiusAlias 0, R-04 굵기 상한 준수).
import React, {useState, type RefObject} from 'react';
import {Share, StyleSheet, useWindowDimensions, View} from 'react-native';
import {copy} from '../../copy/copy';
import {keepTail} from '../../lib/keepTail';
import {buildGazetteSharePayload} from '../../shared/monthlyGazetteShare';
import {resolveBundledPhotoSource, resolvePhotoForQuestion} from '../../ui/assets/bundledPhotos';
import {Icon} from '../../ui/assets/icons';
import {AudienceProvider, Button, PolaroidPhotoCard, Sheet, Text, type ButtonHandle} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {SegmentTabs} from '../../ui/SegmentTabs';

const h = copy.child.home;

export type GazetteStoryCut = {
  key: string;
  dateLabel: string;
  title: string;
  quote: string;
  photoIndex: number;
  photoUrl?: string | null;
  questionId?: string | null;
};

type GazettePageTab = 'p1' | 'p2';

function resolveCutSource(cut: GazetteStoryCut) {
  return (
    resolveBundledPhotoSource(cut.photoUrl, cut.photoIndex, `${cut.questionId ?? ''} ${cut.title}`) ??
    resolvePhotoForQuestion(cut.questionId ?? cut.title, cut.quote, cut.photoIndex)
  );
}

export function MonthlyGazettePreviewCard({
  issueTitle,
  storyCount,
  leadPhotoUrl,
  leadTopicHint,
  onOpen,
  buttonRef,
  testID = 'monthly-gazette-preview-card',
}: {
  issueTitle: string;
  storyCount: number;
  leadPhotoUrl?: string | null;
  leadTopicHint?: string | null;
  onOpen: () => void;
  buttonRef?: RefObject<ButtonHandle | null>;
  testID?: string;
}) {
  const {width, fontScale} = useWindowDimensions();
  const stackSpread = fontScale >= 1.5 || width <= 340;
  const thumbSource =
    resolveBundledPhotoSource(leadPhotoUrl, 0, leadTopicHint) ??
    resolvePhotoForQuestion(leadTopicHint, issueTitle, 0);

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

      <View style={stackSpread ? styles.miniSpreadCol : styles.miniSpread}>
        {stackSpread ? null : (
          <PolaroidPhotoCard
            source={thumbSource}
            alt={h.gazette_badge}
            compactThumb
            embedded
            testID={`${testID}-thumb`}
          />
        )}
        <View style={stackSpread ? styles.miniCopyFull : styles.miniCopy}>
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
  totalStories,
  onClose,
  onOpenPaid,
  onInviteSibling,
  onShareTracked,
  returnFocusRef,
  testID = 'monthly-gazette-sheet',
}: {
  visible: boolean;
  issueTitle: string;
  cuts: readonly GazetteStoryCut[];
  totalStories?: number;
  onClose: () => void;
  onOpenPaid?: () => void;
  onInviteSibling?: () => void;
  onShareTracked?: () => void;
  returnFocusRef: RefObject<unknown>;
  testID?: string;
}) {
  const {width, height, fontScale} = useWindowDimensions();
  const usePager = width < 420 || fontScale >= 1.3;
  const compactFooter = fontScale >= 1.5 || height <= 820;
  const [pageTab, setPageTab] = useState<GazettePageTab>('p1');
  const shownCuts = cuts.slice(0, 4);
  const leftCuts = shownCuts.slice(0, 2);
  const rightCuts = shownCuts.slice(2, 4);
  const storyTotal = Math.max(shownCuts.length, totalStories ?? shownCuts.length, 1);

  const shareSummary = () => {
    const payload = buildGazetteSharePayload({
      issueTitle,
      cuts: shownCuts,
      totalStories: storyTotal,
    });
    onShareTracked?.();
    Share.share({title: payload.title, message: payload.message}).catch(() => {});
  };

  const renderPage = (pageCuts: readonly GazetteStoryCut[], masthead: string, pageId: string, showFoot = false) => (
    <View style={styles.page} testID={`${testID}-${pageId}`}>
      {usePager ? null : (
        <View style={styles.masthead}>
          <Text role="sub" tone="muted">
            {masthead}
          </Text>
        </View>
      )}
      {pageCuts.map(cut => (
        <View key={cut.key} style={styles.cutCard}>
          <PolaroidPhotoCard
            source={resolveCutSource(cut)}
            alt={cut.title}
            aspect={usePager ? '16/9' : '16/10'}
            compactSpread={!usePager}
            embedded
            glassChip={cut.dateLabel}
            caption={cut.title}
            testID={`${testID}-cut-${cut.key}`}
          />
          <Text role="sub" tone="muted">
            {cut.quote}
          </Text>
        </View>
      ))}
      {showFoot ? (
        <View style={styles.pageFoot}>
          <Icon name="icon-mail" size={16} color={ds.color.info} />
          <Text role="sub" tone="muted">
            {h.gazette_badge}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const secondaryFooterActions = (
    <>
      {onInviteSibling ? (
        <Button
          testID={`${testID}-invite-sibling`}
          kind="secondary"
          size="dock"
          even
          icon="icon-family"
          label={h.gazette_invite_sibling}
          onPress={() => {
            onClose();
            onInviteSibling();
          }}
        />
      ) : null}
      {onOpenPaid ? (
        <Button
          testID={`${testID}-vault`}
          kind={onInviteSibling ? 'text' : 'secondary'}
          size="dock"
          even={!onInviteSibling}
          label={h.gazette_vault_cta}
          onPress={() => {
            onClose();
            onOpenPaid();
          }}
        />
      ) : null}
    </>
  );

  return (
    <AudienceProvider value="child">
      <Sheet
        testID={testID}
        visible={visible}
        title={keepTail(h.gazette_sheet_title)}
        sub={compactFooter ? undefined : h.gazette_sheet_sub}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
        footer={
          <View style={styles.footer}>
            <Button
              testID={`${testID}-share`}
              kind="primary"
              accent="wood"
              size="dock"
              even
              label={h.gazette_share}
              onPress={shareSummary}
            />
            {compactFooter ? null : secondaryFooterActions}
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

          {usePager ? (
            <View style={styles.pagerWrap} testID={`${testID}-pager`}>
              <SegmentTabs
                testID={`${testID}-tabs`}
                items={[
                  {key: 'p1', label: h.gazette_page1_tab},
                  {key: 'p2', label: h.gazette_page2_tab},
                ]}
                selected={pageTab}
                onSelect={setPageTab}
              />
              {pageTab === 'p1'
                ? renderPage(leftCuts, h.gazette_page1_tab, 'page-left')
                : renderPage(rightCuts.length > 0 ? rightCuts : leftCuts, h.gazette_page2_tab, 'page-right', true)}
            </View>
          ) : (
            <View style={styles.spreadRow} testID={`${testID}-spread`}>
              {renderPage(leftCuts, h.gazette_page1_tab, 'page-left')}
              <View
                style={styles.spineV}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              {renderPage(rightCuts.length > 0 ? rightCuts : leftCuts, h.gazette_page2_tab, 'page-right', true)}
            </View>
          )}
        </View>
        {compactFooter && (onInviteSibling || onOpenPaid) ? (
          <View style={styles.bodySecondaryActions} testID={`${testID}-body-actions`}>
            {secondaryFooterActions}
          </View>
        ) : null}
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 12,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 16,
    gap: 10,
    boxShadow: '0px 3px 12px rgba(45, 34, 24, 0.07)',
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
  miniSpreadCol: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
  },
  miniCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  miniCopyFull: {
    alignSelf: 'stretch',
    gap: 4,
  },
  bodySecondaryActions: {
    alignSelf: 'stretch',
    gap: 8,
    marginTop: 4,
  },
  stage: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row + 10,
    padding: 10,
    gap: 8,
  },
  issueBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  pagerWrap: {
    alignSelf: 'stretch',
    gap: 8,
  },
  spreadRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  page: {
    flex: 1,
    minWidth: 0,
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 4,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    padding: 8,
    gap: 6,
  },
  masthead: {
    borderBottomWidth: 1,
    borderColor: ds.color.lineSoft,
    paddingBottom: 4,
  },
  spineV: {
    borderLeftWidth: 1,
    borderColor: ds.color.paperEdge,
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
    gap: 6,
  },
  ctaPill: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 14,
  },
});
