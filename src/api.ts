type Opcoes = {
    metodo?: "GET" | "POST";
    corpo?: unknown;
};

/** Chama o backend e devolve o JSON. Se a resposta não for ok, lança um Error com a mensagem { erro } do servidor. */
export async function api<T>(caminho: string, { metodo = "GET", corpo }: Opcoes = {}): Promise<T> {
    let resposta: Response;
    try {
        resposta = await fetch(`/api${caminho}`, {
            method: metodo,
            headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
    } catch {
        throw new Error("Não foi possível conectar ao servidor.");
    }

    // Com o backend fora do ar o proxy responde sem JSON; nesse caso dados fica null.
    const dados: unknown = await resposta.json().catch(() => null);

    if (!resposta.ok) {
        const mensagem =
            dados && typeof dados === "object" && "erro" in dados && typeof dados.erro === "string"
                ? dados.erro
                : "Não foi possível conectar ao servidor.";
        throw new Error(mensagem);
    }
    return dados as T;
}
