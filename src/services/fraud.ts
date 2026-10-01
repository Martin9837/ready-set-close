import {
  collection, addDoc, query, where,
  getDocs, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';

export interface FraudFlag {
  id?:         string;
  inspectorId: string;
  type:        'duplicate_address' | 'volume_spike' | 'unverified_address' | 'pattern_match';
  severity:    'high' | 'medium' | 'low';
  description: string;
  leadId?:     string;
  propertyAddress?: string;
  detectedAt:  any;
  resolved:    boolean;
}

// Check for duplicate address submissions within 24 hours
// Uses only a single equality filter (no composite index needed)
export const checkDuplicateAddress = async (
  inspectorId: string,
  address: string
): Promise<boolean> => {
  // Query by inspectorId only — filter address + date client-side
  const q = query(
    collection(db, 'leads'),
    where('inspectorId', '==', inspectorId)
  );
  const snap = await getDocs(q);
  const yesterday = Date.now() - 24 * 60 * 60 * 1000;

  return snap.docs.some((d) => {
    const data = d.data();
    const createdAt = data.createdAt?.toMillis?.() ?? 0;
    return (
      data.propertyAddress?.toLowerCase() === address.toLowerCase() &&
      createdAt >= yesterday
    );
  });
};

// Check for volume spike (> 5 leads in 1 hour)
// Uses only a single equality filter (no composite index needed)
export const checkVolumeSpike = async (inspectorId: string): Promise<boolean> => {
  const q = query(
    collection(db, 'leads'),
    where('inspectorId', '==', inspectorId)
  );
  const snap = await getDocs(q);
  const oneHourAgo = Date.now() - 60 * 60 * 1000;

  const recentCount = snap.docs.filter((d) => {
    const createdAt = d.data().createdAt?.toMillis?.() ?? 0;
    return createdAt >= oneHourAgo;
  }).length;

  return recentCount >= 5;
};

// Create a fraud flag
export const flagFraud = async (flag: Omit<FraudFlag, 'id' | 'detectedAt' | 'resolved'>) => {
  await addDoc(collection(db, 'fraudFlags'), {
    ...flag,
    resolved:   false,
    detectedAt: serverTimestamp(),
  });
};

// Run all fraud checks before creating a lead
export const runFraudChecks = async (
  inspectorId: string,
  address: string
): Promise<{ pass: boolean; reason?: string }> => {
  try {
    const [isDuplicate, isSpike] = await Promise.all([
      checkDuplicateAddress(inspectorId, address),
      checkVolumeSpike(inspectorId),
    ]);

    if (isDuplicate) {
      await flagFraud({
        inspectorId,
        type:            'duplicate_address',
        severity:        'high',
        description:     `Duplicate address submission: ${address}`,
        propertyAddress: address,
      });
      return { pass: false, reason: 'This property was already submitted recently.' };
    }

    if (isSpike) {
      await flagFraud({
        inspectorId,
        type:        'volume_spike',
        severity:    'medium',
        description: 'Inspector submitted 5+ leads within 1 hour',
      });
      return { pass: false, reason: 'Submission limit reached. Please try again later.' };
    }
  } catch (e) {
    // Never block lead creation due to fraud check errors
    console.warn('[FraudCheck] error (skipping):', e);
  }

  return { pass: true };
};
