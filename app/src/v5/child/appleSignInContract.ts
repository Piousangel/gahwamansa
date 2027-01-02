/**
 * 가화만사성 v5.0 자녀 전용 Sign in with Apple 인증 계약 (App Store Guideline 4.8 준수).
 * - 오직 자녀 모드 로그인·가족 계정 영역에서만 사용한다.
 * - 어르신(부모님) 모드는 비밀번호 없는 1탭 QR·유니버설 링크 연결을 100% 유지한다.
 */
export const APPLE_SIGN_IN_GUIDELINE_REF = 'App Store Guideline 4.8' as const;

export type AppleSignInResult =
  | {
      readonly status: 'ready_for_native_binding';
      readonly provider: 'apple';
      readonly requestedScopes: readonly ('email' | 'fullName')[];
    }
  | {
      readonly status: 'cancelled';
      readonly provider: 'apple';
    };

export interface ChildAppleSignInAdapter {
  readonly provider: 'apple';
  readonly audience: 'child_only';
  readonly guidelineRef: typeof APPLE_SIGN_IN_GUIDELINE_REF;
  readonly parentPasswordlessPreserved: true;
  signInWithApple(): Promise<AppleSignInResult>;
}

export function createAppleSignInAdapter(): ChildAppleSignInAdapter {
  return {
    provider: 'apple',
    audience: 'child_only',
    guidelineRef: APPLE_SIGN_IN_GUIDELINE_REF,
    parentPasswordlessPreserved: true,
    async signInWithApple() {
      return {
        status: 'ready_for_native_binding',
        provider: 'apple',
        requestedScopes: ['email', 'fullName'],
      };
    },
  };
}
