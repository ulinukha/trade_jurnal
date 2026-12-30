import { doc, getDoc, setDoc } from 'firebase/firestore'
import { requireDb } from '../lib/firebase'
import type { AppCurrency, AppSettings } from '../types/journal'
import { CHALLENGE_CHECKS_VERSION } from '../utils/challenge'
import { parseAppCurrency } from '../utils/currency'

/** Settings tetap di collection lama agar rules Firestore tidak perlu diubah. */
export const COLLECTION = 'daily_entries'
export const SETTINGS_ID = '_settings'

export async function getSettings(): Promise<AppSettings | null> {
  const snap = await getDoc(doc(requireDb(), COLLECTION, SETTINGS_ID))
  if (!snap.exists()) return null
  const data = snap.data()
  const initialEquity = Number(data.initialEquity ?? 0)
  const rawChecks = data.challengeChecks
  const challengeChecks: Record<string, boolean> = {}
  if (rawChecks && typeof rawChecks === 'object') {
    for (const [date, value] of Object.entries(rawChecks as Record<string, unknown>)) {
      if (typeof value === 'boolean') challengeChecks[date] = value
    }
  }
  return {
    initialEquity: initialEquity || null,
    currency: parseAppCurrency(data.currency),
    challengeChecks,
    challengeChecksVersion: Number(data.challengeChecksVersion ?? 1) || 1,
    updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
  }
}

export async function saveInitialEquity(
  initialEquity: number,
): Promise<void> {
  await setDoc(
    doc(requireDb(), COLLECTION, SETTINGS_ID),
    {
      initialEquity,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  )
}

export async function saveCurrency(currency: AppCurrency): Promise<void> {
  await setDoc(
    doc(requireDb(), COLLECTION, SETTINGS_ID),
    {
      currency,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  )
}

export async function saveChallengeChecks(
  challengeChecks: Record<string, boolean>,
  challengeChecksVersion = CHALLENGE_CHECKS_VERSION,
): Promise<void> {
  await setDoc(
    doc(requireDb(), COLLECTION, SETTINGS_ID),
    {
      challengeChecks,
      challengeChecksVersion,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  )
}
