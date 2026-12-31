/**
 * 토스페이먼츠 PG 심사 선행 정책 안내 정본 데이터 (자녀 스택 전용).
 * - site/refund, site/shipping, site/business, site/privacy, site/terms (PR #461) 와 1:1 정합한다.
 * - 금지어 48종+, 한글 감탄부호, 가짜 사업자번호·전화번호·주소 PII 0건을 엄격히 보장한다.
 */
export type PgPolicyTabId = 'refund' | 'shipping' | 'legal' | 'business';

export interface PgPolicyRow {
  readonly label: string;
  readonly value: string;
}

export interface PgPolicySection {
  readonly id: string;
  readonly heading: string;
  readonly summary?: string;
  readonly bullets?: readonly string[];
  readonly rows?: readonly PgPolicyRow[];
}

export interface PgPolicyTabSpec {
  readonly id: PgPolicyTabId;
  readonly label: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly sections: readonly PgPolicySection[];
}

export const PG_POLICY_TABS: readonly PgPolicyTabSpec[] = [
  {
    id: 'refund',
    label: '교환·환불',
    eyebrow: '실물 소책자 소비자 보호 기준',
    title: '교환·환불·청약철회 정책',
    lead: '가화만사성 실물 소책자는 가족의 사진과 어르신 음성 QR 코드를 담아 주문 건마다 1:1로 제작하는 인쇄물입니다. 주문 전 취소와 제작 하자 보상을 투명하게 안내합니다.',
    sections: [
      {
        id: 'refund-core',
        heading: '핵심 기준 한눈에 보기',
        bullets: [
          '인쇄 착수 전 취소: 주문 접수 후 인쇄 제작에 들어가기 전이라면 수수료 없이 100% 전액 취소 및 환불합니다.',
          '인쇄 착수 후 단순 변심: 1:1 개별 주문 제작 인쇄물 특성상 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제6호 및 시행령 제21조에 따라 인쇄 착수 이후 단순 변심에 의한 청약철회는 제한됩니다.',
          '파손·낙장·오인쇄·음성 QR 불량: 수령 후 7일 이내 접수(하자 확인 시 최대 30일 이내) 시 100% 무료 재인쇄 발송 또는 전액 환불하며 왕복 배송비는 운영자가 전액 부담합니다.',
          '환불 처리 기한: 취소 확정 또는 하자 확인일로부터 영업일 3~5일 이내 결제대행사 토스페이먼츠(주)를 통해 원결제 수단으로 환불합니다.',
        ],
      },
      {
        id: 'refund-criteria',
        heading: '하자 유형별 교환·환불 기준',
        rows: [
          {
            label: '제작·인쇄 하자',
            value: '페이지 누락·낙장, 제본 풀림, 심한 잉크 번짐·오인쇄, 종이 위 음성 QR 코드 스캔 불량 (수령 후 7일 이내 접수 권장 · 최대 30일 이내 처리 · 비용 운영자 100% 부담)',
          },
          {
            label: '배송 중 파손·오배송',
            value: '운송 중 찢어짐·젖음·심한 구겨짐, 주문 상품과 다른 오배송 (수령 후 7일 이내 사진 첨부 접수 · 비용 운영자 100% 부담)',
          },
          {
            label: '표시·계약 불일치',
            value: '안내된 사양(판형·쪽수·제본 방식)과 다르게 공급된 경우 「전자상거래법」 제17조 제3항에 따라 수령 후 3개월 또는 인지 후 30일 이내 접수 가능',
          },
          {
            label: '환불 접수 및 분쟁 조정',
            value: '고객문의 이메일 support@gahwamansa.com 접수 · 분쟁 조정은 한국소비자원(국번 없이 1372) 또는 전자거래분쟁조정위원회 이용 가능',
          },
        ],
      },
    ],
  },
  {
    id: 'shipping',
    label: '제작·배송',
    eyebrow: '비정기 단권 주문형 실물 인쇄 상품',
    title: '실물 소책자 상품·가격·배송 안내',
    lead: '원하실 때 한 권씩 신청하는 단권 주문형 실물 책자이며, 반복 청구 없이 주문하신 1건에 대해서만 1회 결제가 이루어집니다.',
    sections: [
      {
        id: 'shipping-sku',
        heading: '상품 구성 및 판매가 (VAT · 기본 배송비 포함)',
        rows: [
          {
            label: '16쪽 A5 면지 단권 소책자',
            value: '₩14,900 · A5(148×210mm) 무광 면지 16쪽 · 180도 중철 제본 · 사진 및 음성 QR 인쇄 · 국내 일반 지역 무료배송',
          },
          {
            label: '2권 가족 세트 (1곳 합배송)',
            value: '₩22,900 · 동일 구성 16쪽 A5 면지 소책자 2권 · 1개 주소지 합배송 무료배송 (2곳 분리 배송 시 +₩2,500)',
          },
          {
            label: '연간 가족 문집 (합배송)',
            value: '₩45,000 · 64쪽 무선 제본 소프트커버 연감 1권 + 16쪽 A5 별책 1권 1회 합배송 무료배송 (2권 선물 세트 ₩84,000 · 추가 1권당 ₩40,000)',
          },
        ],
      },
      {
        id: 'shipping-schedule',
        heading: '제작·배송 일정 및 도서산간 안내',
        bullets: [
          '제작 소요 기간: 인쇄 데이터 확인 후 영업일 2~4일 (주말·공휴일 제외, 1:1 디지털 인쇄 및 음성 QR 품질 검수)',
          '국내 택배 배송: 출고 완료 후 영업일 1~3일 (우체국 택배 또는 지정 국내 택배사, 송장번호 알림 · 총 수령 예상 영업일 3~7일 이내)',
          '제주 및 도서·산간 지역: 택배사 지역 할증 기준에 따라 ₩3,000~₩5,000 추가 배송비가 결제 단계에서 사전 안내되며 1~3영업일 추가 소요될 수 있습니다.',
          '배송지 변경: 인쇄 출고 전까지 support@gahwamansa.com 으로 요청하시면 무료로 주소를 변경해 드립니다.',
        ],
      },
    ],
  },
  {
    id: 'legal',
    label: '약관·개인정보',
    eyebrow: '개인정보 보호 및 전자상거래 이용약관',
    title: '개인정보·국외이전 및 이용약관 요약',
    lead: '가족의 사진과 어르신 목소리는 100% 가족 소유이며, 결제 수단 정보는 결제대행사가 직접 암호화해 처리합니다.',
    sections: [
      {
        id: 'legal-privacy',
        heading: '결제 처리 위탁 및 거래 기록 법정 보존',
        bullets: [
          '결제대행사(PG): 토스페이먼츠(주) (가맹점 심사 완료 후 실결제 개시 예정). 신용·체크카드 번호 등 민감한 결제 수단 정보는 토스페이먼츠(주)가 직접 암호화 처리하며 운영자 서버에 저장하지 않습니다.',
          '전자상거래법 법정 보존: 계약 또는 청약철회 기록 5년, 대금결제 및 재화 공급 기록 5년, 소비자 불만 또는 분쟁처리 기록 3년간 안전하게 보존합니다.',
          '배송지 정보: 실물 소책자 우편 발송과 오배송·재인쇄 응대에만 사용하며 목적 달성 및 법정 보존 기한 경과 후 지체 없이 파기합니다.',
        ],
      },
      {
        id: 'legal-crossborder',
        heading: '개인정보 국외 이전 고지 (개인정보 보호법 제28조의8)',
        rows: [
          {
            label: '이전받는 자 및 국가',
            value: 'Supabase Inc. (미국 · 데이터 보호 문의 privacy@supabase.com)',
          },
          {
            label: '이전 항목 및 방법',
            value: '계정 식별자, 가족 연결 정보, 사진·음성 기록을 서비스 이용 시점에 암호화 통신망으로 안전하게 전송·보관',
          },
          {
            label: '보유 기간 및 거부권',
            value: '회원 탈퇴 또는 가족 기록 삭제 요청 시 즉시 파기 · 이용자는 앱 설정의 계정 삭제 또는 이메일 요청으로 국외 이전을 거부할 수 있습니다.',
          },
        ],
      },
      {
        id: 'legal-terms',
        heading: '이용약관 및 어르신 화면 분리 원칙',
        bullets: [
          '어르신 전용 액자 화면에서는 상품 안내나 결제 창을 노출하지 않으며, 실물 소책자 신청은 자녀 계정 화면에서만 진행합니다.',
          '모든 실물 소책자는 비정기 단권 주문형 상품으로 반복 청구 없이 주문 건별 1회 결제만 적용됩니다.',
        ],
      },
    ],
  },
  {
    id: 'business',
    label: '사업자 정보',
    eyebrow: '전자상거래법 제10조·제13조 법정 고지',
    title: '사업자 정보 및 고객센터 안내',
    lead: '미확정 항목은 사업자등록 및 통신판매업 신고 완료 즉시 실값으로 갱신됩니다.',
    sections: [
      {
        id: 'biz-rows',
        heading: '사업자 및 통신판매업 고지',
        rows: [
          {label: '상호명', value: '[사업자등록 확정 후 기입 예정]'},
          {label: '대표자', value: '[대표자명 기입 예정]'},
          {label: '사업자등록번호', value: '[개업 승인 후 기입 예정]'},
          {label: '통신판매업신고번호', value: '[통신판매업 신고 완료 후 기입 예정]'},
          {label: '사업장 소재지', value: '[사업장 소재지 확정 후 기입 예정]'},
          {label: '고객문의 전화', value: '[대표 전화번호 개통 후 기입 예정]'},
          {label: '고객문의 이메일', value: 'support@gahwamansa.com'},
          {label: '개인정보 보호책임자', value: '[대표자명 기입 예정] (support@gahwamansa.com)'},
          {label: '고객응대 시간', value: '평일 10:00 ~ 17:00 (토·일·공휴일 휴무 · 영업일 1~2일 내 이메일 회신)'},
          {label: '결제대행사(PG)', value: '토스페이먼츠(주) (가맹점 심사 완료 후 실결제 개시 예정)'},
        ],
      },
    ],
  },
] as const;

export function getPgPolicyTab(id?: PgPolicyTabId): PgPolicyTabSpec {
  return PG_POLICY_TABS.find(tab => tab.id === id) ?? PG_POLICY_TABS[0];
}
