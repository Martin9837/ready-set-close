// SMS / OTP service.
//
// SECURITY: this module previously called the Twilio REST API directly from the
// device, using `btoa(ACCOUNT_SID:AUTH_TOKEN)` Basic auth with the token
// hard-coded in `config/constants.ts`. That shipped a live Twilio credential
// inside the app bundle — extractable from any .ipa/.apk, and enough to send
// unlimited SMS on the account. It also wrote plaintext OTP codes to a
// client-readable Firestore collection, so a code could be read back for any
// phone number and phone verification bypassed.
//
// Every call now goes through a Cloud Function, where the Twilio credentials
// live in `functions.config()` and never reach the client. The `otps`
// collection is server-only under the current Firestore rules.
//
// The exported signatures are unchanged, so callers need no edits.

import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';

type OTPResult    = { success: boolean };
type VerifyResult = { valid: boolean; reason?: string };
type SMSResult    = { success: boolean };

/** Send a one-time passcode to `phoneNumber`. */
export const sendOTP = async (phoneNumber: string): Promise<OTPResult> => {
  const call = httpsCallable<{ phoneNumber: string }, OTPResult>(functions, 'sendOTP');
  const { data } = await call({ phoneNumber });
  return data;
};

/** Check a passcode. Returns `{ valid: false }` rather than throwing on a bad code. */
export const verifyOTP = async (
  phoneNumber: string,
  code: string,
): Promise<VerifyResult> => {
  const call = httpsCallable<{ phoneNumber: string; code: string }, VerifyResult>(
    functions,
    'verifyOTP',
  );
  const { data } = await call({ phoneNumber, code });
  return data;
};

/**
 * Send a transactional SMS.
 *
 * The callable enforces auth and rate limits; an unauthenticated caller is
 * rejected server-side, which is what stops the old toll-fraud exposure.
 */
export const sendSMS = async (to: string, message: string): Promise<SMSResult> => {
  const call = httpsCallable<{ to: string; message: string }, SMSResult>(functions, 'sendSMS');
  const { data } = await call({ to, message });
  return data;
};

// ─── Message templates ───────────────────────────────────────────────────────
// Kept client-side: these are copy, not secrets.

export const getClientInviteMessage = (
  clientName: string,
  inspectorName: string,
  link: string,
): string =>
  `Hi ${clientName}! ${inspectorName} has invited you to Ready Set Close. ` +
  `Get your new home move-in ready before closing — and claim $50 off from every vendor: ${link}`;

export const getVendorSelectionMessage = (
  buyerName: string,
  vendorName: string,
  discount = 50,
): string =>
  `Hi ${buyerName}! 👋 You've been connected with ${vendorName} through Ready Set Close. ` +
  `Reply Y to confirm your interest and receive your $${discount} discount, or N to decline.`;
