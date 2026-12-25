// B안 Phase B3-2: 가족 사진 편지 표시 컴포넌트(어르신 홈·자녀 미리보기 공용).
// - 명확한 alt(accessibilityLabel) 제공, 예시 이미지 혼동 방지.
// - ui/ 레이어 규칙 준수(copy·features·app import 금지).
import React from 'react';
import {Image, StyleSheet, View} from 'react-native';
import {ds} from './ds/roles';

export type FamilyMediaPhotoProps = {
  uri: string;
  alt: string;
  testID?: string;
};

export function FamilyMediaPhoto({uri, alt, testID = 'family-media-photo'}: FamilyMediaPhotoProps) {
  return (
    <View style={styles.frame} testID={`${testID}-frame`}>
      <Image
        testID={testID}
        source={{uri}}
        resizeMode="cover"
        accessible
        accessibilityRole="image"
        accessibilityLabel={alt}
        style={styles.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    aspectRatio: 4 / 3,
  },
});
