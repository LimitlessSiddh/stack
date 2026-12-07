import { openDb } from "@stack/db";
import { buildApp } from "./app.js";

const port = Number(process.env.API_PORT ?? 8788);
const db = openDb();
const app = buildApp({ db, serveWeb: true, logger: true });

app
  .listen({ port, host: "127.0.0.1" })
  .then((url) => app.log.info(`Stack is running on ${url}`))
  .catch((e) => {
    app.log.error(e);
    process.exit(1);
  });
