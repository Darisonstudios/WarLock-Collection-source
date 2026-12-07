import express, { type Express } from "express";
import cors, { type CorsOptions } from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { sessionMiddleware } from "./lib/session";

const app: Express = express();
const productionCorsOrigins = new Set(
  [
    "https://warlockcollection.com",
    "https://www.warlockcollection.com",
    process.env.APP_URL ? new URL(process.env.APP_URL).origin : undefined,
  ].filter((origin): origin is string => Boolean(origin)),
);
const corsOrigin: CorsOptions["origin"] =
  process.env.NODE_ENV === "production"
    ? (origin, callback) =>
        callback(
          null,
          Boolean(origin && productionCorsOrigins.has(origin)),
        )
    : true;

// Trust the hosting platform's reverse proxy so secure cookies and req.ip work.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({
  verify(req, _res, buffer) {
    (req as unknown as Express.Request).rawBody = buffer;
  },
}));
app.use(express.urlencoded({ extended: true }));
app.use(sessionMiddleware);

app.use("/api", router);

export default app;

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}
