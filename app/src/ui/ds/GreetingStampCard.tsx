// v5.1 어르신 1탭 오늘 인사 도장 3D 촉각 카드.
// - 30일치 정품 JSON stampSummaries 연동(props 주입, ui/ 레이어 규칙 100% 준수).
// - 포레스트 #14532D 3D 도장 연출 + useReduceMotion() 0ms 폴백.
import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {Icon} from '../assets/icons';
import {useReduceMotion} from '../motion';
import {ds} from './roles';
import {Text} from './Text';

export type GreetingStampOption = {
  id: string;
  label: string;
  confirmMessage: string;
};

export type GreetingStampCardProps = {
  title: string;
  subtitle: string;
  options: readonly GreetingStampOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  testID?: string;
};

export function GreetingStampCard({
  title,
  subtitle,
  options,
  selectedId,
  onSelect,
  testID = 'greeting-stamp-card',
}: GreetingStampCardProps) {
  const reduceMotion = useReduceMotion();
  const picked = options.find(o => o.id === selectedId) ?? null;

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.titleBox}>
          <Text role="bodyLg" testID={`${testID}-title`}>
            {title}
          </Text>
          <Text role="sub" tone="muted">
            {subtitle}
          </Text>
        </View>
        {picked ? (
          <View testID={`${testID}-seal`} style={styles.sealBadge}>
            <Icon name="icon-check" size={20} color={ds.color.onAction} />
          </View>
        ) : null}
      </View>

      <View style={styles.grid}>
        {options.map(opt => {
          const active = opt.id === selectedId;
          return (
            <Pressable
              key={opt.id}
              testID={`${testID}-opt-${opt.id}`}
              accessibilityRole="radio"
              accessibilityState={{checked: active, selected: active}}
              accessibilityLabel={opt.label}
              onPress={() => onSelect(opt.id)}
              style={({pressed}) => [
                styles.chip,
                active ? styles.chipActive : styles.chipIdle,
                pressed ? [styles.chipPressed, !reduceMotion ? styles.sink : null] : null,
              ]}>
              {active ? <Icon name="icon-check" size={22} color={ds.color.doneInk} /> : null}
              <Text role="bodyLg" tone={active ? 'done' : 'default'}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {picked ? (
        <View testID={`${testID}-confirm`} style={styles.confirmBox} accessibilityLiveRegion="polite">
          <Icon name="icon-check" size={22} color={ds.color.doneInk} />
          <View style={styles.confirmText}>
            <Text role="body" tone="done">
              {picked.confirmMessage}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 16,
    gap: 12,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleBox: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sealBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ds.color.doneInk,
    borderBottomWidth: 3,
    borderBottomColor: ds.color.doneLip,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    flexGrow: 1,
    minWidth: 124,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipIdle: {
    backgroundColor: ds.color.paperSoft,
    borderWidth: 2,
    borderBottomWidth: ds.tactile.buttonLip.elder,
    borderColor: ds.color.line,
    borderBottomColor: ds.color.cardLip,
  },
  chipActive: {
    backgroundColor: ds.color.doneSoft,
    borderWidth: 3,
    borderBottomWidth: ds.tactile.buttonLip.elder,
    borderColor: ds.color.doneInk,
    borderBottomColor: ds.color.doneLip,
  },
  chipPressed: {
    borderBottomWidth: 2,
  },
  sink: {
    transform: [{translateY: 2}],
  },
  confirmBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.doneSoft,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  confirmText: {
    flex: 1,
    minWidth: 0,
  },
});
