import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSentryConfig(nextConfig, {
  // Sem SENTRY_AUTH_TOKEN/SENTRY_ORG/SENTRY_PROJECT não há upload de sourcemaps
  // (apenas warning no build). O build passa sem segredos configurados.
  sourcemaps: {
    upload: false,
    injectDebugIds: true,
    delete: false,
  },
  // Instrumentação de build-time: com Turbopack/Next 16 o Sentry usa a telemetria
  // do Next.js. Mantém ligado para server functions, middleware e app directory.
  autoInstrument: {
    serverFunctions: true,
    middleware: true,
    appDirectory: true,
  },
});
