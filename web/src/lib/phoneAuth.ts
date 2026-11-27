import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth'
import type { AppConfig } from './types'

type FirebaseConfig = NonNullable<AppConfig['firebase']>

let confirmation: ConfirmationResult | null = null
let verifier: RecaptchaVerifier | null = null

async function auth(config: FirebaseConfig) {
  const [{ initializeApp, getApps, getApp }, firebaseAuth] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ])
  const app = getApps().length ? getApp() : initializeApp(config)
  return { instance: firebaseAuth.getAuth(app), firebaseAuth }
}

function captchaHost(): HTMLElement {
  let host = document.getElementById('phone-captcha')
  if (!host) {
    host = document.createElement('div')
    host.id = 'phone-captcha'
    document.body.appendChild(host)
  }
  return host
}

export async function sendCode(config: FirebaseConfig, phone: string): Promise<void> {
  const { instance, firebaseAuth } = await auth(config)
  verifier ??= new firebaseAuth.RecaptchaVerifier(instance, captchaHost(), { size: 'invisible' })
  try {
    confirmation = await firebaseAuth.signInWithPhoneNumber(instance, phone, verifier)
  } catch (error) {
    verifier.clear()
    verifier = null
    throw error
  }
}

export async function confirmCode(code: string): Promise<string> {
  if (!confirmation) throw new Error('Request a new code first')
  const result = await confirmation.confirm(code)
  confirmation = null
  return result.user.getIdToken()
}

export async function signOutPhone(config: FirebaseConfig | null): Promise<void> {
  if (!config) return
  const { instance, firebaseAuth } = await auth(config)
  await firebaseAuth.signOut(instance)
}

export function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? ''
  if (code.includes('invalid-verification-code')) return 'That code is not right. Please check and try again.'
  if (code.includes('too-many-requests')) return 'Too many tries. Please wait a few minutes.'
  if (code.includes('invalid-phone-number')) return 'Please enter a valid mobile number.'
  if (code.includes('code-expired')) return 'The code expired. Please request a new one.'
  return (error as Error)?.message || 'Could not sign in. Please try again.'
}
