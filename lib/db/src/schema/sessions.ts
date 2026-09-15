import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Session table for connect-pg-simple
export const sessionsTable = pgTable("session", {
  sid: text("sid").primaryKey(),
  sess: text("sess").notNull(),
  expire: timestamp("expire", { withTimezone: true }).notNull(),
});
