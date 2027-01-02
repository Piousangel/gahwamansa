/**
 * 가화만사성 v5.0 Fun-CosyVoice3 어르신 보이스팩 v1 정적 카탈로그 레지스트리 (42클립 · 4.147 MB AAC-LC .m4a).
 * - 원본 산출물: gahwa-v5-voicepack-v1 manifest.json (42/42 SHA-256 · 총청음 검증 PASS).
 * - Android: app/android/app/src/main/res/raw/<appAudioUri> (Sound.MAIN_BUNDLE 자동 해석).
 * - iOS: app/ios/BumoJasik/VoicePack/<appAudioUri> (project.pbxproj Resources Build Phase 번들 포함).
 */
export type VoicePackClipCategory = 'vocab' | 'greet' | 'praise';

export interface VoicePackClipEntry {
  readonly clipId: string;
  readonly category: VoicePackClipCategory;
  readonly appEntryId: string;
  readonly appAudioUri: string;
  readonly durationSec: number;
  readonly sizeBytes: number;
  readonly sha256: string;
}

export const VOICEPACK_V1_META = {
  packId: 'gahwa-v5-voicepack-v1',
  version: '1.0.0',
  model: 'mlx-community/Fun-CosyVoice3-0.5B-2512-8bit',
  license: 'Apache-2.0',
  totalClips: 42,
  totalM4aBytes: 4348083,
  maxBudgetBytes: 4_718_592,
  targetSpeed: 0.9,
  targetLufs: -16.0,
  codec: 'AAC-LC',
  bitrateKbps: 64,
} as const;

