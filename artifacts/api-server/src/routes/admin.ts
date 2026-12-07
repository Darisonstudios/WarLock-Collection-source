import { Router, type IRouter } from "express";
import { eq, ilike, and, desc, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { consumeAdminLoginAttempt } from "../lib/adminLoginRateLimit";
import {
  db, adminUsersTable, ordersTable, orderItemsTable, customersTable,
  contactMessagesTable, productsTable, productVariantsTable, storeSettingsTable,
} from "@workspace/db";
import { requireAdmin } from "../middlewares/adminAuth";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ── AUTH ─────────────────────────────────────────────────────────────────────

router.post("/admin/login", async (req, res): Promise<void> => {
  const body = req.body && typeof req.body === "object" ? req.body as Record<string, unknown> : {};
  const email = typeof body.email === "string" ? body.email : undefined;
  const password = typeof body.password === "string" ? body.password : undefined;

  try {
    const rateLimit = await consumeAdminLoginAttempt(req.ip ?? "unknown", email);
    if (rateLimit.limited) {
      res.setHeader("Retry-After", String(rateLimit.retryAfterSeconds));
      res.status(429).json({ error: "Too many login attempts. Try again later." });
      return;
    }
  } catch (error) {
    req.log.error({ err: error }, "Admin login rate limiter unavailable");
    res.status(503).json({ error: "Authentication is temporarily unavailable" });
    return;
  }

  if (!email || !password || email.length > 254 || password.length > 1024) {
    res.status(400).json({ error: "Email and password required" });
    return;
  }

  const [admin] = await db.select().from(adminUsersTable).where(eq(adminUsersTable.email, email));
  if (!admin) { res.status(401).json({ error: "Invalid credentials" }); return; }

  const valid = await bcrypt.compare(password, admin.passwordHash);
  if (!valid) { res.status(401).json({ error: "Invalid credentials" }); return; }

  await new Promise<void>((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve()))
  );
  req.session.adminId = admin.id;

  // Explicitly save session to the PostgreSQL store before responding.
  // Without this, express-session's async save can race with res.json() in
  // Express 5, causing the Set-Cookie header to be missing from the response.
  await new Promise<void>((resolve, reject) =>
    req.session.save((err) => (err ? reject(err) : resolve()))
  );

  res.json({ success: true, admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
});

router.post("/admin/logout", async (req, res): Promise<void> => {
  await new Promise<void>((resolve, reject) =>
    req.session.destroy((err) => (err ? reject(err) : resolve()))
  );
  res.clearCookie("connect.sid", {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  res.json({ success: true });
});

router.get("/admin/me", requireAdmin, async (req, res): Promise<void> => {
  const [admin] = await db.select().from(adminUsersTable).where(eq(adminUsersTable.id, req.session.adminId!));
  if (!admin) { res.status(401).json({ error: "Unauthorized" }); return; }
  res.json({ id: admin.id, name: admin.name, email: admin.email, role: admin.role });
});

// ── DASHBOARD ────────────────────────────────────────────────────────────────

router.get("/admin/dashboard", requireAdmin, async (req, res): Promise<void> => {
  const [
    [{ totalProducts }],
    [{ totalOrders }],
    [{ totalSales }],
    [{ pendingOrders }],
    [{ paidOrders }],
    [{ lowStockCount }],
    recentOrdersRaw,
    recentMessages,
  ] = await Promise.all([
    db.select({ totalProducts: sql<number>`count(*)::int` }).from(productsTable),
    db.select({ totalOrders: sql<number>`count(*)::int` }).from(ordersTable),
    db.select({ totalSales: sql<number>`coalesce(sum(total::numeric), 0)::float` }).from(ordersTable).where(eq(ordersTable.paymentStatus, "paid")),
    db.select({ pendingOrders: sql<number>`count(*)::int` }).from(ordersTable).where(eq(ordersTable.paymentStatus, "pending_payment")),
    db.select({ paidOrders: sql<number>`count(*)::int` }).from(ordersTable).where(eq(ordersTable.paymentStatus, "paid")),
    db.select({ lowStockCount: sql<number>`count(*)::int` }).from(productVariantsTable).where(sql`${productVariantsTable.stock} <= 5 AND ${productVariantsTable.stock} > 0`),
    db.select().from(ordersTable).orderBy(desc(ordersTable.createdAt)).limit(5),
    db.select().from(contactMessagesTable).orderBy(desc(contactMessagesTable.createdAt)).limit(5),
  ]);

  // Enrich orders with customer + items
  const recentOrders = await Promise.all(recentOrdersRaw.map(async (order) => {
    const customer = order.customerId
      ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
      : null;
    const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
    return { ...order, customerName: customer?.name, customerEmail: customer?.email, customerPhone: customer?.phone, items };
  }));

  res.json({ totalProducts, totalOrders, totalSales, pendingOrders, paidOrders, lowStockCount, recentOrders, recentMessages });
});

// ── ORDERS ───────────────────────────────────────────────────────────────────

router.get("/admin/orders", requireAdmin, async (req, res): Promise<void> => {
  const { search, orderStatus, paymentStatus, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, parseInt(limit, 10));
  const offset = (pageNum - 1) * limitNum;

  const filters = [];
  if (orderStatus) filters.push(eq(ordersTable.orderStatus, orderStatus));
  if (paymentStatus) filters.push(eq(ordersTable.paymentStatus, paymentStatus));
  const whereClause = filters.length ? and(...filters) : undefined;

  const [orders, [{ count }]] = await Promise.all([
    db.select().from(ordersTable).where(whereClause).orderBy(desc(ordersTable.createdAt)).limit(limitNum).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(ordersTable).where(whereClause),
  ]);

  const enriched = await Promise.all(orders.map(async (order) => {
    const customer = order.customerId
      ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
      : null;
    const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
    return { ...order, customerName: customer?.name, customerEmail: customer?.email, customerPhone: customer?.phone, items };
  }));

  res.json({ orders: enriched, total: count, page: pageNum, limit: limitNum });
});

router.get("/admin/orders/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const customer = order.customerId
    ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
    : null;
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));

  res.json({ ...order, customerName: customer?.name, customerEmail: customer?.email, customerPhone: customer?.phone, items });
});

router.patch("/admin/orders/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { orderStatus } = req.body;
  const [order] = await db.update(ordersTable).set({ orderStatus }).where(eq(ordersTable.id, id)).returning();
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const customer = order.customerId
    ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
    : null;
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));

  res.json({ ...order, customerName: customer?.name, customerEmail: customer?.email, customerPhone: customer?.phone, items });
});

