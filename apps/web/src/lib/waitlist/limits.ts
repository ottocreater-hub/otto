import { createRateLimiter } from "@/lib/api/rate-limit";

/**
 * Limites da lista de espera. Em memória de UM processo (mesma limitação da 7.8-1): antes de escalar
 * para mais de uma instância, trocar por contador no banco (item do checklist de deploy).
 */
export const waitlistIpLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });
export const waitlistGlobalLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });
