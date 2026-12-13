import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'src', 'i18n.ts')
let source = readFileSync(file, 'utf8')

const authExtrasEn = `  'auth.heroTitle': 'WordListener',
  'auth.heroSubtitle': 'Sync your library and learning progress across devices. Sign up or log in below.',
  'auth.googleShort': 'Google',
  'auth.github': 'GitHub',
  'auth.x': 'X',
  'auth.emailPlaceholder': 'your@email.com',
  'auth.continueEmail': 'Continue with email',
  'auth.continueGuest': 'Continue without an account',
  'auth.termsPrefix': 'By proceeding, you accept our',
  'auth.termsOfService': 'Terms of Service',
  'auth.termsAnd': 'and the',
  'auth.privacyPolicy': 'Privacy Policy',
  'auth.credentialsTitle': 'Continue with email',
  'auth.credentialsSubtitle': 'Enter your password to sign in or create an account.',
  'auth.useDifferentEmail': 'Use a different email',`

const authExtrasTr = `  'auth.heroTitle': 'WordListener',
  'auth.heroSubtitle': 'Kitaplığını ve öğrenme ilerlemeni cihazlar arasında eşitle. Kayıt ol veya giriş yap.',
  'auth.googleShort': 'Google',
  'auth.github': 'GitHub',
  'auth.x': 'X',
  'auth.emailPlaceholder': 'ornek@email.com',
  'auth.continueEmail': 'E-posta ile devam et',
  'auth.continueGuest': 'Hesap olmadan devam et',
  'auth.termsPrefix': 'Devam ederek şunları kabul edersin:',
  'auth.termsOfService': 'Hizmet Şartları',
  'auth.termsAnd': 've',
  'auth.privacyPolicy': 'Gizlilik Politikası',
  'auth.credentialsTitle': 'E-posta ile devam et',
  'auth.credentialsSubtitle': 'Giriş yapmak veya hesap oluşturmak için şifreni gir.',
  'auth.useDifferentEmail': 'Farklı e-posta kullan',`

if (source.includes("'auth.heroTitle'")) {
  console.log('Auth hero keys already present')
} else {
  source = source.replace(
    "  'auth.signOut': 'Sign out',",
    `  'auth.signOut': 'Sign out',\n${authExtrasEn}`,
  )
  source = source.replace(
    "  'auth.signOut': 'Çıkış yap',",
    `  'auth.signOut': 'Çıkış yap',\n${authExtrasTr}`,
  )

  const otherSignOut = "  'auth.signOut': 'Sign out',"
  let count = 0
  source = source.replaceAll(otherSignOut, () => {
    count += 1
    if (count <= 1) return otherSignOut
    return `${otherSignOut}\n${authExtrasEn}`
  })
}

writeFileSync(file, source)
console.log('Patched auth hero i18n keys')
