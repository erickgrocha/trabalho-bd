import { createContext, useContext } from "react";

export type Cliente = {
    id: number;
    nome: string;
    email: string;
};

export type SessaoValor = {
    cliente: Cliente | null;
    entrar: (cliente: Cliente) => void;
    sair: () => void;
    // O modal de conta é aberto pelo header e também pela página Minha conta.
    contaAberta: boolean;
    abrirConta: () => void;
    fecharConta: () => void;
};

export const SessaoContext = createContext<SessaoValor | null>(null);

export function useSessao(): SessaoValor {
    const valor = useContext(SessaoContext);
    if (!valor) {
        throw new Error("useSessao precisa estar dentro de <SessaoProvider>.");
    }
    return valor;
}

export function primeiroNome(nome: string): string {
    return nome.trim().split(/\s+/)[0];
}