export const VOICEPACK_V1_CLIPS: readonly VoicePackClipEntry[] = [
  {
    clipId: 'vocab_01',
    category: 'vocab',
    appEntryId: 'slang-gatsaeng',
    appAudioUri: 'v5_word_slang_gatsaeng.m4a',
    durationSec: 14.613,
    sizeBytes: 120913,
    sha256: '07fbb973ed8cce8ebad6c650d2557691568996ff66fc369cc6b0287d723cf1d0',
  },
  {
    clipId: 'vocab_02',
    category: 'vocab',
    appEntryId: 'slang-sohwakhaeng',
    appAudioUri: 'v5_word_slang_sohwakhaeng.m4a',
    durationSec: 13.333,
    sizeBytes: 110433,
    sha256: 'e278fc589f026f21a21cf96aefbf2fcb7442a92c635c9f78a49584c663c6c163',
  },
  {
    clipId: 'vocab_03',
    category: 'vocab',
    appEntryId: 'slang-eokka',
    appAudioUri: 'v5_word_slang_eokka.m4a',
    durationSec: 12.907,
    sizeBytes: 106940,
    sha256: 'e266e9ebd643da20870e48c54e5bc828412f3c39198f5853f77d8076403520d5',
  },
  {
    clipId: 'vocab_04',
    category: 'vocab',
    appEntryId: 'slang-aljalttak',
    appAudioUri: 'v5_word_slang_aljalttak.m4a',
    durationSec: 15.36,
    sizeBytes: 127027,
    sha256: 'd281b7d8dca7568fad89e8d6908a6155869a45e960287eb64071bdc0f862e9ee',
  },
  {
    clipId: 'vocab_05',
    category: 'vocab',
    appEntryId: 'slang-tmi',
    appAudioUri: 'v5_word_slang_tmi.m4a',
    durationSec: 14.763,
    sizeBytes: 122136,
    sha256: '60166d859c6d02d51991fa3642b1948c2f9ffcd51ca3c671b0dbf956c07808e5',
  },
  {
    clipId: 'vocab_06',
    category: 'vocab',
    appEntryId: 'slang-kkuankku',
    appAudioUri: 'v5_word_slang_kkuankku.m4a',
    durationSec: 13.675,
    sizeBytes: 113228,
    sha256: 'b2912e86264a3d7926d802ba8daeaa398d578b21a537246b6baaa44a95201e85',
  },
  {
    clipId: 'vocab_07',
    category: 'vocab',
    appEntryId: 'slang-ounwan',
    appAudioUri: 'v5_word_slang_ounwan.m4a',
    durationSec: 12.011,
    sizeBytes: 99604,
    sha256: '80df128323c7cafbb75580a4809588e4ff5b4c21a64914e264bee473516f5a9f',
  },
  {
    clipId: 'vocab_08',
    category: 'vocab',
    appEntryId: 'slang-jeommechu',
    appAudioUri: 'v5_word_slang_jeommechu.m4a',
    durationSec: 14.379,
    sizeBytes: 118992,
    sha256: '43b6ad22e58028d8cf327037ef5930d76388f2a54f8309a8a15600745cfa8c29',
  },
  {
    clipId: 'vocab_09',
    category: 'vocab',
    appEntryId: 'slang-wannaeseu',
    appAudioUri: 'v5_word_slang_wannaeseu.m4a',
    durationSec: 11.52,
    sizeBytes: 95587,
    sha256: 'b51d7b00eb7347a91b3fa38cbf177421b5ff0d5e3d087d49100b2e75ddd8e14d',
  },
  {
    clipId: 'vocab_10',
    category: 'vocab',
    appEntryId: 'slang-byeoldajul',
    appAudioUri: 'v5_word_slang_byeoldajul.m4a',
    durationSec: 13.717,
    sizeBytes: 113577,
    sha256: '6af83051cbb47dcad47b54902bf794027a22e772ff3e5a719c1839fc5705b415',
  },
  {
    clipId: 'vocab_11',
    category: 'vocab',
    appEntryId: 'digital-kiosk',
    appAudioUri: 'v5_word_digital_kiosk.m4a',
    durationSec: 12.736,
    sizeBytes: 105543,
    sha256: '7377be0a4b4b64939a9d1b37cc6dcbae7b5e917bfa62f8431f562ad9b0a67c46',
  },
  {
    clipId: 'vocab_12',
    category: 'vocab',
    appEntryId: 'digital-wifi',
    appAudioUri: 'v5_word_digital_wifi.m4a',
    durationSec: 14.848,
    sizeBytes: 122835,
    sha256: '6821fe3000375b1b601c052577a72635a4c6979693259688d0139945b3acfdd6',
  },
  {
    clipId: 'vocab_13',
    category: 'vocab',
    appEntryId: 'digital-blood-sugar-spike',
    appAudioUri: 'v5_word_digital_blood_sugar_spike.m4a',
    durationSec: 16.704,
    sizeBytes: 138031,
    sha256: '60c6beb234afd6461321c88817fa5cebda3b0b296a733d192efeedbe11b76c9f',
  },
  {
    clipId: 'vocab_14',
    category: 'vocab',
    appEntryId: 'digital-qrcode',
    appAudioUri: 'v5_word_digital_qrcode.m4a',
    durationSec: 14.613,
    sizeBytes: 120913,
    sha256: '089ce2a6bb4f2d32c0b5cf0eb264abc7c5a374040e63812cddea08deaf6e98c4',
  },
  {
    clipId: 'vocab_15',
    category: 'vocab',
    appEntryId: 'digital-bluetooth',
    appAudioUri: 'v5_word_digital_bluetooth.m4a',
    durationSec: 14.208,
    sizeBytes: 117595,
    sha256: 'ade3f0c887374a530be7cfc5a5f72aa2647380b36139a2d90721d567e53af9d2',
  },
  {
    clipId: 'vocab_16',
    category: 'vocab',
    appEntryId: 'digital-app-update',
    appAudioUri: 'v5_word_digital_app_update.m4a',
    durationSec: 15.168,
    sizeBytes: 125455,
    sha256: 'bff2505ea35babb9cc49c91539d1137aa99290a2a24283b5972c0313340951ab',
  },
  {
    clipId: 'vocab_17',
    category: 'vocab',
    appEntryId: 'digital-slow-aging',
    appAudioUri: 'v5_word_digital_slow_aging.m4a',
    durationSec: 16.768,
    sizeBytes: 138555,
    sha256: '61cdefc1b993175baaaec0dc6bf144109b3e384ac3020eefa7d239fb27a202dc',
  },
  {
    clipId: 'vocab_18',
    category: 'vocab',
    appEntryId: 'digital-sarcopenia',
    appAudioUri: 'v5_word_digital_sarcopenia.m4a',
    durationSec: 15.36,
    sizeBytes: 127027,
    sha256: 'acb5a9bee0b21a8fafb0d63b0c3ee8100c3e7ea3b4197d38c81a44a21b912693',
  },
  {
    clipId: 'vocab_19',
    category: 'vocab',
    appEntryId: 'digital-voice-phishing',
    appAudioUri: 'v5_word_digital_voice_phishing.m4a',
    durationSec: 16.533,
    sizeBytes: 136633,
    sha256: '5ffa1ec50fbf2e7ea19caf9ed836e638be0319817ab1d8faf795de6896a1aa87',
  },
  {
    clipId: 'vocab_20',
    category: 'vocab',
    appEntryId: 'digital-hydration',
    appAudioUri: 'v5_word_digital_hydration.m4a',
    durationSec: 14.421,
    sizeBytes: 119341,
    sha256: '7c7bb0ad8876031f9b489c71571d3af28ed54b476b3626a3959eb3f120a6a7b0',
  },
  {
    clipId: 'vocab_21',
    category: 'vocab',
    appEntryId: 'retro-horongbul',
    appAudioUri: 'v5_word_retro_horongbul.m4a',
    durationSec: 14.613,
    sizeBytes: 120913,
    sha256: '62387848e6bcf756effbdfa360204b189d8641aba5af8e7fab2695556ad2578c',
  },
  {
    clipId: 'vocab_22',
    category: 'vocab',
    appEntryId: 'retro-yeontan-tongs',
    appAudioUri: 'v5_word_retro_yeontan_tongs.m4a',
    durationSec: 15.424,
    sizeBytes: 127551,
    sha256: 'c64e8f1f5d5889064f7f72bb015cbf0eec2d7d9c67ca455095f80bde60715635',
  },
  {
    clipId: 'vocab_23',
    category: 'vocab',
    appEntryId: 'retro-nickel-lunchbox',
    appAudioUri: 'v5_word_retro_nickel_lunchbox.m4a',
    durationSec: 18.496,
    sizeBytes: 152703,
    sha256: '063c278b2712466b5a07a6e744131a12a00fb962983eee86c4048423a171927d',
  },
  {
    clipId: 'vocab_24',
    category: 'vocab',
    appEntryId: 'retro-ppeongtwigi',
    appAudioUri: 'v5_word_retro_ppeongtwigi.m4a',
    durationSec: 16.597,
    sizeBytes: 137157,
    sha256: '15b8cf8e03e04d5113b5197d3a1fa2c6ba6df4bf5b32bf2246b4559fde717630',
  },
  {
    clipId: 'vocab_25',
    category: 'vocab',
    appEntryId: 'retro-rubber-shoes',
    appAudioUri: 'v5_word_retro_rubber_shoes.m4a',
    durationSec: 16.896,
    sizeBytes: 139603,
    sha256: '8e3f2e49c83dd707c9afede84a9b0c784ee5aae6200a9cd8b85d1ed04dd91af4',
  },
  {
    clipId: 'vocab_26',
    category: 'vocab',
    appEntryId: 'retro-jangdokdae',
    appAudioUri: 'v5_word_retro_jangdokdae.m4a',
    durationSec: 17.088,
    sizeBytes: 141175,
    sha256: 'd97f850d8b0d87b6c9f8453af2baf88b06c5902e30b680b9a46f3de5390a9ab6',
  },
  {
    clipId: 'vocab_27',
    category: 'vocab',
    appEntryId: 'retro-agungi',
    appAudioUri: 'v5_word_retro_agungi.m4a',
    durationSec: 14.997,
    sizeBytes: 124057,
    sha256: '7995c259191ef5d777be584f2758ee3819937b7a6bbb33e9b6f1398f3217db3b',
  },
  {
    clipId: 'vocab_28',
    category: 'vocab',
    appEntryId: 'retro-jeonchuk',
    appAudioUri: 'v5_word_retro_jeonchuk.m4a',
    durationSec: 15.211,
    sizeBytes: 125804,
    sha256: '41455488d7947f1dd044ba549a149fdb6c4bed39a156f29c44616235522fcece',
  },
  {
    clipId: 'vocab_29',
    category: 'vocab',
    appEntryId: 'retro-daltona',
    appAudioUri: 'v5_word_retro_dalgona.m4a',
    durationSec: 17.28,
    sizeBytes: 142747,
    sha256: '72d99ecfd0abbd06bad79460a9fdbcceec433cc8ead790469015fc9232ffcc28',
  },
  {
    clipId: 'vocab_30',
    category: 'vocab',
    appEntryId: 'retro-gonggi',
    appAudioUri: 'v5_word_retro_gonggi.m4a',
    durationSec: 15.019,
    sizeBytes: 124232,
    sha256: 'd9d601244aa9b476324efda72eedce90741c6d0880a6967c9ce28df67bed4159',
  },
  {
    clipId: 'greet_01',
    category: 'greet',
    appEntryId: 'greeting-spring-morning',
    appAudioUri: 'v5_greeting_spring_morning.m4a',
    durationSec: 5.376,
    sizeBytes: 45283,
    sha256: '25bfe519cf09ce6ef45676bedc474f7ef4551d648949a93383fcb0c11f1fa11e',
  },
  {
    clipId: 'greet_02',
    category: 'greet',
    appEntryId: 'greeting-summer-morning',
    appAudioUri: 'v5_greeting_summer_morning.m4a',
    durationSec: 5.76,
    sizeBytes: 48427,
    sha256: 'fd2309ad8fa41ee505034d5ad4611c86417e885cfce4aa7f83c4d8be9e4984ba',
  },
  {
    clipId: 'greet_03',
    category: 'greet',
    appEntryId: 'greeting-autumn-morning',
    appAudioUri: 'v5_greeting_autumn_morning.m4a',
    durationSec: 6.08,
    sizeBytes: 51047,
    sha256: 'a2462ddbae86044c5c4cce56df2245f3f9734532f2181366f7bc4fb53f05b0b8',
  },
  {
    clipId: 'greet_04',
    category: 'greet',
    appEntryId: 'greeting-winter-morning',
    appAudioUri: 'v5_greeting_winter_morning.m4a',
    durationSec: 5.696,
    sizeBytes: 47903,
    sha256: '0769a684f3d0e56bcc4e3988c672ba69b068f87b91fc0d08765322169f5902cd',
  },
  {
    clipId: 'greet_05',
    category: 'greet',
    appEntryId: 'greeting-afternoon-warm',
    appAudioUri: 'v5_greeting_afternoon_warm.m4a',
    durationSec: 6.848,
    sizeBytes: 57335,
    sha256: '03bcb297231174c0667b5c83c1f9ef75580dda47fde4a8deeebd86c6611d52e2',
  },
  {
    clipId: 'greet_06',
    category: 'greet',
    appEntryId: 'greeting-evening-rest',
    appAudioUri: 'v5_greeting_evening_rest.m4a',
    durationSec: 7.04,
    sizeBytes: 58907,
    sha256: 'e37c68b574f7bd80bb5354f23aa606d084ce14ac1a3cc4bbe9258fd116b527e1',
  },
  {
    clipId: 'praise_01',
    category: 'praise',
    appEntryId: 'minyo-arirang',
    appAudioUri: 'v5_praise_minyo_arirang.m4a',
    durationSec: 7.083,
    sizeBytes: 59256,
    sha256: '842d7e5bc1b542ec55d7612a0d7871c547f9bd5583573168aa73e2dee4d957f4',
  },
  {
    clipId: 'praise_02',
    category: 'praise',
    appEntryId: 'retro-yeontan-tongs',
    appAudioUri: 'v5_praise_retro_yeontan.m4a',
    durationSec: 6.72,
    sizeBytes: 56287,
    sha256: '9ced4edc565d9c37481b40510d8c11123a58da9ec443e6e8afef684162635635',
  },
  {
    clipId: 'praise_03',
    category: 'praise',
    appEntryId: 'slang-gatsaeng-quiz',
    appAudioUri: 'v5_praise_slang_gatsaeng.m4a',
    durationSec: 6.528,
    sizeBytes: 54715,
    sha256: '1c0c7fe48a58cdaebab349a8b7b3f117b3e2e39d05f4372a6384ca162e54f4f1',
  },
  {
    clipId: 'praise_04',
    category: 'praise',
    appEntryId: 'minyo-doraji',
    appAudioUri: 'v5_praise_minyo_doraji.m4a',
    durationSec: 5.824,
    sizeBytes: 48951,
    sha256: '5fcb484eb9af840da72632284d72879654b38be0c5f19bd064d1e4a5ec96e334',
  },
  {
    clipId: 'praise_05',
    category: 'praise',
    appEntryId: 'proverb-market-day',
    appAudioUri: 'v5_praise_proverb_market.m4a',
    durationSec: 6.443,
    sizeBytes: 54016,
    sha256: '7f41d2ed39fb7197593ad9e42b0ca5512fb455298c132256f2efdbb770025f15',
  },
  {
    clipId: 'praise_06',
    category: 'praise',
    appEntryId: 'slang-sohwakhaeng-quiz',
    appAudioUri: 'v5_praise_slang_sohwakhaeng.m4a',
    durationSec: 5.909,
    sizeBytes: 49649,
    sha256: '554ee79bf2975be22bd0aa08739febe857d5c42670a5ecfb81c49f5020070ede',
  },
] as const;

