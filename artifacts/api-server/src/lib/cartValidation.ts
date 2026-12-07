export const MAX_CART_ITEM_QUANTITY = 20;

export type CartItemInput = {
  productId: number;
  variantId?: number;
  quantity: number;
};

export type CheckoutCartItem = {
  itemId: string;
  productId: number;
  variantId: number;
  quantity: number;
};

export function isPositiveSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === "number" && value > 0;
}

export function isValidCartQuantity(value: unknown): value is number {
  return isPositiveSafeInteger(value) && value <= MAX_CART_ITEM_QUANTITY;
}

export function parseCartItemInput(value: unknown): CartItemInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const input = value as Record<string, unknown>;
  const quantity = input.quantity === undefined ? 1 : input.quantity;
  const variantId = input.variantId;

  if (
    !isPositiveSafeInteger(input.productId) ||
    (variantId !== undefined && !isPositiveSafeInteger(variantId)) ||
    !isValidCartQuantity(quantity)
  ) {
    return null;
  }

  return {
    productId: input.productId,
    variantId,
    quantity,
  };
}

export function parseCheckoutCartItems(value: unknown): CheckoutCartItem[] | null {
  if (!Array.isArray(value)) return null;

  const itemIds = new Set<string>();
  const variants = new Set<string>();
  const items: CheckoutCartItem[] = [];

  for (const rawItem of value) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      return null;
    }

    const item = rawItem as Record<string, unknown>;
    if (
      typeof item.itemId !== "string" ||
      item.itemId.length === 0 ||
      item.itemId.length > 128 ||
      !isPositiveSafeInteger(item.productId) ||
      !isPositiveSafeInteger(item.variantId) ||
      !isValidCartQuantity(item.quantity)
    ) {
      return null;
    }

    const variantKey = `${item.productId}:${item.variantId}`;
    if (itemIds.has(item.itemId) || variants.has(variantKey)) return null;
    itemIds.add(item.itemId);
    variants.add(variantKey);
    items.push({
      itemId: item.itemId,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
    });
  }

  return items;
}

export function isVariantForProduct(
  variantProductId: number,
  productId: number,
): boolean {
  return variantProductId === productId;
}

export function getTrustedUnitPrice(
  product: { price: string | number; salePrice: string | number | null },
  variant: { priceOverride: string | number | null },
): number | null {
  const price = Number(variant.priceOverride ?? product.salePrice ?? product.price);
  if (!Number.isFinite(price) || price < 0) return null;
  return Math.round(price * 100) / 100;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
