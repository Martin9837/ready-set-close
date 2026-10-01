import React, {
  createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode,
} from 'react';
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db, functions } from '../config/firebase';
import {
  LEGAL_VERSION, LEGAL_STORAGE_KEY, type LegalAcceptance,
} from '../config/legal';
import type { AppUser, UserRole, BuyerProfile } from '../data/types';
import { ROLES_REQUIRING_APPROVAL } from '../data/types';

export type { AppUser, UserRole };

interface AuthContextType {
  user:     User | null;
  appUser:  AppUser | null;
  loading:  boolean;
  /**
   * True once Firebase has reported an initial auth state AND the device's
   * record of legal acceptance has been read.
   *
   * Both, because the navigator renders nothing until this flips. If the legal
   * read resolved later the gate would flash after the first frame, and a deep
   * link would have already resolved past it.
   */
  ready:    boolean;

  /**
   * Has this device accepted the CURRENT `LEGAL_VERSION`?
   *
   * False for a fresh install and for anyone who accepted an earlier version,
   * which is what makes bumping the version re-prompt everybody.
   */
  legalAccepted: boolean;
  /** Record acceptance of the current version, on the device and on the account. */
  acceptLegal:   () => Promise<void>;

  signIn:        (email: string, password: string) => Promise<void>;
  signUpPro:     (args: SignUpProArgs) => Promise<void>;
  redeemInvite:  (code: string, args: RedeemArgs) => Promise<void>;

  logOut:        () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshUser:   () => Promise<AppUser | null>;
  /** Non-null when authenticated but the profile could not be loaded. */
  profileError:  'missing' | 'denied' | 'unavailable' | null;
  /** True while a signup is mid-flight, when session-without-profile is normal. */
  creating:      boolean;
  /** Re-attempt the profile read for the current session. */
  retryProfile:  () => Promise<void>;
  updateProfile: (data: Partial<Pick<AppUser, 'name' | 'phone'>>) => Promise<void>;
  saveBuyerProfile: (profile: Partial<BuyerProfile>) => Promise<void>;
}

type SignUpProArgs = {
  email:    string;
  password: string;
  name:     string;
  role:     Extract<UserRole, 'realtor' | 'vendor'>;
  phone?:   string;
  /**
   * Vendor application details. `approveUser` refuses without `serviceId` and
   * `metro` — they are the exclusive-territory key — so a vendor signup that
   * omitted them could never be approved at all.
   *
   * `requestedTier` is only a request: the admin confirms the tier that actually
   * grants exclusivity, and the rules make all three immutable after creation.
   */
  serviceId?:     string;
  metro?:         string;
  /**
   * Realtor application detail: their NAR membership id.
   *
   * An identity claim rather than a preference, so the rules let it be written
   * once at signup and never edited afterwards — otherwise a realtor could sign
   * up with a placeholder, get approved, and swap in somebody else's id, or
   * launder one that had been flagged.
   */
  nrdsId?:        string;
  requestedTier?: 'tier1' | 'page1' | 'page2';
};

type RedeemArgs = {
  email:    string;
  password: string;
  name:     string;
};

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

