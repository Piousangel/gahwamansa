import type {Api} from './types';
import {createFakeApi} from './fakeApi';
import {setFeature} from '../lib/features';
import {
  configureSharedFamilySyncAdapter,
  ensureAppFourSeasonSeedAdapter,
} from '../lib/syncConfig';

import type {ApiMode} from '../lib/env';
export type {ApiMode};

// 기본은 fake. 'real' 은 환경 설정(app/env/*.env 빌드 값 또는 개발 중 config.local.ts)의 Supabase 에 연결한다.
// GAHWA_DATA_MODE 가 mock 인 실앱 부팅(staging 포함)에서도 4계절 체험 시드를 미리 구성한다(운영/Staging DB 무접촉).
export function createApi(mode: ApiMode = 'fake'): Api {
  if (mode === 'real') {
    ensureAppFourSeasonSeedAdapter();
    const {createRealApi} = require('./realApi');
    const {getSupabase} = require('../lib/supabase');
    const {Platform} = require('react-native');
    const {pushPlatformOf} = require('../api/contract/push');
    return createRealApi(getSupabase(), undefined, pushPlatformOf(Platform.OS));
  }
  setFeature('voicePhotoLetters', true);
  configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
  return createFakeApi({demoSeed: true});
}
