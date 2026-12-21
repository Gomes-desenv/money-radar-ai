import { defineConfig } from "vite";
import { loadLocalEnv } from "./server/env.mjs";
import { createApiHandler } from "./server/handler.mjs";

loadLocalEnv();
const handleApi = createApiHandler({ env: process.env });

function moneyRadarApi() {
  const attach = (middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      handleApi(req, res).then((handled: boolean) => {
        if (!handled) next();
      }).catch(next);
    });
  };
  return {
    name: "money-radar-api",
    configureServer(server: { middlewares: Parameters<typeof attach>[0] }) {
      attach(server.middlewares);
    },
    configurePreviewServer(server: { middlewares: Parameters<typeof attach>[0] }) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [moneyRadarApi()],
  server: { host: "127.0.0.1", port: 8000, strictPort: true },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  build: { target: "es2022" },
});
