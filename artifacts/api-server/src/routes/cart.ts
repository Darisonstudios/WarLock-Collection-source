import { Router, type IRouter, type Request, type Response } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  productsTable,
  productVariantsTable,
  productImagesTable,
  storeSettingsTable,
} from "@workspace/db";
import { v4 as uuidv4 } from "uuid";
import type { CartSessionItem } from "../lib/session";
import {
  getTrustedUnitPrice,
  isPositiveSafeInteger,
  isValidCartQuantity,
  isVariantForProduct,
  MAX_CART_ITEM_QUANTITY,
  parseCartItemInput,
  roundMoney,
} from "../lib/cartValidation";

const router: IRouter = Router();

const DELIVERY_FEE = 10;

class InvalidCartError extends Error {}

function isSessionCartItem(value: unknown): value is CartSessionItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;

  return (
    typeof item.itemId === "string" &&
    item.itemId.length > 0 &&
    isPositiveSafeInteger(item.productId) &&
    (item.variantId === undefined || isPositiveSafeInteger(item.variantId)) &&
    isValidCartQuantity(item.quantity)
  );
}

async function buildCart(req: Request) {
  const cartItems: unknown = req.session.cart?.items ?? [];
  if (!Array.isArray(cartItems)) {
    throw new InvalidCartError("Cart data is invalid. Remove the affected item and try again.");
  }

  const items = [];
  let subtotal = 0;

  for (const rawItem of cartItems) {
    if (!isSessionCartItem(rawItem)) {
      throw new InvalidCartError("Cart data is invalid. Remove the affected item and try again.");
    }

    const sessionItem = rawItem;
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, sessionItem.productId));
    if (!product || !product.published) {
      throw new InvalidCartError("A product in your cart is no longer available.");
    }

    let variant = null;
    if (sessionItem.variantId) {
      const [v] = await db.select().from(productVariantsTable).where(eq(productVariantsTable.id, sessionItem.variantId));
      variant = v;
    } else {
      const variants = await db
        .select()
        .from(productVariantsTable)
        .where(eq(productVariantsTable.productId, sessionItem.productId))
        .limit(2);
      if (variants.length !== 1) {
        throw new InvalidCartError("A valid product variant is required for this cart item.");
      }
      variant = variants[0];
    }

    if (!variant || !isVariantForProduct(variant.productId, product.id)) {
      throw new InvalidCartError("A cart variant does not belong to its product.");
    }
    if (variant.stock < sessionItem.quantity) {
      throw new InvalidCartError("A cart item exceeds the available stock.");
    }

    const [image] = await db.select().from(productImagesTable).where(eq(productImagesTable.productId, sessionItem.productId)).orderBy(productImagesTable.sortOrder).limit(1);

    const unitPrice = getTrustedUnitPrice(product, variant);
    if (unitPrice === null) {
      throw new Error("Product pricing is invalid.");
    }

    const totalPrice = roundMoney(unitPrice * sessionItem.quantity);
    subtotal = roundMoney(subtotal + totalPrice);

    items.push({
      itemId: sessionItem.itemId,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantId: variant.id,
      size: variant.size,
      color: variant.color,
      quantity: sessionItem.quantity,
      unitPrice,
      totalPrice,
      image: image?.imageUrl ?? null,
      stock: variant.stock,
    });
  }

  const [settings] = await db
    .select({ deliveryFee: storeSettingsTable.deliveryFee })
    .from(storeSettingsTable)
    .limit(1);
  const configuredDeliveryFee = Number(settings?.deliveryFee ?? DELIVERY_FEE);
  if (!Number.isFinite(configuredDeliveryFee) || configuredDeliveryFee < 0) {
    throw new Error("Delivery fee configuration is invalid.");
  }
  const deliveryFee = items.length ? roundMoney(configuredDeliveryFee) : 0;

  return {
    items,
    subtotal,
    deliveryFee,
    total: roundMoney(subtotal + deliveryFee),
  };
}

