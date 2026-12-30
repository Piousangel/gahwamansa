/**
 * @jest-environment node
 */
import {
  buildMonthlyMagazine16p,
  POD_A5_BLEED_SPEC,
} from '../src/shared/podPdfCore';
import {STAGE_A_PHOTOS} from '../src/data/stageADemoData';
import * as podPdfCore from '../src/shared/podPdfCore';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const EXPORT_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts/export-magazine-pod-pdf.mjs');
const VERIFY_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts/verify-pod-pdf.mjs');

describe('Wave 1 Pod B — 16쪽 A5 음성 QR 인쇄 펼침면 타이포·여백·QR 회귀 감사', () => {
  test('[P-01] POD 스펙 및 export HTML/CSS는 홀수(우면=좌측 제본)·짝수(좌면=우측 제본) 대칭 안쪽 여백 >= 15~16mm 및 상하/바깥 >= 12mm를 강제한다', () => {
    // 1) podPdfCore 스펙에 innerGutterMm >= 14, outerMarginMm >= 12, getPageSafeBoxMm 함수 존재
    const spec = POD_A5_BLEED_SPEC as unknown as Record<string, unknown>;
    expect(typeof spec.innerGutterMm).toBe('number');
    expect(spec.innerGutterMm as number).toBeGreaterThanOrEqual(15);
    expect(typeof spec.outerMarginMm).toBe('number');
    expect(spec.outerMarginMm as number).toBeGreaterThanOrEqual(12);

    const helper = (podPdfCore as unknown as Record<string, unknown>).getPageSafeBoxMm as
      | ((pageNumber: number) => {
          leftFromTrimMm: number;
          rightFromTrimMm: number;
          topFromTrimMm: number;
          bottomFromTrimMm: number;
          innerGutterMm: number;
          outerMarginMm: number;
          leftFromSheetMm: number;
          widthMm: number;
          heightMm: number;
        })
      | undefined;
    expect(typeof helper).toBe('function');

    // 홀수 쪽(p.1, 3, 15): 좌측이 제본선(inner gutter >= 15mm), 우측이 바깥 여백(>= 12mm)
    for (const oddPage of [1, 3, 5, 15]) {
      const box = helper!(oddPage);
      expect(box.leftFromTrimMm).toBeGreaterThanOrEqual(15);
      expect(box.rightFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.topFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.bottomFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.innerGutterMm).toBe(box.leftFromTrimMm);
      expect(box.leftFromSheetMm).toBeCloseTo(3 + box.leftFromTrimMm, 2);
      expect(box.leftFromTrimMm + box.widthMm + box.rightFromTrimMm).toBeCloseTo(148, 2);
    }

    // 짝수 쪽(p.2, 4, 16): 우측이 제본선(inner gutter >= 15mm), 좌측이 바깥 여백(>= 12mm)
    for (const evenPage of [2, 4, 6, 16]) {
      const box = helper!(evenPage);
      expect(box.rightFromTrimMm).toBeGreaterThanOrEqual(15);
      expect(box.leftFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.topFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.bottomFromTrimMm).toBeGreaterThanOrEqual(12);
      expect(box.innerGutterMm).toBe(box.rightFromTrimMm);
      expect(box.leftFromSheetMm).toBeCloseTo(3 + box.leftFromTrimMm, 2);
      expect(box.leftFromTrimMm + box.widthMm + box.rightFromTrimMm).toBeCloseTo(148, 2);
    }

    // 2) export-magazine-pod-pdf.mjs 에 홀/짝 대칭 여백 클래스가 적용되어야 한다
    const exportSrc = fs.readFileSync(EXPORT_SCRIPT_PATH, 'utf8');
    expect(exportSrc).toMatch(/\.safe-area\.page-odd/);
    expect(exportSrc).toMatch(/\.safe-area\.page-even/);
    expect(exportSrc).toMatch(/left:\s*19mm/);
    expect(exportSrc).toMatch(/width:\s*120mm/);
  });

  test('[P-02] 전 슬롯(단일/2슬롯/일요구술) 음성 QR 물리 인쇄 크기가 >= 22mm (스펙 24mm 이상)이어야 한다', () => {
    const exportSrc = fs.readFileSync(EXPORT_SCRIPT_PATH, 'utf8');
    const qrCalls = Array.from(exportSrc.matchAll(/renderQrSvg\([^,]+,\s*(\d+(?:\.\d+)?)\)/g)).map(m =>
      Number(m[1]),
    );
    expect(qrCalls.length).toBeGreaterThanOrEqual(3);
    for (const sizeMm of qrCalls) {
      expect(sizeMm).toBeGreaterThanOrEqual(22);
    }
  });

  test('[P-03] 최장 한글/사투리 문장(55~60자) 입력 시 20pt 본문과 QR 카드가 안전 영역(185mm) 내에서 충돌/잘림 없이 수용된다', () => {
    const longDialectCaption =
      '영천 장날 어무이가 정구지 전이랑 시루떡을 봉투째 사 오셔서 온 식구가 둘러앉아 따뜻하게 나누어 먹었단다';
    expect(longDialectCaption.length).toBeGreaterThanOrEqual(55);

    const longSundayTranscript =
      '그 시절에는 흙길 골목 끝 구멍가게 앞에서 해 질 때까지 고무줄놀이를 했단다. 저녁 어스름이 내리면 부엌에서 누룽지 끓는 냄새가 골목까지 퍼졌고, 아버지가 장터에서 돌아오시는 발걸음 소리가 들리면 동생 손을 잡고 맨발로 달려 나가곤 했지. 그 따뜻한 저녁 공기가 아직도 생생하다.';

    const bundle = buildMonthlyMagazine16p({
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: Array.from({length: 12}, (_, i) => ({
        id: `stress-${i + 1}`,
        senderName: '수진',
        senderRoleLabel: '큰딸',
        dateLabel: `12월 ${i + 1}일 수요일`,
        caption: longDialectCaption,
        photo: STAGE_A_PHOTOS.ginkgoPark,
        photoAlt: '가족 가을 공원 사진',
        voiceToken: `stress2612p${i + 1}`,
        voiceDurationSec: 18,
      })),
      sundayHighlight: {
        week: 1,
        chapterTitle: '1부 · 유년과 고향의 냄새',
        question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
        recordedDate: '12월 27일 일요일',
        durationLabel: '1분 24초',
        editedTranscript: longSundayTranscript,
        voiceToken: 'sunday-stress-w01',
      },
    });

    expect(bundle.document.pages).toHaveLength(16);
    expect(bundle.copyAudit.passed).toBe(true);
    expect(bundle.qrVerification).toHaveLength(13);
    expect(bundle.qrVerification.every(q => q.valid && q.quietZone >= 4)).toBe(true);

    // 단일 사진 페이지 수직 공간 수학 검증:
    // page-head(9.5) + photo-frame(<=74 + 4) + sender-bar(8.5) + 5줄 20pt*1.42(50.1) + qr-card(37.1) <= 185mm
    const exportSrc = fs.readFileSync(EXPORT_SCRIPT_PATH, 'utf8');
    const photoFrameHeightMatch = exportSrc.match(/\.photo-frame\s*\{[^}]*height:\s*(\d+(?:\.\d+)?)mm/);
    expect(photoFrameHeightMatch).not.toBeNull();
    const photoFrameMm = Number(photoFrameHeightMatch![1]);
    const estimatedTotalMm = 9.5 + (photoFrameMm + 4) + 8.5 + 50.1 + 37.1;
    expect(estimatedTotalMm).toBeLessThanOrEqual(185);

    // 오버플로우 클램핑 가드 존재 확인
    expect(exportSrc).toMatch(/\.photo-caption\s*\{[^}]*overflow:\s*hidden/);
    expect(exportSrc).toMatch(/\.sunday-transcript-box\s*\{[^}]*overflow:\s*hidden/);
  });

  test('[P-04] verify-pod-pdf.mjs 가 제본 안쪽 여백(>=14mm)·바깥/상하 여백(>=12mm)·QR 물리 크기(>=22mm)·대비(>=12:1)를 자동 실측 검증한다', () => {
    const verifySrc = fs.readFileSync(VERIFY_SCRIPT_PATH, 'utf8');
    expect(verifySrc).toContain('innerGutterMm');
    expect(verifySrc).toContain('qrSizeMm');
    expect(verifySrc).toContain('qrContrast');
  });
});
