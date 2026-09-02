import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'src', 'i18n.ts')
let source = readFileSync(file, 'utf8')

const authSyncBlockEn = `  'settings.syncTitle': 'Cloud sync',
  'settings.syncBody': 'Keep your library, learning data, and sessions backed up across devices.',
  'settings.syncGuest': 'Sign in to back up and sync your data across devices.',
  'auth.eyebrow': 'ACCOUNT',
  'auth.signInTitle': 'Sign in',
  'auth.signUpTitle': 'Create account',
  'auth.subtitle': 'Sync your library and learning progress across devices.',
  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.signIn': 'Sign in',
  'auth.signUp': 'Sign up',
  'auth.google': 'Continue with Google',
  'auth.or': 'or',
  'auth.needAccount': 'Need an account?',
  'auth.haveAccount': 'Already have an account?',
  'auth.backToApp': 'Back to app',
  'auth.checkEmail': 'Check your email to confirm your account.',
  'auth.notConfigured': 'Cloud sync is not configured on this deployment.',
  'auth.working': 'Working…',
  'auth.guest': 'Guest',
  'auth.account': 'Account',
  'auth.signedIn': 'Signed in',
  'auth.guestMode': 'Local only',
  'auth.loading': 'Loading…',
  'auth.signInToSync': 'Sign in to sync',
  'auth.signOut': 'Sign out',
  'sync.syncing': 'Syncing…',
  'sync.offline': 'Offline',
  'sync.error': 'Sync error',
  'sync.errorDetail': 'Sync failed: {error}',
  'sync.lastSynced': 'Last synced {time}',
  'sync.never': 'Not synced yet',
  'sync.now': 'Sync now',
  'sync.conflict': 'Sync conflict',
  'sync.conflictEyebrow': 'SYNC',
  'sync.conflictTitle': 'Choose which data to keep',
  'sync.conflictBody': 'This device and your cloud backup both have data. Pick how to combine them.',
  'sync.useLocal': 'Use this device',
  'sync.useRemote': 'Use cloud',
  'sync.merge': 'Merge both',
  'sync.failed': 'Sync failed',`

const authSyncBlockFr = authSyncBlockEn
  .replace("'settings.syncBody': 'Keep your library", "'settings.syncBody': 'Sauvegardez votre bibliothèque")
  .replace("'settings.syncGuest': 'Sign in", "'settings.syncGuest': 'Connectez-vous")
  .replace("'auth.eyebrow': 'ACCOUNT'", "'auth.eyebrow': 'COMPTE'")
  .replace("'auth.signInTitle': 'Sign in'", "'auth.signInTitle': 'Connexion'")
  .replace("'auth.signUpTitle': 'Create account'", "'auth.signUpTitle': 'Créer un compte'")
  .replace("'auth.subtitle': 'Sync your library", "'auth.subtitle': 'Synchronisez votre bibliothèque")
  .replace("'auth.signIn': 'Sign in'", "'auth.signIn': 'Connexion'")
  .replace("'auth.signUp': 'Sign up'", "'auth.signUp': 'Inscription'")
  .replace("'auth.google': 'Continue with Google'", "'auth.google': 'Continuer avec Google'")
  .replace("'auth.or': 'or'", "'auth.or': 'ou'")
  .replace("'auth.needAccount': 'Need an account?'", "'auth.needAccount': 'Pas de compte ?'")
  .replace("'auth.haveAccount': 'Already have an account?'", "'auth.haveAccount': 'Déjà un compte ?'")
  .replace("'auth.backToApp': 'Back to app'", "'auth.backToApp': 'Retour à l’app'")
  .replace("'auth.checkEmail': 'Check your email", "'auth.checkEmail': 'Vérifiez votre e-mail")
  .replace("'auth.notConfigured': 'Cloud sync is not configured", "'auth.notConfigured': 'La synchro cloud n’est pas configurée")
  .replace("'auth.working': 'Working…'", "'auth.working': 'En cours…'")
  .replace("'auth.guest': 'Guest'", "'auth.guest': 'Invité'")
  .replace("'auth.account': 'Account'", "'auth.account': 'Compte'")
  .replace("'auth.signedIn': 'Signed in'", "'auth.signedIn': 'Connecté'")
  .replace("'auth.guestMode': 'Local only'", "'auth.guestMode': 'Local uniquement'")
  .replace("'auth.loading': 'Loading…'", "'auth.loading': 'Chargement…'")
  .replace("'auth.signInToSync': 'Sign in to sync'", "'auth.signInToSync': 'Se connecter pour synchroniser'")
  .replace("'auth.signOut': 'Sign out'", "'auth.signOut': 'Déconnexion'")
  .replace("'sync.syncing': 'Syncing…'", "'sync.syncing': 'Synchronisation…'")
  .replace("'sync.offline': 'Offline'", "'sync.offline': 'Hors ligne'")
  .replace("'sync.error': 'Sync error'", "'sync.error': 'Erreur de synchro'")
  .replace("'sync.lastSynced': 'Last synced", "'sync.lastSynced': 'Dernière synchro")
  .replace("'sync.never': 'Not synced yet'", "'sync.never': 'Pas encore synchronisé'")
  .replace("'sync.now': 'Sync now'", "'sync.now': 'Synchroniser'")
  .replace("'sync.conflictTitle': 'Choose which data to keep'", "'sync.conflictTitle': 'Choisissez les données à conserver'")
  .replace("'sync.conflictBody': 'This device", "'sync.conflictBody': 'Cet appareil")
  .replace("'sync.useLocal': 'Use this device'", "'sync.useLocal': 'Utiliser cet appareil'")
  .replace("'sync.useRemote': 'Use cloud'", "'sync.useRemote': 'Utiliser le cloud'")
  .replace("'sync.merge': 'Merge both'", "'sync.merge': 'Fusionner'")

