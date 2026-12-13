// Regras do cadastro e do login (sem React) e o envio para o backend.

import { api } from "../../api";
import type { Cliente } from "./useSessao";

export type DadosCadastro = {
    nome: string;
    email: string;
    cpf: string;
    senha: string;
    confirmacao: string;
};

export type CampoCadastro = keyof DadosCadastro;
export type ErrosCadastro = Partial<Record<CampoCadastro, string>>;

export const SENHA_MINIMA = 8;

export const CADASTRO_VAZIO: DadosCadastro = {
    nome: "",
    email: "",
    cpf: "",
    senha: "",
    confirmacao: "",
};

function apenasDigitos(valor: string): string {
    return valor.replace(/\D/g, "");
}

/** Formata enquanto a pessoa digita: 12345678909 → 123.456.789-09 */
export function mascararCpf(valor: string): string {
    const d = apenasDigitos(valor).slice(0, 11);
    let resultado = d.slice(0, 3);
    if (d.length > 3) resultado += "." + d.slice(3, 6);
    if (d.length > 6) resultado += "." + d.slice(6, 9);
    if (d.length > 9) resultado += "-" + d.slice(9);
    return resultado;
}

/** Confere os dois dígitos verificadores do CPF (aceita com ou sem máscara). */
export function validarCpf(cpf: string): boolean {
    const d = apenasDigitos(cpf);
    // Sequências repetidas (111.111.111-11) passam na conta, mas não são CPFs válidos.
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;

    // Dígito n: soma dos n-1 primeiros com pesos decrescentes a partir de n, depois módulo 11.
    const digito = (quantidade: number) => {
        let soma = 0;
        for (let i = 0; i < quantidade; i++) {
            soma += Number(d[i]) * (quantidade + 1 - i);
        }
        const resto = (soma * 10) % 11;
        return resto === 10 ? 0 : resto;
    };

    return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Devolve um erro por campo; objeto vazio significa que está tudo certo. */
export function validarCadastro(dados: DadosCadastro): ErrosCadastro {
    const erros: ErrosCadastro = {};

    if (dados.nome.trim().length < 2) {
        erros.nome = "Informe seu nome.";
    }
    if (!EMAIL_REGEX.test(dados.email.trim())) {
        erros.email = "Informe um e-mail válido.";
    }
    if (!validarCpf(dados.cpf)) {
        erros.cpf = "CPF inválido.";
    }
    if (dados.senha.length < SENHA_MINIMA) {
        erros.senha = `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
    }
    if (dados.confirmacao !== dados.senha || dados.confirmacao === "") {
        erros.confirmacao = "As senhas não conferem.";
    }

    return erros;
}

// ---------- Login ----------

export type DadosLogin = {
    email: string;
    senha: string;
};

export type ErrosLogin = Partial<Record<keyof DadosLogin, string>>;

/** No login só conferimos o formato do e-mail e se a senha foi preenchida (sem tamanho mínimo). */
export function validarLogin(dados: DadosLogin): ErrosLogin {
    const erros: ErrosLogin = {};

    if (!EMAIL_REGEX.test(dados.email.trim())) {
        erros.email = "Informe um e-mail válido.";
    }
    if (dados.senha === "") {
        erros.senha = "Informe sua senha.";
    }

    return erros;
}

/** POST /api/login. Devolve o cliente; senha errada vira erro com a mensagem do servidor. */
export function enviarLogin(dados: DadosLogin): Promise<Cliente> {
    return api<Cliente>("/login", { metodo: "POST", corpo: dados });
}

// ---------- Envio do cadastro ----------

/** POST /api/clientes. A confirmação de senha só existe na tela e não é enviada. */
export function enviarCadastro(dados: DadosCadastro): Promise<Cliente> {
    const { nome, email, cpf, senha } = dados;
    return api<Cliente>("/clientes", { metodo: "POST", corpo: { nome, email, cpf, senha } });
}
