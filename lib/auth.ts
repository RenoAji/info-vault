import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials.password) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        if (user && (await bcrypt.compare(credentials.password, user.password))) {
          // NextAuth expects a string id. Never return the password hash.
          return { id: user.id.toString(), email: user.email };
        }

        return null;
      },
    }),
  ],
  session: {
    strategy: "jwt" as const,
  },
  callbacks: {
    async jwt({ token, user }: { token: any; user?: any }) {
      // `user` is only available on the first sign-in.
      if (user) {
        token.sub = user.id;
      }
      return token;
    },
    async session({ session, token }: { session: any; token: any }) {
      if (session?.user) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET,
};

export async function getUserId(): Promise<number | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ? parseInt(session.user.id) : null;
}

type VaultAccess =
  | { vaultId: number; denied?: undefined }
  | { vaultId?: undefined; denied: NextResponse };

/**
 * Checks that the caller is logged in and owns the vault. Every route that
 * touches vault data must call this and return `denied` when it is set.
 */
export async function requireVault(rawVaultId: unknown): Promise<VaultAccess> {
  const deny = (error: string, status: number) => ({
    denied: NextResponse.json({ success: false, error }, { status }),
  });

  const userId = await getUserId();
  if (!userId) return deny("Unauthorized", 401);

  const vaultId = /^\d{1,9}$/.test(String(rawVaultId)) ? Number(rawVaultId) : 0;
  if (!vaultId) return deny("Valid vaultId is required", 400);

  // Same answer for "missing" and "not yours", so ids can't be probed.
  const vault = await prisma.vault.findFirst({
    where: { id: vaultId, ownerId: userId },
    select: { id: true },
  });
  return vault ? { vaultId } : deny("Vault not found", 404);
}
