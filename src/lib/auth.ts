import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { compare } from 'bcryptjs'
import { prisma } from './prisma'
import { devLoginEnabled, devUser } from './devLogin'
import { accountFor, oidc, webSignInEnabled } from './oidc'

const providers: NextAuthOptions['providers'] = [
  CredentialsProvider({
    name: 'credentials',
    credentials: {
      email: { label: 'Email', type: 'email' },
      password: { label: 'Password', type: 'password' },
    },
    async authorize(credentials) {
      if (!credentials?.email || !credentials?.password) return null

      const user = await prisma.user.findUnique({
        where: { email: credentials.email },
      })
      if (!user) return null

      const isValid = await compare(credentials.password, user.passwordHash)
      if (!isValid) return null

      return { id: user.id, email: user.email, name: user.name }
    },
  }),
]

// Local testing only: see devLogin.ts for the guards
if (devLoginEnabled()) {
  providers.push(CredentialsProvider({ id: 'demo', name: 'Demo', credentials: {}, authorize: devUser }))
}

if (webSignInEnabled()) {
  providers.push({
    id: 'pocket-id',
    name: 'Pocket ID',
    type: 'oauth',
    wellKnown: `${oidc().issuer}/.well-known/openid-configuration`,
    clientId: oidc().webClientId,
    // Public client: PKCE instead of a secret
    client: { token_endpoint_auth_method: 'none' },
    checks: ['pkce', 'state'],
    idToken: true,
    authorization: { params: { scope: 'openid profile email' } },
    profile: profile => ({ id: profile.sub, email: profile.email, name: profile.name }),
  })
}

export const authOptions: NextAuthOptions = {
  providers,
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/auth/signin',
    error: '/auth/signin',
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== 'pocket-id') return true
      return !!(await accountFor(account.providerAccountId, user.email, user.name))
    },
    async jwt({ token, user, account }) {
      if (account?.provider === 'pocket-id') {
        const row = await accountFor(account.providerAccountId, user?.email, user?.name)
        if (row) {
          token.id = row.id
          token.email = row.email
        }
      } else if (user) {
        token.id = user.id as string
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id
      }
      return session
    },
  },
}
