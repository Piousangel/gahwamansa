// B안 Phase B4-A 회귀 테스트:
// - 순수 도메인 빌더(weeklyAlbumCard.ts): 호칭·조사(와/과), KST 7일 범위, 금지어/PII 0, '어르신' 차단, 0일 상태 안전 처리
// - WeeklyAlbumPreview & WeeklyAlbumCardSheet: 200%/320dp 세로 적응(고정 height·말줄임 0), 중복 탭 차단, 언마운트 가드, 공유 성공/실패 복구
// - ChildHome / ChildReport 진입 통합, 기능 스위치(weeklyAlbumCard) 롤백, 48dp+ 터치, R-04 자녀 굵기(<=3), R-08 비대화형 action 색 금지
import React from 'react';
import {AccessibilityInfo, Share, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {
  buildWeeklyAlbumCard,
  containsWeeklyCardBanned,
  containsWeeklyCardPii,
  kstWindowRange,
  sanitizeWeeklyTitle,
  titleWithCompanionParticle,
  weeklySourcesFromHistory,
  weeklySourcesFromSummary,
} from '../src/shared/weeklyAlbumCard';
import {WeeklyAlbumCardSheet, WeeklyAlbumEntry, WeeklyAlbumPreview} from '../src/features/home/WeeklyAlbumCard';
import {ds} from '../src/ui/ds/roles';
import {copy} from '../src/copy/copy';
import {resetFeaturesForTest, setFeature} from '../src/lib/features';
import {boldRoleCount} from '../testUtils/designRules';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

let mockWin = {width: 360, height: 780, scale: 3, fontScale: 1};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWin,
}));

const FIXED_NOW = new Date('2026-12-25T03:00:00Z'); // 2026-12-25 12:00 KST

beforeEach(() => {
  mockWin = {width: 360, height: 780, scale: 3, fontScale: 1};
  resetFeaturesForTest();
});

afterEach(() => {
  resetFeaturesForTest();
  jest.restoreAllMocks();
});

