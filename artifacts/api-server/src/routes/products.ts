import { Router, type IRouter } from "express";
import { eq, ilike, and, or, gte, lte, desc, asc, sql } from "drizzle-orm";
import { db, productsTable, productImagesTable, productVariantsTable, categoriesTable } from "@workspace/db";
import { requireAdmin } from "../middlewares/adminAuth";
import { slugify } from "../lib/slug";

const router: IRouter = Router();

async function enrichProduct(productId: number) {
  const images = await db.select().from(productImagesTable).where(eq(productImagesTable.productId, productId)).orderBy(productImagesTable.sortOrder);
  const variants = await db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, productId));
  return { images, variants };
}

// Public: list published products
router.get("/products", async (req, res): Promise<void> => {
  const { categoryId, search, featured, newArrival, onSale, minPrice, maxPrice, sort, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, parseInt(limit, 10));
  const offset = (pageNum - 1) * limitNum;

  const filters = [eq(productsTable.published, true)];
  if (categoryId) filters.push(eq(productsTable.categoryId, parseInt(categoryId, 10)));
  if (search) filters.push(ilike(productsTable.name, `%${search}%`));
  if (featured === "true") filters.push(eq(productsTable.featured, true));
  if (newArrival === "true") filters.push(eq(productsTable.newArrival, true));
  if (onSale === "true") filters.push(eq(productsTable.onSale, true));
  if (minPrice) filters.push(gte(productsTable.price, minPrice));
  if (maxPrice) filters.push(lte(productsTable.price, maxPrice));

  const orderBy = sort === "price_asc" ? asc(productsTable.price)
    : sort === "price_desc" ? desc(productsTable.price)
    : desc(productsTable.createdAt);

  const [products, [{ count }]] = await Promise.all([
    db.select({
      id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
      price: productsTable.price, salePrice: productsTable.salePrice,
      featured: productsTable.featured, newArrival: productsTable.newArrival,
      onSale: productsTable.onSale, published: productsTable.published,
      categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
      categoryName: categoriesTable.name,
      primaryImage: sql<string | null>`(select image_url from product_images where product_id = ${productsTable.id} order by sort_order limit 1)`,
    })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(and(...filters))
      .orderBy(orderBy)
      .limit(limitNum)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(productsTable).where(and(...filters)),
  ]);

  res.json({ products, total: count, page: pageNum, limit: limitNum });
});

// Public: featured products
router.get("/products/featured", async (req, res): Promise<void> => {
  const products = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    price: productsTable.price, salePrice: productsTable.salePrice,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
    primaryImage: sql<string | null>`(select image_url from product_images where product_id = ${productsTable.id} order by sort_order limit 1)`,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(eq(productsTable.published, true), eq(productsTable.featured, true)))
    .orderBy(desc(productsTable.createdAt))
    .limit(8);
  res.json(products);
});

// Public: new arrivals
router.get("/products/new-arrivals", async (req, res): Promise<void> => {
  const products = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    price: productsTable.price, salePrice: productsTable.salePrice,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
    primaryImage: sql<string | null>`(select image_url from product_images where product_id = ${productsTable.id} order by sort_order limit 1)`,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(eq(productsTable.published, true), eq(productsTable.newArrival, true)))
    .orderBy(desc(productsTable.createdAt))
    .limit(8);
  res.json(products);
});

// Public: get product by slug
router.get("/products/:slug", async (req, res): Promise<void> => {
  const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  const [product] = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    description: productsTable.description, price: productsTable.price,
    salePrice: productsTable.salePrice, sku: productsTable.sku,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(eq(productsTable.slug, slug), eq(productsTable.published, true)));

  if (!product) { res.status(404).json({ error: "Product not found" }); return; }
  const { images, variants } = await enrichProduct(product.id);
  res.json({ ...product, images, variants });
});

// Public: related products
router.get("/products/:slug/related", async (req, res): Promise<void> => {
  const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  const [product] = await db.select().from(productsTable).where(eq(productsTable.slug, slug));
  if (!product) { res.json([]); return; }

  const related = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    price: productsTable.price, salePrice: productsTable.salePrice,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
    primaryImage: sql<string | null>`(select image_url from product_images where product_id = ${productsTable.id} order by sort_order limit 1)`,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(and(
      eq(productsTable.published, true),
      product.categoryId ? eq(productsTable.categoryId, product.categoryId) : sql`true`,
      sql`${productsTable.id} != ${product.id}`,
    ))
    .limit(4);
  res.json(related);
});

// ── ADMIN PRODUCT ROUTES ──────────────────────────────────────────────────

// Admin: list all products
router.get("/admin/products", requireAdmin, async (req, res): Promise<void> => {
  const { search, categoryId, published, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, parseInt(limit, 10));
  const offset = (pageNum - 1) * limitNum;

  const filters = [];
  if (search) filters.push(ilike(productsTable.name, `%${search}%`));
  if (categoryId) filters.push(eq(productsTable.categoryId, parseInt(categoryId, 10)));
  if (published !== undefined) filters.push(eq(productsTable.published, published === "true"));

  const whereClause = filters.length ? and(...filters) : undefined;

  const [products, [{ count }]] = await Promise.all([
    db.select({
      id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
      description: productsTable.description, price: productsTable.price,
      salePrice: productsTable.salePrice, sku: productsTable.sku,
      featured: productsTable.featured, newArrival: productsTable.newArrival,
      onSale: productsTable.onSale, published: productsTable.published,
      categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
      categoryName: categoriesTable.name,
      primaryImage: sql<string | null>`(select image_url from product_images where product_id = ${productsTable.id} order by sort_order limit 1)`,
    })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(whereClause)
      .orderBy(desc(productsTable.createdAt))
      .limit(limitNum)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(productsTable).where(whereClause),
  ]);

  // Enrich with images+variants
  const enriched = await Promise.all(products.map(async (p) => {
    const { images, variants } = await enrichProduct(p.id);
    return { ...p, images, variants };
  }));

  res.json({ products: enriched, total: count, page: pageNum, limit: limitNum });
});

