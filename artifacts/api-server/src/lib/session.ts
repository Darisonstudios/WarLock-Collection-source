import session from "express-session";
import ConnectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";

const PgStore = ConnectPgSimple(session);
const sessionSecret = process.env.SESSION_SECRET;

if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET must be set in production.");
}

const sessionStore = new PgStore({ pool, createTableIfMissing: true });
let sessionStoreReady: Promise<void> | undefined;

export function ensureSessionStoreReady(): Promise<void> {
  if (!sessionStoreReady) {
    sessionStoreReady = new Promise<void>((resolve, reject) => {
      sessionStore.get("__admin_login_rate_limit_schema_probe__", (error) => {
        if (error) reject(error);
        else resolve();
      });
    }).catch((error: unknown) => {
      sessionStoreReady = undefined;
      throw error;
    });
  }

  return sessionStoreReady;
}

export const sessionMiddleware = session({
  store: sessionStore,
  secret: sessionSecret ?? "warlock-dev-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
});

declare module "express-session" {
  interface SessionData {
    adminId?: number;
    cart?: CartSession;
  }
}

export type CartSession = {
  items: CartSessionItem[];
};

export type CartSessionItem = {
  itemId: string;
  productId: number;
  variantId?: number;
  quantity: number;
};