async function sendCart(req: Request, res: Response): Promise<void> {
  try {
    res.json(await buildCart(req));
  } catch (error) {
    if (error instanceof InvalidCartError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
}

router.get("/cart", async (req, res): Promise<void> => {
  await sendCart(req, res);
});

router.post("/cart/items", async (req, res): Promise<void> => {
  const input = parseCartItemInput(req.body);
  if (!input) {
    res.status(400).json({
      error: `productId, optional variantId, and quantity from 1 to ${MAX_CART_ITEM_QUANTITY} are required`,
    });
    return;
  }

  const { productId, variantId, quantity } = input;
  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  if (!product || !product.published) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  let variant = null;
  if (variantId) {
    const [v] = await db
      .select()
      .from(productVariantsTable)
      .where(and(
        eq(productVariantsTable.id, variantId),
        eq(productVariantsTable.productId, productId),
      ));
    variant = v;
  } else {
    const variants = await db
      .select()
      .from(productVariantsTable)
      .where(eq(productVariantsTable.productId, productId))
      .limit(2);
    if (variants.length === 1) {
      variant = variants[0];
    } else if (variants.length > 1) {
      res.status(400).json({ error: "variantId is required for products with multiple variants" });
      return;
    }
  }
  if (!variant || !isVariantForProduct(variant.productId, productId)) {
    res.status(400).json({ error: "Variant not found for this product" });
    return;
  }

  if (!req.session.cart) req.session.cart = { items: [] };
  if (!Array.isArray(req.session.cart.items) || !req.session.cart.items.every(isSessionCartItem)) {
    res.status(409).json({ error: "Cart data is invalid. Clear the cart and try again." });
    return;
  }

  const existingIdx = req.session.cart.items.findIndex(
    (i) => i.productId === productId && i.variantId === variant.id,
  );

  const nextQuantity = quantity + (existingIdx >= 0 ? req.session.cart.items[existingIdx].quantity : 0);
  if (!isValidCartQuantity(nextQuantity)) {
    res.status(400).json({ error: `Cart item quantity cannot exceed ${MAX_CART_ITEM_QUANTITY}` });
    return;
  }
  if (nextQuantity > variant.stock) {
    res.status(400).json({ error: "Insufficient stock" });
    return;
  }

  if (existingIdx >= 0) {
    req.session.cart.items[existingIdx].quantity = nextQuantity;
  } else {
    req.session.cart.items.push({ itemId: uuidv4(), productId, variantId: variant.id, quantity });
  }

  await sendCart(req, res);
});

router.patch("/cart/items/:itemId", async (req, res): Promise<void> => {
  const { itemId } = req.params;
  const quantity = req.body?.quantity;
  if (!isValidCartQuantity(quantity)) {
    res.status(400).json({ error: `quantity must be an integer from 1 to ${MAX_CART_ITEM_QUANTITY}` });
    return;
  }
  if (!req.session.cart) { res.json({ items: [], subtotal: 0, deliveryFee: 0, total: 0 }); return; }
  if (!Array.isArray(req.session.cart.items) || !req.session.cart.items.every(isSessionCartItem)) {
    res.status(409).json({ error: "Cart data is invalid. Clear the cart and try again." });
    return;
  }

  const itemIdStr = Array.isArray(itemId) ? itemId[0] : itemId;
  const idx = req.session.cart.items.findIndex((i) => i.itemId === itemIdStr);
  if (idx < 0) { res.status(404).json({ error: "Item not found" }); return; }

  req.session.cart.items[idx].quantity = quantity;
  await sendCart(req, res);
});

router.delete("/cart/items/:itemId", async (req, res): Promise<void> => {
  const itemIdStr = Array.isArray(req.params.itemId) ? req.params.itemId[0] : req.params.itemId;
  if (req.session.cart && Array.isArray(req.session.cart.items)) {
    req.session.cart.items = req.session.cart.items.filter((i) => i.itemId !== itemIdStr);
  }
  await sendCart(req, res);
});

router.delete("/cart/clear", async (req, res): Promise<void> => {
  req.session.cart = { items: [] };
  res.json({ items: [], subtotal: 0, deliveryFee: 0, total: 0 });
});

export default router;
