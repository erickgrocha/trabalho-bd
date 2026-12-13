import { useEffect, useState } from "react";
import { api } from "../api";
import { Button } from "../components/Button/Button";
import { useSessao } from "../components/Cadastro/useSessao";
import type { Cliente } from "../components/Cadastro/useSessao";
import shared from "../components/home/shared.module.css";
import styles from "./MinhaConta.module.css";

type Status = "pendente" | "confirmado" | "entregue" | "cancelado";

type Pedido = {
    id: number;
    data_pedido: string;
    status: Status;
    valor_total: number;
    itens: {
        produto: string;
        plataforma: string | null;
        quantidade: number;
        valor_unitario: number;
    }[];
};

// O resultado guarda de qual cliente ele é: enquanto não bater com o logado, está carregando.
type Resultado = { clienteId: number; pedidos: Pedido[] } | { clienteId: number; erro: string };

const reais = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataHora = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const ROTULO: Record<Status, string> = {
    pendente: "Pendente",
    confirmado: "Confirmado",
    entregue: "Entregue",
    cancelado: "Cancelado",
};

function MeusPedidos({ cliente }: { cliente: Cliente }) {
    const [resultado, setResultado] = useState<Resultado | null>(null);

    useEffect(() => {
        let ativo = true;
        api<Pedido[]>(`/clientes/${cliente.id}/pedidos`)
            .then((pedidos) => ativo && setResultado({ clienteId: cliente.id, pedidos }))
            .catch((err: Error) => ativo && setResultado({ clienteId: cliente.id, erro: err.message }));
        return () => {
            ativo = false;
        };
    }, [cliente.id]);

    if (!resultado || resultado.clienteId !== cliente.id) {
        return <p className={styles.texto}>Carregando pedidos...</p>;
    }
    if ("erro" in resultado) {
        return (
            <p className={styles.erro} role="alert">
                {resultado.erro}
            </p>
        );
    }
    if (resultado.pedidos.length === 0) {
        return (
            <div className={styles.vazio}>
                <p className={styles.texto}>Você ainda não fez nenhum pedido.</p>
                <Button variant="info" to="/jogos">
                    Ver jogos
                </Button>
            </div>
        );
    }

    return (
        <ol className={styles.pedidos}>
            {resultado.pedidos.map((pedido) => (
                <li key={pedido.id} className={styles.pedido}>
                    <div className={styles.topo}>
                        <span className={shared.pf}>Pedido #{pedido.id}</span>
                        <span className={styles.data}>{dataHora(pedido.data_pedido)}</span>
                        <span className={`${styles.status} ${styles[pedido.status]}`}>{ROTULO[pedido.status]}</span>
                    </div>
                    <ul className={styles.itens}>
                        {pedido.itens.map((item, i) => (
                            <li key={i} className={styles.item}>
                                <span>
                                    {item.quantidade}× {item.produto}
                                    {item.plataforma && <span className={styles.plataforma}> · {item.plataforma}</span>}
                                </span>
                                <span>{reais(item.valor_unitario * item.quantidade)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className={styles.total}>
                        <span>Total</span>
                        <strong>{reais(pedido.valor_total)}</strong>
                    </div>
                </li>
            ))}
        </ol>
    );
}

export function MinhaConta() {
    const { cliente, abrirConta } = useSessao();

    return (
        <section className={styles.section}>
            <div className={`${shared.wrap} ${styles.inner}`}>
                <p className={shared.eyebrow}>MINHA CONTA</p>
                {cliente ? (
                    <>
                        <h1 className={shared.title}>{cliente.nome}</h1>
                        <p className={styles.texto}>{cliente.email}</p>
                        <h2 className={styles.subtitulo}>Meus pedidos</h2>
                        <MeusPedidos cliente={cliente} />
                    </>
                ) : (
                    <>
                        <h1 className={shared.title}>Entre na sua conta</h1>
                        <p className={styles.texto}>Para ver seus dados e seus pedidos, entre com seu e-mail e senha.</p>
                        <Button variant="primary" onClick={abrirConta} aria-haspopup="dialog">
                            Entrar
                        </Button>
                    </>
                )}
            </div>
        </section>
    );
}
