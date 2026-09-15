import { Router, type IRouter, type Request } from "express";
import { eq } from "drizzle-orm";
import { db, productsTable, productVariantsTable, productImagesTable } from "@workspace/db";
import { v4 as uuidv4 } from "uuid";

const router: IRouter = Router();

const DELIVERY_FEE = 10;

async function buildCart(req: Request) {
  const cartSession = req.session.cart ?? { items: [] };
  const items = [];
  let subtotal = 0;

  for (const sessionItem of cartSession.items) {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, sessionItem.productId));
    if (!product || !product.published) continue;

    let variant = null;
    if (sessionItem.variantId) {
      const [v] = await db.select().from(productVariantsTable).where(eq(productVariantsTable.id, sessionItem.variantId));
      variant = v;
    } else {
      const [v] = await db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, sessionItem.productId));
      variant = v;
    }

    if (!variant) continue;

    const [image] = await db.select().from(productImagesTable).where(eq(productImagesTable.productId, sessionItem.productId)).orderBy(productImagesTable.sortOrder).limit(1);

    const unitPrice = parseFloat(String(variant.priceOverride ?? product.salePrice ?? product.price));
    const qty = Math.min(sessionItem.quantity, variant.stock);
    if (qty <= 0) continue;

    const totalPrice = unitPrice * qty;
    subtotal += totalPrice;

    items.push({
      itemId: sessionItem.itemId,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantId: variant.id,
      size: variant.size,
      color: variant.color,
      quantity: qty,
      unitPrice,
      totalPrice,
      image: image?.imageUrl ?? null,
      stock: variant.stock,
    });
  }

  return { items, subtotal, deliveryFee: items.length ? DELIVERY_FEE : 0, total: subtotal + (items.length ? DELIVERY_FEE : 0) };
}

router.get("/cart", async (req, res): Promise<void> => {
  const cart = await buildCart(req);
  res.json(cart);
});

router.post("/cart/items", async (req, res): Promise<void> => {
  const { productId, variantId, quantity = 1 } = req.body;
  if (!productId) { res.status(400).json({ error: "productId required" }); return; }

  if (!req.session.cart) req.session.cart = { items: [] };

  // Check stock
  let variant = null;
  if (variantId) {
    const [v] = await db.select().from(productVariantsTable).where(eq(productVariantsTable.id, variantId));
    variant = v;
  } else {
    const [v] = await db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, productId));
    variant = v;
  }
  if (!variant) { res.status(400).json({ error: "Variant not found" }); return; }
  if (variant.stock < quantity) { res.status(400).json({ error: "Insufficient stock" }); return; }

  // Find existing item
  const existingIdx = req.session.cart.items.findIndex(
    (i) => i.productId === productId && i.variantId === (variantId || undefined),
  );

  if (existingIdx >= 0) {
    req.session.cart.items[existingIdx].quantity = Math.min(
      req.session.cart.items[existingIdx].quantity + quantity,
      variant.stock,
    );
  } else {
    req.session.cart.items.push({ itemId: uuidv4(), productId, variantId: variantId || undefined, quantity });
  }

  const cart = await buildCart(req);
  res.json(cart);
});

router.patch("/cart/items/:itemId", async (req, res): Promise<void> => {
  const { itemId } = req.params;
  const { quantity } = req.body;
  if (!req.session.cart) { res.json({ items: [], subtotal: 0, deliveryFee: 0, total: 0 }); return; }

  const itemIdStr = Array.isArray(itemId) ? itemId[0] : itemId;
  const idx = req.session.cart.items.findIndex((i) => i.itemId === itemIdStr);
  if (idx < 0) { res.status(404).json({ error: "Item not found" }); return; }

  if (quantity <= 0) {
    req.session.cart.items.splice(idx, 1);
  } else {
    req.session.cart.items[idx].quantity = quantity;
  }

  const cart = await buildCart(req);
  res.json(cart);
});

router.delete("/cart/items/:itemId", async (req, res): Promise<void> => {
  const itemIdStr = Array.isArray(req.params.itemId) ? req.params.itemId[0] : req.params.itemId;
  if (req.session.cart) {
    req.session.cart.items = req.session.cart.items.filter((i) => i.itemId !== itemIdStr);
  }
  const cart = await buildCart(req);
  res.json(cart);
});

router.delete("/cart/clear", async (req, res): Promise<void> => {
  req.session.cart = { items: [] };
  res.json({ items: [], subtotal: 0, deliveryFee: 0, total: 0 });
});

export default router;