export const VOICEPACK_V1_BY_URI: ReadonlyMap<string, VoicePackClipEntry> = new Map(
  VOICEPACK_V1_CLIPS.map(clip => [clip.appAudioUri, clip]),
);

export const VOICEPACK_V1_BY_ID: ReadonlyMap<string, VoicePackClipEntry> = new Map(
  VOICEPACK_V1_CLIPS.map(clip => [clip.clipId, clip]),
);

export function makeVoicePackEntryKey(
  category: VoicePackClipCategory,
  appEntryId: string,
): string {
  return `${category}:${appEntryId.trim()}`;
}

export const VOICEPACK_V1_BY_ENTRY_ID: ReadonlyMap<string, VoicePackClipEntry> = new Map(
  VOICEPACK_V1_CLIPS.map(clip => [makeVoicePackEntryKey(clip.category, clip.appEntryId), clip]),
);

export function getVoicePackClipByEntryId(
  category: VoicePackClipCategory,
  appEntryId: string | null | undefined,
): VoicePackClipEntry | undefined {
  if (typeof appEntryId !== 'string') {
    return undefined;
  }
  return VOICEPACK_V1_BY_ENTRY_ID.get(makeVoicePackEntryKey(category, appEntryId));
}

export function getVoicePackClipByUri(
  uri: string | null | undefined,
): VoicePackClipEntry | undefined {
  if (typeof uri !== 'string') {
    return undefined;
  }
  return VOICEPACK_V1_BY_URI.get(uri.trim());
}

export function isBundledVoicePackUri(uri: string | null | undefined): boolean {
  return getVoicePackClipByUri(uri) !== undefined;
}

export function getVoicePackClipsByCategory(
  category: VoicePackClipCategory,
): readonly VoicePackClipEntry[] {
  return VOICEPACK_V1_CLIPS.filter(clip => clip.category === category);
}
