import { headers } from "next/headers";
import { extractClientIp } from "@/lib/rate-limit";

/**
 * IP do request atual (Server Components/Server Actions), já normalizado.
 * O valor nunca é persistido em claro: os serviços públicos o transformam em
 * HMAC antes de tocar o banco.
 */
export async function getRequestIp(): Promise<string> {
  const requestHeaders = await headers();
  return extractClientIp(requestHeaders);
}
