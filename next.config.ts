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
  // Cabeçalhos estáticos de fallback (inclui respostas de erro do framework).
  // A rota pública /c/* recebe CSP com nonce e 429 no proxy.ts, que também
  // reaplica estes cabeçalhos em toda resposta, inclusive erros e 429.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/c/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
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
