import {
  collection, addDoc, updateDoc, doc,
  query, where, orderBy, onSnapshot,
  serverTimestamp, getDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';

export type LeadStatus =
  | 'pending_client'
  | 'client_verified'
  | 'vendor_selected'
  | 'vendor_contacted'
  | 'attempted'
  | 'closed_won'
  | 'closed_lost'
  | 'cancelled';

export interface Lead {
  id?:              string;
  inspectorId:      string;
  inspectorName:    string;
  clientName:       string;
  clientPhone:      string;
  clientEmail?:     string;
  propertyAddress:  string;
  propertyZip:      string;
  propertyData?:    any;
  vendorCategory?:  string;
  vendorId?:        string;
  vendorName?:      string;
  status:           LeadStatus;
  /**
   * Billing fields, written by the `onLeadCreated` Cloud Function using the
   * server-side fee schedule. They are absent until it runs, and the Firestore
   * rules reject any client write to them — a client that could set its own
   * `leadFee` could bill itself $0.
   */
  leadFee?:          number;
  inspectorEarning?: number;
  notes?:           string;
  createdAt:        any;
  updatedAt:        any;
}

// Normalise a phone number to digits only for reliable matching
export const phoneDigits = (phone: string) => phone.replace(/\D/g, '');

// ─── Create a new lead ───────────────────────────────────────────────────────
export const createLead = async (
  data: Omit<Lead, 'id' | 'leadFee' | 'inspectorEarning' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  // leadFee / inspectorEarning are deliberately not set here — the
  // `onLeadCreated` Cloud Function stamps them from the server-side fee
  // schedule so the amounts cannot be forged from a device.
  const ref = await addDoc(collection(db, 'leads'), {
    ...data,
    // Store digits-only version so client-side queries can match regardless of formatting
    clientPhoneDigits: phoneDigits(data.clientPhone),
    status:           'pending_client',
    createdAt:        serverTimestamp(),
    updatedAt:        serverTimestamp(),
  });
  return ref.id;
};

// ─── Update lead status ──────────────────────────────────────────────────────
export const updateLeadStatus = async (
  leadId: string,
  status: LeadStatus,
  extra?: Partial<Lead>
) => {
  await updateDoc(doc(db, 'leads', leadId), {
    status,
    ...extra,
    updatedAt: serverTimestamp(),
  });
};

// ─── Subscribe to inspector leads (real-time) ────────────────────────────────
export const subscribeInspectorLeads = (
  inspectorId: string,
  callback: (leads: Lead[]) => void
): (() => void) => {
  const q = query(
    collection(db, 'leads'),
    where('inspectorId', '==', inspectorId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lead)));
  }, () => callback([]));
};

// ─── Subscribe to vendor leads (real-time) ───────────────────────────────────
export const subscribeVendorLeads = (
  vendorId: string,
  callback: (leads: Lead[]) => void
): (() => void) => {
  const q = query(
    collection(db, 'leads'),
    where('vendorId', '==', vendorId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lead)));
  }, () => callback([]));
};

// ─── Subscribe to all leads (Admin) ─────────────────────────────────────────
export const subscribeAllLeads = (
  callback: (leads: Lead[]) => void
): (() => void) => {
  const q = query(collection(db, 'leads'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lead)));
  }, () => callback([]));
};

// ─── Get lead by ID ──────────────────────────────────────────────────────────
export const getLeadById = async (id: string): Promise<Lead | null> => {
  const snap = await getDoc(doc(db, 'leads', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Lead) : null;
};