describe('weeklyAlbumCard 순수 도메인 빌더: 호칭·조사 · 금지어/PII 0 · 0일 상태', () => {
  test('호칭 + 조사(와/과) 규칙 준수 및 "어르신"·금지어·PII 호칭 안전 치환', () => {
    expect(titleWithCompanionParticle('엄마')).toBe('엄마와');
    expect(titleWithCompanionParticle('아빠')).toBe('아빠와');
    expect(titleWithCompanionParticle('어머니')).toBe('어머니와');
    expect(titleWithCompanionParticle('아버지')).toBe('아버지와');
    expect(titleWithCompanionParticle('부모님')).toBe('부모님과');
    expect(titleWithCompanionParticle('엄마·아빠')).toBe('엄마·아빠와');
    // 자녀 화면 '어르신'·이메일·전화번호·초대코드·빈 값은 안전 기본 호칭 '부모님'으로 치환
    expect(sanitizeWeeklyTitle('어르신')).toBe('부모님');
    expect(titleWithCompanionParticle('어르신')).toBe('부모님과');
    expect(sanitizeWeeklyTitle('mom@example.com')).toBe('부모님');
    expect(sanitizeWeeklyTitle('010-1234-5678')).toBe('부모님');
    expect(sanitizeWeeklyTitle('123456')).toBe('부모님');
    expect(sanitizeWeeklyTitle('')).toBe('부모님');
  });

  test('KST 7일 범위 집계, 중복 제거, 최대 3건 하이라이트, 금지어·PII 0건 검증', () => {
    const range = kstWindowRange(FIXED_NOW, 7);
    expect(range).toEqual({
      startYmd: '2026-12-19',
      endYmd: '2026-12-25',
      label: '12월 19일 ~ 12월 25일',
    });

    const card = buildWeeklyAlbumCard(
      [
        {
          parentId: 'p1',
          title: '엄마',
          shared: true,
          entries: [
            {answeredDate: '2026-12-25', promptShort: '봄과 가을 중', choiceLabel: '봄'},
            {answeredDate: '2026-12-25', promptShort: '봄과 가을 중', choiceLabel: '봄'}, // 중복
            {answeredDate: '2026-12-24', promptShort: '산과 바다 중', choiceLabel: '바다'},
            {answeredDate: '2026-12-22', promptShort: '시장과 공원 중', choiceLabel: '시장'},
            {answeredDate: '2026-12-20', promptShort: '국수와 수제비 중', choiceLabel: '국수'},
            {answeredDate: '2026-12-10', promptShort: '범위 밖 기록', choiceLabel: '겨울'}, // 7일 밖 제외
          ],
        },
      ],
      {now: FIXED_NOW},
    );

    expect(card.hasRecords).toBe(true);
    expect(card.sharedDays).toBe(4);
    expect(card.titleText).toBe('엄마와 함께한 이번 주');
    expect(card.dateRangeLabel).toBe('12월 19일 ~ 12월 25일');
    expect(card.daysBadgeText).toBe('이번 주 4일 이야기를 나눴어요');
    expect(card.highlights).toHaveLength(3);
    expect(card.highlights[0]).toEqual({dateLabel: '오늘', promptShort: '봄과 가을 중', choiceLabel: '봄'});
    expect(card.brandSignature).toBe('가화만사성 · 우리 집 앨범');

    const fullText = [card.titleText, card.daysBadgeText, card.summaryLine, card.shareText].join('\n');
    expect(containsWeeklyCardBanned(fullText)).toBe(false);
    expect(containsWeeklyCardPii(fullText)).toBe(false);
    expect(fullText).not.toMatch(/어르신|치매|치료|예방|진단|점수|등급|순위|연속|\d+일째|못 ?했|아직|미완료/);
    expect(card.shareText).toContain('엄마와 함께한 이번 주');
    expect(card.shareText).toContain('가화만사성 · 우리 집 앨범');
  });

  test('프라이버시·금지어 가드: 어르신 자유 입력(긴 원문)·이메일·전화번호·초대코드·금지어 항목은 카드와 공유 텍스트에서 차단된다', () => {
    const card = buildWeeklyAlbumCard(
      [
        {
          parentId: 'p1',
          title: '어르신',
          shared: true,
          entries: [
            {answeredDate: '2026-12-25', promptShort: '이메일 test@example.com', choiceLabel: 'test@example.com'},
            {answeredDate: '2026-12-24', promptShort: '연락처', choiceLabel: '010-9876-5432'},
            {answeredDate: '2026-12-23', promptShort: '초대 번호', choiceLabel: '482 915'},
            {answeredDate: '2026-12-22', promptShort: '치매 예방', choiceLabel: '점수 95점'},
            {
              answeredDate: '2026-12-21',
              promptShort: '자유 입력',
              choiceLabel: '어르신이 길게 직접 입력하신 사적인 문장 원문은 절대로 공유 카드에 들어가면 안 됩니다',
            },
            {answeredDate: '2026-12-20', promptShort: '봄과 가을 중', choiceLabel: '가을'},
          ],
        },
      ],
      {now: FIXED_NOW},
    );

    expect(card.hasRecords).toBe(true);
    expect(card.sharedDays).toBe(1);
    expect(card.titleText).toBe('부모님과 함께한 이번 주');
    expect(card.highlights).toEqual([{dateLabel: '12월 20일', promptShort: '봄과 가을 중', choiceLabel: '가을'}]);
    expect(card.shareText).not.toMatch(/test@example\.com|010-9876-5432|482 915|치매|점수|사적인 문장|어르신/);
    expect(containsWeeklyCardPii(card.shareText)).toBe(false);
    expect(containsWeeklyCardBanned(card.shareText)).toBe(false);
  });

  test('0일 상태(기록 없음 · 미동의 · 7일 밖 기록만 있음): 죄책감 없는 따뜻한 안내 문구와 빈 shareText', () => {
    const empty = buildWeeklyAlbumCard([], {now: FIXED_NOW});
    expect(empty.hasRecords).toBe(false);
    expect(empty.sharedDays).toBe(0);
    expect(empty.shareText).toBe('');
    expect(containsWeeklyCardBanned(empty.daysBadgeText)).toBe(false);
    expect(containsWeeklyCardBanned(empty.summaryLine)).toBe(false);

    const unshared = buildWeeklyAlbumCard(
      [{parentId: 'p1', title: '엄마', shared: false, entries: [{answeredDate: '2026-12-25', choiceLabel: '봄'}]}],
      {now: FIXED_NOW},
    );
    expect(unshared.hasRecords).toBe(false);
    expect(unshared.sharedDays).toBe(0);

    const oldOnly = buildWeeklyAlbumCard(
      [{parentId: 'p1', title: '엄마', shared: true, entries: [{answeredDate: '2020-11-16', choiceLabel: '가을'}]}],
      {now: FIXED_NOW},
    );
    expect(oldOnly.hasRecords).toBe(false);
    expect(oldOnly.sharedDays).toBe(0);
  });

  test('ChildHome 요약·ChildReport 이력 어댑터가 shared=true 데이터만 안전하게 정규화한다', () => {
    const fromSummary = weeklySourcesFromSummary([
      {
        parentId: 'p1',
        title: '엄마',
        shared: true,
        connected: true,
        latest: {prompt: '봄과 가을 중', choiceLabel: '봄', answeredDate: '2026-12-25'},
        starter: null,
        month: [{answeredDate: '2026-12-24', promptShort: '산과 바다 중', optionA: '산', optionB: '바다', choiceLabel: '산', care: null}],
      },
    ]);
    expect(fromSummary[0].entries).toHaveLength(2);

    const fromHistory = weeklySourcesFromHistory([
      {
        parentId: 'p2',
        title: '아빠',
        shared: true,
        items: [{answeredDate: '2026-12-25', promptShort: '차와 커피 중', choiceLabel: '차'}],
      },
    ]);
    expect(fromHistory[0].entries).toHaveLength(1);
  });

  test('[M-3 · L-1] 비정상 Date·NaN·단일일·1970-01-01(타임스탬프 0) 방어 및 죄책감·+82/070 전화번호 차단', () => {
    // M-3: Invalid Date, NaN days/maxHighlights 에서도 예외 없이 안전 동작
    const fallbackRange = kstWindowRange(new Date('invalid'), Number.NaN);
    expect(fallbackRange.startYmd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fallbackRange.endYmd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fallbackRange.label).toContain('~');

    // 단일일(days=1)은 '12월 25일' 단일 표기 (중복 '12월 25일 ~ 12월 25일' 금지)
    const singleDay = kstWindowRange(FIXED_NOW, 1);
    expect(singleDay).toEqual({startYmd: '2026-12-25', endYmd: '2026-12-25', label: '12월 25일'});

    // 1970-01-01 (parseYmdUtcMs === 0) 도 정상 날짜로 집계
    const epochNow = new Date('1970-01-02T03:00:00Z'); // 1970-01-02 KST
    const epochCard = buildWeeklyAlbumCard(
      [{parentId: 'p1', title: '엄마', shared: true, entries: [{answeredDate: '1970-01-01', choiceLabel: '봄'}]}],
      {now: epochNow, maxHighlights: Number.NaN},
    );
    expect(epochCard.hasRecords).toBe(true);
    expect(epochCard.sharedDays).toBe(1);
    expect(epochCard.highlights).toHaveLength(1);

    // Invalid Date 넘겨도 예외 없이 안전 폴백
    const invalidNowCard = buildWeeklyAlbumCard([], {now: new Date('invalid'), maxHighlights: Number.NaN});
    expect(invalidNowCard.hasRecords).toBe(false);

    // L-1: 죄책감 금지어 및 +82/070 전화번호 PII 차단
    expect(containsWeeklyCardBanned('죄책감 없는 안내')).toBe(true);
    expect(containsWeeklyCardPii('+82-10-1234-5678')).toBe(true);
    expect(containsWeeklyCardPii('82-10-1234-5678')).toBe(true);
    expect(containsWeeklyCardPii('070-1234-5678')).toBe(true);
    expect(containsWeeklyCardPii('02-123-4567')).toBe(true);

    const guarded = buildWeeklyAlbumCard(
      [
        {
          parentId: 'p1',
          title: '엄마',
          shared: true,
          entries: [
            {answeredDate: '2026-12-25', choiceLabel: '죄책감'},
            {answeredDate: '2026-12-24', choiceLabel: '+82-10-1234-5678'},
            {answeredDate: '2026-12-23', choiceLabel: '070-1234-5678'},
            {answeredDate: '2026-12-22', choiceLabel: '국화'},
          ],
        },
      ],
      {now: FIXED_NOW},
    );
    expect(guarded.sharedDays).toBe(1);
    expect(guarded.highlights.map(h => h.choiceLabel)).toEqual(['국화']);
  });
});

