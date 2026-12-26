import React from 'react';
import {StyleSheet, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {ParentParams} from '../../app/ParentStack';
import {DsScreen, Heading, PolaroidPhotoCard, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {resolveBundledPhotoSource} from '../../ui/assets/bundledPhotos';
import {appCopy, copy} from '../../copy/copy';
import {historyDateLabel} from './stamps';
import {historyQuestion, Pair} from './HistoryScreen';
import {useKeyedFold} from '../../ui/useKeyedFold';

// P15 한 날(v5.1 3D 폴라로이드 통일): 날짜 제목 · 사진(캡션·AI가 만든 그림) · 고른 답 · 낱말.
// ParentStack 전용(결제·광고 0%).
export function HistoryDayScreen({navigation, route}: NativeStackScreenProps<ParentParams, 'HistoryDay'>) {
  const {day} = route.params;
  const date = historyDateLabel(day.session_date);
  const src = resolveBundledPhotoSource(day.photo.image_url, Math.max(0, day.day_index - 1), `${day.photo.caption} ${day.choice_label ?? ''}`);
  const keys = ['photo', ...(day.choice_label ? ['chosen'] : []), 'word'];
  const {fold, onUnit} = useKeyedFold(keys, 1, false);
  const at = (k: string) => keys.indexOf(k);
  return (
    <DsScreen
      variant="step"
      back={{to: copy.nav.to.History, onPress: () => navigation.goBack()}}
      header={<Heading level={1}>{date}</Heading>}
      onViewport={fold.onViewport}>
      <View testID="history-day-fold" onLayout={fold.onBlock}>
        <View testID="history-day-unit-photo" onLayout={onUnit('photo')} style={[styles.photoUnit, fold.gapStyle(at('photo'))]}>
          {src ? (
            <PolaroidPhotoCard
              source={src}
              alt={copy.history.photo_a11y.split('{caption}').join(day.photo.caption)}
              caption={day.photo.caption}
              testID="history-day-polaroid"
            />
          ) : (
            <View style={styles.pendingCard}>
              <Icon name="icon-photo" size={40} color={ds.color.inkSub} />
              <Text role="heading">{day.photo.caption}</Text>
            </View>
          )}
          <Text role="sub" tone="muted">
            {appCopy.ai_photo_label}
          </Text>
        </View>
        {day.choice_label ? (
          <View testID="history-day-unit-chosen" onLayout={onUnit('chosen')} style={[styles.unitGap, fold.gapStyle(at('chosen'))]}>
            <Pair label={historyQuestion(day)} value={day.choice_label} big />
          </View>
        ) : null}
        <View testID="history-day-unit-word" onLayout={onUnit('word')} style={[styles.unitGap, fold.gapStyle(at('word'))]}>
          <Pair label={copy.history.word} value={day.photo.keyword} big />
        </View>
      </View>
    </DsScreen>
  );
}

const styles = StyleSheet.create({
  pendingCard: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 12,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  photoUnit: {gap: ds.space.group},
  unitGap: {paddingTop: ds.space.group},
});
