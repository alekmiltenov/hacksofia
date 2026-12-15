import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { takeAfterSignIn } from '../utils/afterSignIn.js';

const GOOGLE_PENDING_KEY = 'hacksofia-google-sign-in';
// What a failed return from Google can put in /?signInError=… (see server/API.md)
const GOOGLE_ERROR_CODES = ['registration_closed', 'google_sign_in_failed'];

// A failed Google sign-in comes back with its code in the address. The code is dropped from there, so a reload or a
// shared link doesn't show the message again.
export function useGoogleError() {
  const navigate = useNavigate();
  const code = useSearchParams()[0].get('signInError');
  useEffect(() => {
    if (code !== null) navigate('/#register', { replace: true });
  }, [code, navigate]);
  return GOOGLE_ERROR_CODES.includes(code) ? { code } : null;
}

// Google sends people back to the home page. From there they go back to an invite link they opened before signing
// in, or a brand-new account goes on to the profile step.
export function useProfileStepAfterGoogle({ user, isLoading }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (isLoading || !isGooglePending()) return;
    setGooglePending(false);
    if (!user) return;
    const returnPath = takeAfterSignIn();
    if (returnPath) navigate(returnPath, { state: { askFirst: true } });
    else if (!user.isProfileComplete) navigate('/account');
  }, [isLoading, user, navigate]);
}

export function setGooglePending(isPending) {
  try {
    if (isPending) sessionStorage.setItem(GOOGLE_PENDING_KEY, '1');
    else sessionStorage.removeItem(GOOGLE_PENDING_KEY);
  } catch {
    /* storage blocked: they just stay on the home page */
  }
}

function isGooglePending() {
  try {
    return sessionStorage.getItem(GOOGLE_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}
