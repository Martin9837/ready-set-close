import {
  collection, updateDoc, doc,
  query, where, getDocs, onSnapshot, getDoc,
  serverTimestamp, orderBy,
} from 'firebase/firestore';
import { Lead } from './leads';
import { db } from '../config/firebase';

export type VendorCategory =
  | 'home_lending'
  | 'insurance'
  | 'home_warranty'
  | 'moving'
  | 'pest_control'
  | 'landscaping';

export const VENDOR_CATEGORY_LABELS: Record<VendorCategory, string> = {
  home_lending:  'Home Lending',
  insurance:     'Home Insurance',
  home_warranty: 'Home Warranty',
  moving:        'Moving Services',
  pest_control:  'Pest Control',
  landscaping:   'Landscaping',
};

export type ContractorCategory =
  | 'Plumber' | 'Electrician' | 'HVAC' | 'Roofer'
  | 'Painter' | 'Landscaper' | 'Pest Control'
  | 'General Contractor' | 'Home Inspector' | 'Mover';

export const CONTRACTOR_CATEGORIES: ContractorCategory[] = [
  'Plumber', 'Electrician', 'HVAC', 'Roofer', 'Painter',
  'Landscaper', 'Pest Control', 'General Contractor', 'Home Inspector', 'Mover',
];

export interface Vendor {
  id?:              string;
  uid:              string;
  companyName:      string;
  contactName:      string;
  phone:            string;
  email:            string;
  category:         ContractorCategory;
  license?:         string;
  insurance?:       string;
  plan:             'basic' | 'pro';
  stripeCustomerId?: string;
  approved:         boolean;
  leadsThisMonth?:  number;
  createdAt:        any;
}

// ─── Get vendors by category ──────────────────────────────────────────────────
export const getVendorsByCategory = async (
  category: VendorCategory,
): Promise<Vendor[]> => {
  const q = query(
    collection(db, 'vendors'),
    where('category', '==', category),
    where('approved', '==', true),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Vendor));
};

// ─── Subscribe to vendor profile (real-time) ─────────────────────────────────
export const subscribeVendorProfile = (
  uid: string,
  callback: (vendor: Vendor | null) => void
): (() => void) => {
  const q = query(collection(db, 'vendors'), where('uid', '==', uid));
  return onSnapshot(q, (snap) => {
    callback(snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as Vendor));
  }, () => callback(null));
};

// ─── Subscribe to leads matching vendor's category ───────────────────────────
export const subscribeLeadsByCategory = (
  category: string,
  callback: (leads: Lead[]) => void
): (() => void) => {
  // Query leads where selectedCategories contains this vendor's category
  // and status is active (client completed their selection)
  const q = query(
    collection(db, 'leads'),
    where('selectedCategories', 'array-contains', category.toLowerCase().replace(/ /g, '_')),
  );
  return onSnapshot(q, (snap) => {
    const leads = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Lead))
      .filter((l) => ['vendor_selected', 'vendor_contacted', 'attempted', 'closed_won', 'closed_lost'].includes(l.status))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
    callback(leads);
  }, () => callback([]));
};

// ─── Update vendor lead count ─────────────────────────────────────────────────
export const updateVendorLeadCount = async (vendorId: string) => {
  const ref  = doc(db, 'vendors', vendorId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  await updateDoc(ref, {
    leadsThisMonth: (data?.leadsThisMonth ?? 0) + 1,
    totalLeads:     (data?.totalLeads ?? 0) + 1,
    updatedAt:      serverTimestamp(),
  });
};
