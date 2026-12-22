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
  // Rota pública de coleta: nunca indexar, nunca guardar em cache, nunca
  // permitir embedding e nunca vazar o token como referrer.
  async headers() {
    return [
      {
        source: "/c/:token",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
          },
        ],
      },
    ];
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