const oldBlockPattern = /  'settings\.syncTitle': 'Cloud sync',\r?\n  'settings\.syncBody': 'Multi-device sync is planned\. Use Import \/ Export to move data between devices today\.',/g

if (!oldBlockPattern.test(source)) {
  throw new Error('Expected English sync block not found')
}

source = source.replace(oldBlockPattern, authSyncBlockEn)
console.log('Replaced English sync blocks')

const trOld = `  'settings.syncTitle': 'Bulut eşitleme',
  'settings.syncBody': 'Kitaplığını, öğrenme verilerini ve oturumlarını cihazlar arasında yedekle.',`
if (source.includes(trOld) && !source.includes("'settings.syncGuest'")) {
  source = source.replace(
    trOld,
    `${trOld}
  'settings.syncGuest': 'Verilerini yedeklemek ve cihazlar arasında eşitlemek için giriş yap.',
  'auth.eyebrow': 'HESAP',
  'auth.signInTitle': 'Giriş yap',
  'auth.signUpTitle': 'Hesap oluştur',
  'auth.subtitle': 'Kitaplığını ve öğrenme ilerlemeni cihazlar arasında eşitle.',
  'auth.email': 'E-posta',
  'auth.password': 'Şifre',
  'auth.signIn': 'Giriş yap',
  'auth.signUp': 'Kayıt ol',
  'auth.google': 'Google ile devam et',
  'auth.or': 'veya',
  'auth.needAccount': 'Hesabın yok mu?',
  'auth.haveAccount': 'Zaten hesabın var mı?',
  'auth.backToApp': 'Uygulamaya dön',
  'auth.checkEmail': 'Hesabını onaylamak için e-postanı kontrol et.',
  'auth.notConfigured': 'Bu dağıtımda bulut eşitleme yapılandırılmamış.',
  'auth.working': 'İşleniyor…',
  'auth.guest': 'Misafir',
  'auth.account': 'Hesap',
  'auth.signedIn': 'Giriş yapıldı',
  'auth.guestMode': 'Yalnızca yerel',
  'auth.loading': 'Yükleniyor…',
  'auth.signInToSync': 'Eşitlemek için giriş yap',
  'auth.signOut': 'Çıkış yap',
  'sync.syncing': 'Eşitleniyor…',
  'sync.offline': 'Çevrimdışı',
  'sync.error': 'Eşitleme hatası',
  'sync.errorDetail': 'Eşitleme başarısız: {error}',
  'sync.lastSynced': 'Son eşitleme {time}',
  'sync.never': 'Henüz eşitlenmedi',
  'sync.now': 'Şimdi eşitle',
  'sync.conflict': 'Eşitleme çakışması',
  'sync.conflictEyebrow': 'EŞİTLEME',
  'sync.conflictTitle': 'Hangi veriyi tutacağını seç',
  'sync.conflictBody': 'Bu cihazda ve bulutta veri var. Nasıl birleştirileceğini seç.',
  'sync.useLocal': 'Bu cihazı kullan',
  'sync.useRemote': 'Bulutu kullan',
  'sync.merge': 'İkisini birleştir',
  'sync.failed': 'Eşitleme başarısız',`,
  )
}

// French block uses English keys after replacement - patch fr with localized auth if still missing auth in non-en blocks
for (const [marker, block] of [
  ['const fr: Record<MessageKey, string> = {', authSyncBlockFr],
]) {
  const start = source.indexOf(marker)
  if (start < 0) continue
  const slice = source.slice(start, start + 12000)
  if (slice.includes("'auth.signInTitle'")) continue
  const next = slice.replace(oldBlockPattern, block)
  source = source.slice(0, start) + next + source.slice(start + slice.length)
}

writeFileSync(file, source)
console.log('Patched i18n auth/sync keys')
