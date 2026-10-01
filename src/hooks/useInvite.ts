import { useState } from 'react';
import { Alert, Share } from 'react-native';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';
import { useAuth } from '../context/AuthContext';

/**
 * `readysetclose://invite/CODE` works from inside the app, but an invite is sent
 * by text or email, so the shared link has to be the https form the OS can hand
 * to the app (or to the website, for someone who has not installed it yet).
 */
const INVITE_BASE = 'https://readysetclose.app/invite';

type CreateInviteResult = { code: string; expiresAt: string };

/**
 * Issue a buyer invite and hand it to the OS share sheet.
 *
 * Previously the "Invite a Buyer" button navigated to the pricing screen, which
 * is neither an invite nor what the label promised.
 */
export function useInvite() {
  const { appUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const inviteBuyer = async () => {
    setBusy(true);
    try {
      const call = httpsCallable<{ buyerName?: string }, CreateInviteResult>(
        functions, 'createInvite',
      );
      const { data } = await call({});

      await Share.share({
        message:
          `${appUser?.name ?? 'Your agent'} has set up Ready Set Close for your new home.\n\n`
          + `Your invite code is ${data.code}.\n\n`
          + `Open ${INVITE_BASE}/${data.code} to get started — every vendor in the `
          + 'network honours a $50 discount.',
      });
    } catch (e) {
      Alert.alert(
        'Could not create an invite',
        e instanceof Error ? e.message : 'Please try again in a moment.',
      );
    } finally {
      setBusy(false);
    }
  };

  /*
    `inviteColleague` lived here too — a `signup?ref=<uid>` share link behind the
    inspector dashboard's "Invite a Colleague" button. It went with that screen
    rather than staying inert, because the referral was never wired up: nothing
    ever wrote `referredByUid`, SignUpScreen reads only the `role` param, and
    `?ref=` is not in the navigator's `linking` config. The link promised "we
    both benefit" and recorded nothing. Rebuilding it needs a server-side write,
    not a share sheet.
  */

  return { inviteBuyer, busy };
}
