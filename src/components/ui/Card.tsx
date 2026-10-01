import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { Colors } from '../../theme/colors';

interface CardProps { children: React.ReactNode; style?: ViewStyle; onPress?: () => void; }
export const Card: React.FC<CardProps> = ({ children, style, onPress }) => {
  if (onPress) {
    return <TouchableOpacity onPress={onPress} activeOpacity={0.9} style={[styles.card, style]}>{children}</TouchableOpacity>;
  }
  return <View style={[styles.card, style]}>{children}</View>;
};

interface BadgeProps { label: string; color: string; bg?: string; }
export const Badge: React.FC<BadgeProps> = ({ label, color, bg }) => (
  <View style={[styles.badge, { backgroundColor: bg || color + '18' }]}>
    <Text style={[styles.badgeText, { color }]}>{label}</Text>
  </View>
);

interface ListRowProps {
  icon?:     string;
  iconBg?:   string;
  title:     string;
  subtitle?: string;
  right?:    string;
  badge?:    string;
  badgeColor?: string;
  onPress?:  () => void;
  showChevron?: boolean;
}
export const ListRow: React.FC<ListRowProps> = ({
  icon, iconBg, title, subtitle, right, badge, badgeColor, onPress, showChevron = true,
}) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.row}>
    {icon && (
      <View style={[styles.rowIcon, { backgroundColor: iconBg || Colors.background }]}>
        <Text style={{ fontSize: 18 }}>{icon}</Text>
      </View>
    )}
    <View style={styles.rowContent}>
      <Text style={styles.rowTitle}>{title}</Text>
      {subtitle && <Text style={styles.rowSub}>{subtitle}</Text>}
    </View>
    {badge && badgeColor && <Badge label={badge} color={badgeColor} />}
    {right && <Text style={styles.rowRight}>{right}</Text>}
    {showChevron && <Text style={styles.chevron}>›</Text>}
  </TouchableOpacity>
);

interface SectionHeaderProps { title: string; action?: string; onAction?: () => void; }
export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, action, onAction }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {action && <TouchableOpacity onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></TouchableOpacity>}
  </View>
);

const styles = StyleSheet.create({
  card:          { backgroundColor: Colors.card, borderRadius: 20, padding: 18, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2, marginBottom: 14 },
  badge:         { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText:     { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  row:           { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  rowIcon:       { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rowContent:    { flex: 1 },
  rowTitle:      { fontSize: 15, fontWeight: '600', color: Colors.label },
  rowSub:        { fontSize: 12, color: Colors.sublabel, marginTop: 2 },
  rowRight:      { fontSize: 13, color: Colors.sublabel, marginRight: 6 },
  chevron:       { fontSize: 20, color: Colors.tertiary },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, marginTop: 8 },
  sectionTitle:  { fontSize: 13, fontWeight: '700', color: Colors.sublabel, textTransform: 'uppercase', letterSpacing: 0.6 },
  sectionAction: { fontSize: 13, fontWeight: '600', color: Colors.info },
});