// Admin: create product
router.post("/admin/products", requireAdmin, async (req, res): Promise<void> => {
  const { name, description, categoryId, price, salePrice, sku, featured, newArrival, onSale, published, images, variants } = req.body;
  if (!name || !price) { res.status(400).json({ error: "Name and price are required" }); return; }

  const slug = slugify(name);
  const [product] = await db.insert(productsTable).values({
    name, description, categoryId: categoryId || null, price: String(price),
    salePrice: salePrice ? String(salePrice) : null, sku,
    featured: featured ?? false, newArrival: newArrival ?? false,
    onSale: onSale ?? false, published: published ?? true,
    slug,
  }).returning();

  if (images?.length) {
    await db.insert(productImagesTable).values(images.map((img: { imageUrl: string; altText?: string; sortOrder?: number }, i: number) => ({
      productId: product.id, imageUrl: img.imageUrl, altText: img.altText, sortOrder: img.sortOrder ?? i,
    })));
  }

  if (variants?.length) {
    await db.insert(productVariantsTable).values(variants.map((v: { size?: string; color?: string; sku?: string; stock?: number; priceOverride?: number }) => ({
      productId: product.id, size: v.size, color: v.color, sku: v.sku,
      stock: v.stock ?? 0, priceOverride: v.priceOverride ? String(v.priceOverride) : null,
    })));
  } else {
    // Default variant
    await db.insert(productVariantsTable).values({ productId: product.id, stock: 0 });
  }

  const { images: imgs, variants: vars } = await enrichProduct(product.id);
  res.status(201).json({ ...product, images: imgs, variants: vars });
});

// Admin: get product by ID
router.get("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [product] = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    description: productsTable.description, price: productsTable.price,
    salePrice: productsTable.salePrice, sku: productsTable.sku,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(eq(productsTable.id, id));

  if (!product) { res.status(404).json({ error: "Product not found" }); return; }
  const { images, variants } = await enrichProduct(product.id);
  res.json({ ...product, images, variants });
});

// Admin: update product
router.patch("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { name, description, categoryId, price, salePrice, sku, featured, newArrival, onSale, published, images, variants } = req.body;

  const updates: Record<string, unknown> = {};
  if (name !== undefined) { updates.name = name; updates.slug = slugify(name); }
  if (description !== undefined) updates.description = description;
  if (categoryId !== undefined) updates.categoryId = categoryId;
  if (price !== undefined) updates.price = String(price);
  if (salePrice !== undefined) updates.salePrice = salePrice ? String(salePrice) : null;
  if (sku !== undefined) updates.sku = sku;
  if (featured !== undefined) updates.featured = featured;
  if (newArrival !== undefined) updates.newArrival = newArrival;
  if (onSale !== undefined) updates.onSale = onSale;
  if (published !== undefined) updates.published = published;

  let product;
  if (Object.keys(updates).length > 0) {
    [product] = await db.update(productsTable).set(updates).where(eq(productsTable.id, id)).returning();
  } else {
    [product] = await db.select().from(productsTable).where(eq(productsTable.id, id));
  }
  if (!product) { res.status(404).json({ error: "Product not found" }); return; }

  // Replace images if provided
  if (images !== undefined) {
    await db.delete(productImagesTable).where(eq(productImagesTable.productId, id));
    if (images.length) {
      await db.insert(productImagesTable).values(images.map((img: { imageUrl: string; altText?: string; sortOrder?: number }, i: number) => ({
        productId: id, imageUrl: img.imageUrl, altText: img.altText, sortOrder: img.sortOrder ?? i,
      })));
    }
  }

  // Replace variants if provided
  if (variants !== undefined) {
    await db.delete(productVariantsTable).where(eq(productVariantsTable.productId, id));
    if (variants.length) {
      await db.insert(productVariantsTable).values(variants.map((v: { size?: string; color?: string; sku?: string; stock?: number; priceOverride?: number }) => ({
        productId: id, size: v.size, color: v.color, sku: v.sku,
        stock: v.stock ?? 0, priceOverride: v.priceOverride ? String(v.priceOverride) : null,
      })));
    } else {
      await db.insert(productVariantsTable).values({ productId: id, stock: 0 });
    }
  }

  const [enrichedProduct] = await db.select({
    id: productsTable.id, name: productsTable.name, slug: productsTable.slug,
    description: productsTable.description, price: productsTable.price,
    salePrice: productsTable.salePrice, sku: productsTable.sku,
    featured: productsTable.featured, newArrival: productsTable.newArrival,
    onSale: productsTable.onSale, published: productsTable.published,
    categoryId: productsTable.categoryId, createdAt: productsTable.createdAt,
    categoryName: categoriesTable.name,
  })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(eq(productsTable.id, id));

  const { images: imgs, variants: vars } = await enrichProduct(id);
  res.json({ ...enrichedProduct, images: imgs, variants: vars });
});

// Admin: delete product
router.delete("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  await db.delete(productsTable).where(eq(productsTable.id, id));
  res.sendStatus(204);
});

export default router;
