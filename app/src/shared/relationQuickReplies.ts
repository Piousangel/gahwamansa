export type SenderRelation =
  | 'daughter'
  | 'son'
  | 'son_in_law'
  | 'daughter_in_law'
  | 'grandchild'
  | 'other_family';

export interface RelationQuickReplySet {
  readonly relation: SenderRelation;
  readonly useFriendlyNameSuffix: boolean;
  readonly primaryTwo: readonly [string, string];
  readonly extended: readonly [string, string, string, string];
}

export const RELATION_QUICK_REPLIES: Readonly<Record<SenderRelation, RelationQuickReplySet>> = {
  daughter: {
    relation: 'daughter',
    useFriendlyNameSuffix: true,
    primaryTwo: ['잘 봤다, 고맙다', '주말에 맛있는 거 먹자'],
    extended: [
      '잘 봤다, 고맙다',
      '주말에 맛있는 거 먹자',
      '밥은 잘 챙겨 먹고 다니냐',
      '사진 보니 마음이 놓인다',
    ],
  },
  son: {
    relation: 'son',
    useFriendlyNameSuffix: true,
    primaryTwo: ['잘 봤다, 고맙다', '주말에 맛있는 거 먹자'],
    extended: [
      '잘 봤다, 고맙다',
      '주말에 맛있는 거 먹자',
      '밥은 잘 챙겨 먹고 다니냐',
      '사진 보니 마음이 놓인다',
    ],
  },
  son_in_law: {
    relation: 'son_in_law',
    useFriendlyNameSuffix: false,
    primaryTwo: ['잘 봤어요, 고마워요', '바쁠 텐데 사진 보내줘서 고마워요'],
    extended: [
      '잘 봤어요, 고마워요',
      '바쁠 텐데 사진 보내줘서 고마워요',
      '늘 잘 챙겨 줘서 든든해요',
      '주말에 편하게 들러요',
    ],
  },
  daughter_in_law: {
    relation: 'daughter_in_law',
    useFriendlyNameSuffix: false,
    primaryTwo: ['잘 봤어요, 고마워요', '바쁠 텐데 사진 보내줘서 고마워요'],
    extended: [
      '잘 봤어요, 고마워요',
      '바쁠 텐데 사진 보내줘서 고마워요',
      '늘 잘 챙겨 줘서 든든해요',
      '주말에 편하게 들러요',
    ],
  },
  grandchild: {
    relation: 'grandchild',
    useFriendlyNameSuffix: true,
    primaryTwo: ['우리 강아지 많이 컸네', '목소리 들으니 참 반갑구나'],
    extended: [
      '우리 강아지 많이 컸네',
      '목소리 들으니 참 반갑구나',
      '할머니가 자주 보고 싶단다',
      '밥 잘 먹고 씩씩하게 지내라',
    ],
  },
  other_family: {
    relation: 'other_family',
    useFriendlyNameSuffix: false,
    primaryTwo: ['사진 잘 봤어요, 고마워요', '소식 전해 줘서 반가워요'],
    extended: [
      '사진 잘 봤어요, 고마워요',
      '소식 전해 줘서 반가워요',
      '늘 건강 잘 챙기세요',
      '다음에 얼굴 보고 이야기해요',
    ],
  },
};

export function getRelationQuickReplies(relation: SenderRelation): RelationQuickReplySet {
  return RELATION_QUICK_REPLIES[relation] ?? RELATION_QUICK_REPLIES.other_family;
}
