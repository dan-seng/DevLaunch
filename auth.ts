import dns from "node:dns";
import https from "node:https";
import NextAuth, { customFetch } from "next-auth";
import GitHub from "next-auth/providers/github";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";

dns.setDefaultResultOrder("ipv4first");

async function readBodyBuffer(body: BodyInit | null | undefined): Promise<Buffer | undefined> {
  if (body == null) return undefined;
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof URLSearchParams) return Buffer.from(body.toString());
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (body instanceof Blob) return Buffer.from(await body.arrayBuffer());
  return Buffer.from(await new Response(body).arrayBuffer());
}

/**
 * Uses node:https over IPv4 so GitHub OAuth token/user requests avoid undici's
 * 10s ConnectTimeoutError on dual-stack/IPv6-broken networks.
 */
const githubFetch: typeof fetch = async (input, init) => {
  const req = input instanceof Request ? input : null;
  const targetUrl = new URL(req ? req.url : input.toString());
  const method = (init?.method ?? req?.method ?? "GET").toUpperCase();

  const mergedHeaders = new Headers(req?.headers);
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => mergedHeaders.set(key, value));
  }

  const bodyBuffer =
    init?.body !== undefined
      ? await readBodyBuffer(init.body)
      : req && req.body
        ? Buffer.from(await req.arrayBuffer())
        : undefined;

  const outgoingHeaders: Record<string, string> = {};
  mergedHeaders.forEach((value, key) => {
    outgoingHeaders[key] = value;
  });
  if (bodyBuffer && !mergedHeaders.has("content-length")) {
    outgoingHeaders["content-length"] = String(bodyBuffer.byteLength);
  }

  return new Promise<Response>((resolve, reject) => {
    const request = https.request(
      targetUrl,
      {
        method,
        headers: outgoingHeaders,
        family: 4,
        timeout: 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              for (const v of value) responseHeaders.append(key, v);
            } else if (typeof value === "string") {
              responseHeaders.set(key, value);
            }
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode ?? 500,
              statusText: res.statusMessage ?? "",
              headers: responseHeaders,
            })
          );
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error(`Request to ${targetUrl.hostname} timed out`));
    });
    request.on("error", reject);

    if (bodyBuffer) request.write(bodyBuffer);
    request.end();
  });
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    GitHub({
      [customFetch]: githubFetch,
      authorization: { params: { scope: "read:user" } },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.provider === "github" && profile) {
        const githubProfile = profile as {
          id?: string | number;
          login?: string;
          avatar_url?: string;
        };
        const githubId = String(githubProfile.id ?? account.providerAccountId);
        const username =
          typeof githubProfile.login === "string" && githubProfile.login.trim()
            ? githubProfile.login.trim()
            : typeof token.name === "string" && token.name.trim()
              ? token.name.trim()
              : githubId;
        const avatarUrl =
          typeof githubProfile.avatar_url === "string"
            ? githubProfile.avatar_url
            : typeof token.picture === "string"
              ? token.picture
              : undefined;

        await connectDB();
        const dbUser = await User.findOneAndUpdate(
          { githubId },
          {
            $set: {
              githubId,
              username,
              ...(avatarUrl ? { avatarUrl } : {}),
            },
          },
          { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );

        token.dbUserId = dbUser._id.toString();
        token.githubId = githubId;
        token.username = dbUser.username;
        if (dbUser.avatarUrl) {
          token.picture = dbUser.avatarUrl;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id =
          typeof token.dbUserId === "string" ? token.dbUserId : (token.sub ?? "");
        if (typeof token.githubId === "string") {
          session.user.githubId = token.githubId;
        }
        if (typeof token.username === "string") {
          session.user.name = token.username;
        }
      }
      return session;
    },
  },
});