// ─── Translate Firebase error codes → human-readable messages ───────────────
export const getFriendlyError = (err: any): string => {
  const code: string = err?.code ?? '';
  const messages: Record<string, string> = {
    'auth/user-not-found':         'No account found with this email.',
    'auth/wrong-password':         'Incorrect password. Please try again.',
    'auth/invalid-credential':     'Invalid email or password. Please try again.',
    // Newer Firebase returns this instead of wrong-password/user-not-found when
    // email-enumeration protection is on, which is the default on new projects.
    'auth/invalid-login-credentials': 'Invalid email or password. Please try again.',
    'auth/email-already-in-use':   'An account with this email already exists.',
    'auth/weak-password':          'Password must be at least 6 characters.',
    'auth/invalid-email':          'Please enter a valid email address.',
    'auth/too-many-requests':      'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'Network error. Please check your internet connection.',
    'auth/user-disabled':          'This account has been disabled. Contact support.',
    'auth/operation-not-allowed':  'Email sign-in is not enabled. Contact support.',
    // Firestore / callable codes. Without these the raw SDK strings surfaced in
    // the UI — "Missing or insufficient permissions." under a password field.
    'permission-denied':  'That account type cannot be created here.',
    'unavailable':        'Network error. Please check your connection and try again.',
    'already-exists':     'That has already been set up.',
    'failed-precondition': 'That step is not available yet.',
    // Surfaced by the redeemInvite callable.
    'functions/not-found':          'That invite code was not recognised.',
    'functions/failed-precondition': 'That invite code has already been used or has expired.',
  };
  return messages[code] ?? err?.message ?? 'Something went wrong. Please try again.';
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user,    setUser]    = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  // Starts true: until `onAuthStateChanged` has fired once we do not know
  // whether there is a signed-in user, and the navigator must not flash the
  // signed-out stack at someone who is already logged in.
  const [loading, setLoading] = useState(true);
  // Two independent boots, and the navigator must not render until both have
  // landed — see `ready` on the context type.
  const [authReady,  setAuthReady]  = useState(false);
  const [legalReady, setLegalReady] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const ready = authReady && legalReady;
  /**
   * Why the auth session and the profile are tracked separately.
   *
   * `appUser` is the Firestore document; `user` is the Firebase Auth session.
   * The navigator used to treat "no profile" as "signed out", which made three
   * distinct situations indistinguishable: genuinely signed out, signed in but
   * offline, and signed in with a half-created account. The last two dead-ended
   * with a Sign In button that succeeded and then did nothing.
   */
  const [profileError, setProfileError] = useState<'missing' | 'denied' | 'unavailable' | null>(null);

  // onAuthStateChanged fires as soon as createUser* resolves, before the
  // Firestore profile exists. This latch stops the listener racing the writer.
  const isCreatingRef = useRef(false);
  /**
   * Mirrors the latch into render state.
   *
   * Mid-signup there is briefly an auth session and no profile — the same shape
   * as a broken account. Without this the navigator would flash its profile
   * recovery screen in the middle of a successful signup.
   */
  const [creating, setCreating] = useState(false);

  const loadProfile = useCallback(async (firebaseUser: User): Promise<void> => {
    setProfileError(null);
    try {
      const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
      if (snap.exists()) {
        setAppUser({ ...(snap.data() as AppUser), uid: firebaseUser.uid });
      } else {
        // Authenticated with no profile. Previously this left `appUser` null and
        // the navigator rendered the signed-out stack, so sign-in appeared to do
        // nothing at all — no error, no navigation, forever. Now it is an
        // explicit state the navigator can offer a way out of.
        setProfileError('missing');
      }
    } catch (e: any) {
      console.warn('[AuthContext] profile read failed:', e?.code, e?.message);
      // A transient read failure must not sign the user out — they are still
      // authenticated — but it must not masquerade as "signed out" either.
      setProfileError(e?.code === 'permission-denied' ? 'denied' : 'unavailable');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        // Mid-signup the writer owns `appUser`; re-reading here would race it.
        if (!isCreatingRef.current) await loadProfile(firebaseUser);
      } else {
        setAppUser(null);
        setProfileError(null);
      }

      setLoading(false);
      setAuthReady(true);
    });

    return unsub;
  }, []);

  // ─── Legal acceptance ─────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(LEGAL_STORAGE_KEY);
        const saved: LegalAcceptance | null = raw ? JSON.parse(raw) : null;
        // Compared against the current version, not merely checked for
        // presence: that is what makes bumping LEGAL_VERSION re-prompt someone
        // who accepted an older one.
        setLegalAccepted(saved?.version === LEGAL_VERSION);
      } catch {
        // Unreadable or corrupt storage means we cannot prove acceptance, so we
        // ask again. Showing the gate twice is a minor annoyance; skipping it
        // is the failure that matters.
        setLegalAccepted(false);
      } finally {
        setLegalReady(true);
      }
    })();
  }, []);

  const acceptLegal = useCallback(async () => {
    const record: LegalAcceptance = {
      version:    LEGAL_VERSION,
      acceptedAt: new Date().toISOString(),
    };
    // Local first, and the gate opens on this alone. The Firestore copy below
    // is the auditable one, but it can only be written by a signed-in user —
    // and the gate deliberately runs BEFORE sign-in, so for a new user there is
    // no account to write to yet. `signUpPro` and `redeemInvite` stamp it at
    // account creation instead.
    await AsyncStorage.setItem(LEGAL_STORAGE_KEY, JSON.stringify(record));
    setLegalAccepted(true);

    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          legalAcceptedVersion: LEGAL_VERSION,
          // serverTimestamp, not the device clock. The rules require this field
          // to equal `request.time`, so the record cannot be backdated from a
          // device — which is the whole point of keeping one.
          legalAcceptedAt:      serverTimestamp(),
        });
      } catch {
        // Offline, or the account is mid-creation. The device record stands and
        // the account-level one is re-attempted on the next acceptance; a failed
        // write here must not trap the user behind the gate.
      }
    }
  }, []);

  // ─── Sign in ──────────────────────────────────────────────────────────────
  // Only touches Firebase Auth; the listener above loads the profile. A second
  // read here would race it and could clobber appUser with null.
  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  // ─── Professional signup (realtor / vendor) ───────────────────────────────
  const signUpPro = useCallback(async ({
    email, password, name, role, phone, serviceId, metro, requestedTier, nrdsId,
  }: SignUpProArgs) => {
    isCreatingRef.current = true;
    setCreating(true);
    try {
      const { user: fbUser } = await createUserWithEmailAndPassword(
        auth, email.trim(), password,
      );

      // `approved: false` is mandatory — the Firestore rules reject a
      // self-approved create, and these roles are vetted by an admin.
      const newUser: AppUser = {
        uid:       fbUser.uid,
        email:     email.trim(),
        role,
        name:      name.trim(),
        ...(phone ? { phone: phone.trim() } : {}),
        approved:  false,
        createdAt: serverTimestamp(),
        // No realtorId/vendorId here. Those ids authorise lead
        // reads, so a client that chose its own could read another
        // professional's buyer list. `approveUser` mints them server-side, and
        // the Firestore create allow-list rejects them from a client.
        ...(role === 'vendor' && serviceId ? { serviceId } : {}),
        ...(role === 'vendor' && metro ? { metro } : {}),
        ...(role === 'vendor' && requestedTier ? { requestedTier } : {}),
        ...(role === 'realtor' && nrdsId ? { nrdsId } : {}),
        // Carried onto the account at creation, because the gate runs before
        // sign-up: by the time there is a document to write to, acceptance has
        // already happened and only the device knows about it. The rules pin
        // `legalAcceptedAt` to `request.time`, so this is a server timestamp
        // even though a client writes it.
        legalAcceptedVersion: LEGAL_VERSION,
        legalAcceptedAt:      serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', fbUser.uid), newUser);
      } catch (e) {
        // Roll the auth account back. Without this the address is stranded:
        // signing up again returns `auth/email-already-in-use`, while signing in
        // authenticates but finds no profile, so the user is stuck with no way
        // to recover and no way to tell us why.
        await fbUser.delete().catch(() => signOut(auth).catch(() => undefined));
        throw e;
      }
      setAppUser(newUser);
    } finally {
      isCreatingRef.current = false;
      setCreating(false);
    }
  }, []);

  // ─── Buyer signup by invite ───────────────────────────────────────────────
  // The code is validated server-side: a client cannot mark its own invite
  // redeemed, and the link back to the referring professional is written by the
  // function rather than trusted from the device.
  const redeemInvite = useCallback(async (code: string, { email, password, name }: RedeemArgs) => {
    const validate = httpsCallable<{ code: string }, { valid: boolean }>(
      functions, 'validateInvite',
    );
    await validate({ code: code.trim().toUpperCase() });

    isCreatingRef.current = true;
    setCreating(true);
    try {
      const { user: fbUser } = await createUserWithEmailAndPassword(
        auth, email.trim(), password,
      );

      const claim = httpsCallable<
        { code: string; name: string },
        { user: AppUser }
      >(functions, 'redeemInvite');

      try {
        const { data } = await claim({ code: code.trim().toUpperCase(), name: name.trim() });
        setAppUser({ ...data.user, uid: fbUser.uid });

        // The buyer's document is created by `redeemInvite` through the Admin
        // SDK, so the client cannot include these in the create the way
        // `signUpPro` does — they go on as a follow-up write. Best effort: a
        // failure here leaves the device record standing and must not undo a
        // successful signup, which is why it is not inside the rollback try.
        updateDoc(doc(db, 'users', fbUser.uid), {
          legalAcceptedVersion: LEGAL_VERSION,
          legalAcceptedAt:      serverTimestamp(),
        }).catch(() => undefined);
      } catch (e) {
        // Same rollback as the professional path, and more important here: this
        // is the buyer funnel, and `redeemInvite` is a second network call made
        // after the account already exists.
        await fbUser.delete().catch(() => signOut(auth).catch(() => undefined));
        throw e;
      }
    } finally {
      isCreatingRef.current = false;
      setCreating(false);
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<AppUser | null> => {
    if (!auth.currentUser) return null;
    try {
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (snap.exists()) {
        const updated = { ...(snap.data() as AppUser), uid: auth.currentUser.uid };
        setAppUser(updated);
        setProfileError(null);
        return updated;
      }
    } catch (e) {
      console.warn('[AuthContext] refreshUser error:', e);
    }
    return null;
  }, [appUser]);

  const updateProfile = useCallback(async (
    data: Partial<Pick<AppUser, 'name' | 'phone'>>,
  ) => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      ...data,
      updatedAt: serverTimestamp(),
    });
    setAppUser((prev) => (prev ? { ...prev, ...data } : prev));
  }, []);

  const saveBuyerProfile = useCallback(async (profile: Partial<BuyerProfile>) => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      profile:   profile,
      onboarded: true,
      updatedAt: serverTimestamp(),
    });
    setAppUser((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, ...profile }, onboarded: true } : prev,
    );
  }, []);

  const logOut = useCallback(async () => {
    setAppUser(null);
    setUser(null);
    await signOut(auth);
  }, []);

  const retryProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  const resetPassword = useCallback(
    (email: string) => sendPasswordResetEmail(auth, email.trim()),
    [],
  );

  return (
    <AuthContext.Provider value={{
      user, appUser, loading, ready,
      legalAccepted, acceptLegal,
      signIn, signUpPro, redeemInvite, logOut, resetPassword,
      refreshUser, updateProfile, saveBuyerProfile,
      profileError, retryProfile, creating,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

/** Does this user still need an admin to let them in? */
export function awaitingApproval(u: AppUser | null): boolean {
  return !!u && !u.approved && !isRejected(u) && ROLES_REQUIRING_APPROVAL.includes(u.role);
}

/**
 * Has an admin declined this application?
 *
 * Kept separate from `awaitingApproval` because a rejected applicant used to
 * satisfy it: they stayed on the pending screen being told "your account is
 * being reviewed" and "reviews usually finish within one business day" — both
 * false — while `fetchPendingApplications` filters them out of the admin queue,
 * so no human would ever look at them again. Indefinite limbo with the stored
 * `rejectionReason` never shown.
 */
export function isRejected(u: AppUser | null): boolean {
  return !!u
    && (u as unknown as Record<string, unknown>).rejected === true
    && ROLES_REQUIRING_APPROVAL.includes(u.role);
}

/**
 * Has an admin suspended this account?
 *
 * Checked before the role stacks in the navigator. The `setUserSuspended`
 * callable writes this flag and unlists a suspended vendor, but without a client
 * check a suspended professional would keep their dashboard until they signed
 * out — so the flag has to gate navigation, not just listing.
 */
export function isSuspended(u: AppUser | null): boolean {
  return !!u && u.suspended === true;
}
