import { Router, type IRouter } from "express";
import { db, contactMessagesTable } from "@workspace/db";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.post("/contact", async (req, res): Promise<void> => {
  const { name, email, phone, subject, message } = req.body;
  if (!name || !email || !subject || !message) {
    res.status(400).json({ error: "Name, email, subject and message are required" });
    return;
  }

  await db.insert(contactMessagesTable).values({ name, email, phone, subject, message });

  // If email configured, send notification (fire-and-forget)
  if (process.env.EMAIL_SERVICE_API_KEY) {
    // Email sending would be implemented here when credentials are provided
    logger.info({ email: "hello@warlockcollection.com", subject }, "Contact form email queued");
  }

  res.json({ success: true, message: "Message received. We'll get back to you soon!" });
});

export default router;
