import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import {
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
} from '../../design-system';
import {
  createDefaultMonthlyMagazine,
  groupMagazineSpreads,
  type MagazinePage,
  type MagazineSpread,
  type MonthlyMagazineDocument,
} from '../../shared/magazineLayoutCore';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {GhdsText} from '../ghds/GhdsText';
import {useSafeInsetsOptional} from '../safeInsets';
import {HanjiSpreadTransitionView} from '../tactile/HanjiSpreadTransitionView';
import {
  StageAButton,
  StageADivider,
  StageAPhoto,
  StageAText,
} from './Primitives';
import {QrCodeSvg} from './QrCodeSvg';

export interface MagazinePageSheetProps {
  readonly page: MagazinePage;
  readonly compact?: boolean;
  readonly qrSize?: number;
}

/**
 * 종이 소식지 단일 지면(A5 무광 코튼지) 렌더러.
 * - 사진 위 텍스트 오버레이 0건, 큰글씨 명조 캡션, 실제 스캔 가능한 ISO/IEC 18004 QR 배치.
 */
export function MagazinePageSheet({page, compact = false, qrSize}: MagazinePageSheetProps) {
  const resolvedQr = qrSize ?? (compact ? 72 : 104);
  const milestoneCover = page.kind === 'cover' ? page.milestoneCover : undefined;
  const mcPalette = milestoneCover?.palette;

  return (
    <View
      style={[
        styles.paperSheet,
        compact ? styles.paperSheetCompact : styles.paperSheetWide,
        mcPalette ? {backgroundColor: mcPalette.surface} : null,
      ]}
      testID={`magazine-page-${page.pageNumber}`}>
      <View style={styles.folioTop} testID={`magazine-folio-top-${page.pageNumber}`}>
        {mcPalette ? (
          <>
            <GhdsText
              testID={`magazine-folio-label-${page.pageNumber}`}
              role="childCaption"
              colorOverride={mcPalette.accentInk}
              style={styles.folioTextShrink}>
              가화만사성 특별판 소책자
            </GhdsText>
            <GhdsText
              testID={`magazine-folio-page-${page.pageNumber}`}
              role="childCaption"
              colorOverride={mcPalette.bodyInk}
              style={styles.folioTextShrink}>
              {`${page.pageNumber} / 16쪽`}
            </GhdsText>
          </>
        ) : (
          <>
            <StageAText
              testID={`magazine-folio-label-${page.pageNumber}`}
              role="childMeta"
              tone="muted"
              style={styles.folioTextShrink}>
              가화만사성 월간 소식지
            </StageAText>
            <StageAText
              testID={`magazine-folio-page-${page.pageNumber}`}
              role="childMeta"
              tone="walnut"
              style={styles.folioTextShrink}>
              {`${page.pageNumber} / 16쪽`}
            </StageAText>
          </>
        )}
      </View>

      {mcPalette ? (
        <View
          accessible={false}
          style={[
            styles.milestoneDivider,
            {backgroundColor: mcPalette.ornamentStroke, opacity: mcPalette.ornamentAlpha},
          ]}
        />
      ) : (
        <StageADivider />
      )}

      {page.kind === 'cover' && milestoneCover && mcPalette ? (
        <View style={styles.milestoneCoverWrap}>
          <View
            accessible={false}
            style={[styles.milestoneSpineBar, {backgroundColor: mcPalette.spineAccent}]}
          />
          <View style={styles.coverBodyFlex}>
            <View style={styles.milestoneTopRow}>
              <View style={styles.milestoneBadgeGroup}>
                {milestoneCover.sealStamp ? (
                  <View
                    testID="magazine-cover-milestone-seal"
                    accessible={false}
                    style={[styles.milestoneVerticalSeal, {backgroundColor: mcPalette.sealBg}]}>
                    <GhdsText
                      role="childSealMicro"
                      align="center"
                      colorOverride={mcPalette.sealInk}>
                      {milestoneCover.sealStamp}
                    </GhdsText>
                  </View>
                ) : null}
                <View style={[styles.milestoneSealBadge, {backgroundColor: mcPalette.sealBg}]}>
                  <GhdsText
                    testID="magazine-cover-milestone-badge"
                    role="childCaption"
                    colorOverride={mcPalette.sealInk}
                    style={styles.folioTextShrink}>
                    {milestoneCover.badgeLabel}
                  </GhdsText>
                </View>
              </View>
              <GhdsText
                testID="magazine-cover-milestone-vertical"
                role="elderHeading"
                colorOverride={mcPalette.accentInk}
                style={styles.milestoneVerticalText}>
                {milestoneCover.verticalTitle}
              </GhdsText>
            </View>
            <GhdsText
              testID="magazine-cover-edition-mark"
              role="childMetaLabel"
              colorOverride={mcPalette.accentInk}
              style={styles.folioTextShrink}>
              {`${page.familyName} · ${page.issueLabel}`}
            </GhdsText>
            <GhdsText
              testID="magazine-cover-milestone-title"
              role="elderTitle"
              accessibilityRole="header"
              colorOverride={mcPalette.titleInk}
              style={styles.folioTextShrink}>
              {page.title}
            </GhdsText>
            <GhdsText
              testID="magazine-cover-subtitle"
              role="childSubtitle"
              colorOverride={mcPalette.bodyInk}
              style={styles.folioTextShrink}>
              {page.subtitle}
            </GhdsText>
            <StageAPhoto
              source={page.heroPhoto}
              aspectRatio={4 / 3}
              radius={GHDS_RADIUS.chip}
              accessibilityLabel={page.heroPhotoAlt}
            />
            <View style={[styles.milestoneDedicationBox, {backgroundColor: mcPalette.innerMat}]}>
              <GhdsText role="childCaption" colorOverride={mcPalette.accentInk}>
                가족의 헌사
              </GhdsText>
              <GhdsText
                testID="magazine-cover-milestone-dedication"
                role="elderSerifBody"
                colorOverride={mcPalette.bodyInk}
                style={styles.folioTextShrink}>
                {milestoneCover.dedication}
              </GhdsText>
            </View>
            <View
              testID="magazine-cover-colophon"
              style={[styles.coverColophon, {backgroundColor: mcPalette.innerMat}]}>
              <GhdsText
                role="childCaption"
                colorOverride={mcPalette.bodyInk}
                style={styles.folioTextShrink}>
                {`${milestoneCover.editorialToneNote} · ${page.paperSpecLabel}`}
              </GhdsText>
            </View>
          </View>
        </View>
      ) : null}

      {page.kind === 'cover' && !milestoneCover ? (
        <View style={styles.milestoneCoverWrap}>
          <View accessible={false} style={styles.standardSpineBar} />
          <View style={styles.coverBodyFlex}>
            <StageAText
              testID="magazine-cover-edition-mark"
              role="childMeta"
              tone="pine"
              style={styles.folioTextShrink}>
              {`${page.familyName} · ${page.issueLabel}`}
            </StageAText>
            <StageAText
              role={compact ? 'childHeading' : 'elderQuestion'}
              tone="primary"
              serif
              accessibilityRole="header"
              style={styles.folioTextShrink}>
              {page.title}
            </StageAText>
            <StageAText
              testID="magazine-cover-subtitle"
              role={compact ? 'childBody' : 'elderBody'}
              tone="muted"
              style={styles.folioTextShrink}>
              {page.subtitle}
            </StageAText>
            <StageAPhoto
              source={page.heroPhoto}
              aspectRatio={4 / 3}
              radius={GHDS_RADIUS.chip}
              accessibilityLabel={page.heroPhotoAlt}
            />
            <View testID="magazine-cover-colophon" style={styles.coverColophon}>
              <StageAText role="childMeta" tone="walnut" style={styles.folioTextShrink}>
                {page.paperSpecLabel}
              </StageAText>
            </View>
          </View>
        </View>
      ) : null}

      {page.kind === 'toc' ? (
        <View style={styles.tocBody}>
          <StageAText role="childMeta" tone="pine">
            {page.issueLabel}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="primary" serif>
            {page.heading}
          </StageAText>
          <View style={styles.tocList}>
            {page.sections.map(sec => (
              <View key={sec.label} style={styles.tocRow}>
                <StageAText role="childBody" tone="primary" style={styles.flexOne}>
                  {sec.label}
                </StageAText>
                <StageAText role="childMeta" tone="pine">
                  {sec.pageRange}
                </StageAText>
              </View>
            ))}
          </View>
          <StageADivider />
          <StageAText role="childTitle" tone="walnut">
            {`함께한 가족 (${page.participants.length}명)`}
          </StageAText>
          <View style={styles.participantGrid}>
            {page.participants.length > 0 ? (
              page.participants.map(p => (
                <View key={p.id} style={styles.participantChip}>
                  <StageAText role="childMeta" tone="primary">
                    {`${p.roleLabel} ${p.name}`}
                  </StageAText>
                  {p.contributionNote ? (
                    <StageAText role="childMeta" tone="muted">
                      {p.contributionNote}
                    </StageAText>
                  ) : null}
                </View>
              ))
            ) : (
              <StageAText role="childMeta" tone="muted">
                이달의 사진과 목소리가 모이면 함께한 가족 이름이 여기에 담겨요
              </StageAText>
            )}
          </View>
        </View>
      ) : null}

      {page.kind === 'photo_page' ? (
        <View style={styles.photoPageBody}>
          <StageAText role="childMeta" tone="pine">
            {`${page.spreadIndex}장 · ${page.sectionTitle}`}
          </StageAText>
          {page.slots.length > 0 ? (
            page.slots.map(slot => (
              <View key={slot.id} testID={`magazine-photo-slot-${slot.id}`} style={styles.photoSlot}>
                <StageAPhoto
                  source={slot.photo}
                  aspectRatio={compact ? 16 / 9 : 16 / 10}
                  radius={GHDS_RADIUS.chip}
                  accessibilityLabel={slot.photoAlt}
                />
                <View style={styles.captionAndQr}>
                  <View style={styles.captionCol}>
                    <StageAText role="childMeta" tone="pine" style={styles.folioTextShrink}>
                      {`${slot.senderLine} · ${slot.dateLabel}`}
                    </StageAText>
                    <StageAText
                      role={compact ? 'childTitle' : 'elderCaption'}
                      tone="primary"
                      serif
                      style={styles.folioTextShrink}>
                      {slot.caption}
                    </StageAText>
                    {slot.voiceUrl ? (
                      <StageAText role="childMeta" tone="muted" style={styles.folioTextShrink}>
                        {`목소리 듣기${slot.voiceDurationLabel ? ` (${slot.voiceDurationLabel})` : ''} · 카메라로 QR 비추기`}
                      </StageAText>
                    ) : null}
                  </View>
                  {slot.qr ? (
                    <View style={styles.qrCol}>
                      <QrCodeSvg
                        testID={`magazine-qr-${slot.id}`}
                        qr={slot.qr}
                        size={resolvedQr}
                        accessibilityLabel={`${slot.senderLine} 목소리 편지 QR 코드`}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.quietSlot}>
              <StageAText role="childBody" tone="muted" serif>
                {page.quietNote}
              </StageAText>
            </View>
          )}
        </View>
      ) : null}

      {page.kind === 'sunday_story' ? (
        <View style={styles.sundayBody} testID="magazine-p15-sunday-story">
          <View style={styles.sundayHeaderBand}>
            <StageAText role="childMeta" tone="pine" style={styles.folioTextShrink}>
              {`52주 일요일 인생 이야기 · ${page.week}주차`}
            </StageAText>
            {page.seasonLabel || page.holidayTag ? (
              <StageAText
                role="childMeta"
                tone="pine"
                testID="magazine-sunday-season-tag"
                style={styles.folioTextShrink}>
                {[page.seasonLabel, page.holidayTag].filter(Boolean).join(' · ')}
              </StageAText>
            ) : null}
          </View>
          <StageAText role="childMeta" tone="walnut" style={styles.folioTextShrink}>
            {`${page.chapterTitle} · ${page.recordedDate} · ${page.durationLabel}`}
          </StageAText>
          <StageAText
            role={compact ? 'childHeading' : 'elderCaption'}
            tone="primary"
            serif
            accessibilityRole="header"
            style={styles.folioTextShrink}>
            {page.question}
          </StageAText>
          <View style={styles.transcriptQuote}>
            <View style={styles.transcriptAccentBar} accessible={false} />
            <View style={styles.transcriptQuoteBody}>
              <StageAText
                role={compact ? 'childBody' : 'elderBody'}
                tone="primary"
                serif
                style={styles.folioTextShrink}>
                {page.editedTranscript}
              </StageAText>
            </View>
          </View>
          <View style={styles.sundayQrRow}>
            <View style={styles.sundayQrTextCol}>
              <StageAText role="childTitle" tone="pine" style={styles.folioTextShrink}>
                부모님 육성 그대로 다시 듣기
              </StageAText>
              <StageAText role="childMeta" tone="muted" style={styles.folioTextShrink}>
                휴대폰 카메라로 QR을 비추면 원본 목소리가 바로 재생됩니다
              </StageAText>
            </View>
            <QrCodeSvg
              testID="magazine-qr-sunday-story"
              qr={page.qr}
              size={resolvedQr}
              accessibilityLabel="일요일 인생 이야기 원본 목소리 QR 코드"
            />
          </View>
          <StageAText role="childMeta" tone="muted" testID="magazine-sunday-booklet-note">
            단권 주문형 16쪽 코튼 한지 책자 · 음성 QR 영구 보관
          </StageAText>
        </View>
      ) : null}

      {page.kind === 'sunday_story_rest' ? (
        <View style={styles.sundayBody} testID="magazine-p15-sunday-story">
          <StageAText role="childMeta" tone="pine">
            이달의 일요일 인생 이야기 · 한지 여백
          </StageAText>
          <StageAText role="childMeta" tone="walnut">
            {`${page.chapterTitle} · ${page.recordedDate}`}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="primary" serif>
            {page.question}
          </StageAText>
          <View style={styles.transcriptQuote}>
            <View style={styles.transcriptAccentBar} accessible={false} />
            <View style={styles.transcriptQuoteBody}>
              <StageAText role={compact ? 'childBody' : 'elderBody'} tone="primary" serif>
                {page.editedTranscript}
              </StageAText>
            </View>
          </View>
          <View style={styles.quietSlot}>
            <StageAText role="childMeta" tone="muted">
              부모님이 일요일 이야기를 들려주시면 원본 목소리 QR이 자동으로 실려요
            </StageAText>
          </View>
          <StageAText role="childMeta" tone="muted" testID="magazine-sunday-booklet-note">
            단권 주문형 16쪽 코튼 한지 책자 · 음성 QR 영구 보관
          </StageAText>
        </View>
      ) : null}

      {page.kind === 'back_cover' ? (
        <View style={styles.backCoverBody} testID="magazine-p16-colophon">
          <StageAText role="childMeta" tone="pine" style={styles.folioTextShrink}>
            {`${page.familyName} · ${page.issueLabel}`}
          </StageAText>
          <StageAText
            role={compact ? 'childHeading' : 'elderCaption'}
            tone="walnut"
            serif
            accessibilityRole="header"
            style={styles.folioTextShrink}>
            가화만사성 3대 영구 가족 약속
          </StageAText>
          <View style={styles.guaranteeBox}>
            <StageAText role="childTitle" tone="pine" style={styles.folioTextShrink}>
              {page.lifetimeGuaranteeLine}
            </StageAText>
          </View>
          <View style={styles.promiseList}>
            {page.promises.map((p, i) => (
              <View key={p.id} style={styles.promiseCard}>
                <StageAText role="childTitle" tone="primary" style={styles.folioTextShrink}>
                  {`${i + 1}. ${p.title}`}
                </StageAText>
                <StageAText role="childMeta" tone="muted" style={styles.folioTextShrink}>
                  {p.body}
                </StageAText>
              </View>
            ))}
          </View>
          <StageADivider />
          <View style={styles.colophonCard} testID="magazine-p16-colophon-box">
            <StageAText role="childMeta" tone="pine" style={styles.folioTextShrink}>
              가족 판권 · 발행 정보
            </StageAText>
            <StageAText role="childTitle" tone="primary" serif style={styles.folioTextShrink}>
              {`${page.familyName} · ${page.issueLabel}`}
            </StageAText>
            <StageAText role="childMeta" tone="muted" style={styles.folioTextShrink}>
              {page.colophon}
            </StageAText>
          </View>
        </View>
      ) : null}

      <View style={styles.folioBottom} testID={`magazine-folio-bottom-${page.pageNumber}`}>
        {mcPalette ? (
          <GhdsText
            testID={`magazine-folio-bottom-text-${page.pageNumber}`}
            role="childCaption"
            align="center"
            numberOfLines={1}
            colorOverride={mcPalette.bodyInk}
            style={styles.folioBottomText}>
            {`—\u00A0${page.pageNumber}\u00A0—`}
          </GhdsText>
        ) : (
          <StageAText
            testID={`magazine-folio-bottom-text-${page.pageNumber}`}
            role="childMeta"
            tone="walnut"
            align="center"
            numberOfLines={1}
            style={styles.folioBottomText}>
            {`—\u00A0${page.pageNumber}\u00A0—`}
          </StageAText>
        )}
      </View>
    </View>
  );
}

/**
 * 2쪽 나란히 펼침면 캔버스 (가로형 고해상도 미리보기 및 모달 공용).
 */
export function MagazineSpreadCanvas({
  spread,
  document,
  sideBySide = true,
  showHeader = true,
  flatCanvas = false,
  qrSize,
}: {
  readonly spread: MagazineSpread;
  readonly document: MonthlyMagazineDocument;
  readonly sideBySide?: boolean;
  readonly showHeader?: boolean;
  readonly flatCanvas?: boolean;
  readonly qrSize?: number;
}) {
  return (
    <View
      style={flatCanvas ? styles.spreadCanvasFlat : styles.spreadCanvas}
      testID="magazine-spread-canvas">
      {showHeader ? (
        <View style={styles.spreadHeader}>
          <View style={styles.spreadTitleCol}>
            <StageAText role="childHeading" tone="walnut" serif>
              {`${document.familyName} · ${document.issueLabel}`}
            </StageAText>
            <StageAText role="childMeta" tone="muted">
              {`${document.paperSpec.format} · ${document.paperSpec.paperStock} · ${document.paperSpec.typography} · 총 16쪽`}
            </StageAText>
          </View>
          <View style={styles.spreadBadge}>
            <StageAText role="childMeta" tone="pine">
              {`펼침면 ${spread.spreadNumber} / 8 (${spread.label})`}
            </StageAText>
          </View>
        </View>
      ) : null}

      <View style={sideBySide ? styles.bookSpreadRow : styles.bookSpreadStack}>
        <View style={sideBySide ? styles.bookHalfLeft : styles.bookHalfStack}>
          <MagazinePageSheet page={spread.left} compact={!sideBySide} qrSize={qrSize} />
        </View>
        {sideBySide ? <View style={styles.bookSpine} /> : null}
        <View style={sideBySide ? styles.bookHalfRight : styles.bookHalfStack}>
          <MagazinePageSheet page={spread.right} compact={!sideBySide} qrSize={qrSize} />
        </View>
      </View>
    </View>
  );
}

export interface MagazineSpreadModalProps {
  readonly visible: boolean;
  readonly document?: MonthlyMagazineDocument;
  readonly initialSpreadIndex?: number;
  readonly onClose: () => void;
}

/**
 * 16쪽 종이 소식지 펼침면 탐색 모달 (ChildPrintStoreScreen 실연동).
 * - p.1~16 전체 8개 펼침면을 좌/우 탐색하며 실제 사진·큰글씨 명조·스캔 가능 QR을 확인한다.
 * - 단권 주문형 안내만 표시, 디지털 패스 언급 0건.
 */
export function MagazineSpreadModal({
  visible,
  document,
  initialSpreadIndex = 1,
  onClose,
}: MagazineSpreadModalProps) {
  const doc = useMemo(() => document ?? createDefaultMonthlyMagazine(), [document]);
  const spreads = useMemo(() => groupMagazineSpreads(doc), [doc]);
  const actualQrSummary = useMemo(() => {
    let photoCount = 0;
    let photoQrCount = 0;
    let sundayQrCount = 0;
    for (const page of doc.pages) {
      if (page.kind === 'photo_page') {
        photoCount += page.slots.length;
        for (const slot of page.slots) {
          if (slot.qr) {
            photoQrCount += 1;
          }
        }
      } else if (page.kind === 'sunday_story' && page.qr) {
        sundayQrCount += 1;
      }
    }
    return {
      photoCount,
      photoQrCount,
      sundayQrCount,
      totalQrCount: photoQrCount + sundayQrCount,
    };
  }, [doc.pages]);
  const insets = useSafeInsetsOptional();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [spreadIdx, setSpreadIdx] = useState(
    Math.max(0, Math.min(spreads.length - 1, initialSpreadIndex)),
  );
  const [spreadDirection, setSpreadDirection] = useState<HanjiTransitionDirection>('open');

  useEffect(() => {
    if (visible) {
      setSpreadDirection('open');
      setSpreadIdx(Math.max(0, Math.min(spreads.length - 1, initialSpreadIndex)));
    }
  }, [visible, initialSpreadIndex, spreads.length]);

  useEffect(() => {
    if (visible) {
      scrollRef.current?.scrollTo?.({y: 0, animated: false});
    }
  }, [visible, spreadIdx]);

  if (!visible) {
    return null;
  }

  const current = spreads[spreadIdx] ?? spreads[0];
  const scrimSafeStyle = {
    paddingTop: Math.max(GHDS_SPACING.s3, insets.top + GHDS_SPACING.s2),
    paddingBottom: Math.max(GHDS_SPACING.s3, insets.bottom + GHDS_SPACING.s2),
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={[styles.scrim, scrimSafeStyle]} testID="magazine-spread-modal">
        <View style={styles.modalCard}>
          <View style={styles.modalTop}>
            <View style={styles.flexOne}>
              <StageAText role="childHeading" tone="walnut" serif>
                16쪽 종이 소식지 펼침면
              </StageAText>
              <StageAText
                testID="magazine-spread-meta"
                role="childMeta"
                tone="pine"
                style={styles.folioTextShrink}>
                {actualQrSummary.photoCount > 0
                  ? `${doc.issueLabel} · ${current.label} · 사진 ${actualQrSummary.photoCount}장 · 음성 QR ${actualQrSummary.totalQrCount}개 수록`
                  : `${doc.issueLabel} · ${current.label} · 음성 QR ${actualQrSummary.totalQrCount}개 수록`}
              </StageAText>
            </View>
            <StageAButton
              testID="magazine-spread-close"
              label="닫기"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              onPress={onClose}
              style={styles.closeBtn}
            />
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={false}>
            <HanjiSpreadTransitionView
              testID="magazine-hanji-spread-transition"
              transitionKey={`${doc.issueLabel}-${spreadIdx}`}
              direction={spreadDirection}
              pageIndex={spreadIdx}
              totalPages={spreads.length}>
              <MagazineSpreadCanvas
                spread={current}
                document={doc}
                sideBySide={false}
                showHeader={false}
                flatCanvas
                qrSize={72}
              />
            </HanjiSpreadTransitionView>
          </ScrollView>

          <View style={styles.pagerRow}>
            <StageAButton
              testID="magazine-spread-prev"
              label="이전 펼침면"
              icon="chevronLeft"
              variant="paper"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              disabled={spreadIdx <= 0}
              onPress={() => {
                setSpreadDirection('prev');
                setSpreadIdx(i => Math.max(0, i - 1));
              }}
              style={styles.pagerBtn}
            />
            <StageAText
              role="childMeta"
              tone="walnut"
              align="center"
              testID="magazine-spread-indicator"
              style={styles.folioTextShrink}>
              {`${spreadIdx + 1} / ${spreads.length} (${current.label})`}
            </StageAText>
            <StageAButton
              testID="magazine-spread-next"
              label="다음 펼침면"
              trailingIcon="chevronRight"
              variant="pine"
              minHeight={GHDS_SPACING.touchChildMin}
              elder={false}
              disabled={spreadIdx >= spreads.length - 1}
              onPress={() => {
                setSpreadDirection('next');
                setSpreadIdx(i => Math.min(spreads.length - 1, i + 1));
              }}
              style={styles.pagerBtn}
            />
          </View>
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
    padding: GHDS_SPACING.s3,
  },
  modalCard: {
    maxHeight: '92%',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
  },
  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  closeBtn: {paddingHorizontal: GHDS_SPACING.s35},
  modalScroll: {flexGrow: 0},
  modalScrollContent: {gap: GHDS_SPACING.s3, paddingBottom: GHDS_SPACING.s2},
  pagerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.touchGapMin,
    paddingTop: GHDS_SPACING.s1,
  },
  pagerBtn: {flex: 1, minWidth: 112, paddingHorizontal: 10},
  spreadCanvas: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    padding: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s4,
  },
  spreadCanvasFlat: {
    gap: GHDS_SPACING.s3,
  },
  spreadHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  spreadTitleCol: {gap: 3, flexShrink: 1},
  spreadBadge: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    borderRadius: GHDS_RADIUS.chip,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 6,
  },
  bookSpreadRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    elevation: 2,
    overflow: 'hidden',
  },
  bookSpreadStack: {
    gap: GHDS_SPACING.s3,
  },
  bookHalfLeft: {flex: 1},
  bookHalfRight: {flex: 1},
  bookHalfStack: {width: '100%'},
  bookSpine: {
    width: 2,
    backgroundColor: GHDS_COLORS.hanji.inkTrack,
  },
  paperSheet: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    gap: GHDS_SPACING.s3,
  },
  paperSheetWide: {
    padding: GHDS_SPACING.s6,
    minHeight: 720,
  },
  paperSheetCompact: {
    padding: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.sheet,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
  },
  folioTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  folioTextShrink: {
    flexShrink: 1,
  },
  folioBottom: {
    width: '100%',
    paddingTop: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folioBottomText: {
    minWidth: 72,
    flexShrink: 0,
  },
  milestoneDivider: {
    height: 2,
    width: '100%',
    borderRadius: GHDS_RADIUS.edgeCue,
  },
  milestoneCoverWrap: {
    flexDirection: 'row',
    gap: GHDS_SPACING.s3,
  },
  milestoneSpineBar: {
    width: 6,
    borderRadius: 3,
  },
  standardSpineBar: {
    width: 5,
    borderRadius: 3,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  coverBodyFlex: {
    flex: 1,
    minWidth: 0,
    gap: GHDS_SPACING.s3,
  },
  milestoneTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s3,
  },
  milestoneBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  milestoneVerticalSeal: {
    borderRadius: GHDS_RADIUS.sealMini,
    paddingHorizontal: 7,
    paddingVertical: GHDS_SPACING.s1,
    minWidth: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneSealBadge: {
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 5,
  },
  milestoneVerticalText: {
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  milestoneDedicationBox: {
    borderRadius: GHDS_RADIUS.chip,
    padding: GHDS_SPACING.s3,
    gap: 6,
  },
  coverColophon: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.chip,
    padding: 10,
  },
  tocBody: {gap: GHDS_SPACING.s3},
  tocList: {gap: GHDS_SPACING.s2},
  tocRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
    paddingVertical: GHDS_SPACING.s1,
  },
  participantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  participantChip: {
    width: '47%',
    minWidth: 120,
    flexGrow: 1,
    flexShrink: 1,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.chip,
    padding: 10,
    gap: 2,
  },
  photoPageBody: {gap: GHDS_SPACING.s35},
  photoSlot: {gap: GHDS_SPACING.s3},
  captionAndQr: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s35,
  },
  captionCol: {flex: 1, minWidth: 140, flexShrink: 1, gap: 6},
  qrCol: {alignItems: 'center', justifyContent: 'center'},
  quietSlot: {
    paddingVertical: GHDS_SPACING.s8,
    paddingHorizontal: GHDS_SPACING.s35,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.sheet,
  },
  sundayBody: {gap: GHDS_SPACING.s3},
  sundayHeaderBand: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  transcriptQuote: {
    flexDirection: 'row',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_SPACING.s2,
    overflow: 'hidden',
  },
  transcriptAccentBar: {
    width: 3,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  transcriptQuoteBody: {
    flex: 1,
    minWidth: 0,
    padding: GHDS_SPACING.s35,
  },
  sundayQrRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s35,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.sheet,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    padding: GHDS_SPACING.s35,
  },
  sundayQrTextCol: {
    flex: 1,
    minWidth: 140,
    flexShrink: 1,
    gap: GHDS_SPACING.s1,
  },
  backCoverBody: {gap: GHDS_SPACING.s3},
  guaranteeBox: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.chip,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    padding: GHDS_SPACING.s3,
  },
  promiseList: {gap: 10},
  promiseCard: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.chip,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s1,
  },
  colophonCard: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s35,
    gap: GHDS_SPACING.s1,
  },
  flexOne: {flex: 1},
});
