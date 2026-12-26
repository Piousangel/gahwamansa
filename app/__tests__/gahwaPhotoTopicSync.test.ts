/**
 * @jest-environment node
 */
// Studio OS v7 Low-2 회귀 방지: 사진-질문 주제 100% 정합 리졸버 및 하드코딩 0건 검증.
declare const __dirname: string;
const fs: {readFileSync(p: string, e: string): string} = require('fs');
const path: {join(...p: string[]): string} = require('path');
import {
  GAHWA_CONTENT_PACK,
  GAHWA_QUESTION_PHOTO_URI,
  getBundledTopicUriForQuestion,
} from '../src/shared/gahwaContentPack';
import {
  getBundledPhotoByTopic,
  resolveBundledPhotoSource,
  resolvePhotoForQuestion,
  resolvePhotoTopicKey,
} from '../src/ui/assets/bundledPhotos';
import {createFakeApi} from '../src/features/fakeApi';

describe('Low-2 사진-질문 주제 100% 정합 리졸버', () => {
  test('30일 정품 질문 GMQ-01..GMQ-30 전수가 명시적 주제 사진 URI 에 1:1 매핑된다', () => {
    expect(GAHWA_CONTENT_PACK.dailyMemoryQuestions).toHaveLength(30);
    for (const q of GAHWA_CONTENT_PACK.dailyMemoryQuestions) {
      const uri = GAHWA_QUESTION_PHOTO_URI[q.id];
      expect(uri).toMatch(/^bundled:\/\/topic-[a-z-]+$/);
      expect(getBundledTopicUriForQuestion(q.id)).toBe(uri);
      expect(resolveBundledPhotoSource(uri)).toBeTruthy();
      expect(resolvePhotoTopicKey(q.id)).toBe(uri.replace('bundled://topic-', ''));
    }
  });

  test('겨울 간식(GMQ-01/붕어빵)은 느티나무(season-tree)가 아니라 겨울 아궁이(winter-hearth)로 정합한다', () => {
    expect(resolvePhotoTopicKey('GMQ-01')).toBe('winter-hearth');
    expect(resolvePhotoTopicKey('붕어빵')).toBe('winter-hearth');
    expect(resolvePhotoForQuestion('GMQ-01')).toBe(getBundledPhotoByTopic('winter-hearth'));
    expect(resolvePhotoForQuestion('붕어빵')).not.toBe(getBundledPhotoByTopic('season-tree'));
  });

  test('실서버 https URL 이 주어지면 번들 폴백 대신 실사진 URI 를 최우선 반환한다', () => {
    expect(resolveBundledPhotoSource('https://cdn.example.test/real-day-01.jpg', 0, 'GMQ-01')).toEqual({
      uri: 'https://cdn.example.test/real-day-01.jpg',
    });
    expect(resolveBundledPhotoSource('pending://day-1')).toBeNull();
  });

  test('demoSeed Day-1 의 오늘 사진·latest·month·parentDays 가 모두 GMQ-01 winter-hearth 로 일치한다', async () => {
    const api = createFakeApi({demoSeed: true});
    const today = await api.getTodayContent();
    const summary = await api.fetchChildSummary();
    const history = await api.parentHistory(7);

    expect(today?.question?.id).toBe('GMQ-01');
    expect(today?.photo?.image_url).toBe('bundled://topic-winter-hearth');
    expect(summary.latest?.questionId).toBe('GMQ-01');
    expect(summary.latest?.photoUrl).toBe('bundled://topic-winter-hearth');
    expect(summary.parents[0]?.month?.[0]?.photoUrl).toBe('bundled://topic-winter-hearth');
    expect(history.days[0]?.photo.image_url).toBe('bundled://topic-winter-hearth');
  });

  test('ChildHome.tsx 와 MonthlyGazetteSheet.tsx 에 getBundledPhotoByIndex(0) 하드코딩이 0건이다', () => {
    for (const rel of ['src/features/home/ChildHome.tsx', 'src/features/home/MonthlyGazetteSheet.tsx']) {
      const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
      expect(src).not.toMatch(/getBundledPhotoByIndex\s*\(\s*0\s*\)/);
    }
  });
});
