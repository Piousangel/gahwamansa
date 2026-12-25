// Studio OS v5 Wave 3 Stage 2: 자녀 전용 PaidSheet 영구 보관함 · 월간 PDF 가족 앨범 리마스터 단위 테스트.
// ① 부모님 화면 평생 0원·무광고·무결제창 약속, 무료 수동 기기 저장 보장, 영구 보관함/월간 PDF 가족 앨범 렌더링 확인
// ② paid_sheet_opened / paid_interest_tapped 계측 호출 및 PII 0건 확인
// ③ 동등 시인성(48dp+, even 56dp) 닫기/무료 계속하기 버튼, WCAG 대비, R-04 굵기 상한, 200%/320dp 대응 확인
import React from 'react';
import {AccessibilityInfo, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {PAID_PRICES, PaidSheet} from '../src/features/home/PaidSheet';
import {createFakeApi} from '../src/features/fakeApi';
import {memoryStore} from '../src/lib/kvStore';
import {ds} from '../src/ui/ds/roles';
import {boldRoleCount, signViolations} from '../testUtils/designRules';

function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => {
      const s = parseInt(clean.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('Studio OS v5 Wave 3 Stage 2: 자녀 전용 PaidSheet 리마스터', () => {
  test('① 부모님 평생 0원·무광고·무결제창 약속, 영구 보관함, 월간 PDF 가족 앨범, 무료 수동 저장 보장, 투명 예상 후원가를 렌더링한다', async () => {
    const api = createFakeApi({accountTag: 'acc-vault-1'});
    const store = memoryStore();
    render(<PaidSheet api={api} visible onClose={() => {}} store={store} />);
    await act(async () => {});

    const sheet = screen.getByTestId('paid-sheet');
    const promise = within(sheet).getByTestId('paid-parent-promise');
    expect(within(promise).getByText('부모님 화면 영구 무료 약속')).toBeTruthy();
    expect(within(promise).getByText('부모님 화면은 평생 0원 · 광고와 결제창이 절대 뜨지 않아요')).toBeTruthy();

    const vault = within(sheet).getByTestId('paid-benefit-vault');
    expect(within(vault).getByText('우리 집 부모님 목소리·사진 영구 보관함')).toBeTruthy();
    expect(within(vault).getByText(/기본 31일 자동 정리에서 제외/)).toBeTruthy();

    const album = within(sheet).getByTestId('paid-benefit-album');
    expect(within(album).getByText('월간 PDF 가족 앨범')).toBeTruthy();
    expect(within(album).getByText(/인쇄하고 소장할 수 있는 월간 가족 앨범/)).toBeTruthy();

    const freeSave = within(sheet).getByTestId('paid-free-save');
    expect(within(freeSave).getByText('31일이 지나기 전에 원하시는 사진과 음성은 누구나 무료로 휴대폰에 직접 저장하실 수 있어요')).toBeTruthy();

    const prices = within(sheet).getByTestId('paid-prices');
    expect(PAID_PRICES).toEqual({
      monthly: '4,900원',
      yearly: '39,000원',
      earlyBirdYearly: '29,000원',
      gift: '39,000원',
    });
    expect(within(prices).getByText('한 달 4,900원')).toBeTruthy();
    expect(within(prices).getByText('일 년 39,000원')).toBeTruthy();
    expect(within(prices).getByText('초기 가족 얼리버드 일 년 29,000원')).toBeTruthy();
    expect(within(prices).getByText('선물 이용권 39,000원')).toBeTruthy();
    expect(within(sheet).queryAllByRole('radio')).toHaveLength(0);
  });

  test('② paid_sheet_opened / paid_interest_tapped 계측은 기존 시그니처(인자 1개, PII 0건)를 보존한다', async () => {
    const api = createFakeApi({accountTag: 'secret-tag-999'});
    const log = jest.spyOn(api, 'logEvent');
    const a11y = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const store = memoryStore();

    render(<PaidSheet api={api} visible onClose={() => {}} store={store} />);
    await act(async () => {});

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('paid_sheet_opened');
    expect(log.mock.calls[0]).toHaveLength(1);

    fireEvent.press(screen.getByTestId('paid-interest-button'));
    await waitFor(() => expect(screen.getByTestId('paid-interest-button')).toBeDisabled());

    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[1]).toEqual(['paid_interest_tapped']);
    expect(log.mock.calls[1]).toHaveLength(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-tag-999');
    expect(await store.getItem('paid_interest_v1:secret-tag-999')).toBe('1');
    expect(a11y).toHaveBeenCalledWith('관심을 남겼어요. 지금은 결제되지 않아요');

    // 이미 관심 남김 상태에서는 중복 이벤트를 보내지 않는다
    fireEvent.press(screen.getByTestId('paid-interest-button'));
    await act(async () => {});
    expect(log.mock.calls.filter(c => c[0] === 'paid_interest_tapped')).toHaveLength(1);
  });

  test('③ 동등 시인성 닫기·무료 계속하기 버튼(minHeight >= 48, primary 와 동일 높이) 및 R-04·R-22·WCAG 대비를 충족한다', async () => {
    const onClose = jest.fn();
    const api = createFakeApi({accountTag: 'acc-exit'});
    render(<PaidSheet api={api} visible onClose={onClose} store={memoryStore()} />);
    await act(async () => {});

    const primaryBtn = screen.getByTestId('paid-interest-button');
    const freeBtn = screen.getByTestId('paid-continue-free');
    const primaryStyle = StyleSheet.flatten(primaryBtn.props.style);
    const freeStyle = StyleSheet.flatten(freeBtn.props.style);

    expect(primaryStyle.minHeight).toBeGreaterThanOrEqual(48);
    expect(freeStyle.minHeight).toBeGreaterThanOrEqual(48);
    expect(freeStyle.minHeight).toBe(primaryStyle.minHeight); // even 동등 시인성

    fireEvent.press(freeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(2);

    // R-04 자녀 시트 굵기 역할 <= 3, R-22 Sign 위반 0건
    expect(boldRoleCount(screen.UNSAFE_root)).toBeLessThanOrEqual(3);
    expect(signViolations(screen.UNSAFE_root)).toEqual([]);

    // 시트가 사용하는 모든 전경/배경 토큰 대비 검증 (주요·약속 AAA >= 7:1, 보조 AA >= 4.5:1)
    const aaaPairs: [string, string][] = [
      [ds.color.doneInk, ds.color.doneSoft],
      [ds.color.inkBody, ds.color.doneSoft],
      [ds.color.inkBody, ds.color.card],
      [ds.color.inkBody, ds.color.noticeSoft],
      [ds.color.inkBody, ds.color.paperSoft],
      [ds.color.onAction, ds.color.action],
      [ds.color.onAction, ds.color.actionPressed],
      [ds.color.action, ds.color.card],
      [ds.color.actionPressed, ds.color.actionSoft],
    ];
    for (const [fg, bg] of aaaPairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(7.0);
    }
    const aaPairs: [string, string][] = [
      [ds.color.inkSubChild, ds.color.card],
      [ds.color.inkSubChild, ds.color.noticeSoft],
      [ds.color.inkSubChild, ds.color.paperSoft],
      [ds.color.disabledInk, ds.color.disabledBg],
    ];
    for (const [fg, bg] of aaPairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('④ 200% 글자 확대·320dp 좁은 화면(compact)에서도 핵심 안내와 두 버튼이 정상 렌더된다', async () => {
    const RN = require('react-native');
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({width: 320, height: 640, scale: 2.75, fontScale: 2});
    try {
      render(<PaidSheet api={createFakeApi({accountTag: 'acc-200'})} visible onClose={() => {}} store={memoryStore()} />);
      await act(async () => {});
      expect(screen.getByTestId('paid-parent-promise')).toBeTruthy();
      expect(screen.getByTestId('paid-benefit-vault')).toBeTruthy();
      expect(screen.getByTestId('paid-benefit-album')).toBeTruthy();
      expect(screen.getByTestId('paid-free-save')).toBeTruthy();
      expect(screen.getByTestId('paid-interest-button')).toBeTruthy();
      expect(screen.getByTestId('paid-continue-free')).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });
});
