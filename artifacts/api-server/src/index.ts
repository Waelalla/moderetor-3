console.log("PORT from env:", process.env.PORT);

import app from "./app";
import { logger } from "./lib/logger";

const PORT = parseInt(process.env.PORT || "8080");

app.listen(PORT, "0.0.0.0", () => {
  logger.info("Server listening on port " + PORT);
});
