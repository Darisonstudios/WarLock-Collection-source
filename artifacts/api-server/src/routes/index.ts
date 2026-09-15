import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import cartRouter from "./cart";
import checkoutRouter from "./checkout";
import adminRouter from "./admin";
import contactRouter from "./contact";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(categoriesRouter);
router.use(productsRouter);
router.use(cartRouter);
router.use(checkoutRouter);
router.use(adminRouter);
router.use(contactRouter);

export default router;