// ── CUSTOMERS ────────────────────────────────────────────────────────────────

router.get("/admin/customers", requireAdmin, async (req, res): Promise<void> => {
  const { search, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, parseInt(limit, 10));
  const offset = (pageNum - 1) * limitNum;

  const filters = [];
  if (search) filters.push(ilike(customersTable.name, `%${search}%`));
  const whereClause = filters.length ? and(...filters) : undefined;

  const [customers, [{ count }]] = await Promise.all([
    db.select().from(customersTable).where(whereClause).orderBy(desc(customersTable.createdAt)).limit(limitNum).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(customersTable).where(whereClause),
  ]);

  const enriched = await Promise.all(customers.map(async (c) => {
    const [{ orderCount }] = await db.select({ orderCount: sql<number>`count(*)::int` }).from(ordersTable).where(eq(ordersTable.customerId, c.id));
    const [{ totalSpent }] = await db.select({ totalSpent: sql<number>`coalesce(sum(total::numeric), 0)::float` }).from(ordersTable).where(and(eq(ordersTable.customerId, c.id), eq(ordersTable.paymentStatus, "paid")));
    return { ...c, orderCount, totalSpent };
  }));

  res.json({ customers: enriched, total: count, page: pageNum, limit: limitNum });
});

// ── MESSAGES ─────────────────────────────────────────────────────────────────

