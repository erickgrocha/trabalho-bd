import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { SessaoContext } from "./useSessao";
import type { Cliente, SessaoValor } from "./useSessao";

const STORAGE_KEY = "cliente";

function lerCliente(): Cliente | null {
    try {
        const salvo: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
        if (
            salvo &&
            typeof salvo === "object" &&
            "id" in salvo && typeof salvo.id === "number" &&
            "nome" in salvo && typeof salvo.nome === "string" &&
            "email" in salvo && typeof salvo.email === "string"
        ) {
            return { id: salvo.id, nome: salvo.nome, email: salvo.email };
        }
        return null;
    } catch {
        return null;
    }
}

function salvarCliente(cliente: Cliente | null) {
    try {
        if (cliente) localStorage.setItem(STORAGE_KEY, JSON.stringify(cliente));
        else localStorage.removeItem(STORAGE_KEY);
    } catch {
        // localStorage indisponível: a sessão vale só para esta visita.
    }
}

export function SessaoProvider({ children }: { children: ReactNode }) {
    const [cliente, setCliente] = useState<Cliente | null>(lerCliente);
    const [contaAberta, setContaAberta] = useState(false);

    useEffect(() => {
        salvarCliente(cliente);
    }, [cliente]);

    const entrar = useCallback((novo: Cliente) => setCliente(novo), []);
    const sair = useCallback(() => setCliente(null), []);
    const abrirConta = useCallback(() => setContaAberta(true), []);
    const fecharConta = useCallback(() => setContaAberta(false), []);

    const valor = useMemo<SessaoValor>(
        () => ({ cliente, entrar, sair, contaAberta, abrirConta, fecharConta }),
        [cliente, entrar, sair, contaAberta, abrirConta, fecharConta]
    );

    return <SessaoContext.Provider value={valor}>{children}</SessaoContext.Provider>;
}
