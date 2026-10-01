import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, FlatList,
  TouchableOpacity, ActivityIndicator, TextInput, Alert,
} from 'react-native';
import {
  collection, onSnapshot, query, orderBy,
  doc, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import { AppUser } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import { Badge } from '../../components/ui/Card';

type Tab = 'all' | 'inspector' | 'vendor' | 'pending';

const STATUS_COLORS: Record<string, string> = {
  active:  Colors.success,
  pending: Colors.warning,
};

function getUserStatus(user: AppUser): string {
  return user.approved ? 'active' : 'pending';
}

export default function UserManagementScreen() {
  const [users,   setUsers]   = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState<Tab>('all');
  const [search,  setSearch]  = useState('');

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as AppUser)));
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, []);

  const filtered = users.filter((u) => {
    if (tab === 'pending')   return !u.approved;
    if (tab !== 'all' && u.role !== tab) return false;
    const s = search.toLowerCase();
    return !s ||
      u.name?.toLowerCase().includes(s) ||
      u.email?.toLowerCase().includes(s) ||
      u.inspectorId?.toLowerCase().includes(s) ||
      u.vendorId?.toLowerCase().includes(s);
  });

  const handleApprove = (user: AppUser) => {
    Alert.alert(
      'Approve User',
      `Approve ${user.name} (${user.role})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            try {
              await updateDoc(doc(db, 'users', user.uid), {
                approved: true,
                approvedAt: serverTimestamp(),
              });
            } catch {
              Alert.alert('Error', 'Could not approve user.');
            }
          },
        },
      ]
    );
  };

  const handleReject = (user: AppUser) => {
    Alert.alert(
      'Reject / Remove',
      `Remove ${user.name}'s access?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              await updateDoc(doc(db, 'users', user.uid), {
                approved: false,
                rejectedAt: serverTimestamp(),
              });
            } catch {
              Alert.alert('Error', 'Could not reject user.');
            }
          },
        },
      ]
    );
  };

  const getRoleIcon = (role: string) => {
    if (role === 'inspector') return '🏠';
    if (role === 'vendor')    return '🏢';
    if (role === 'admin')     return '👑';
    return '👤';
  };

  const renderUser = ({ item }: { item: AppUser }) => {
    const status  = getUserStatus(item);
    const isPending = !item.approved && (item.role === 'inspector' || item.role === 'vendor');

    return (
      <View style={styles.userRow}>
        <View style={styles.userAvatar}>
          <Text style={styles.userAvatarText}>{getRoleIcon(item.role)}</Text>
        </View>

        <View style={styles.userInfo}>
          <Text style={styles.userName}>{item.name || 'Unnamed'}</Text>
          <Text style={styles.userEmail} numberOfLines={1}>{item.email}</Text>
          <Text style={styles.userId}>
            {item.inspectorId || item.vendorId || item.uid.slice(0, 8) + '...'}
          </Text>
        </View>

        <View style={styles.userRight}>
          <Badge
            label={item.role}
            color={Colors.white}
            bg={
              item.role === 'inspector' ? Colors.inspector :
              item.role === 'vendor'    ? Colors.vendor    :
              item.role === 'admin'     ? Colors.admin     :
              Colors.sublabel
            }
          />
          <View style={{ height: 4 }} />
          <Badge
            label={status}
            color={Colors.white}
            bg={STATUS_COLORS[status] || Colors.sublabel}
          />

          {/* Approve / Reject buttons for pending users */}
          {isPending && (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.approveBtn}
                onPress={() => handleApprove(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.approveBtnText}>✓ Approve</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={() => handleReject(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.rejectBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Revoke for active inspectors/vendors */}
          {item.approved && (item.role === 'inspector' || item.role === 'vendor') && (
            <TouchableOpacity
              style={styles.revokeBtn}
              onPress={() => handleReject(item)}
              activeOpacity={0.8}
            >
              <Text style={styles.revokeBtnText}>Suspend</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const TABS: { key: Tab; label: string }[] = [
    { key: 'all',       label: 'All' },
    { key: 'inspector', label: 'Inspectors' },
    { key: 'vendor',    label: 'Vendors' },
    { key: 'pending',   label: '⏳ Pending' },
  ];

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>User Management</Text>
        <Text style={styles.headerSub}>{filtered.length} users</Text>
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, email, or ID..."
          placeholderTextColor={Colors.tertiary}
          clearButtonMode="while-editing"
        />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.admin} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.uid}
          renderItem={renderUser}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>👥</Text>
              <Text style={styles.emptyText}>
                {search ? 'No users match your search' : 'No users found'}
              </Text>
            </View>
          }
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.admin,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  headerSub:   { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
    paddingHorizontal: 8,
  },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    marginRight: 4,
  },
  tabActive:      { borderBottomColor: Colors.admin },
  tabText:        { fontSize: 13, color: Colors.sublabel, fontWeight: '500' },
  tabTextActive:  { color: Colors.admin, fontWeight: '700' },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.card, margin: 12,
    borderRadius: 10, paddingHorizontal: 12,
    borderWidth: 1, borderColor: Colors.border,
  },
  searchIcon:  { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: Colors.label },

  list:      { paddingBottom: 32 },
  separator: { height: 1, backgroundColor: Colors.separator, marginLeft: 72 },

  userRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: Colors.card,
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  userAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.adminLight,
    justifyContent: 'center', alignItems: 'center', flexShrink: 0,
  },
  userAvatarText: { fontSize: 20 },
  userInfo:   { flex: 1 },
  userName:   { fontSize: 15, fontWeight: '700', color: Colors.label, marginBottom: 2 },
  userEmail:  { fontSize: 12, color: Colors.sublabel, marginBottom: 2 },
  userId:     { fontSize: 11, color: Colors.tertiary },
  userRight:  { alignItems: 'flex-end' },

  actionRow:    { flexDirection: 'row', gap: 4, marginTop: 6 },
  approveBtn: {
    backgroundColor: Colors.success, borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  approveBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  rejectBtn: {
    backgroundColor: Colors.error, borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  rejectBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  revokeBtn: {
    marginTop: 6, borderWidth: 1, borderColor: Colors.error,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  revokeBtnText: { color: Colors.error, fontSize: 10, fontWeight: '600' },

  emptyState: { alignItems: 'center', paddingTop: 60 },
  emptyIcon:  { fontSize: 40, marginBottom: 12 },
  emptyText:  { color: Colors.sublabel, fontSize: 15 },
});
