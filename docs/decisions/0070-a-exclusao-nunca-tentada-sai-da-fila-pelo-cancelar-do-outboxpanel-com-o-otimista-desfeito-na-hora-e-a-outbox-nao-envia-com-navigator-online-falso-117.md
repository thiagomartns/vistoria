# 0070 — A exclusão nunca tentada sai da fila pelo "Cancelar" do OutboxPanel, com o otimista desfeito na hora, e a outbox não envia com navigator.onLine falso (#117)

- **Status:** Proposto
- **Data:** 2026-12-02

## Contexto

O `OutboxPanel` deixa "cancelar só o que nunca foi tentado" ([UX de sincronização](../architecture/frontend.md#ux-de-sincronização-e-sanjou-ui)), e o frame 6 do #107 manda cancelar a exclusão em Pendências. A [ADR 0039](0039-exclusao-de-vistoria-pela-outbox-marca-otimista-compactacao-por-exclusao-e-delete-decidido-no-envio.md) deixou isso de fora por três motivos:
- O executor (1.2.1) não tira uma transação da fila.
- Offline, ele não roda nada, então uma marca lida no envio deixaria o "Excluindo" até a rede voltar.
- O `WebOnlineDetector` dele diz "online" com a página visível, mesmo sem rede. Assim, a exclusão feita em campo é tentada na hora e nunca fica "nunca tentada".

Cancelar um `PUT` desfaria o registro inteiro, e o rascunho, as transações seguintes e os registros dependentes contam com ele.

## Decisão

**Só a exclusão (`removals`) nunca tentada é cancelável.** O "Cancelar" faz três coisas:
- Grava uma marca por chave, que transforma a transação em no-op quando ela chega à frente.
- Desfaz o otimista na hora, pelo `rollback` sem cascata da transação do TanStack DB.
- Tira a transação da fila do shell. Depois de um reload, o `beforeRetry` não a carrega.

Conferir a tentativa e gravar a marca acontecem sem `await` entre os dois, nos dois lados. A compactação ignora a exclusão cancelada, e a exclusão que já compactou uma escrita deixa de ser cancelável.

**A outbox não envia com `navigator.onLine` falso.** Requisição que não sai não é tentativa.

## Consequências

O "Cancelar" vale em campo, offline, e a compactação passa a valer offline também: some o custo da "primeira escrita offline tentada" da ADR 0039.

Custos aceitos:
- **API interna:** o rollback lê as transações pelo `_state` da collection, uma API interna do TanStack DB (a mesma que o executor usa). As versões exatas e o teste com o executor de verdade seguram uma troca.
- **Outra aba líder:** se a fila é de outra aba, ela só sai do "Excluindo" quando o executor passa pela transação ou quando recarrega.
- **Marcas que sobram:** a marca de uma cancelada que o reload descartou fica no `localStorage` (não é apagada às cegas, porque pode ser da fila de outro usuário do aparelho).
- **Rede falsa:** com `navigator.onLine` verdadeiro e sem rede de fato, a tentativa ainda sai.
