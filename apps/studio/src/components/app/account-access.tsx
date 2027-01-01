"use client";

import { createContext, useContext } from "react";

/** Só o que o menu da conta precisa: oferecer "Criar senha" a quem não tem. */
const HasPasswordContext = createContext(true);

export const HasPasswordProvider = HasPasswordContext.Provider;
export const useHasPassword = () => useContext(HasPasswordContext);
