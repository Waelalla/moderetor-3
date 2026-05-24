import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import router from "./routes";
import { initModeditorTables } from "./routes/modeditor";
import { logger } from "./lib/logger";

const app: Express = express();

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
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

initModeditorTables().catch((err) => logger.error({ err }, "Failed to init modeditor tables"));

const modeditorDistPath = path.resolve(__dirname, "../../modeditor/dist/public");
app.use(express.static(modeditorDistPath));
app.use((_req, res) => {
  res.sendFile(path.join(modeditorDistPath, "index.html"));
});

export default app;