router.get("/admin/messages", requireAdmin, async (req, res): Promise<void> => {
  const { status, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, parseInt(limit, 10));
  const offset = (pageNum - 1) * limitNum;

  const filters = status ? [eq(contactMessagesTable.status, status)] : [];
  const whereClause = filters.length ? and(...filters) : undefined;

  const [messages, [{ count }]] = await Promise.all([
    db.select().from(contactMessagesTable).where(whereClause).orderBy(desc(contactMessagesTable.createdAt)).limit(limitNum).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(contactMessagesTable).where(whereClause),
  ]);

  res.json({ messages, total: count, page: pageNum, limit: limitNum });
});

router.patch("/admin/messages/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { status } = req.body;
  const [msg] = await db.update(contactMessagesTable).set({ status }).where(eq(contactMessagesTable.id, id)).returning();
  if (!msg) { res.status(404).json({ error: "Message not found" }); return; }
  res.json(msg);
});

router.delete("/admin/messages/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  await db.delete(contactMessagesTable).where(eq(contactMessagesTable.id, id));
  res.sendStatus(204);
});

// ── SETTINGS ─────────────────────────────────────────────────────────────────

router.get("/admin/settings", requireAdmin, async (req, res): Promise<void> => {
  let [settings] = await db.select().from(storeSettingsTable).limit(1);
  if (!settings) {
    const [s] = await db.insert(storeSettingsTable).values({}).returning();
    settings = s;
  }
  res.json(settings);
});

router.patch("/admin/settings", requireAdmin, async (req, res): Promise<void> => {
  let [settings] = await db.select().from(storeSettingsTable).limit(1);
  if (!settings) {
    const [s] = await db.insert(storeSettingsTable).values({}).returning();
    settings = s;
  }

  const { storeName, location, email, phone, socialFacebook, socialInstagram, socialTwitter, deliveryFee } = req.body;
  const updates: Record<string, unknown> = {};
  if (storeName !== undefined) updates.storeName = storeName;
  if (location !== undefined) updates.location = location;
  if (email !== undefined) updates.email = email;
  if (phone !== undefined) updates.phone = phone;
  if (socialFacebook !== undefined) updates.socialFacebook = socialFacebook;
  if (socialInstagram !== undefined) updates.socialInstagram = socialInstagram;
  if (socialTwitter !== undefined) updates.socialTwitter = socialTwitter;
  if (deliveryFee !== undefined) updates.deliveryFee = String(deliveryFee);

  const [updated] = await db.update(storeSettingsTable).set(updates).where(eq(storeSettingsTable.id, settings.id)).returning();
  res.json(updated);
});

// ── INVENTORY ────────────────────────────────────────────────────────────────

router.get("/admin/inventory", requireAdmin, async (req, res): Promise<void> => {
  const { lowStock, outOfStock } = req.query as Record<string, string>;

  const rows = await db.select({
    productId: productsTable.id,
    productName: productsTable.name,
    variantId: productVariantsTable.id,
    size: productVariantsTable.size,
    color: productVariantsTable.color,
    sku: productVariantsTable.sku,
    stock: productVariantsTable.stock,
  })
    .from(productVariantsTable)
    .innerJoin(productsTable, eq(productVariantsTable.productId, productsTable.id))
    .orderBy(productsTable.name, productVariantsTable.id);

  let result = rows.map((r) => ({
    ...r,
    lowStock: r.stock > 0 && r.stock <= 5,
    outOfStock: r.stock === 0,
  }));

  if (lowStock === "true") result = result.filter((r) => r.lowStock);
  if (outOfStock === "true") result = result.filter((r) => r.outOfStock);

  res.json(result);
});

export default router;