describe('WeeklyAlbumPreview & WeeklyAlbumCardSheet: 200%/320dp · 중복 탭 차단 · 언마운트 가드 · 공유 성공/실패 · R-04/R-08', () => {
  const sampleCard = buildWeeklyAlbumCard(
    [
      {
        parentId: 'p1',
        title: '엄마',
        shared: true,
        entries: [
          {answeredDate: '2026-12-25', promptShort: '봄과 가을 중', choiceLabel: '봄'},
          {answeredDate: '2026-12-24', promptShort: '산과 바다 중', choiceLabel: '바다'},
        ],
      },
    ],
    {now: FIXED_NOW},
  );

  test('200% · 320dp 에서 세로 스택 전환, 장식 심볼 숨김, 고정 height·말줄임 0, R-08 비대화형 action 색 금지', () => {
    // 일반 크기: 장식 심볼 및 비대화형 아이콘은 ds.color.info (action 색 금지)
    const {rerender, toJSON} = render(<WeeklyAlbumPreview card={sampleCard} />);
    expect(screen.getByTestId('weekly-card-emblem', {includeHiddenElements: true})).toBeTruthy();
    expect(
      within(screen.getByTestId('weekly-card-sig-icon', {includeHiddenElements: true})).getByTestId('icon-note', {
        includeHiddenElements: true,
      }).props.color,
    ).toBe(ds.color.info);

    // 200% / 320dp 전환
    mockWin = {width: 320, height: 640, scale: 2, fontScale: 2};
    rerender(<WeeklyAlbumPreview card={sampleCard} />);
    expect(screen.queryByTestId('weekly-card-emblem', {includeHiddenElements: true})).toBeNull();
    expect(screen.queryByTestId('weekly-card-sig-icon', {includeHiddenElements: true})).toBeNull();
    const headStyle = StyleSheet.flatten(screen.getByTestId('weekly-card-head').props.style);
    expect(headStyle.flexDirection).toBe('column');
    expect(headStyle.alignItems).toBe('stretch');
    // [M-1] compact 세로 전환 시 Yoga flex:1 수직 접힘 방지 (flex 미적용 + alignSelf: stretch)
    const headTextStyle = StyleSheet.flatten(screen.getByTestId('weekly-card-head-text').props.style);
    expect(headTextStyle.flex).toBeUndefined();
    expect(headTextStyle.alignSelf).toBe('stretch');
    // [L-2] signatureRow flexWrap: wrap 및 서명 텍스트 flexShrink: 1
    expect(StyleSheet.flatten(screen.getByTestId('weekly-card-signature-row').props.style).flexWrap).toBe('wrap');
    expect(StyleSheet.flatten(screen.getByTestId('weekly-card-signature').props.style).flexShrink).toBe(1);

    // [M-1] WeeklyAlbumEntry compact 분기도 동일하게 flex 미적용 + alignItems/alignSelf stretch 검증
    const entryRef = React.createRef<null>();
    const entryTree = render(<WeeklyAlbumEntry onOpen={jest.fn()} buttonRef={entryRef} testID="compact-entry" />);
    const entryHeadStyle = StyleSheet.flatten(entryTree.getByTestId('compact-entry-head').props.style);
    expect(entryHeadStyle.flexDirection).toBe('column');
    expect(entryHeadStyle.alignItems).toBe('stretch');
    const entryTextStyle = StyleSheet.flatten(entryTree.getByTestId('compact-entry-text').props.style);
    expect(entryTextStyle.flex).toBeUndefined();
    expect(entryTextStyle.alignSelf).toBe('stretch');
    entryTree.unmount();

    const walk = (node: any) => {
      if (!node || typeof node !== 'object') {
        return;
      }
      if (node.type === 'Text') {
        expect(node.props?.numberOfLines).toBeUndefined();
        expect(node.props?.ellipsizeMode).toBeUndefined();
      } else if (!String(node.type).startsWith('RNSVG')) {
        const st = StyleSheet.flatten(node.props?.style);
        expect(st?.height).toBeUndefined();
        expect(st?.maxHeight).toBeUndefined();
      }
      (node.children ?? []).forEach(walk);
    };
    walk(toJSON());
  });

  test('시트: 중복 탭 잠금(busyRef) · 공유 성공 인라인 확인 · 실패 후 재시도 복구 · R-04 <= 3 · 48dp+ 터치', async () => {
    const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    let resolveShare!: (v: {action: string}) => void;
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockImplementationOnce(
        () =>
          new Promise(res => {
            resolveShare = res as (v: {action: string}) => void;
          }) as never,
      )
      .mockRejectedValueOnce(new Error('share-unavailable'))
      .mockResolvedValueOnce({action: Share.sharedAction} as never);

    render(<WeeklyAlbumCardSheet visible card={sampleCard} onClose={jest.fn()} />);

    // R-04 자녀 굵기 상한 <= 3
    expect(boldRoleCount(screen.root)).toBeLessThanOrEqual(3);

    // 48dp+ 터치 타깃 (child primary = 56dp)
    const shareBtn = screen.getByTestId('weekly-card-share-button');
    const flat = StyleSheet.flatten(
      typeof shareBtn.props.style === 'function' ? shareBtn.props.style({pressed: false}) : shareBtn.props.style,
    );
    expect(flat.minHeight).toBeGreaterThanOrEqual(48);

    // 같은 틱 중복 탭 차단
    fireEvent.press(shareBtn);
    fireEvent.press(shareBtn);
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy).toHaveBeenCalledWith({message: sampleCard.shareText, title: sampleCard.titleText});

    await act(async () => {
      resolveShare({action: Share.sharedAction});
    });
    await waitFor(() => screen.getByTestId('weekly-card-shared'));
    expect(announceSpy).toHaveBeenCalledWith(copy.child.weekly_card.shared_done);

    // 2차 시도 실패 → 안전한 인라인 오류 안내 및 잠금 해제
    await act(async () => {
      fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    });
    await waitFor(() => screen.getByTestId('weekly-card-error'));
    expect(screen.getByTestId('weekly-card-error')).toHaveTextContent(copy.child.weekly_card.share_failed);

    // 3차 재시도 성공 → 오류 사라지고 완료 표시
    await act(async () => {
      fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    });
    await waitFor(() => screen.getByTestId('weekly-card-shared'));
    expect(screen.queryByTestId('weekly-card-error')).toBeNull();
  });

  test('언마운트 가드: Share.share 대기 중 언마운트 후 resolve/reject 되어도 예외 없이 종료된다', async () => {
    let resolveShare!: (v: {action: string}) => void;
    jest.spyOn(Share, 'share').mockImplementationOnce(
      () =>
        new Promise(res => {
          resolveShare = res as (v: {action: string}) => void;
        }) as never,
    );
    const {unmount} = render(<WeeklyAlbumCardSheet visible card={sampleCard} onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    unmount();
    await act(async () => {
      resolveShare({action: Share.sharedAction});
    });
  });

  test('[M-2] 시트 닫힘(visible=false) 후 및 닫고 재오픈 시 이전 Share.share resolve/reject 는 stale 상태·announce 를 차단한다', async () => {
    const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    let resolveFirst!: (v: {action: string}) => void;
    let rejectSecond!: (e: Error) => void;
    jest
      .spyOn(Share, 'share')
      .mockImplementationOnce(
        () =>
          new Promise(res => {
            resolveFirst = res as (v: {action: string}) => void;
          }) as never,
      )
      .mockImplementationOnce(
        () =>
          new Promise((_res, rej) => {
            rejectSecond = rej;
          }) as never,
      );

    // 1) 닫힌 뒤 재오픈 상태에서 이전 세대(gen) resolve 도착 → 무시
    const {rerender} = render(<WeeklyAlbumCardSheet visible card={sampleCard} onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    rerender(<WeeklyAlbumCardSheet visible={false} card={sampleCard} onClose={jest.fn()} />);
    rerender(<WeeklyAlbumCardSheet visible card={sampleCard} onClose={jest.fn()} />);
    await act(async () => {
      resolveFirst({action: Share.sharedAction});
    });
    expect(screen.queryByTestId('weekly-card-shared')).toBeNull();
    expect(announceSpy).not.toHaveBeenCalledWith(copy.child.weekly_card.shared_done);

    // 2) 닫힌 상태(visible=false)에서 reject 도착 → 에러 상태·announce 모두 차단
    fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    rerender(<WeeklyAlbumCardSheet visible={false} card={sampleCard} onClose={jest.fn()} />);
    await act(async () => {
      rejectSecond(new Error('late-fail'));
    });
    expect(announceSpy).not.toHaveBeenCalledWith(copy.child.weekly_card.share_failed);
    rerender(<WeeklyAlbumCardSheet visible card={sampleCard} onClose={jest.fn()} />);
    expect(screen.queryByTestId('weekly-card-error')).toBeNull();
  });

  test('0일 상태 시트: 공유 버튼이 비활성 처리되고 죄책감 없는 첫 주 안내가 표시된다', () => {
    const emptyCard = buildWeeklyAlbumCard([], {now: FIXED_NOW});
    render(<WeeklyAlbumCardSheet visible card={emptyCard} onClose={jest.fn()} />);
    expect(screen.getByTestId('weekly-card-empty')).toBeTruthy();
    expect(screen.getByTestId('weekly-card-share-button')).toBeDisabled();
  });
});

describe('ChildHome · ChildReport 진입 통합 & 기능 스위치 롤백', () => {
  const todayKst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

  test('ChildHome: 주간 앨범 카드 진입 버튼 → 9:16 시트 열기 → 공유 + R-04 <= 3 + R-08 준수', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({action: Share.sharedAction} as never);
    const api = createFakeApi({
      consented: true,
      parentTitle: '엄마',
      latest: {prompt: '봄과 가을 중', choiceLabel: '봄', answeredDate: todayKst},
    });
    render(<AppRoot api={api} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-weekly-entry'));

    // 진입 카드는 굵기 700 역할 0개 추가(R-04 위반 증가 0) & 장식 아이콘 info 색 (R-08)
    expect(boldRoleCount(screen.getByTestId('child-home-weekly-entry'))).toBe(0);
    expect(
      within(screen.getByTestId('child-home-weekly-entry-icon', {includeHiddenElements: true})).getByTestId('icon-photo', {
        includeHiddenElements: true,
      }).props.color,
    ).toBe(ds.color.info);

    // 48dp+ 진입 버튼
    const entryBtn = screen.getByTestId('child-home-weekly-entry-button');
    const entryStyle = StyleSheet.flatten(
      typeof entryBtn.props.style === 'function' ? entryBtn.props.style({pressed: false}) : entryBtn.props.style,
    );
    expect(entryStyle.minHeight).toBeGreaterThanOrEqual(48);

    fireEvent.press(entryBtn);
    await waitFor(() => screen.getByTestId('weekly-album-sheet'));
    expect(boldRoleCount(screen.getByTestId('weekly-album-sheet'))).toBeLessThanOrEqual(3);
    expect(screen.getByTestId('weekly-card-title')).toHaveTextContent('엄마와 함께한 이번 주');

    await act(async () => {
      fireEvent.press(screen.getByTestId('weekly-card-share-button'));
    });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0].message).toContain('엄마와 함께한 이번 주');
  });

  test('ChildReport: 지난 날 탭에서 주간 앨범 카드 시트 열기 및 R-04 <= 3 유지', async () => {
    const api = createFakeApi({
      consented: true,
      parentTitle: '부모님',
      history: [{answeredDate: todayKst, promptShort: '봄과 가을 중', choiceLabel: '가을'}],
    });
    render(<AppRoot api={api} role="child" />);
    await waitFor(() => screen.getByRole('tab', {name: '지난 날'}));
    fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
    await waitFor(() => screen.getByTestId('child-past-weekly-entry'));

    expect(boldRoleCount(screen.getByTestId('child-past-weekly-entry'))).toBe(0);
    fireEvent.press(screen.getByTestId('child-past-weekly-entry-button'));
    await waitFor(() => screen.getByTestId('weekly-album-sheet'));
    expect(boldRoleCount(screen.getByTestId('weekly-album-sheet'))).toBeLessThanOrEqual(3);
    expect(screen.getByTestId('weekly-card-title')).toHaveTextContent('부모님과 함께한 이번 주');
    expect(screen.getByTestId('weekly-card-days')).toHaveTextContent('이번 주 1일 이야기를 나눴어요');
  });

  test('기능 스위치 weeklyAlbumCard=false 시 ChildHome·ChildReport 진입 카드가 즉시 숨김된다', async () => {
    setFeature('weeklyAlbumCard', false);
    const api = createFakeApi({
      consented: true,
      parentTitle: '엄마',
      latest: {prompt: '봄과 가을 중', choiceLabel: '봄', answeredDate: todayKst},
      history: [{answeredDate: todayKst, promptShort: '봄과 가을 중', choiceLabel: '봄'}],
    });
    render(<AppRoot api={api} role="child" />);
    await waitFor(() => screen.getByText('엄마의 최근 답'));
    expect(screen.queryByTestId('child-home-weekly-entry')).toBeNull();

    fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
    await waitFor(() => screen.getByTestId('child-past-item'));
    expect(screen.queryByTestId('child-past-weekly-entry')).toBeNull();
  });
});
