export type FamilyPromiseId =
  | 'lifetime_voice_archive'
  | 'single_unified_frame'
  | 'zero_ai_training_family_owned';

export interface FamilyPromiseSpec {
  readonly id: FamilyPromiseId;
  readonly shortBadge: string;
  readonly title: string;
  readonly body: string;
  readonly parentDisplaySafe: boolean;
}

export const PERMANENT_FAMILY_PROMISES: readonly FamilyPromiseSpec[] = [
  {
    id: 'lifetime_voice_archive',
    shortBadge: '목소리 QR 평생 재생 보장',
    title: '멤버십 없이도 부모님 목소리는 평생 남습니다',
    body: '한 번 남긴 부모님 목소리와 인생 기록, 책자 속 음성 QR은 이용을 멈춰도 영구 보관과 평생 재생을 보장합니다.',
    parentDisplaySafe: true,
  },
  {
    id: 'single_unified_frame',
    shortBadge: '단일 통합 액자 · 댓글 갈등 없음',
    title: '부모님은 단 하나의 액자만 편히 보시면 됩니다',
    body: '가족 여러 명이 사진을 보내도 앨범을 바꿀 필요가 없습니다. 복잡한 댓글창 없이 따뜻한 목소리 인사만 오갑니다.',
    parentDisplaySafe: true,
  },
  {
    id: 'zero_ai_training_family_owned',
    shortBadge: 'AI 학습 미사용 · 100% 가족 소유',
    title: '우리 가족의 사진과 목소리는 오직 가족의 것입니다',
    body: '가족의 사진과 목소리는 AI 학습에 절대 사용하지 않으며, 모든 기록의 권리는 100% 가족에게 있습니다.',
    parentDisplaySafe: true,
  },
] as const;
