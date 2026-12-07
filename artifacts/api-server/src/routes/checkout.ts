import { Router, type IRouter } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, productVariantsTable, productsTable, productImagesTable, customersTable, paymentTransactionsTable, storeSettingsTable } from "@workspace/db";
import { logger } from "../lib/logger";
import { generateOrderNumber } from "../lib/slug";
import {
  getTrustedUnitPrice,
  isVariantForProduct,
  parseCheckoutCartItems,
  roundMoney,
} from "../lib/cartValidation";
import {
  deriveOrderAccessSecret,
  issueOrderAccessToken,
  ORDER_ACCESS_COOKIE_NAME,
  ORDER_ACCESS_TTL_SECONDS,
  orderAccessGuard,
  readOrderAccessCookie,
} from "../lib/orderAccess";

const router: IRouter = Router();

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY ?? "";
const DELIVERY_FEE = 10;
const ORDER_ACCESS_SECRET = deriveOrderAccessSecret(
  process.env.SESSION_SECRET ?? "warlock-dev-secret",
);

// Initialize checkout
router.post("/checkout/initialize", async (req, res): Promise<void> => {
  const { customerName, customerEmail, customerPhone, delivery } = req.body;

  if (!customerName || !customerEmail || !customerPhone || !delivery?.region || !delivery?.city || !delivery?.address) {
    res.status(400).json({ error: "Missing required checkout fields" });
    return;
  }

  const cartItems = parseCheckoutCartItems(req.session.cart?.items ?? []);
  if (!cartItems) {
    res.status(409).json({ error: "Cart contents are invalid. Clear the cart and add items again." });
    return;
  }
  if (!cartItems.length) {
    res.status(400).json({ error: "Cart is empty" });
    return;
  }

  if (!PAYSTACK_SECRET) {
    req.log.error("Payment initialization unavailable: PAYSTACK_SECRET_KEY is not configured");
    res.status(503).json({ error: "Payment service not configured. Set PAYSTACK_SECRET_KEY." });
    return;
  }

  // Build order items and verify stock
  const orderItems = [];
  let subtotal = 0;

  for (const sessionItem of cartItems) {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, sessionItem.productId));
    if (!product || !product.published) {
      res.status(409).json({ error: "A cart product is no longer available. Clear the cart and try again." });
      return;
    }

    const [variant] = await db
      .select()
      .from(productVariantsTable)
      .where(and(
        eq(productVariantsTable.id, sessionItem.variantId),
        eq(productVariantsTable.productId, sessionItem.productId),
      ));
    if (!variant || !isVariantForProduct(variant.productId, product.id)) {
      res.status(409).json({ error: "A cart variant does not belong to its product." });
      return;
    }
    if (
      !Number.isSafeInteger(variant.stock) ||
      variant.stock < sessionItem.quantity
    ) {
      res.status(409).json({ error: "A cart item exceeds the available stock." });
      return;
    }

    const unitPrice = getTrustedUnitPrice(product, variant);
    if (unitPrice === null) {
      throw new Error("Product pricing is invalid.");
    }
    const totalPrice = roundMoney(unitPrice * sessionItem.quantity);
    subtotal = roundMoney(subtotal + totalPrice);

    const variantParts = [variant.size, variant.color].filter(Boolean);
    orderItems.push({
      productId: product.id,
      variantId: variant.id,
      productNameSnapshot: product.name,
      variantSnapshot: variantParts.length ? variantParts.join(" / ") : null,
      quantity: sessionItem.quantity,
      unitPrice: String(unitPrice),
      totalPrice: String(totalPrice),
    });
  }

  if (!orderItems.length) {
    res.status(400).json({ error: "No valid items in cart" });
    return;
  }

  // Get delivery fee from settings
  const [settings] = await db.select().from(storeSettingsTable).limit(1);
  const configuredDeliveryFee = Number(settings?.deliveryFee ?? DELIVERY_FEE);
  if (!Number.isFinite(configuredDeliveryFee) || configuredDeliveryFee < 0) {
    throw new Error("Delivery fee configuration is invalid.");
  }
  const deliveryFee = roundMoney(configuredDeliveryFee);
  const total = roundMoney(subtotal + deliveryFee);

  // Upsert customer
  let customer = null;
  const [existing] = await db.select().from(customersTable).where(eq(customersTable.email, customerEmail));
  if (existing) {
    customer = existing;
  } else {
    const [c] = await db.insert(customersTable).values({ name: customerName, email: customerEmail, phone: customerPhone }).returning();
    customer = c;
  }

  // Create order
  const orderNumber = generateOrderNumber();
  const [order] = await db.insert(ordersTable).values({
    orderNumber,
    customerId: customer.id,
    subtotal: String(subtotal),
    deliveryFee: String(deliveryFee),
    total: String(total),
    paymentStatus: "pending_payment",
    orderStatus: "pending_payment",
    deliveryRegion: delivery.region,
    deliveryCity: delivery.city,
    deliveryAddress: delivery.address,
    deliveryInstructions: delivery.instructions ?? null,
  }).returning();

  // Insert order items
  await db.insert(orderItemsTable).values(orderItems.map((i) => ({ ...i, orderId: order.id })));

  // Initialize Paystack payment
  const reference = `WLC-${order.id}-${Date.now()}`;
  const callbackUrl = `${process.env.APP_URL ?? "http://localhost"}/order-confirmation?reference=${reference}&orderNumber=${orderNumber}`;

  try {
    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: customerEmail,
        amount: Math.round(total * 100), // kobo
        currency: "GHS",
        reference,
        callback_url: callbackUrl,
        metadata: { orderId: order.id, orderNumber, customerName, customerPhone },
      }),
    });

    const paystackData = await paystackRes.json() as { status: boolean; data?: { authorization_url: string; reference: string } };

    if (!paystackData.status || !paystackData.data) {
      req.log.error({ paystackData }, "Paystack initialization failed");
      res.status(502).json({ error: "Payment initialization failed" });
      return;
    }

    // Record payment transaction
    await db.insert(paymentTransactionsTable).values({
      orderId: order.id,
      reference,
      amount: String(total),
      currency: "GHS",
      status: "pending",
    });

    const orderAccessToken = issueOrderAccessToken(
      readOrderAccessCookie(req.headers.cookie),
      orderNumber,
      reference,
      ORDER_ACCESS_SECRET,
    );
    res.cookie(ORDER_ACCESS_COOKIE_NAME, orderAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api",
      maxAge: ORDER_ACCESS_TTL_SECONDS * 1000,
      ...(req.hostname === "warlockcollection.com" ||
      req.hostname === "www.warlockcollection.com"
        ? { domain: ".warlockcollection.com" }
        : {}),
    });

    res.json({
      authorizationUrl: paystackData.data.authorization_url,
      reference,
      orderNumber,
    });
  } catch (err) {
    req.log.error({ err }, "Paystack request failed");
    res.status(502).json({ error: "Payment service unavailable" });
  }
});

