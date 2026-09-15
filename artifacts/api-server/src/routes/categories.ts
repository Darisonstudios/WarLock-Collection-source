import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, categoriesTable, productsTable } from "@workspace/db";
import { requireAdmin } from "../middlewares/adminAuth";
import { slugify } from "../lib/slug";

const router: IRouter = Router();

// List all categories (public)
router.get("/categories", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      slug: categoriesTable.slug,
      description: categoriesTable.description,
      image: categoriesTable.image,
      createdAt: categoriesTable.createdAt,
      productCount: sql<number>`(select count(*) from ${productsTable} where ${productsTable.categoryId} = ${categoriesTable.id} and ${productsTable.published} = true)::int`,
    })
    .from(categoriesTable)
    .orderBy(categoriesTable.name);
  res.json(rows);
});

// Get single category
router.get("/categories/:id", async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [cat] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, id));
  if (!cat) { res.status(404).json({ error: "Category not found" }); return; }
  res.json(cat);
});

// Create category (admin)
router.post("/categories", requireAdmin, async (req, res): Promise<void> => {
  const { name, description, image } = req.body;
  if (!name) { res.status(400).json({ error: "Name is required" }); return; }
  const slug = slugify(name);
  const [cat] = await db.insert(categoriesTable).values({ name, slug, description, image }).returning();
  res.status(201).json(cat);
});

// Update category (admin)
router.patch("/categories/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { name, description, image } = req.body;
  const updates: Record<string, unknown> = { description, image };
  if (name) { updates.name = name; updates.slug = slugify(name); }
  const [cat] = await db.update(categoriesTable).set(updates).where(eq(categoriesTable.id, id)).returning();
  if (!cat) { res.status(404).json({ error: "Category not found" }); return; }
  res.json(cat);
});

// Delete category (admin)
router.delete("/categories/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
  res.sendStatus(204);
});

export default router;
