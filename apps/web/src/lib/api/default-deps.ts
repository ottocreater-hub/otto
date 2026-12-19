import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { CreateClient } from "./session";

/** Dependências reais das rotas. Os testes injetam fakes no lugar. Só client do usuário (RLS): sem service role. */
export const createUserClient: CreateClient = createClient;