// Verify payment
router.get(
  "/checkout/verify/:reference",
  orderAccessGuard("reference", ORDER_ACCESS_SECRET),
  async (req, res): Promise<void> => {
  const reference = Array.isArray(req.params.reference) ? req.params.reference[0] : req.params.reference;

  if (!PAYSTACK_SECRET) {
    res.status(503).json({ error: "Payment service not configured" });
    return;
  }

  try {
    const paystackRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
    });

    const paystackData = await paystackRes.json() as { status: boolean; data?: { status: string; metadata?: Record<string, unknown> } };

    if (!paystackData.status || !paystackData.data) {
      res.status(400).json({ error: "Payment verification failed" });
      return;
    }

    const paymentStatus = paystackData.data.status;

    // Update transaction
    await db.update(paymentTransactionsTable)
      .set({ status: paymentStatus, metadata: JSON.stringify(paystackData.data) })
      .where(eq(paymentTransactionsTable.reference, reference));

    // Get the order
    const [transaction] = await db.select().from(paymentTransactionsTable).where(eq(paymentTransactionsTable.reference, reference));
    if (!transaction) { res.status(404).json({ error: "Transaction not found" }); return; }

    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, transaction.orderId));
    if (!order) { res.status(404).json({ error: "Order not found" }); return; }

    const paid = paymentStatus === "success";

    if (paid && order.paymentStatus !== "paid") {
      // Update order status
      await db.update(ordersTable)
        .set({ paymentStatus: "paid", orderStatus: "processing", paymentReference: reference })
        .where(eq(ordersTable.id, order.id));

      // Reduce stock for each order item
      const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
      for (const item of items) {
        if (item.variantId) {
          await db.update(productVariantsTable)
            .set({ stock: sql`${productVariantsTable.stock} - ${item.quantity}` })
            .where(eq(productVariantsTable.id, item.variantId));
        }
      }

      // Clear cart
      req.session.cart = { items: [] };
    }

    // Fetch full order with items
    const updatedOrder = await db.select().from(ordersTable).where(eq(ordersTable.id, order.id));
    const orderItems = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
    const customer = order.customerId
      ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
      : null;

    res.json({
      order: {
        ...updatedOrder[0],
        customerName: customer?.name,
        customerEmail: customer?.email,
        customerPhone: customer?.phone,
        items: orderItems,
      },
      paid,
    });
  } catch (err) {
    req.log.error({ err }, "Payment verification error");
    res.status(502).json({ error: "Payment verification failed" });
  }
  },
);

// Get order by order number
router.get(
  "/orders/:orderNumber",
  orderAccessGuard("orderNumber", ORDER_ACCESS_SECRET),
  async (req, res): Promise<void> => {
  const orderNumber = Array.isArray(req.params.orderNumber) ? req.params.orderNumber[0] : req.params.orderNumber;
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.orderNumber, orderNumber));
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
  const customer = order.customerId
    ? await db.select().from(customersTable).where(eq(customersTable.id, order.customerId)).then((r) => r[0])
    : null;

  res.json({
    ...order,
    customerName: customer?.name,
    customerEmail: customer?.email,
    customerPhone: customer?.phone,
    items,
    },
  );
});

// Paystack webhook
router.post("/payments/webhook", async (req, res): Promise<void> => {
  const signature = req.headers["x-paystack-signature"];
  if (typeof signature !== "string" || !PAYSTACK_SECRET || !req.rawBody) {
    res.sendStatus(400);
    return;
  }

  const expectedSignature = createHmac("sha512", PAYSTACK_SECRET)
    .update(req.rawBody)
    .digest("hex");
  const actual = Buffer.from(signature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.sendStatus(401);
    return;
  }

  const event = req.body as { event: string; data: { reference: string; status: string; metadata?: Record<string, unknown> } };

  if (event.event === "charge.success") {
    const { reference, status } = event.data;
    try {
      const [transaction] = await db.select().from(paymentTransactionsTable).where(eq(paymentTransactionsTable.reference, reference));
      if (!transaction || transaction.status === "success") { res.sendStatus(200); return; }

      await db.update(paymentTransactionsTable)
        .set({ status, metadata: JSON.stringify(event.data) })
        .where(eq(paymentTransactionsTable.reference, reference));

      const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, transaction.orderId));
      if (order && order.paymentStatus !== "paid") {
        await db.update(ordersTable)
          .set({ paymentStatus: "paid", orderStatus: "processing", paymentReference: reference })
          .where(eq(ordersTable.id, order.id));

        const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
        for (const item of items) {
          if (item.variantId) {
            await db.update(productVariantsTable)
              .set({ stock: sql`${productVariantsTable.stock} - ${item.quantity}` })
              .where(eq(productVariantsTable.id, item.variantId));
          }
        }
      }
    } catch (err) {
      logger.error({ err }, "Webhook processing error");
    }
  }

  res.sendStatus(200);
});

export default router;
