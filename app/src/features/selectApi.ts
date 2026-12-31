import type {Api} from './types';
import {createFakeApi} from './fakeApi';
import {setFeature} from '../lib/features';
import {configureSharedFamilySyncAdapter} from '../lib/syncConfig';

import type {ApiMode} from '../lib/env';
export type {ApiMode};

// 기본은 fake. 'real' 은 환경 설정(app/env/*.env 빌드 값 또는 개발 중 config.local.ts)의 Supabase 에 연결한다.
// 로컬/데모 fake 모드 실행 시에만 리치 4계절 시드 + 가족 사진·음성 편지 기능을 활성화한다(운영/Staging DB 무접촉).
export function createApi(mode: ApiMode = 'fake'): Api {
  if (mode === 'real') {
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
