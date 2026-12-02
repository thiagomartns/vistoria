# Arquitetura Frontend — App local-first

## Tese e princípios

O front é um app **local-first** servido por um shell Next.js sem servidor em produção. O .NET é a única fonte de verdade e a única fronteira de segurança. A ousadia está na camada de dados e na UX de sincronização, não no framework.

O contrato de sync (rotas, cabeçalhos, catálogo de erros, prazos e decisões) vive no documento do backend ([Arquitetura Backend — API .NET para app local-first](backend.md)). Este documento descreve como o cliente cumpre esse contrato e **nunca redefine** um status, cabeçalho ou valor. Onde um número aparece aqui, ele vem da seção [Parâmetros compartilhados](backend.md#parâmetros-compartilhados) de lá.

1. **Local antes de remoto.** Toda leitura e escrita da UI acontece contra o banco local. A rede é detalhe de sincronização.
2. **Next como shell, não como backend.** Static export, sem Server Components com dados, Server Actions, rotas de API ou middleware.
3. **.NET é a autoridade.** O cliente valida para UX; o servidor valida para valer.
4. **Contrato gerado, não escrito.** `models`, schemas Zod e a union `ProblemType` saem do OpenAPI do .NET.
5. **Reação pelo `type` do erro, nunca pelo status.** Cada `type` do catálogo tem uma reação, e o `switch` é exaustivo.
6. **Rascunho é entidade.** Formulário profundo é um registro local com ciclo de vida.
7. **Estado de sync é linguagem visual.** O usuário sempre sabe o que está só no aparelho, o que está subindo e o que precisa dele.
8. **Ousar em uma camada, ser chato nas outras.**

## Visão geral

> Diagrama: camadas do front até o .NET · leitura local, escrita via outbox (disponível na versão original do documento)

A tela nunca espera a rede: lê do banco local e escreve na outbox. O sync empurra a outbox para o .NET e puxa de volta o que mudou, sempre pela camada de services.

## Stack

O risco está concentrado numa peça: TanStack DB, ainda em release candidate da 1.0 (#161). Todo o resto é maduro ou nativo do navegador.

| Camada | Escolha | Risco | Observação |
| --- | --- | --- | --- |
| Shell / roteamento | Next.js 16, App Router, static export | Baixo | Sem servidor Next em produção |
| UI | Sanjou UI sobre Radix + Tailwind CSS 4 | Baixo | Componentes de sync são do app, feitos com primitivos do Sanjou ([ADR 0020](../decisions/0020-componentes-que-faltam-no-sanjou-ficam-no-app.md)) |
| Dados locais | TanStack DB + `@tanstack/offline-transactions` | **Médio** | 1.0 RC; isolado em `services/` |
| Sync | Delta + outbox sobre a REST do .NET | Médio | Sem infraestrutura extra |
| Formulários | react-hook-form + Zod, com o `Form` do Sanjou | Baixo | Zod gerado do contrato ([ADR 0023](../decisions/0023-formularios-com-react-hook-form.md)) |
| Contrato | `@hey-api/openapi-ts` | Baixo | Tipos, client, Zod e `ProblemType` |
| Coordenação entre abas | Web Locks API + `BroadcastChannel` | Baixo | Nativo do navegador |
| PWA | Serwist | Baixo | `serwist build` depois do `next build`, sobre o `out/` ([ADR 0032](../decisions/0032-serwist-pelo-cli-sobre-o-static-export-build-com-turbopack.md)) |
| Compilação | React Compiler | Baixo | Sem `useMemo`/`useCallback` manuais |
| Lint / format | Oxlint + Oxfmt | Baixo | Reversível |
| Testes | Vitest + Playwright | Baixo | Playwright simula rede cortada e várias abas |

Um sync engine dedicado (PowerSync) está fora do escopo; só volta à mesa se o spike 2 mostrar que o delta via REST não dá conta. O spike 2 mostrou que dá: 10 mil vistorias chegam pelo delta em 21 s no celular, e o que passou da meta foi a leitura do banco local, não o delta ([ADR 0047](../decisions/0047-lista-de-vistorias-em-paginas-de-50-e-pull-lendo-a-store-por-chave-pela-ordem-do-rowversion-resultado-do-spike-2-134.md)).

## Contrato .NET → TypeScript

O documento OpenAPI 3.1 do .NET (`apps/api/openapi.json`, o mesmo servido em `/openapi/v1.json`) gera `models`, schemas Zod, o client HTTP e a union `ProblemType`. Nenhum DTO ou tipo de erro é escrito à mão no front.

**O que o front recebe do contrato**

- Funções com o nome do `operationId`: `getInspection`, `upsertInspection`, `deleteInspection`, `syncInspections`, os equivalentes de `clients`, `properties` e `templates`, e `signUp`, `signIn`, `refreshToken`, `signOut`.
- `ProblemType` como union TypeScript. O tratamento de erro faz `switch` exaustivo sobre ela: um `type` novo no backend quebra o build até ganhar uma reação.
- `version` em base64 nos DTOs, igual ao `ETag` sem aspas.
- Erros por campo com o caminho JSON em camelCase (`rooms[2].items[4].condition`). O react-hook-form usa `rooms.2.items.4.condition`: uma função única, com teste, converte entre os dois ([ADR 0023](../decisions/0023-formularios-com-react-hook-form.md)).

**No front**

- `pnpm gen:api` lê o `apps/api/openapi.json` commitado e roda o gerador, sem precisar da API rodando (nem no CI). A saída (`src/shared/api/generated/`) é commitada, para o diff do contrato aparecer no PR. O CI falha se ela estiver desatualizada.
- O gerador fica em `scripts/gen-api/`, com `@hey-api/openapi-ts` e TypeScript 6 fixados: ele usa a API JS do compilador, que o TypeScript 7 do web não expõe. O código gerado passa pelo `tsc` do web, mas não pelo Oxlint nem pelo Oxfmt.
- `shared/api/client.ts` configura o client gerado: URL da API em `NEXT_PUBLIC_API_URL` (vazia em produção, mesma origem; `http://localhost:8080` por padrão no `next dev`), `Authorization` em toda chamada, com o access token lido da memória, e `credentials: 'include'` só nas chamadas a `/auth/*` (necessário em dev, onde front e API estão em portas diferentes). `readFailure` transforma a falha de uma chamada em `ProblemDetails` validado pelo Zod gerado, falha de rede ou resposta ilegível. O Zod gerado aceita data com fuso (`dates.offset`), porque a API serializa `DateTimeOffset` com `+00:00`, não com `Z`.
- `If-Match` e `Idempotency-Key` são definidos só pela outbox, nunca por componente ou hook.

**Fronteira entre gerado e escrito à mão**

| Camada | Origem | Exemplo |
| --- | --- | --- |
| models | Gerado | `InspectionDto`, `RoomDto`, `InspectionItemDto`, `SyncPageDto` |
| schemas (servidor) | Gerado | `zInspectionDto` |
| schemas (UI) | Escrito, estendendo o gerado | `roomStepSchema` (avançar de ambiente) e `completeInspectionSchema` (concluir) |
| erros | Gerado + escrito | `ProblemType` gerado; `handleProblem()` escrito, com `switch` exaustivo |
| services | Escrito, usando o client gerado | Mapeia DTO ↔ registro local |

## Camada de dados local-first

Uma collection por entidade, persistida no aparelho, é a única fonte de leitura da UI. Escritas são aplicadas na hora (otimistas), gravadas na outbox e confirmadas ou revertidas pelo .NET.

> Diagrama: caminho de uma escrita · 3 resultados principais (disponível na versão original do documento)

O caminho feliz é invisível para o usuário. A tabela de reações abaixo cobre todos os outros resultados.

### Leitura (pull)

- Antes do delta, a leitura por id ([ADR 0038](../decisions/0038-escopo-do-m3-leitura-por-id-conflito-de-cadastro-e-exclusao.md)): abrir `/inspections/edit?id=`, `/clients/edit?id=` ou `/properties/edit?id=` com um id que não está no banco local e com rede busca por `getInspection`, `getClient` ou `getProperty`. A resposta vira a `serverShadow`, com a `version`, como depois de um envio aceito; a vistoria traz o imóvel e o cliente que faltarem, gravados do pai para o filho, e um pai que falha não segura o filho. Registro com pendência (na fila ou em rascunho) nunca é pedido nem sobrescrito, nem por uma escrita feita durante o `GET`. Sem rede, a tela explica que é preciso abrir uma vez com rede e busca de novo quando a rede volta; 404 cai em "remover local" e mostra "não existe ou foi excluído"; outra falha mostra "Tentar de novo", e o `unauthorized` renova a sessão e repete o `GET`, como na outbox; com o refresh recusado, a sessão expira (`shared/sync/fetch.ts`, [ADR 0045](../decisions/0045-o-unauthorized-se-renova-no-client-que-reenvia-a-mesma-requisicao-refresh-sem-resposta-nao-expira-a-sessao-token-renovado-de-outro-usuario-nao-vale.md)). Com o delta (M4), esse `GET` fica para o link aberto antes do primeiro pull completo da entidade e para a marca de um registro que o pull pulou ([ADR 0041](../decisions/0041-o-pull-nao-toca-registro-com-pendencia.md)). Depois do primeiro pull completo, um id que o aparelho não tem mostra "não existe ou foi excluído" sem `GET`, inclusive o imóvel e o cliente da vistoria ([ADR 0043](../decisions/0043-rascunho-limpo-nao-segura-o-pull-e-o-resync-varre-no-fim.md)).
- Um laço de pull por entidade (`syncInspections`, `syncClients`, `syncProperties`, `syncTemplates`), cada um com seu cursor no banco local do usuário, repetido enquanto `hasMore` for verdadeiro, na ordem de dependência (cliente, imóvel, roteiro e só então vistoria, que nasce de um roteiro). Um laço que não chega ao fim para o ciclo. Cada página é gravada em ordem: os registros, as marcas e por último o cursor ([ADR 0042](../decisions/0042-pull-grava-a-pagina-antes-do-cursor-e-reaplica-sem-efeito.md)). Se o pull cair no meio, retoma da última página aplicada, e a página que caiu antes do cursor volta e é reaplicada sem efeito (`shared/sync/pull.ts`). Os roteiros entraram no M5 (#172), antes das telas deles: a collection, o laço do pull e o `upsertTemplate` na outbox única.
- `items` fazem upsert do agregado inteiro (vistoria + ambientes + itens); `deletedIds` removem do banco local, com o rascunho limpo do registro.
- Gatilhos (`shared/sync/pull-triggers.ts`), só com a sessão ativa do dono: abrir o app ou a sessão voltar, voltar a rede, a cada intervalo de pull com o app visível, logo depois que a outbox esvazia e quando um rascunho sai do aparelho. Um ciclo por vez: gatilhos durante um ciclo viram um ciclo só, depois dele. Falha de rede tenta de novo no próximo gatilho; `unauthorized` renova a sessão e repete a página, como na outbox, e só expira a sessão com o refresh recusado.
- **O pull não toca registro com pendência** ([ADR 0041](../decisions/0041-o-pull-nao-toca-registro-com-pendencia.md)). Pendência é uma transação do registro na fila (inclusive a que está em voo e a exclusão, com `deleting`) ou um rascunho (`rejected`, `conflict`, ou `draft` com algo a enviar). Com pendência, o pull não grava os `items`, não aplica os `deletedIds` e não muda a store confirmada, que é a `serverShadow`. A base do merge continua a versão sobre a qual a edição foi feita, e quem reconcilia é o 412 ou o 410 do envio. A pendência é conferida ao aplicar a página, e não quando a requisição saiu, então uma escrita feita durante o pull vence. A fila se lê da camada otimista da collection (`$hasPendingWrites`) e da outbox (`peekOutbox`, que guarda a transação em voo: na collection IndexedDB, a camada otimista solta o `$hasPendingWrites` com o envio no ar), lida logo antes da conferência, sem `await` entre a conferência e a gravação ([ADR 0042](../decisions/0042-pull-grava-a-pagina-antes-do-cursor-e-reaplica-sem-efeito.md), [ADR 0044](../decisions/0044-o-pull-nao-aplica-resposta-mais-velha-que-o-aparelho-e-a-fila-conta-como-pendencia.md)). As props virtuais que o TanStack DB põe em toda linha lida (`$hasPendingWrites` e afins) nunca saem da memória: nem para o rascunho, nem para a fila, nem para a store confirmada (`shared/db/virtual-props.ts`). O TanStack DB prefere a prop que a linha já traz à que ele calcula, então uma `$hasPendingWrites: true` copiada da linha otimista de uma vistoria criada offline a deixava com pendência para sempre (#211); a collection por id também a tira ao ler, e a linha gravada assim por uma versão anterior entra limpa e é regravada no próximo pull. Também conta como pendência o registro que a store confirmada mudou com a resposta em voo: a página e o `GET` por id têm o servidor da hora em que ele os leu, e aplicá-los depois de um envio daqui confirmado voltaria a versão (ADR 0044). Na página, isso é o item mais velho que a store, pelo rowversion da `version`, e a store é lida só nos ids da página (`readConfirmed`); a outbox também lê só o registro do envio ([ADR 0047](../decisions/0047-lista-de-vistorias-em-paginas-de-50-e-pull-lendo-a-store-por-chave-pela-ordem-do-rowversion-resultado-do-spike-2-134.md)). A vistoria em andamento tem rascunho `draft` até concluir. Um rascunho `draft` com os valores do registro, sem transação na fila, não é pendência ([ADR 0043](../decisions/0043-rascunho-limpo-nao-segura-o-pull-e-o-resync-varre-no-fim.md)): o pull grava a versão nova e refaz o rascunho por cima dela (`rebaseDraft`, com o mesmo passo), e a tela de campo aberta recarrega, mantendo o que a pessoa marcou e ainda não chegou ao rascunho (casado pelo id do item). Com algo a enviar, o que outro aparelho gravou chega pelo 412 do próximo envio, como no M3.
- **Marca do registro pulado.** O cursor passa do registro pulado, então ele ganha, na mesma transação, uma marca (entidade e id, sem a versão). No começo de cada ciclo de pull, a marca de um registro que já não tem pendência é resolvida pelo `GET` por id (`refetchById`, `shared/sync/fetch.ts`), com a mesma regra: se o registro voltou a ter pendência, a resposta é descartada e a marca fica. O 404 remove o registro local, e sem rede a marca fica para o próximo ciclo. Descartar um rascunho dispara um ciclo. Assim uma pendência que some sem envio (rascunho descartado, transação descartada) não deixa o registro velho até a próxima mudança no servidor.
- **Eco da própria escrita.** Um item com a mesma `version` da store confirmada não regrava o registro nem toca o rascunho (`rebasedAt`).
- `cursor-expired` ou `invalid-cursor` → resync completo da entidade ([ADR 0043](../decisions/0043-rascunho-limpo-nao-segura-o-pull-e-o-resync-varre-no-fim.md)): zera o cursor, marca o resync em curso e puxa do zero, gravando por cima do que o aparelho tem. Só no fim apaga o que não veio (o primeiro sync só traz registros vivos), exceto os registros com pendência e os que a store confirmada ganhou ou mudou depois do começo do resync (um envio daqui confirmado no meio dele, [ADR 0044](../decisions/0044-o-pull-nao-aplica-resposta-mais-velha-que-o-aparelho-e-a-fila-conta-como-pendencia.md)), que ganham a marca e seguem com a base que tinham. Se cair no meio, o ciclo seguinte recomeça do zero, e a collection nunca fica vazia. Um segundo cursor recusado no mesmo laço para o ciclo, sem laço.
- Revisão do laço ([ADR 0068](../decisions/0068-o-laudo-da-concluida-le-a-copia-do-imovel-e-do-cliente-feita-na-conclusao-e-o-pull-refaz-uma-vez-o-laco-das-vistorias-234.md)) → o mesmo resync, uma vez. Cada laço (`PullEntity`) tem uma `revision`, que sobe quando o registro local passa a guardar um campo novo do DTO; o cursor grava a revisão do laço que o levou do zero ao fim. Um cursor de revisão menor (o de um build que descartava o campo) começa o resync, e nele o item com a mesma `version` da store também é regravado, porque o aparelho o tem sem o campo. A revisão só é gravada no fim, então um resync que cai no meio recomeça. As vistorias estão na revisão 2, com o `completedSnapshot` (#234); o `LOCAL_DB_VERSION` não sobe.

### Escrita (push)

- Cada mudança vira uma transação na outbox: o agregado completo (vistoria com todos os ambientes e itens), a `baseVersion` e uma `Idempotency-Key` (UUID v7) gerada ao enfileirar.
- `baseVersion` nula (registro criado offline) → `PUT` sem `If-Match`. Caso contrário, `If-Match: "<baseVersion>"`.
- Transações do mesmo registro que **nunca foram enviadas** são compactadas na mais recente; uma exclusão mais nova do registro leva todas as de antes dela ([ADR 0039](../decisions/0039-exclusao-de-vistoria-pela-outbox-marca-otimista-compactacao-por-exclusao-e-delete-decidido-no-envio.md)). Uma transação que já teve uma tentativa nunca é compactada, porque pode ter sido aplicada. A tentativa conta do início do envio: a marca é gravada antes da requisição sair, porque o `retryCount` do executor só sobe depois de uma falha (uma aba fechada no meio do envio volta com 0). Como o executor não deixa tirar uma transação da fila, a compactação acontece quando a mais antiga chega à frente: ela termina sem rede, e a mais nova, que leva o registro inteiro, sai no lugar dela.
- Uma transação por vez, na ordem de criação, numa fila só para todas as entidades: a dependência entre registros (cliente antes do imóvel, roteiro antes da vistoria) vem da ordem. Recusado o registro pai, o filho volta com erro no campo e vira rascunho ([ADR 0034](../decisions/0034-outbox-serial-uma-transacao-por-vez-na-ordem-de-criacao.md)).
- Sucesso: a `version` da resposta vira a `serverShadow` e a `baseVersion` da próxima transação daquele registro. A `serverShadow` é a store confirmada: o envio (2xx, `current` adotado) e o `GET` por id a mudam, e o pull só a muda em registro sem pendência.
- Exclusão (só de vistoria em andamento): `deleteInspection` com `If-Match`; 204 é sucesso mesmo se ela já tinha sumido ([ADR 0039](../decisions/0039-exclusao-de-vistoria-pela-outbox-marca-otimista-compactacao-por-exclusao-e-delete-decidido-no-envio.md)). Ela entra na fila atrás do que já estava lá, e o rascunho é descartado. Não é otimista: a vistoria que o servidor tem fica marcada com `deleting` (um campo local, fora de qualquer corpo), aparece "Excluindo" na lista e só leitura na tela de campo, e só sai do banco local no 204, para que um conflito no `DELETE` a encontre onde estava. O `DELETE` se decide no envio, pela store confirmada: sai com `If-Match` da versão dela, ou não sai nada quando o servidor nunca aceitou a vistoria (criada offline e nunca enviada, que some da tela na hora). Com a exclusão na fila, nada mais daquela vistoria vai para a fila, e um `PUT` anterior que volta com `version-conflict` ou `deleted` sai dela sem merge reenviado: o reenvio sairia depois do `DELETE`. Uma escrita já tentada sai antes do `DELETE`, com a mesma chave.
- Cancelar: a exclusão que nunca foi tentada sai da fila pelo "Cancelar" do `OutboxPanel` ([ADR 0070](../decisions/0070-a-exclusao-nunca-tentada-sai-da-fila-pelo-cancelar-do-outboxpanel-com-o-otimista-desfeito-na-hora-e-a-outbox-nao-envia-com-navigator-online-falso-117.md)); a escrita (`PUT`) não, porque o rascunho, as transações seguintes e outros registros contam com ela. Uma marca por chave transforma a transação em no-op quando ela chega à frente, o otimista sai na hora (o "Excluindo" some, ou a vistoria criada offline reaparece), a fila do shell deixa de mostrá-la e um reload não a carrega. A compactação não conta a exclusão cancelada, e a exclusão que já compactou uma escrita deixa de ser cancelável.
- Com `navigator.onLine` falso, a outbox não envia, nem com a página visível (o detector do pacote diria "online"): requisição que não sai não é tentativa, então a escrita feita offline continua compactável e a exclusão, cancelável ([ADR 0070](../decisions/0070-a-exclusao-nunca-tentada-sai-da-fila-pelo-cancelar-do-outboxpanel-com-o-otimista-desfeito-na-hora-e-a-outbox-nao-envia-com-navigator-online-falso-117.md)).
- Concluir é um `PUT` com `status: completed`. Na UI, a vistoria fica só leitura assim que o usuário conclui, antes mesmo da confirmação do servidor, e o rascunho sai. O 2xx traz o `completedAt`, o `completedBy` e o `completedSnapshot` (o imóvel e o cliente da conclusão, [ADR 0068](../decisions/0068-o-laudo-da-concluida-le-a-copia-do-imovel-e-do-cliente-feita-na-conclusao-e-o-pull-refaz-uma-vez-o-laco-das-vistorias-234.md)), que ficam no registro local fora do corpo do `PUT` ([ADR 0050](../decisions/0050-a-vistoria-local-guarda-o-completedat-do-servidor-fora-do-corpo-do-put-a-conclusao-encerra-o-rascunho-e-a-conclusao-recusada-volta-para-inprogress-179.md), [ADR 0053](../decisions/0053-a-autoria-da-conclusao-e-gravada-pelo-servidor-com-o-nome-copiado-e-as-concluidas-de-antes-ganham-a-do-dono-183.md)): o `PUT` seguinte nunca os leva.

### Consulta do CEP

O formulário de imóvel preenche o endereço pelo CEP (#185, [ADR 0067](../decisions/0067-o-endereco-pelo-cep-vem-da-nossa-api-pelo-viacep-com-a-brasilapi-de-reserva-com-cache-em-memoria-o-type-upstream-unavailable-e-a-consulta-fora-da-outbox-185.md)). É a única chamada da UI que não lê nem escreve no banco local: uma leitura de ajuda, que não passa pela outbox e não fica no aparelho (`features/properties/services/zip-code.ts`, pelo `getAddressByZipCode`). Ela sai quando a pessoa completa os 8 dígitos do CEP, com rede; abrir um imóvel não consulta, e offline nada acontece. A resposta troca Rua, Bairro, Cidade e UF que a pessoa não digitou nesta tela: os vazios, os que a consulta anterior pôs e os que vieram do registro, sem ninguém mexer. Na edição, trocar o CEP troca o endereço, e o que o CEP novo não traz (a rua e o bairro do CEP geral de uma cidade) fica vazio. A resposta põe o foco no Número (na Rua, se ela ficou vazia) quando ele ainda está no CEP. A resposta de um CEP que já mudou é descartada. O "não encontrado" e a falha só mostram uma dica sob o campo, que não impede salvar (`useZipCodeLookup`).

### Reação aos erros

A reação é escolhida pelo `type`, conforme o [catálogo do backend](backend.md#catálogo-de-erros), por `handleProblem` (`shared/api/problems.ts`). O `type` chega como URN (`urn:vistoria:problem:locked`); as tabelas abaixo usam só o slug. Falha de rede (sem resposta) e resposta que não é um `ProblemDetails` do contrato (como o HTML de um 502 do proxy) entram no primeiro grupo: a API não chegou a decidir nada, e descartar perderia o registro.

| Grupo | `type` | O que a outbox faz |
| --- | --- | --- |
| Tentar de novo | `internal`, `rate-limited`, `idempotency-in-progress`, `upstream-unavailable`, falha de rede, resposta sem `ProblemDetails` | Backoff (ou `Retry-After`) com a **mesma** chave; o `upstream-unavailable` só vem da consulta do CEP, que não passa pela outbox nem tenta de novo sozinha |
| Renovar sessão | `unauthorized` | Pausa a fila, refresh em aba única, retoma com a mesma chave ([ADR 0045](../decisions/0045-o-unauthorized-se-renova-no-client-que-reenvia-a-mesma-requisicao-refresh-sem-resposta-nao-expira-a-sessao-token-renovado-de-outro-usuario-nao-vale.md)) |
| Decisão do usuário | `version-conflict` (409 ou 412), `deleted` | Marca conflito e abre o `ConflictResolver` |
| Aceitar o servidor | `locked` | Descarta a transação, adota `current` (no `PUT` e no `DELETE`), tira o rascunho e avisa num toast que a vistoria foi concluída em outro aparelho, a menos que o `current` seja o que este aparelho enviou (`shared/sync/notices.ts`, mostrado pelo shell) |
| Voltar ao rascunho | `validation` | Status `rejected`, erros nos campos |
| Descartar e avisar | `forbidden` | Remove a transação, reverte o otimista, avisa |
| Bug | `idempotency-key-reused`, `precondition-required`, `unsupported-request` | Registra, descarta, mostra erro genérico |
| Resync | `cursor-expired`, `invalid-cursor` | Resync completo da entidade (pull) |
| Remover local | `not-found` | Remove o registro do banco local (só ocorre em `GET`) |
| Credencial inválida | `invalid-credentials` | Não passa pela outbox (só ocorre no `signIn`): o formulário mostra "E-mail ou senha incorretos." e não tenta refresh ([ADR 0027](../decisions/0027-credencial-invalida-com-type-proprio-invalid-credentials-complementando-o-adr-0018.md)) |

Transação que falha sem sucesso além do prazo de "travada" ganha destaque no `OutboxPanel`, mas continua tentando.

### Conflito

1. **Escrita própria.** Antes de qualquer merge, compara `current` (sem `version` e datas) com o corpo enviado. Se forem iguais, era a própria escrita cuja resposta se perdeu: é sucesso, e o front adota `current.version`.
2. **Merge de três vias** por campo, e por item via `Id`: base = `serverShadow` (a versão sobre a qual a edição foi feita, que o pull não troca enquanto há pendência), local = rascunho, servidor = `current`. Campo que só um lado mudou é aceito automaticamente. Campo que os dois mudaram para valores diferentes vai para o `ConflictResolver`.
3. **Reenvio.** Resolvido o merge, o `current` vai para a store confirmada e nasce uma transação nova: `baseVersion = current.version` e **`Idempotency-Key` nova**, porque o corpo mudou (reusar a chave daria `idempotency-key-reused`). O "local" do merge é o mais novo do aparelho, não o corpo da transação que deu conflito: o rascunho do formulário profundo ou a camada otimista, que tem a transação mais nova da fila. Assim a transação do merge compacta as do mesmo registro que estavam atrás, que levariam a versão nova sem o que veio do servidor. Merge igual ao servidor não sai: só adota o `current`. Com colisão, nada é adotado nem reenviado; a pessoa decide. Na tela de campo aberta, o formulário recarrega com o merge (`rebasedAt`).

   **Resolver.** Com colisão, a tela de campo mostra o aviso e "Resolver conflito" e segue editável, mas o que a pessoa marca fica só no rascunho: enfileirar levaria a versão de antes do conflito. O `ConflictResolver` (`/inspections/conflict?id=`) refaz o merge com o rascunho de agora e mostra só o que colidiu, por ambiente e item, com "meu" ou "servidor" por campo (ambiente ou item removido de um lado e alterado do outro é um campo só). Enviar a resolução grava o `current` na store confirmada, põe o registro escolhido numa transação nova (chave nova, `If-Match` com a `current.version`) e tira o rascunho de `conflict` (`rebasedAt`); tudo igual ao servidor só adota o `current`. A lista (`SyncBadge` "conflito") e o `OutboxPanel` ("Ação necessária", com "Resolver") também levam ao resolver.

4. **`deleted`.** "Excluído em outro aparelho": o usuário escolhe recriar (novo `Id`, mesmos dados) ou descartar ([ADR 0040](../decisions/0040-conflitos-da-exclusao-tipo-no-rascunho-current-adotado-no-412-e-recriar-com-ids-novos.md)). O rascunho fica em conflito do tipo `deleted`, com o local mais novo, a base e o `deletedAt`; a tela de campo segue editável, só no rascunho, como no tipo edição. Recriar põe a vistoria na fila com ids novos também nos ambientes e itens (os da excluída continuam usados no servidor), sem `If-Match`, e leva o rascunho com o passo para ela. Descartar tira a vistoria da store e o rascunho, sem requisição. Um 410 de uma vistoria que já saiu do aparelho só sai da fila.
5. **Conflito num `DELETE`.** "Foi alterado depois que você abriu. Excluir mesmo assim?" O `current` vai para a store confirmada já na resposta, e o rascunho fica em conflito do tipo `removal`: o Dialog abre sobre a tela de campo só leitura, com o que o servidor tem. Confirmado, a exclusão volta para a fila como nova (chave nova, `If-Match` com `current.version`). "Cancelar" só tira o conflito, e a vistoria volta a ser editável; o × sai sem decidir.

Na vistoria (`inspections.merge.ts`), ambientes e itens se casam pelo `Id`. O que foi incluído de um lado entra. O que foi removido de um lado e ficou intocado do outro sai. O que foi removido de um lado e editado do outro colide, e o registro mesclado segue o local até a escolha. Um ambiente removido de um lado e mudado do outro, mesmo que só num item, é uma colisão só, no ambiente. A `position` nunca colide: vale o local, a lista é ordenada pela posição mesclada (no empate, primeiro a ordem do servidor) e renumerada de 0 a n−1. Mudar de posição porque um vizinho saiu não conta como edição.

Cliente, imóvel e roteiro seguem os mesmos passos, com o merge plano por campo (sem itens) e o mesmo `ConflictResolver` ([ADR 0038](../decisions/0038-escopo-do-m3-leitura-por-id-conflito-de-cadastro-e-exclusao.md)), em `/clients/conflict?id=`, `/properties/conflict?id=` e `/templates/conflict?id=`, com os campos em disputa num grupo só. No roteiro, os ambientes são um campo só: com os dois lados mudando os ambientes, escolhe-se a lista inteira de um lado, resumida no resolver ([ADR 0057](../decisions/0057-o-editor-de-roteiro-reordena-com-o-dnd-kit-pela-alca-e-pelo-teclado-e-o-conflito-de-roteiro-fica-no-merge-plano-com-os-ambientes-como-um-campo-so-173.md)). Com colisão, o formulário mostra o aviso e "Resolver conflito"; salvar nele grava só no rascunho, que segue em conflito e é o local do merge refeito no resolver, e leva a ele.

Regras de negócio do agregado (como exigir condição em todos os itens para concluir) são reavaliadas pelo .NET no reenvio, nunca só no cliente.

## Formulários profundos

Todo formulário profundo é um registro na collection `drafts`, salvo a cada alteração. Fechar a aba, perder a rede ou trocar de tela nunca perde input.

> Diagrama: ciclo de vida do rascunho · 7 estados (disponível na versão original do documento)

O formulário segue editável com transações na fila: cada edição vira transação pelas regras da [Escrita (push)](#escrita-push), compactada ou encadeada. Ele só fica só leitura enquanto uma requisição do registro está em voo e depois de concluir ([ADR 0021](../decisions/0021-formulario-editavel-com-transacao-na-fila.md)). Rejeição (`validation`) volta ao rascunho; conflito (`version-conflict`) e exclusão remota (`deleted`) pedem uma decisão e voltam à fila como transação nova.

**Registro de rascunho**

| Campo | Para que serve |
| --- | --- |
| `id` | UUID v7 gerado no cliente |
| `entity`, `entityId` | Qual agregado o rascunho cria ou edita |
| `data` | Valores do formulário, no formato do schema da UI |
| `step` | Etapa atual do stepper (o ambiente aberto na tela de campo) |
| `baseVersion` | Versão do servidor quando a edição começou; nula em criação |
| `status` | `draft`, `pending`, `conflict`, `rejected` |
| `errors` | Erros por campo vindos de `validation` |
| `conflict` | `current` do servidor, a `serverShadow` que serviu de base e as colisões (campo, ambiente e item) |
| `rebasedAt` | Quando um merge sem colisão regravou `data`: a tela aberta recarrega o formulário |
| `updatedAt` | Para o `DraftResume` |

**Regras**

- O formulário (react-hook-form) é hidratado do rascunho com `reset`; cada mudança, lida com `useWatch`, persiste com debounce curto. Nunca `watch()` no render (React Compiler).
- Um passo do stepper por ambiente. Validação em duas camadas: `roomStepSchema` para avançar de ambiente, `completeInspectionSchema` para concluir.
- **Concluir.** No último ambiente, Próximo vira "Concluir vistoria". Ele confere o `completeInspectionSchema` com as chaves no caminho do backend e as mensagens do .NET: com algo faltando, marca os chips, abre o ambiente do primeiro erro e mostra "Faltam itens para concluir", sem enfileirar nada. Sem nada faltando, confirma no Dialog e põe a conclusão na fila. Concluída (também com a conclusão na fila), a tela fica só leitura, sem o "···", com o aviso da conclusão (confirmada, "Vistoria concluída por Thiago Martins em 19/10/2026 às 14:32"); a recusa da conclusão volta ao rascunho já em andamento, para a pessoa corrigir e concluir de novo ([ADR 0050](../decisions/0050-a-vistoria-local-guarda-o-completedat-do-servidor-fora-do-corpo-do-put-a-conclusao-encerra-o-rascunho-e-a-conclusao-recusada-volta-para-inprogress-179.md)).
- Ambientes e itens têm `Id` UUID v7 do cliente. O que é removido no formulário é simplesmente omitido no `PUT`; o .NET marca como excluído.
- **Estrutura na tela de campo** ([ADR 0058](../decisions/0058-a-tela-de-campo-edita-a-estrutura-no-formulario-ids-em-roomid-itemid-position-do-indice-itens-num-modo-de-edicao-por-ambiente-e-ambientes-num-sheet-a-fila-espera-nomes-validos-o-recarregar-com-a-tela-aberta-vira-merge-de-tres-vias-171.md)): o formulário tem os ambientes e os itens na ordem da tela, com os ids em `roomId` e `itemId`, o nome, a condição e a observação; o registro sai da lista do formulário, com a `position` do índice, e o que a tela não edita (a observação do ambiente, a cópia da saída) vem do registro pelo id. "Adicionar item" e "Editar itens" abrem os itens do ambiente em edição (nome, alça e lixeira, "Pronto"); "Editar ambientes", no "···", abre o `Sheet` dos ambientes, e remover um com itens pede confirmação. Os limites do contrato (40 ambientes, 60 itens, nomes de 1 a 60) desabilitam os botões e marcam o nome; com um nome errado, "Pronto" e Próximo não saem da edição, o rascunho grava e a fila espera. Uma versão nova com a tela aberta recarrega o formulário pelo merge de três vias (base = os valores salvos, local = os da tela, servidor = a versão nova), e o que saiu nela sai com a marcação (ADR 0043).
- **Editor de roteiro** (`/templates/edit`, formulário plano com listas): ambientes e itens são `useFieldArray` do react-hook-form, com os ids em `roomId` e `itemId` (o `id` é a chave do `useFieldArray`). No desktop, dois painéis; no celular, dois níveis na mesma rota, e o "Voltar" do cabeçalho (`onBack` do `PageHeader`) volta aos ambientes sem navegar nem perder nada. A ordem muda arrastando pela alça ou pelo teclado, com o dnd-kit, e a `position` sai do índice ao salvar ([ADR 0057](../decisions/0057-o-editor-de-roteiro-reordena-com-o-dnd-kit-pela-alca-e-pelo-teclado-e-o-conflito-de-roteiro-fica-no-merge-plano-com-os-ambientes-como-um-campo-so-173.md)). A recusa marca o ambiente do erro na lista ("· 1 correção"), e a validação no aparelho abre o primeiro ambiente com erro.
- Na saída, `referenceCondition` e `referenceNotes` aparecem ao lado de cada item, somente leitura. A saída nasce na Nova vistoria a partir de uma entrada concluída do imóvel que o aparelho tem (pelo resumo, com a fila por cima; a mais recente vem escolhida): ambientes e itens com ids novos, a cópia em cada item e `condition` nula. A referência e a cópia só existem no registro quando há uma, como o `completedAt` ([ADR 0052](../decisions/0052-a-saida-guarda-a-referencia-e-as-copias-no-registro-local-so-quando-existem-e-a-nova-vistoria-oferece-as-entradas-pelo-resumo-com-a-fila-por-cima-170.md)); o servidor as grava na criação e as ignora depois ([ADR 0051](../decisions/0051-kind-referencia-e-copias-da-saida-sao-da-criacao-o-put-de-atualizacao-os-ignora-169.md)). A entrada que já tem saída no aparelho, confirmada ou na fila, diz "· já tem saída" no Select, a escolhida por padrão é a mais recente sem saída, e começar outra saída dela pede confirmação: as saídas do imóvel saem do resumo e são lidas inteiras por id, porque o resumo não guarda a referência, e a regra fica no aparelho, como aviso ([ADR 0059](../decisions/0059-a-entrada-com-saida-se-descobre-pelas-saidas-do-imovel-lidas-por-id-sem-mudar-o-resumo-e-comecar-outra-saida-pede-confirmacao-184.md)). Na entrada, o imóvel que já tem uma entrada em andamento no aparelho (o resumo com a fila por cima e os rascunhos, como o histórico do imóvel) mostra um aviso com o início dela e o link para a tela de campo, e começar outra entrada pede confirmação, pela mesma regra: avisa e não bloqueia, porque offline dois aparelhos podem criar uma entrada cada um sem se ver (#235).
- Formulário sem mudança não gera transação: só um formulário sujo vai para a fila. No formulário plano, sujo é o que difere do registro de agora, campo a campo, e não o `formState.isDirty`: o reset do `values` quando o pull muda o registro com a tela aberta zera o `isDirty` e mantém o que a pessoa digitou ([ADR 0044](../decisions/0044-o-pull-nao-aplica-resposta-mais-velha-que-o-aparelho-e-a-fila-conta-como-pendencia.md)). Todo `PUT` aceito sobe a versão, mesmo com os valores iguais ([ADR 0028](../decisions/0028-id-do-registro-so-na-rota-e-put-sempre-regrava.md)), então um envio sem mudança criaria uma versão nova e uma entrada no delta dos outros aparelhos.
- O Zod gerado traz o que o OpenAPI expressa (obrigatório, tamanhos, e-mail), mas não os dígitos verificadores de CPF/CNPJ. O schema da UI soma um `refine` com o mesmo cálculo do `CpfCnpjAttribute` do .NET (CPF com 11 dígitos; CNPJ com 14, alfanumérico nas 12 primeiras posições), com o valor sem máscara e `null` quando vazio. O .NET confere de novo, e o 400 em `errors.document` continua sendo tratado como qualquer erro por campo. O telefone segue a mesma ideia com a regra do `TelefoneAttribute` (DDD e fixo ou celular, sem o `+55`), e o schema entrega só os dígitos.
- **Máscaras** ([ADR 0063](../decisions/0063-o-telefone-e-guardado-so-com-digitos-a-api-normaliza-a-entrada-com-mascara-ou-55-so-numeros-brasileiros-e-a-mascara-e-so-da-ui-215.md)): o banco local, a outbox e o contrato guardam o CPF/CNPJ, o telefone e o CEP sem máscara; a máscara é só da UI. Ao digitar, o `MaskedInput` (`shared/components/masked-input.tsx`) aplica a máscara do campo, que vem do schema da feature (`maskDocument`, `maskPhone`, `maskZipCode`), e mantém o cursor contando as letras e os dígitos antes dele. Colar com ou sem máscara dá o mesmo, inclusive o telefone com `+55`. Ao mostrar, `formatDocument`, `formatPhone` e `formatZipCode` mascaram o canônico e deixam como está o que não for (um telefone de antes da regra). A busca de clientes acha documento e telefone com ou sem máscara.
- As chaves de `errors` vêm no caminho do backend (`rooms[2].items[4].condition`) e passam pela conversão para o nome de campo do formulário antes do `setError`. A UI abre o ambiente onde está o primeiro erro, na abertura e quando a recusa chega com a tela aberta.
- "Cancelar envio" só existe enquanto a transação nunca foi tentada. Depois da primeira tentativa ela pode ter sido aplicada, então o caminho é editar de novo.
- Rascunhos não expiram sozinhos. O `DraftResume` oferece continuar ou descartar. O rascunho do formulário profundo (com `step`) fica como `draft` até concluir ou descartar, porque guarda o ambiente aberto: o 2xx e um novo envio só tiram dele a recusa ou o conflito, e recusa e conflito mantêm os valores e o passo mais novos ([ADR 0036](../decisions/0036-rascunho-da-vistoria-guarda-o-passo-e-fica-ate-concluir.md)). Rascunho sem `step` (cliente, imóvel) é apagado quando sincroniza.

## Estrutura de pastas

O fluxo models → schemas → services → hooks → components → page continua igual. Services falam com o banco local e com o sync, nunca direto com a tela. O que é transversal ao sync fica em `shared/`.

```
src/
  app/                               # Next: só rotas e layouts, todos client
    (app)/inspections/page.tsx       # lista
    (app)/inspections/new/page.tsx
    (app)/inspections/edit/page.tsx  # ?id=  (sem segmento dinâmico)
    (app)/inspections/report/page.tsx
    (app)/inspections/conflict/page.tsx
    (app)/clients/...  (app)/properties/...  (app)/templates/...
    login/page.tsx
  features/
    inspections/
      models/                        # re-exporta tipos gerados + InspectionRecord local
      schemas/                       # roomStepSchema, completeInspectionSchema
      services/
        inspections.collection.ts    # collection TanStack DB + persistência
        inspections.sync.ts          # pull por delta + mutationFns da outbox
        inspections.merge.ts         # merge de três vias por campo, ambiente e item
        inspections.factory.ts       # nova a partir de roteiro; saída a partir de entrada
        inspections.mappers.ts       # DTO ↔ registro local
      hooks/
        useInspections.ts            # useLiveQuery sobre a collection
        useInspectionDraft.ts        # ciclo de vida do rascunho
      components/                    # compõem Sanjou UI, sem acesso a dados
    clients/  properties/  templates/  # mesma estrutura, mais simples
    local-store/                     # banco local do usuário: as collections e a outbox única (ADR 0034)
  shared/
    api/generated/                   # saída do gerador OpenAPI (não editar)
    api/client.ts                    # fetch com token e credentials
    api/problems.ts                  # handleProblem: switch exaustivo por ProblemType
    db/                              # persistência por usuário, versão de schema, wipe
    sync/outbox.ts                   # chaves, If-Match, ordem, backoff, compactação
    sync/merge.ts                    # escrita própria e merge de três vias por campo
    sync/scheduler.ts                # gatilhos de pull e status de rede
    auth/session.ts                  # access token em memória, janela offline
    auth/refreshLock.ts              # Web Locks + BroadcastChannel
    components/                      # shell, sync e o que falta no Sanjou (ADR 0020)
  sw.ts                              # service worker (Serwist)
```

| Camada | Pode importar | Nunca importa |
| --- | --- | --- |
| page | hooks, components | services, `api/` |
| components | Sanjou UI, outros components | hooks de dados, services |
| hooks | services, schemas | `api/generated` direto |
| services | models, schemas, `shared/*` | React |

As regras da tabela viram regras de lint (fronteiras de import), não convenção.

## Shell Next, PWA e rotas

O app inteiro é um bundle estático que o service worker pré-cacheia. Depois da primeira visita, abrir o app não depende de rede: o shell vem do cache e os dados vêm do banco local.

- **Static export.** `output: 'export'`. O static export não aceita segmentos dinâmicos sem `generateStaticParams`, e os IDs só existem em runtime. Por isso nenhuma rota tem `[id]`: o id vai na query string (`/inspections/edit?id=...`), lido com `useSearchParams` dentro de um `Suspense`. As rotas estão em [Telas](../vision.md#telas-e-fluxo-principal), no documento [Visão do Projeto](../vision.md).
- **Service worker (Serwist).** Pré-cache do static export inteiro: HTML, payloads RSC, chunks, fontes e ícones. A rota com `?id=` cai no HTML pré-cacheado da rota sem a query. Requisições à API nunca passam pelo cache do SW: quem cuida de dado é a camada de sync.
- **Build.** `next build` (Turbopack) e depois `serwist build`, que empacota o `src/sw.ts` e pré-cacheia o `out/` ([ADR 0032](../decisions/0032-serwist-pelo-cli-sobre-o-static-export-build-com-turbopack.md)). Em dev o SW não é registrado.
- **Atualização do app.** A versão nova do SW fica em espera; a UI mostra "Nova versão disponível" e só ativa com a outbox vazia.
- **Schema local.** Como a atualização só ativa com a outbox vazia, nunca há escrita pendente para migrar. Mudança incompatível no schema local faz wipe-and-resync (rascunhos `draft` são preservados e convertidos pelo mapper da versão).
- **Laudo.** `/inspections/report?id=` é uma página com CSS `@media print`; o PDF sai do "Salvar como PDF" do navegador, inclusive offline. Ela lê só do banco local e mostra a folha apenas com o `completedAt` do servidor: em andamento, com a conclusão na fila ou desconhecida, um aviso no lugar do laudo. "Imóvel", "Tipo de imóvel" e "Cliente" vêm do `completedSnapshot`, a cópia que o servidor gravou na conclusão: editar o imóvel ou o cliente depois não muda o laudo, que abre inteiro sem eles no aparelho. Sem a cópia (uma concluída antes do resync da revisão 2), usa o imóvel e o cliente do aparelho. Na saída, o campo "Entrada" ganha a linha "Endereço na entrada: …" quando a cópia da entrada tem outro endereço ([ADR 0068](../decisions/0068-o-laudo-da-concluida-le-a-copia-do-imovel-e-do-cliente-feita-na-conclusao-e-o-pull-refaz-uma-vez-o-laco-das-vistorias-234.md)). Salvar um imóvel com vistorias mudando o endereço, o tipo ou o cliente (ou um cliente mudando o nome ou o documento) abre antes um aviso, com as em andamento e as concluídas contadas do resumo com a fila por cima; "Voltar" não salva. Na impressão, o `@page` (A4, "Página N de M") do `globals.css` e as classes `print:` tiram o shell e o fundo, e cada ambiente a partir do segundo começa numa página ([ADR 0054](../decisions/0054-o-laudo-so-abre-com-a-conclusao-confirmada-pelo-servidor-e-a-impressao-fica-no-css-do-navegador-168.md)). O "Ver laudo" fica no header da tela de campo concluída e confirmada, e o "Laudo", na linha dela na lista do desktop.
- **Voltar.** A tela de campo e o laudo aceitam `?voltar=` com o caminho do "Voltar" (o histórico do imóvel o passa); só vale um caminho do app, começando por `/` e sem `//` nem `/\`, e qualquer outro valor leva para a lista ([ADR 0060](../decisions/0060-o-historico-do-imovel-e-uma-linha-do-tempo-pela-data-de-inicio-em-abas-abaixo-de-1280-px-e-num-card-ao-lado-do-formulario-acima-e-a-tela-de-campo-e-o-laudo-voltam-pelo-voltar-so-com-caminho-do-app-176.md)).
- **Hospedagem.** Em produção, arquivos servidos pelo Caddy na mesma origem da API; em dev, `next dev` na porta 3000 (detalhes em [Ambientes](backend.md#ambientes-e-hospedagem), no documento do backend).
- **Instalável.** Manifest + ícones; abre em janela própria no desktop e no Android.

O que o static export proíbe e é aceito como custo: Server Components com dados, Server Actions, middleware, rotas de API, ISR, segmentos dinâmicos e otimização de imagem do `next/image` em runtime.

## Segurança

Sem servidor Next em produção, as CVEs de React Server Components não se aplicam. Sobram três riscos: sessão (inclusive offline e com várias abas), dados guardados no aparelho e supply chain.

**Sessão**

- Access token só em memória. Refresh token em cookie `HttpOnly` emitido pelo .NET, que o JavaScript nunca lê.
- **Refresh em uma aba só** (`shared/auth/refreshLock.ts`). `navigator.locks.request('auth-refresh', ...)`: a aba que obtém o lock chama `refreshToken` e distribui o access token novo por `BroadcastChannel`; as outras esperam e reaproveitam. A data da última renovação fica no localStorage, gravada antes de soltar o lock. Cada aba guarda a data que conhece: a do token que tem (login, refresh próprio ou anúncio adotado) ou, sem token, a de quando abriu. Se a do localStorage for mais nova, outra aba renovou depois, e esta espera o anúncio em vez de pedir outro refresh. Isso vale também quando o pedido de renovação chega entre a gravação da data e o anúncio, a corrida que o `spike:device` achou no CI (#135). Só a data não basta: cada aba é um processo, e a data, o anúncio e a vez no lock chegam por canais diferentes, sem ordem entre eles. Por isso a aba que esperou o lock (ele estava com outra, o que o `refreshLock` diz por um pedido `ifAvailable` antes do pedido que espera) também espera o anúncio, até 1 s, antes de renovar ([ADR 0055](../decisions/0055-a-aba-que-esperou-o-lock-do-refresh-espera-o-anuncio-da-outra-antes-de-renovar-190.md), #190). Sem Web Locks, cada aba renova sozinha, e a tolerância de rotação do .NET cobre a corrida que sobrar.
- **Abertura:** com dono no aparelho e rede, o app renova antes de tudo. A sessão fica `renewing` (o shell não manda para o `/login`, e a outbox e o pull esperam), e recarregar não perde a sessão. Sem rede, abre com a sessão expirada, os dados locais e a fila retida, e renova quando a rede volta. O refresh da abertura sem resposta (rede, 429, 5xx) não expira: a sessão segue `renewing`, com os dados locais, e o próximo refresh sai depois do `Retry-After` (que nem a volta da rede antecipa) ou do backoff de 1, 2, 4… s, até 60 s; só o refresh recusado manda para o `/login` ([ADR 0062](../decisions/0062-o-429-ou-5xx-no-refresh-de-abertura-nao-expira-a-sessao-fica-renewing-e-tenta-de-novo-depois-do-retry-after-ou-do-backoff-210.md)).
- **`unauthorized` na outbox, no pull ou no `GET` por id:** o client renova e reenvia a mesma requisição, com os mesmos cabeçalhos e corpo (`shared/api/client.ts`, [ADR 0045](../decisions/0045-o-unauthorized-se-renova-no-client-que-reenvia-a-mesma-requisicao-refresh-sem-resposta-nao-expira-a-sessao-token-renovado-de-outro-usuario-nao-vale.md)). A fila é serial e espera o refresh: a mesma transação sai com a mesma `Idempotency-Key`. O refresh sem resposta (rede, 429, 5xx) vira falha de rede e não expira a sessão; sem token, como na abertura, agenda o próximo ([ADR 0062](../decisions/0062-o-429-ou-5xx-no-refresh-de-abertura-nao-expira-a-sessao-fica-renewing-e-tenta-de-novo-depois-do-retry-after-ou-do-backoff-210.md)). O token renovado que não é do dono do aparelho (o `sub` do JWT) não vale: o cookie é do navegador, e a fila de um nunca sai com a conta do outro.
- **Offline:** o app funciona dentro da janela de uso offline (Parâmetros), contada da última renovação aceita (refresh ou login), que a sessão guarda no localStorage. Passado esse prazo, o conteúdo do shell vira o bloqueio "Reconecte para continuar" (`OfflineBanner`), sem apagar nada, e um refresh aceito libera. Sem a data (aparelho de antes do #132), conta como vencida. O prazo é lido de `shared/clock.ts`, o relógio injetável dos testes ([ADR 0046](../decisions/0046-troca-de-usuario-e-saida-o-token-novo-so-vira-sessao-depois-de-confirmar-a-limpeza-esvazia-a-outbox-antes-do-deletedatabase-e-a-janela-offline-sem-data-conta-como-vencida.md)).
- **Ao voltar a rede:** refresh primeiro, depois a outbox e o pull. Quem percebe a volta primeiro (a sessão, o detector da outbox ou os gatilhos do pull) já deixa a sessão `renewing`.
- **Refresh recusado (401):** sessão expirada. A tela de login aparece e a outbox fica retida. Login do mesmo usuário (mesmo `user.id`) retoma a fila. Login de outro usuário (ou cadastro de uma conta nova) mostra que as pendências do anterior serão perdidas, com o número delas (a fila da outbox e os rascunhos recusados ou em conflito); o token novo não vira sessão antes de decidir. Confirmado, apaga o banco local do anterior e entra; cancelado, faz o `signOut` da conta nova e nada muda. Sem pendências, apaga e entra sem perguntar ([ADR 0046](../decisions/0046-troca-de-usuario-e-saida-o-token-novo-so-vira-sessao-depois-de-confirmar-a-limpeza-esvazia-a-outbox-antes-do-deletedatabase-e-a-janela-offline-sem-data-conta-como-vencida.md)).
- A autorização de cada escrita é refeita no .NET na hora do sync, não na hora em que o usuário digitou.

**Dados no aparelho**

- Banco local separado por `user.id`.
- As vistorias não abrem inteiras: a collection delas carrega por id (a tela de campo, o `ConflictResolver`), e a lista lê o resumo de cada uma (`inspectionSummaries`), gravado na mesma transação IndexedDB que a vistoria, com a fila por cima. O banco que ainda não tem resumos os monta na primeira abertura, e o `pnpm spike:migration` confere isso a partir do build de antes ([ADR 0048](../decisions/0048-a-lista-de-vistorias-le-um-resumo-gravado-na-mesma-transacao-e-a-vistoria-completa-carrega-por-id.md)).
- A busca e os filtros da lista (#175) também saem do resumo e da fila, sem store nova: tipo, status e data de início vêm do resumo (ou da fila, ou do rascunho que vence), e o cliente e o texto da busca, do imóvel no aparelho. A busca casa com o endereço e o nome do cliente, sem acento e sem caixa (`shared/search.ts`), conferida uma vez por imóvel. O filtro vem antes da ordem e da página de 50, então o "Mostrar mais" anda sobre o resultado filtrado. Os filtros ficam na URL (`?q=&cliente=&imovel=&tipo=&status=&periodo=`), gravados pelo `history.replaceState`, e a linha filtrada leva o `?voltar=` com eles para a tela de campo e o laudo.
- Logout (`signOut`) apaga dados, outbox e caches, com aviso quando há pendências: sem pendências limpa direto; com pendências, só depois do `Dialog`. O `signOut` e a limpeza correm juntos, e o erro de rede do `signOut` não impede a limpeza. A limpeza (`features/local-store/services/local-store.ts`, `shared/db/wipe.ts`) esvazia a outbox com o banco aberto, fecha tudo e apaga `vistoria-<id>` e `vistoria-outbox-<id>`; o "Sair" termina recarregando a página no `/login`, o que solta a conexão que segurava o delete. Cache Storage não tem nada do usuário (o service worker só pré-cacheia o shell), então os "caches" são a memória e as chaves do localStorage ([ADR 0046](../decisions/0046-troca-de-usuario-e-saida-o-token-novo-so-vira-sessao-depois-de-confirmar-a-limpeza-esvazia-a-outbox-antes-do-deletedatabase-e-a-janela-offline-sem-data-conta-como-vencida.md)).
- Só existe no aparelho o que tem endpoint de sync. Entidades sensíveis simplesmente não têm sync (decisão registrada no [backend](backend.md#decisões-tomadas)), então o front não precisa classificar nada.

**Supply chain (vale para o app e para o Sanjou UI)**

- `minimumReleaseAge` no pnpm (7 dias), lockfile commitado e `--frozen-lockfile` no CI. O escopo `@sanjou/*` fica fora da janela, com versão fixada ([ADR 0022](../decisions/0022-sanjou-fora-do-minimum-release-age.md)).
- Sanjou UI publicado via trusted publishing (OIDC) com provenance; nenhum workflow com `pull_request_target` que faça checkout de código de fork.
- Workflows do GitHub Actions auditados com zizmor no CI.
- CSP restritiva no shell: `connect-src 'self'` em produção (mesma origem); em dev, também `http://localhost:8080`.

## UX de sincronização e Sanjou UI

A ousadia visual é tornar o sync legível sem torná-lo barulhento. O estado aparece onde o dado aparece, e só alerta quando o usuário precisa agir. Cada componente corresponde a um grupo da tabela de reações.

| Componente | Onde aparece | Responsabilidade |
| --- | --- | --- |
| `SyncStatus` | Header global | Online/offline, nº de pendências, último sync; abre o `OutboxPanel` |
| `SyncBadge` | Linha de lista, cabeçalho de registro | Local, enviando, sincronizado, conflito, rejeitado, excluindo |
| `FieldSyncIndicator` | Ao lado do label | Campo alterado localmente e ainda não confirmado |
| `OutboxPanel` | Drawer lateral | Pendências, com as "travadas" em destaque; cancelar só a exclusão que nunca foi tentada ([ADR 0070](../decisions/0070-a-exclusao-nunca-tentada-sai-da-fila-pelo-cancelar-do-outboxpanel-com-o-otimista-desfeito-na-hora-e-a-outbox-nao-envia-com-navigator-online-falso-117.md)) |
| `ConflictResolver` | Tela dedicada | Diff por campo e por item ("meu", "servidor"); também trata "excluído em outro aparelho" |
| `OfflineBanner` | Topo do conteúdo | Aviso discreto; vira bloqueio só quando a janela offline vence |
| `SessionExpired` | Tela cheia | Login de novo, preservando a outbox |
| `DraftResume` | Entrada de formulário | "Você tem um rascunho de 14/10 — continuar ou descartar?" |
| `StepperForm` | Formulários profundos | Etapas com estado de validação e de sync por etapa |

**Diretrizes**

- Silêncio no caminho feliz: sincronizado não ganha ícone em toda linha.
- Cor nunca carrega significado sozinha: todo estado tem ícone e texto.
- Animação só em transição de estado, curta e desligada por `prefers-reduced-motion`.
- Movimento desenhado no Figma antes do código; carregamento do banco local com o `Skeleton` do Sanjou; avisos passageiros num toast (`Toaster` do Sanjou, no shell). Sem TanStack Query e sem push na V1 ([ADR 0033](../decisions/0033-movimento-carregamento-e-avisos-na-ui.md)).
- Keyboard-first: command palette e atalhos para salvar etapa, abrir pendências e alternar registros.
- Entre o celular e o desktop, cada tela usa o layout que cabe ([ADR 0061](../decisions/0061-entre-o-celular-e-o-desktop-cada-tela-usa-o-layout-que-cabe-listas-tela-de-campo-e-editor-de-roteiro-208.md)). As listas são `ListRow` abaixo de 1024 px e `Table` a partir dele, e a tabela tira as colunas secundárias pela largura dela, por container query, deixando 180 px para a primeira coluna. Só a versão da largura existe na página: a tela escolhe pelo `useIsLarge` e passa o `layout` para a lista, que monta a `Table` ou as `ListRow`, nunca as duas ([ADR 0066](../decisions/0066-as-listas-de-clientes-e-imoveis-tambem-em-paginas-de-50-e-cada-lista-monta-so-a-versao-da-largura-223.md)). As listas de vistorias, clientes e imóveis ficam em páginas de 50 com "Mostrar mais" e o contador no desktop, pelo `LIST_PAGE_SIZE` de `shared/list-page.ts`, com a busca e os filtros sobre todos os registros antes do corte; mudar um deles volta para a primeira página. A de roteiros, com poucos registros, monta todos. No desktop, a página rola inteira, e o cabeçalho da tabela fica fixo no topo ([ADR 0064](../decisions/0064-no-desktop-a-pagina-rola-inteira-a-tabela-das-listas-tem-overflow-clip-e-o-cabecalho-fixo-e-o-container-do-table-do-sanjou-so-rola-abaixo-do-min-w-222.md)): a caixa da borda usa `overflow-clip`, nunca `overflow-hidden`, que a deixaria encolher e cortar as linhas. A tela de campo troca pela largura da própria `StepperForm` (a variante `stepper-wide`, 1072 px), e abaixo disso fica no layout do celular, dentro do card a partir de `md`. O editor de roteiro tem dois painéis a partir de 1024 px. O `pnpm layout:screens` confere as telas de 768 a 1440 px, e rola cada lista até a última linha.

Os componentes ficam no app, em `shared/components/` ([ADR 0020](../decisions/0020-componentes-que-faltam-no-sanjou-ficam-no-app.md)). Recebem um `SyncState` genérico e não conhecem TanStack DB, então podem ir para o Sanjou UI se outro projeto precisar deles.

**Fonte do design.** As telas são desenhadas no Figma, num arquivo do app que usa a biblioteca publicada do Sanjou UI, e implementadas a partir do link da seleção pelo MCP do Figma no Claude Code. A tela de campo e os componentes de sync acima são desenhados no marco MD, antes de qualquer tela em código. O fluxo completo está em ["Das telas no Figma para o código"](../vision.md#das-telas-no-figma-para-o-código), no documento [Visão do Projeto](../vision.md); o mapa de cada componente do Figma para o import está em [Figma → Sanjou](figma-sanjou.md).

## Riscos e spikes

Quatro spikes validam as apostas antes das telas; o primeiro foi dividido em 1a (aparelho) e 1b (servidor). As decisões de produto e arquitetura estão fechadas na tabela [Decisões tomadas](backend.md#decisões-tomadas) do documento do backend; nenhuma fica em aberto aqui.

**Riscos**

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| TanStack DB mudar API antes da 1.0 estável | Retrabalho em `services` | Hooks e telas não importam TanStack DB direto. Plano B: TanStack Query com cache persistido e outbox própria em `shared/sync`; o contrato não muda |
| Conflitos frequentes em formulários longos | Usuário perde confiança | Merge automático por campo e por item; diff só no que colidiu |
| Volume de dados local | App lento, quota do navegador | Escopo por dono; medido no spike 2: 10 mil vistorias ocupam 42 MB, e a lista abre offline em 1,6–1,8 s no celular, pelo resumo, sem abrir as vistorias completas ([ADR 0048](../decisions/0048-a-lista-de-vistorias-le-um-resumo-gravado-na-mesma-transacao-e-a-vistoria-completa-carrega-por-id.md)) |
| Sanjou UI depender de recurso de servidor do Next | Quebra no static export | Verificado cedo no marco MD (página de prova no static export) e confirmado no spike 4 |

**Spikes** (as fases do backend de que cada um depende estão no [Roteiro de estudo](backend.md#roteiro-de-estudo) de lá)

- [x] **Spike 1a — Outbox no aparelho:** collection de clients persistida; escrita offline, reload, volta da rede, envio com `Idempotency-Key` pelo `upsertClient`; reenvio depois de derrubar a resposta com a mesma chave. Resultado: TanStack DB mantido, com os contornos do [ADR 0030](../decisions/0030-tanstack-db-mantido-apos-o-spike-1a-outbox-persistida-contra-o-upsertclient.md); roteiro em `pnpm spike:outbox`.
- [x] **Spike 1b — Outbox no servidor:** `If-Match`, 412/409 `version-conflict`, 428 e idempotência aplicada pelo .NET, com clientes e imóveis; o mesmo registro chega uma vez só ([ADR 0031](../decisions/0031-fatia-de-cadastro-antes-da-vistoria-no-m2.md)). Resultado: no celular, cliente e imóvel criados offline chegam ao SQL Server com um 201 por chave e a `version` do 201, e aparecem em `/clients` e `/properties`. Com a resposta derrubada, o reenvio recebe a resposta gravada, sem subir a versão, inclusive numa edição cujo `If-Match` já venceu. Duas edições seguidas saem em ordem, a segunda com a `version` da primeira. O 412 vira rascunho `conflict` com o `current` e sai da fila sem laço. Uma falha com `Retry-After` espera por ele dentro da `mutationFn` antes de voltar à fila (o executor só conhece o próprio backoff, que soma depois). Roteiro em `pnpm spike:outbox`.
- [x] **Spike 2 — Volume:** 10 mil vistorias (com ambientes e itens) via delta paginado; medir abertura do app e tempo de live query. Resultado: o `dev@vistoria.local` do `pnpm seed -- --inspections 10000` (60 mil ambientes, 380 mil itens) entra num aparelho limpo, no celular (390×844, CPU limitada 4× pelo CDP) e no desktop, um de cada vez, contra a API real (Ryzen 7 5700U, Chrome 155). As metas foram fixadas antes de medir, e as medidas de tela são a mediana de 3, no relógio da página. A primeira medida reprovou quase tudo: no celular, o primeiro pull levou 162 s, a live query 9 s, e o reload offline passou de 60 s. A lista montava as 10 mil linhas, duas vezes. O pull e a outbox liam a store inteira do IndexedDB (42 MB) a cada página e a cada envio, para a conferência do ADR 0044. Com a lista em páginas de 50 e a store lida por chave, pela ordem do rowversion ([ADR 0047](../decisions/0047-lista-de-vistorias-em-paginas-de-50-e-pull-lendo-a-store-por-chave-pela-ordem-do-rowversion-resultado-do-spike-2-134.md)):

  | Medida | Meta celular / desktop | Celular (CPU 4×) | Desktop |
  | --- | --- | --- | --- |
  | Primeiro pull completo (22 páginas de vistorias, 67 MB de JSON) | 120 s / 60 s | 20,9 s | 11,0 s |
  | Banco local (IndexedDB) | 100 MB | 42 MB | 42 MB |
  | Live query: do delta com uma mudança até a linha | 500 ms / 200 ms | 140 ms | 43 ms |
  | Reload offline até a lista pronta | 2 s / 1 s | 3,7 s → 1,6–1,8 s | 1,66 s → 0,7 s |
  | Da lista à tela de campo | 1 s / 500 ms | 403 ms | 337 ms |

  O reload ficou fora da meta no #134: a collection IndexedDB do TanStack DB restaurava as 10 mil vistorias completas antes de a lista existir, sem carga sob demanda. Na #154, a vistoria completa passou a carregar por id, numa collection nossa `on-demand`, e a lista lê um resumo gravado na mesma transação, numa store em memória simples ([ADR 0048](../decisions/0048-a-lista-de-vistorias-le-um-resumo-gravado-na-mesma-transacao-e-a-vistoria-completa-carrega-por-id.md)); as setas vão do #134 para a #154, em duas rodadas com a máquina carregada, e as outras linhas são do #134 e seguiram dentro da meta (primeiro pull de 25 s no celular). Com a CPU limitada pelo CDP, o `setOffline` do Playwright deixa o `navigator.onLine` verdadeiro, e o app ficava como num Wi-Fi sem internet (antes do ADR 0062, ia para o `/login`; hoje fica `renewing`): o roteiro emula o modo avião também pela sessão CDP. Roteiro em `pnpm spike:volume`, no CI com as 200 vistorias do seed.

  Na #175, a busca e os filtros da lista entraram no roteiro, com as metas da lista fixadas antes de medir: o reload offline com `?status=completed&q=<nome de cliente>` na URL até a lista filtrada (a meta do reload) e a busca pelo nome, do evento de input até a lista só com as vistorias dele (a meta da live query). A primeira medida pegou uma regressão: ordenar as opções do Cliente e do Imóvel (500 clientes e 2.500 imóveis no seed) a cada render, com um collator novo por comparação no `localeCompare`, e os itens do Select do Radix, montados mesmo fechado, levavam a live query a 890 ms e o reload a 3,6 s no celular. Com um `Intl.Collator` só (`shared/search.ts`) e as opções montadas só com o Select aberto:

  | Medida | Meta celular / desktop | Celular (CPU 4×) | Desktop |
  | --- | --- | --- | --- |
  | Reload offline com o filtro na URL até a lista filtrada | 2 s / 1 s | 1,32 s | 575 ms |
  | Busca: da digitação até a lista filtrada (62 de 4.008 concluídas) | 500 ms / 200 ms | 255 ms | 57 ms |

  As outras medidas seguiram na meta na mesma rodada (live query 67 ms e 17 ms, reload 1,26 s e 633 ms).

  Na #225, o filtro Imóvel entrou no roteiro, com a meta fixada antes de medir: do clique até as opções na tela, com os 2.500 imóveis do seed (no celular, dentro do Sheet "Filtros"). Antes, o Select do Radix montava as 2.501 opções ao abrir: ~2,8 s no celular e ~800 ms no desktop, numa sondagem à mão. O `SearchSelect` monta no máximo 50, com busca ([ADR 0065](../decisions/0065-escolha-numa-lista-longa-e-um-searchselect-com-busca-e-no-maximo-50-opcoes-montadas-sobre-o-popover-do-sanjou-225.md)):

  | Medida | Meta celular / desktop | Celular (CPU 4×) | Desktop |
  | --- | --- | --- | --- |
  | Filtro Imóvel: do clique até as opções (51 de 2.501 montadas) | 300 ms / 150 ms | 128 ms | 45 ms |

  Na #223, as listas de clientes e de imóveis entraram no roteiro, em modo avião, com as metas fixadas antes de medir: do clique no menu até a primeira página na tela (a meta de "Da lista à tela de campo") e a busca, da digitação até só o que casa (a da busca de vistorias). Antes, as duas montavam todos os registros, cada um duas vezes (a `Table` e as `ListRow`, uma escondida pelo CSS): 5.000 links em `/properties`, que reprovou no celular. Com páginas de 50 e só a versão da largura montada, também em `/inspections` ([ADR 0066](../decisions/0066-as-listas-de-clientes-e-imoveis-tambem-em-paginas-de-50-e-cada-lista-monta-so-a-versao-da-largura-223.md)); o roteiro quebra se uma lista montar links escondidos:

  | Medida | Meta celular / desktop | Antes: celular / desktop | Celular (CPU 4×) | Desktop |
  | --- | --- | --- | --- | --- |
  | Do menu até `/clients` (50 de 500 montados) | 1 s / 500 ms | 327 ms / 127 ms | 154 ms | 43 ms |
  | Busca de clientes: da digitação até a lista (3 de 500) | 500 ms / 200 ms | 138 ms / 45 ms | 90 ms | 23 ms |
  | Do menu até `/properties` (50 de 2.500 montados) | 1 s / 500 ms | 1,45 s / 450 ms | 158 ms | 39 ms |
  | Busca de imóveis: da digitação até a lista (1 de 2.500) | 500 ms / 200 ms | 332 ms / 80 ms | 121 ms | 33 ms |

  Na mesma rodada, o reload offline até a lista de vistorias foi de 1,59 s para 1,16 s no celular (659 ms no desktop).
- [x] **Spike 3 — Conflito:** o segundo navegador recebe a vistoria pelo `GET` por id; os dois a editam offline, inclusive o mesmo item; 412/409 `version-conflict` com `current`; merge automático, diff e reenvio com chave nova. O mesmo vale para cliente e imóvel, com o merge plano. Exclusão de vistoria em andamento: `deleted` num `PUT` ("excluído em outro aparelho") e 412 num `DELETE` ("exclusão alterada"). `locked` fica para o M5, com concluir ([ADR 0038](../decisions/0038-escopo-do-m3-leitura-por-id-conflito-de-cadastro-e-exclusao.md)). Resultado: com dois contextos do navegador do mesmo usuário, o celular e o desktop, contra a API real, o desktop abre pelo id a vistoria que o celular criou (três `GET`, nada na fila). Os dois editam offline o mesmo item, um no mesmo campo e outro em campos diferentes. O celular chega primeiro, e o desktop recebe 412. Com colisão, a tela segue com o que está no aparelho, e nada é adotado nem reenviado até o `ConflictResolver`, que mostra só o campo em disputa. A resolução sai num `PUT` com `If-Match` do `current` e chave nova, e o SQL Server fica com as edições dos dois. Com o pull seguro, cada aparelho só recebe o que o outro gravou pelo 412 do próprio envio. Desde o M4 (#135), os dois convergem pelo pull, sem escrita própria: o celular recebe o merge num pull (o rascunho limpo não segura o pull, [ADR 0043](../decisions/0043-rascunho-limpo-nao-segura-o-pull-e-o-resync-varre-no-fim.md)), e o envio seguinte dele sai com a `version` do servidor, sem 412. O desktop recebe esse envio no pull seguinte, e os dois terminam mostrando, ambiente por ambiente, o que o servidor tem. Uma edição offline pode virar duas transações, porque a primeira, já tentada, não é compactada. Com colisão, a de trás sai com o mesmo `If-Match` e leva o próprio 412: é uma requisição a mais, sem laço nem perda. A exclusão no desktop vira 410 no celular, que recria a vistoria com ids novos, e a mudança do celular vira 412 no `DELETE` do desktop, que exclui mesmo assim com chave nova. O mesmo cliente editado nos dois converge os campos sem colisão e resolve o telefone no celular. Roteiro em `pnpm spike:conflict`.
- [x] **Spike 4 — Shell:** static export + Serwist + Sanjou UI + rota `?id=`; abrir em modo avião depois da primeira visita (M2). Resultado: o shell e `/clients/edit?id=` abrem offline, servidos pelo SW, com o Serwist pelo CLI ([ADR 0032](../decisions/0032-serwist-pelo-cli-sobre-o-static-export-build-com-turbopack.md)); roteiro em `pnpm spike:shell`, no CI. No M4 (#135), as duas abas: com o access token vencido (recusado pela API com o 401 `unauthorized`), as duas pedem o delta juntas, levam 401, e sai um `refresh` só, numa aba. A outra adota o token anunciado, e as duas puxam de novo sem deslogar. Sem Web Locks, saem dois `refresh` com o mesmo cookie, os dois 200: um rotaciona, e o outro cai na tolerância de 30 s, sem cookie novo. O cookie que fica renova o reload seguinte. No mesmo roteiro, um aparelho novo baixa tudo pelo delta, sem `GET` por id e sem a vistoria excluída, e depois abre em modo avião com os mesmos dados. A pendência do celular sobrevive ao pull da volta da rede ([ADR 0041](../decisions/0041-o-pull-nao-toca-registro-com-pendencia.md)): o pull pula o registro, o envio leva 412, faz o merge sem colisão e reenvia, e o servidor fica com as edições dos dois aparelhos. Roteiro em `pnpm spike:device`, no CI.

Os spikes estão encaixados nos [marcos](../vision.md#marcos) do documento [Visão do Projeto](../vision.md): spike 1a antes do M2, spikes 1b e 4 na fatia de cadastro do M2 (o teste de duas abas do 4 no M4), spike 3 no M3, spike 2 no M4. A entrega do M4 é conferida pelo `pnpm spike:device`, pelo passo 5 do `pnpm spike:conflict` e pelo `pnpm spike:volume`. A entrega do M5 é conferida pelo `pnpm spike:v1` (#178), contra o compose de produção, no CI antes do `smoke:prod`: a vistoria de entrada e a de saída, ponta a ponta, com dois aparelhos do mesmo vistoriador. O celular faz o campo offline, com a entrada criada de um roteiro e a saída criada da entrada, com o estado anterior ao lado; o notebook cadastra, revisa e imprime os dois laudos em PDF, um ambiente por página. A revisão no notebook e o celular convergem pelo pull, sem conflito; foi esse passo que achou o bug das props virtuais do TanStack DB indo para a store (#211). Os 8 passos rodam em cerca de 25 s.
