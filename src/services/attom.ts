// Property verification via ATTOM Data.
//
// SECURITY: the ATTOM API key used to be imported from `config/constants.ts` and
// sent from the device in an `apikey` header, which shipped a billable
// third-party credential in the app bundle. The lookup now runs in a Cloud
// Function that holds the key in `functions.config().attom.api_key`.
//
// The `verifyProperty` signature and `PropertyResult` shape are unchanged.

import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';

export interface PropertyResult {
  address:      string;
  city:         string;
  state:        string;
  zip:          string;
  bedrooms:     number;
  bathrooms:    number;
  sqft:         number;
  yearBuilt:    number;
  lastSaleDate: string;
  lastSaleAmt:  number;
  verified:     boolean;
}

/**
 * Look up a property. Returns `null` when the address cannot be verified —
 * callers already treat null as "unverified", so failures stay non-fatal.
 */
export const verifyProperty = async (
  address: string,
  zip: string,
): Promise<PropertyResult | null> => {
  try {
    const call = httpsCallable<
      { address: string; zip: string },
      PropertyResult | null
    >(functions, 'verifyProperty');

    const { data } = await call({ address, zip });
    return data ?? null;
  } catch {
    return null;
  }
};
