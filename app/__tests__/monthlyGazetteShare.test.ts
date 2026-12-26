/**
 * @jest-environment node
 */
// Studio OS v7 킬러 ①: 월간 가족 소식지 1탭 가족 단톡방 공유 카드 순수 빌더 단위 테스트.
import {buildGazetteSharePayload, GAZETTE_SHARE_URL} from '../src/shared/monthlyGazetteShare';

const BANNED_RE = /치매|치료|예방|진단|호전|감시|안부|안심|어르신|틀렸|\d+일째|연속|아직|영구 ?무료|자동 ?결제|무료 ?체험/;

describe('buildGazetteSharePayload (월간 가족 소식지 단톡방 공유 카드)', () => {
  test('따뜻한 요약, 컷 인용, /join 무쿠키 UTM 브리지 링크를 생성하고 금지어가 0건이다', () => {
    const payload = buildGazetteSharePayload({
      issueTitle: '우리 집 12월호',
      totalStories: 7,
      cuts: [
        {dateLabel: '12월 26일', title: '붕어빵', quote: '꼬리부터 먹을지 머리부터 먹을지 고르는 재미가 있어요.'},
        {dateLabel: '12월 25일', title: '꽃 피는 봄', quote: '봄길은 걷기만 해도 기분이 환해져요.'},
      ],
    });

    expect(payload.title).toBe('[우리 집 12월호 가족 소식지]');
    expect(payload.shareUrl).toBe(GAZETTE_SHARE_URL);
    expect(payload.message).toContain('이번 달 우리 집 이야기가 7건 모였어요.');
    expect(payload.message).toContain('12월 26일 · 「붕어빵」');
    expect(payload.message).toContain(GAZETTE_SHARE_URL);
    expect(BANNED_RE.test(payload.message)).toBe(false);
  });

  test('이메일·전화번호·6자리 초대 코드 같은 PII 문자열을 자동 제거한다', () => {
    const payload = buildGazetteSharePayload({
      issueTitle: '우리 집 12월호',
      totalStories: 2,
      cuts: [
        {
          dateLabel: '오늘',
          title: '연락 010-1234-5678',
          quote: '코드 123456 그리고 test@example.com 은 숨겨요',
        },
      ],
    });

    expect(payload.message).not.toContain('010-1234-5678');
    expect(payload.message).not.toContain('123456');
    expect(payload.message).not.toContain('test@example.com');
  });
});
