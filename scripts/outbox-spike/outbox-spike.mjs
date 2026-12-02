// `pnpm spike:outbox`
// Roteiro dos spikes 1a (#59, ADR 0030) e 1b (#60): a outbox do TanStack DB contra a API real, no static export.
// Exige `pnpm db:up`, `pnpm dev:api` (http://localhost:8080) e `pnpm --filter web build`.
// Serve `apps/web/out` com `/api/*` repassado para a API, na mesma origem, como o Caddy em produção.
// Desde o #72 entra pelo /login: recarregar perde o token, a fila espera, e só o login do mesmo usuário a envia.
// Desde o #73 usa as telas de clientes (/clients e /clients/edit) no desktop, e a outbox envia If-Match na edição.
// A navegação entre as telas é pelo app (links), nunca por page.goto: recarregar perderia o token.
// Desde o #74 cria também um imóvel offline com um cliente ainda pendente: a fila é serial (ADR 0034), e o imóvel sai
// depois do cliente.
// Desde o #60 (spike 1b) começa no celular (a 1ª entrega do M2) e prova o contrato com o servidor: a resposta derrubada
// recebe a gravada sem subir a versão, duas edições seguidas saem encadeadas pelo If-Match, o 412 marca o conflito sem
// laço e o 409 idempotency-in-progress espera o Retry-After.
// Desde o #94 cobre a 2ª entrega do M2: no celular, a vistoria criada offline, com condições marcadas, volta do
// rascunho ao recarregar e chega ao SQL Server uma vez só; no desktop, a tela de campo passa pelos estados do Figma
// (sincronizado, enviando, recusado, offline e ambiente vazio) e o 400 num item volta ao chip certo. Com SCREENS=1,
// tira os prints desses estados em `.screens/campo/` (celular e desktop), para `pnpm screens --files .screens/campo`.
// Desde o #105 cobre a entrega do M3 na vistoria: offline, a tela de campo e outro aparelho (um PUT direto na API)
// mudam os mesmos itens; a volta da rede dá 412, a tela mostra o estado 5, e o ConflictResolver envia uma resolução
// mista com If-Match do current e chave nova. Com SCREENS=1, os prints do estado 5 e do resolver também.
// Desde o #106 cobre o conflito de cliente (ADR 0038): campos diferentes convergem num reenvio sem perguntar, e o mesmo
// campo dos dois lados sai do formulário por "Resolver conflito" (/clients/conflict), com a escolha no servidor.
// Desde o #108 cobre a exclusão de vistoria (ADR 0039): online pela lista, com a linha "Excluindo" até o 204; offline
// pela tela de campo, com uma edição pendente que nunca chega ao servidor; e a criada offline, que sai sem DELETE. Nos
// três, o GET da vistoria responde 404. Com SCREENS=1, os prints do menu, das confirmações e dos dois "Excluindo".
// Desde o #109 cobre os conflitos da exclusão (ADR 0040): a vistoria excluída por outro aparelho (DELETE direto na API)
// e editada aqui volta 410; recriar a põe no servidor com id novo e os mesmos dados, e descartar a tira do aparelho.
// A vistoria alterada por outro aparelho e excluída aqui volta 412; "Excluir mesmo assim" sai com If-Match do current
// e chave nova (GET 404), e "Cancelar" a deixa editável, com o que o servidor tem. Com SCREENS=1, os prints dos dois.
// Desde o #101 cobre a leitura por id (ADR 0038): num contexto novo do navegador, a vistoria aberta pelo id chega com o
// imóvel e o cliente, sem nada na fila; um id que o servidor não tem mostra "não existe"; sem rede, o aviso, e a busca
// sai sozinha quando a rede volta. Com SCREENS=1, os prints dos três.
// Desde o #144 o pull entra no roteiro de forma explícita: os passos em que outro aparelho grava e este age sem ter
// visto seguram o pull (`holdPull`); o 10c e o 12g forçam o pull no meio de uma escrita (`pullNow`), com o formulário
// aberto e com a página lida antes do envio daqui confirmar. Com PULL_CHAOS=1, o pull roda a cada 1,5 s no roteiro todo.
// Desde o #132 a sessão se renova pelo cookie: recarregar sem rede ainda perde o token, mas a volta da rede renova antes
// da fila sair (passo 2, sem passar pelo /login). Os passos que provam a sessão expirada (6 e 13) apagam o cookie antes
// de voltar a rede, e o refresh recusado (401) leva ao SessionExpired, com a fila retida.
// Desde o #179 o passo 12h conclui uma vistoria: "Concluir vistoria" com um item sem condição abre o ambiente dele sem
// enfileirar nada; offline, a conclusão fica na fila, a tela só leitura (também recarregada) e a lista "Concluída"; com a
// rede, ela chega uma vez só. Outra, concluída direto na API enquanto este aparelho a edita offline, volta 409 locked:
// a tela adota o servidor, fica só leitura e avisa no toast. Com SCREENS=1, os prints da conclusão em `.screens/campo/`.
// Desde o #170 o passo 12i cria a saída offline a partir da entrada concluída mais recente do imóvel do 12h (o imóvel
// sem entrada concluída avisa e não deixa começar): ela volta ao recarregar e chega ao servidor com a referência e a
// cópia de cada item. Com SCREENS=1, os prints da saída em `.screens/campo/`.
// Desde o #168 o passo 12h abre o laudo da vistoria concluída pelo "Ver laudo": recarregado em modo avião, ele abre do
// banco local, e o PDF (`page.pdf`, mídia de impressão) sai sem o shell, com uma página por ambiente. Com SCREENS=1, os
// prints do laudo e o PDF em `.screens/laudo/`.
// Desde o #173 o passo 12j cria um roteiro offline pelo editor (/templates/edit): no desktop, três ambientes com
// itens e a reordenação arrastando pela alça; recarregado em modo avião, ele segue na lista com "Salvo no aparelho".
// No celular (o viewport de 390), o segundo nível do ambiente ganha um item, arrastado para o topo. Com a rede, o
// servidor tem o roteiro na ordem das telas, e cada transação chega uma vez só. Com SCREENS=1, os prints da lista e do
// editor em `.screens/roteiros/`.
// Desde o #174 o passo 12k cria a entrada offline a partir do "Roteiro do spike" do 12j (a conta é nova, sem o
// "Apartamento" do seed): o Select do Roteiro só tem ele, a tela de campo abre no Banheiro, o primeiro dele, e renomear
// o ambiente no roteiro depois não muda a vistoria. Com a rede, ela chega com os ambientes e os itens do roteiro, na
// ordem, e ids diferentes dos dele. No 12i, antes de existir roteiro, a entrada mostra o roteiro padrão. Com SCREENS=1,
// os prints da Nova vistoria em `.screens/nova-vistoria/`.
// Desde o #171 o passo 12l muda a estrutura dessa entrada offline, na tela de campo: um item novo nomeado e avaliado,
// arrastado para o topo, outro removido, um nome vazio que "Pronto" não aceita; no Sheet dos ambientes, um ambiente
// novo, outro arrastado para o topo e um com itens removido pelo Dialog. Recarregada, segue; com a rede, o servidor tem
// a lista nova, com as position na ordem da tela. Com SCREENS=1, os prints em `.screens/ambientes/`.
// Desde o #235 o passo 12m, na Nova vistoria com a Rua da Conclusão escolhida, confere o aviso da entrada do 12k em
// andamento (o início e o link, que abre a tela de campo dela) e que "Começar vistoria" pede confirmação, e "Cancelar"
// não cria. O `createInspection` do `lib.mjs` confirma a outra entrada quando o imóvel já tem uma. Com SCREENS=1, os
// prints do aviso e do Dialog em `.screens/nova-vistoria/`.
// Desde o #234 o passo 12m2 muda o complemento da Rua da Conclusão: o aviso conta as 2 em andamento e as 2 concluídas
// dela, "Voltar" não salva e "Salvar" grava. O laudo da concluída do 12h segue com o endereço da conclusão (a cópia que
// o servidor gravou), aqui e num aparelho novo, que só tem o imóvel novo; depois o complemento volta. Com SCREENS=1, o
// print do aviso em `.screens/imovel/`.
// Desde o #175 o passo 12n busca a Rua da Conclusão na lista, sem acento, filtra as concluídas pelo Status (a URL guarda
// os dois), abre o laudo de uma e volta para a lista filtrada; com Tipo "Saída", nada combina, e "Limpar filtros" volta
// a lista inteira. Com SCREENS=1, os prints em `.screens/vistorias/`, com o Período aberto e o Sheet de filtros.
// Desde o #200 o passo 12o monta um roteiro offline só com ambientes prontos: no desktop, Sala, dois Quartos e um
// Banheiro pelo Sheet "Adicionar ambientes" (os Quartos entram como "Quarto 1" e "Quarto 2"); no celular, uma Varanda.
// Recarregado em modo avião, segue; com a rede, o servidor tem os ambientes na ordem, com os itens do catálogo e ids
// todos diferentes, e cada transação chega uma vez só. Com SCREENS=1, os prints em `.screens/roteiros/`, com o prefixo
// `prontos-`.
// Desde o #185 o passo 12p digita o CEP no Novo imóvel, com a consulta respondida pela rota da página (o `launch()`
// responde "não encontrado" em todo o resto, e nenhum roteiro sai para o ViaCEP): a falha e o não encontrado só dão a
// dica; o encontrado mostra "Buscando endereço…", preenche Rua, Bairro, Cidade e UF e põe o foco no Número; corrigido para
// um CEP geral, troca a cidade e limpa o que a consulta anterior pôs. Salvo, chega pela outbox; aberto de novo, trocar
// o CEP troca o endereço do registro. Com SCREENS=1, os prints em `.screens/cep/`.
// Desde o #133 o passo 13 passa pelo aviso de outro usuário (Cancelar faz o signOut da Bia e mantém a fila da Ana), e o
// passo 15 prova a limpeza no IndexedDB de verdade: Sair com pendência pelo Dialog e "Apagar e entrar" de outro usuário.

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { VIEWPORTS } from "../screens/lib.mjs";
import {
  askToDelete,
  callApi,
  changeOnServer,
  checked,
  chipsOf,
  chooseSignOut,
  completeOnServer,
  create,
  createInspection,
  createProperty,
  currentRoomIs,
  deleteOnServer,
  drag,
  editNotes,
  goTo,
  heldDrafts,
  holdPull,
  inspectionRow,
  inspectionSettled,
  launch,
  linkOf,
  mark,
  markRoom,
  ok,
  openMoveInDialog,
  openRoom,
  otherUserWarning,
  outboxCount,
  printTrace,
  outboxKeys,
  prefetched,
  problem,
  pullNow,
  root,
  route,
  rowOf,
  savePages,
  serve,
  serverClient,
  serverInspection,
  serverProperty,
  serverTemplate,
  settled,
  shooter,
  sortableOrder,
  shownPending,
  signIn,
  signUp,
  step,
  succeeded,
  until,
  uuidv7,
  versionOf,
  wait,
  watchDeletes,
  watchPuts,
  watchRefreshes,
  wiped,
  ZIP_CODE_ROUTE,
} from "./lib.mjs";

// Prints dos estados da tela de campo, com SCREENS=1: o mesmo estado no celular e no desktop, trocando o viewport.
const shotsDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/campo") : null;
const shoot = shooter(shotsDir);
// O laudo (#168): os prints e o PDF, com SCREENS=1.
const reportDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/laudo") : null;
const shootReport = shooter(reportDir);
// Os roteiros (#173), com SCREENS=1.
const templatesDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/roteiros") : null;
const shootTemplates = shooter(templatesDir);

/**
 * O Sheet "Adicionar ambientes" (#200) na largura de agora: o Radix fecha o Dialog quando a janela muda, então cada
 * largura tira o seu.
 */
async function shootPicker(page, name) {
  if (!templatesDir) return;
  mkdirSync(templatesDir, { recursive: true });
  await wait(400);
  const width = page.viewportSize().width < 768 ? "celular" : "desktop";
  await page.screenshot({ path: join(templatesDir, `prontos-${name}-${width}.png`) });
  ok(`print prontos-${name} (${width})`);
}
// A Nova vistoria pelo roteiro (#174), com SCREENS=1.
const newDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/nova-vistoria") : null;
const shootNew = shooter(newDir);

// O histórico do imóvel (#176), com SCREENS=1.
const historyDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/imovel") : null;
const shootHistory = shooter(historyDir);

// A busca e os filtros da lista de vistorias (#175), com SCREENS=1.
const listDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/vistorias") : null;
const shootList = shooter(listDir);

/**
 * Os prints dos filtros abertos (#175): o Select do Período na barra do desktop e o Sheet "Filtros" do celular. O Radix
 * fecha o Select e o Dialog quando a janela muda, então cada um abre na largura dele.
 */
async function shootOpenFilters(page) {
  if (!listDir) return;
  mkdirSync(listDir, { recursive: true });
  const original = page.viewportSize();
  await page.setViewportSize({ width: 1440, height: 900 });
  await wait(400);
  await page.getByRole("combobox", { name: "Filtrar por período" }).click();
  await page.getByRole("listbox").waitFor();
  await wait(300);
  await page.screenshot({ path: join(listDir, "periodo-aberto-desktop.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("listbox").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(400);
  await page.getByRole("button", { name: /^Filtros/ }).click();
  await page.getByRole("dialog", { name: "Filtros" }).waitFor();
  await wait(400);
  await page.screenshot({ path: join(listDir, "filtros-sheet-celular.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Filtros" }).waitFor({ state: "hidden" });
  await page.setViewportSize(original);
  ok("print do Período aberto (desktop) e do Sheet de filtros (celular)");
}

// O endereço pelo CEP no Novo imóvel (#185), com SCREENS=1.
const zipCodeDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/cep") : null;
const shootZipCode = shooter(zipCodeDir);

// Ambientes e itens na tela de campo (#171), com SCREENS=1.
const structureDir = process.env.SCREENS ? resolve(process.env.INIT_CWD ?? root, ".screens/ambientes") : null;
const shootStructure = shooter(structureDir);

/**
 * O print do Dialog de "Começar vistoria" num imóvel com entrada em andamento (#235), no celular e no desktop: o Radix
 * fecha o Dialog quando a janela muda, então cada largura abre o seu, e o fecha pelo "Cancelar", sem criar nada.
 */
async function shootOpenMoveInConfirm(page, name) {
  if (!newDir) return;
  mkdirSync(newDir, { recursive: true });
  const original = page.viewportSize();
  const dialog = openMoveInDialog(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await wait(400);
    await page.getByRole("button", { name: "Começar vistoria" }).click();
    await dialog.waitFor();
    await wait(300);
    await page.screenshot({ path: join(newDir, `${name}-${viewport.name}.png`) });
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await dialog.waitFor({ state: "hidden" });
  }
  await page.setViewportSize(original);
  ok(`print ${name} (celular e desktop)`);
}

/** O print do Select do Roteiro aberto, no celular e no desktop: o Radix fecha o Select quando a janela muda. */
async function shootTemplateOptions(page, name) {
  if (!newDir) return;
  mkdirSync(newDir, { recursive: true });
  const original = page.viewportSize();
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await wait(400);
    await page.getByLabel("Roteiro", { exact: true }).click();
    await page.getByRole("listbox").waitFor();
    await wait(300);
    await page.screenshot({ path: join(newDir, `${name}-${viewport.name}.png`) });
    await page.keyboard.press("Escape");
    await page.getByRole("listbox").waitFor({ state: "hidden" });
  }
  await page.setViewportSize(original);
  ok(`print ${name} (celular e desktop)`);
}

const server = await serve();
const browser = await launch();
try {
  // Celular: a 1ª entrega do M2 (vision.md, "Marcos"). A lista é de ListRow, e a navegação, a BottomNav.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  });
  const mobile = await phone.newPage();
  const mobilePuts = watchPuts(mobile);
  const mobileRefreshes = watchRefreshes(mobile);
  const caio = await signUp("Caio do celular");

  step(1, "Celular: entrar, cadastrar cliente e imóvel offline, recarregar");
  await signIn(mobile, caio);
  await mobile.evaluate(() => navigator.serviceWorker.ready);
  ok(`sessão ativa (${caio.email}) a 390×844, service worker ativo`);
  // A página veio do /login sem recarregar e o SW ainda não a controla: offline, ir para /clients/edit depende do
  // prefetch do Next. Sem esperar o payload dele, o modo avião às vezes corta o prefetch no meio; o `networkidle` não
  // espera nada depois de um 429 no signin, que deixa a página ociosa no /login por 60 s (#145). O /properties/edit,
  // sem prefetch, cai na navegação do navegador, que o service worker atende.
  await prefetched(mobile, ["/clients/edit"]);
  await phone.setOffline(true);
  const celular = await create(mobile, "Imobiliária Celular");
  await rowOf(mobile, "Imobiliária Celular").getByText("Salvo no aparelho").waitFor();
  const apto = await createProperty(mobile, "Imobiliária Celular", "Rua do Celular");
  await until(async () => (await outboxCount(mobile, caio)) === 2, "duas transações na outbox do celular");
  const mobileKeys = await outboxKeys(mobile, caio);
  ok("cliente e imóvel criados offline pela ListRow, com \"Salvo no aparelho\"");
  await mobile.reload();
  await rowOf(mobile, "Imobiliária Celular").getByText("Salvo no aparelho").waitFor();
  await until(async () => (await outboxCount(mobile, caio)) === 2, "outbox do celular restaurada");
  assert.deepEqual(await outboxKeys(mobile, caio), mobileKeys);
  ok("recarregado em modo avião: os dois continuam, com as mesmas chaves");

  // 2ª entrega do M2 (vistoria offline). Depois do reload, o service worker controla a página: as telas abrem do
  // pré-cache, qualquer que seja o `?id=`.
  step("1b", "Celular: criar a vistoria offline, marcar condições em dois ambientes e recarregar");
  const vistoria = await createInspection(mobile, "Rua do Celular, 10 · Imobiliária Celular");
  await mark(mobile, "Piso", "Bom");
  await mark(mobile, "Paredes", "Regular");
  await mobile.getByRole("button", { name: "Próximo" }).click();
  await currentRoomIs(mobile, "Cozinha");
  await mark(mobile, "Piso", "Novo");
  await mobile.getByRole("button", { name: "Adicionar observação: Paredes" }).click();
  await mobile.getByLabel("Observação: Paredes").fill("Mancha de umidade atrás da geladeira.");
  await mobile.getByText("Não enviado").first().waitFor();
  // Recarregar antes do debounce da fila (1,5 s): a última mudança já está no rascunho (300 ms), e é dele que ela volta.
  await wait(500);
  await mobile.reload();
  await currentRoomIs(mobile, "Cozinha");
  await until(async () => checked(mobile, "Piso", "Novo"), "o chip marcado volta do rascunho");
  assert.equal(
    await mobile.getByLabel("Observação: Paredes").inputValue(),
    "Mancha de umidade atrás da geladeira.",
  );
  ok("recarregado no meio da Cozinha: o ambiente, o chip e a observação voltam do rascunho");
  await mobile.getByRole("button", { name: "Anterior" }).click();
  await currentRoomIs(mobile, "Sala");
  assert.ok(await checked(mobile, "Piso", "Bom"));
  assert.ok(await checked(mobile, "Paredes", "Regular"));
  ok("a Sala também, com Bom e Regular");
  await wait(1800);
  const allMobileKeys = await outboxKeys(mobile, caio);
  assert.deepEqual(allMobileKeys.slice(0, 2), mobileKeys);
  assert.ok(allMobileKeys.length >= 3, "a vistoria entra na fila depois do imóvel");
  assert.equal((await serverInspection(caio, vistoria)).status, 404, "a vistoria não pode estar no servidor ainda");
  ok(`${allMobileKeys.length - 2} transações da vistoria na fila, depois do cliente e do imóvel; o servidor não a conhece`);

  step(2, "Celular: voltar a rede; o refresh sai antes da fila, sem /login; os três chegam ao SQL Server uma vez só");
  const reconnectedAt = Date.now();
  await phone.setOffline(false);
  await until(async () => (await outboxCount(mobile, caio)) === 0, "outbox do celular vazia", 90_000);
  assert.ok(!new URL(mobile.url()).pathname.startsWith("/login"), "com o cookie válido, a volta da rede não pede login");
  const renewal = mobileRefreshes.find((refresh) => refresh.at >= reconnectedAt);
  assert.equal(renewal?.status, 200, "a volta da rede renova a sessão pelo cookie");
  const firstPut = mobilePuts.find((put) => put.at >= reconnectedAt);
  assert.ok(renewal.doneAt <= firstPut.at, "o refresh responde antes de a primeira transação sair");
  ok("a rede volta: o refresh (200) responde antes do primeiro PUT, e a fila sai sem passar pelo /login");
  for (const key of mobileKeys) {
    const accepted = mobilePuts.filter((put) => put.key === key && succeeded(put));
    assert.equal(accepted.length, 1, `a chave ${key} tem de ser aceita uma vez só`);
  }
  // As transações da vistoria que nunca saíram são compactadas na mais nova (frontend.md, "Escrita (push)"): cada
  // chave é aceita no máximo uma vez, e só uma cria a vistoria.
  for (const key of allMobileKeys.slice(2)) {
    const accepted = mobilePuts.filter((put) => put.key === key && succeeded(put));
    assert.ok(accepted.length <= 1, `a chave ${key} foi aceita ${accepted.length} vezes`);
  }
  const inspectionPuts = mobilePuts.filter((put) => put.entity === "inspections" && put.id === vistoria && succeeded(put));
  assert.equal(inspectionPuts.filter((put) => put.status === 201).length, 1, "a vistoria é criada uma vez só");
  const [clientPut, propertyPut] = mobileKeys.map((key) => mobilePuts.find((put) => put.key === key && succeeded(put)));
  assert.ok(inspectionPuts[0].at > propertyPut.at, "a vistoria sai depois do imóvel");
  const mobileInspection = await serverInspection(caio, vistoria);
  assert.equal(mobileInspection.status, 200);
  // Todo PUT aceito sobe a versão (ADR 0028): a do servidor ser a do último PUT aceito prova que nada mais foi aplicado.
  assert.equal(mobileInspection.body.version, versionOf(inspectionPuts.at(-1).etag));
  const conditions = Object.fromEntries(
    mobileInspection.body.rooms.flatMap((room) =>
      room.items.filter((item) => item.condition || item.notes).map((item) => [`${room.name}/${item.name}`, [item.condition, item.notes]]),
    ),
  );
  assert.deepEqual(conditions, {
    "Sala/Piso": ["good", null],
    "Sala/Paredes": ["fair", null],
    "Cozinha/Piso": ["new", null],
    "Cozinha/Paredes": [null, "Mancha de umidade atrás da geladeira."],
  });
  ok(
    `a vistoria chega ao SQL Server uma vez só (${inspectionPuts.length} PUT aceito, 1 criação), na version do último (${mobileInspection.body.version}), com o que foi marcado`,
  );
  assert.deepEqual([clientPut.id, propertyPut.id], [celular, apto]);
  const mobileClient = await serverClient(caio, celular);
  const mobileProperty = await serverProperty(caio, apto);
  assert.equal(mobileClient.body.name, "Imobiliária Celular");
  assert.equal(mobileProperty.body.clientId, celular);
  // Todo PUT aceito sobe a versão (ADR 0028): a do servidor ser a do 201 prova que nenhum outro foi aplicado.
  assert.equal(mobileClient.body.version, versionOf(clientPut.etag));
  assert.equal(mobileProperty.body.version, versionOf(propertyPut.etag));
  ok(`um 201 por chave, e o servidor na version do 201 (cliente ${mobileClient.body.version}, imóvel ${mobileProperty.body.version})`);
  // A página ficou na tela de campo. Abrir /clients pelo endereço recarrega com rede: a sessão renova pelo cookie.
  const refreshesBeforeReload = mobileRefreshes.length;
  await mobile.goto(new URL(route, mobile.url()).href);
  await mobile.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  await until(
    async () => mobileRefreshes.slice(refreshesBeforeReload).some((refresh) => refresh.status !== null),
    "o refresh do reload responde",
  );
  assert.deepEqual(mobileRefreshes.slice(refreshesBeforeReload).map((refresh) => refresh.status), [200]);
  await wait(500);
  assert.ok(!new URL(mobile.url()).pathname.startsWith("/login"), "recarregar com rede e cookie não pede login");
  ok("recarregado com rede: um refresh (200) e a sessão volta ativa, sem /login");
  await until(
    async () => (await rowOf(mobile, "Imobiliária Celular").getByText("Salvo no aparelho").count()) === 0,
    "badge do cliente some",
  );
  await rowOf(mobile, "Imobiliária Celular").waitFor();
  await goTo(mobile, "Imóveis");
  await rowOf(mobile, "Rua do Celular, 10").waitFor();
  await until(
    async () => (await rowOf(mobile, "Rua do Celular, 10").getByText("Salvo no aparelho").count()) === 0,
    "badge do imóvel some",
  );
  ok("os dois aparecem em /clients e /properties, sincronizados");
  await goTo(mobile, "Vistorias");
  await rowOf(mobile, "Rua do Celular, 10").waitFor();
  await until(
    async () => (await rowOf(mobile, "Rua do Celular, 10").getByText("Salvo no aparelho").count()) === 0,
    "badge da vistoria some",
  );
  ok("e a vistoria aparece em /inspections, sincronizada");
  await phone.close();

  // Desktop: a lista é a Table, e o SyncBadge aparece na linha.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const puts = watchPuts(page);
  const refreshes = watchRefreshes(page);
  const deletes = watchDeletes(page);
  const user = await signUp("Ana do roteiro");
  const other = await signUp("Bia do roteiro");

  step(3, "Entrar pelo /login com um usuário novo");
  await signIn(page, user);
  ok(`sessão ativa (${user.email}), de volta em ${route}`);
  await page.getByRole("heading", { name: "Nenhum cliente ainda" }).waitFor();
  ok("lista vazia: EmptyState");
  // O reload offline do passo 3 vem do service worker (spike 4): ele precisa estar ativo antes.
  await page.evaluate(() => navigator.serviceWorker.ready);
  ok("service worker ativo");

  step(4, "Offline: criar dois clients por /clients/edit, com o telefone digitado e colado, e um imóvel do segundo por /properties/edit");
  await context.setOffline(true);
  // O telefone (#215): digitado sem máscara na Alfa e colado com o +55 na Beta; os dois aparecem com a máscara.
  const alfa = await create(page, "Imobiliária Alfa", { phone: "71999990000", shown: "(71) 99999-0000" });
  const beta = await create(page, "Imobiliária Beta", { phone: "+55 71 3333-0000", paste: true, shown: "(71) 3333-0000" });
  for (const [name, phone] of [["Imobiliária Alfa", "(71) 99999-0000"], ["Imobiliária Beta", "(71) 3333-0000"]]) {
    await rowOf(page, name).getByText("Salvo no aparelho").waitFor();
    await rowOf(page, name).getByText(phone, { exact: false }).waitFor();
  }
  ok("criados: as linhas aparecem na hora, com o SyncBadge \"Salvo no aparelho\" e o telefone com a máscara");
  const casa = await createProperty(page, "Imobiliária Beta", "Rua do Roteiro");
  ok("imóvel criado com a Imobiliária Beta, ainda pendente, com \"Salvo no aparelho\" em /properties");
  await until(async () => (await outboxCount(page, user)) === 3, "três transações na outbox");
  const keys = await outboxKeys(page, user);
  assert.equal(new Set(keys).size, 3);
  ok(`3 transações pendentes, chaves ${keys.join(", ")}`);
  assert.equal((await serverClient(user, alfa)).status, 404, "o client não pode estar no servidor ainda");
  assert.equal((await serverProperty(user, casa)).status, 404, "o imóvel não pode estar no servidor ainda");
  ok("o servidor ainda não conhece os clients nem o imóvel");

  step(5, "Modo avião: recarregar");
  await page.reload();
  await rowOf(page, "Imobiliária Beta").getByText("Salvo no aparelho").waitFor();
  await until(async () => (await outboxCount(page, user)) === 3, "outbox restaurada");
  assert.deepEqual(await outboxKeys(page, user), keys);
  ok("os registros e as 3 transações continuam, com as mesmas chaves; a sessão expirou");

  step(6, "Voltar a rede com o cookie apagado: o refresh é recusado; a fila espera o login; SessionExpired; entrar envia");
  const before = puts.length;
  const refreshesBefore = refreshes.length;
  await context.clearCookies();
  await context.setOffline(false);
  await page.waitForURL(/\/login\?next=%2Fclients$/);
  await wait(3000);
  assert.equal(puts.length, before, "sem token, a fila não pode sair");
  assert.deepEqual(
    refreshes.slice(refreshesBefore).map((refresh) => refresh.status),
    [401],
    "a volta da rede tenta renovar uma vez, e o refresh sem cookie é recusado",
  );
  assert.equal(await outboxCount(page, user), 3, "o refresh recusado não apaga nada");
  ok("refresh 401: o shell manda para o /login, nenhum PUT sai e as 3 pendências ficam");
  const notice = await signIn(page, user, { expired: true });
  assert.match(notice ?? "", /enviar as 3 alterações salvas neste aparelho/);
  ok(`/login mostrou: "${notice}"`);
  await until(async () => (await outboxCount(page, user)) === 0, "outbox vazia", 90_000);
  const sent = puts.slice(before).filter((put) => put.status === 201);
  assert.deepEqual(
    sent.map((put) => put.key),
    keys,
    "cada transação sai uma vez com sucesso, na ordem, com a sua chave",
  );
  assert.deepEqual(sent.map((put) => put.id), [alfa, beta, casa]);
  assert.deepEqual(sent.map((put) => put.entity), ["clients", "clients", "properties"]);
  assert.ok(
    puts.slice(before).every((put) => put.entity === "clients" || put.at > sent[1].at),
    "o imóvel não sai antes do cliente",
  );
  for (const put of sent) {
    assert.match(put.auth ?? "", /^Bearer .+/);
    assert.equal(put.ifMatch, undefined, "criação sem If-Match");
  }
  ok(`2 PUT de clients e depois 1 PUT de properties, com Authorization e Idempotency-Key, sem If-Match (${sent.map((p) => p.status).join(", ")})`);
  for (const name of ["Imobiliária Alfa", "Imobiliária Beta"]) {
    await until(async () => (await rowOf(page, name).getByText("Salvo no aparelho").count()) === 0, `badge de ${name} some`);
  }
  ok("sincronizado: o SyncBadge some das linhas (silêncio no caminho feliz)");
  for (const [id, name, phone] of [[alfa, "Imobiliária Alfa", "71999990000"], [beta, "Imobiliária Beta", "7133330000"]]) {
    assert.equal(JSON.parse(sent.find((put) => put.id === id).body).phone, phone, `o PUT de ${name} sai sem máscara`);
    const saved = await serverClient(user, id);
    assert.equal(saved.status, 200);
    assert.equal(saved.body.name, name);
    assert.equal(saved.body.phone, phone, `${name} com o telefone canônico no servidor`);
  }
  const property = await serverProperty(user, casa);
  assert.equal(property.status, 200);
  assert.equal(property.body.clientId, beta);
  assert.equal(property.body.zipCode, "40010000");
  assert.equal(property.body.state, "BA");
  const client = await serverClient(user, beta);
  assert.ok(client.body.createdAt <= property.body.createdAt, "o cliente chega antes do imóvel");
  ok("getClient e getProperty confirmam os três no SQL Server, o imóvel da Beta depois dela (telefones só com dígitos, CEP sem hífen, UF BA)");

  step(7, "Editar um client sincronizado: If-Match com a version do servidor");
  const created = await serverClient(user, alfa);
  await rowOf(page, "Imobiliária Alfa").getByRole("link").click();
  await page.getByRole("heading", { level: 1, name: "Imobiliária Alfa" }).waitFor();
  await page.getByRole("banner").getByText("Sincronizado").first().waitFor();
  await page.getByLabel("Telefone").fill("(71) 3333-0000");
  const fromEdit = puts.length;
  await page.getByRole("button", { name: "Salvar" }).click();
  await settled(page, user, puts, fromEdit, 200, "edição aceita");
  const [edit] = puts.slice(fromEdit);
  assert.equal(edit.ifMatch, `"${created.body.version}"`);
  const edited = await serverClient(user, alfa);
  assert.equal(edited.body.phone, "7133330000", "o telefone chega sem máscara");
  assert.notEqual(edited.body.version, created.body.version);
  ok(`PUT com If-Match ${edit.ifMatch} → 200, version ${edited.body.version}`);

  step(8, "Derrubar a resposta depois de o servidor processar: o reenvio recebe a gravada, sem subir a versão");
  /** Derruba a 1ª resposta de PUT da `entity` depois de o servidor processar; devolve o ETag que se perdeu. */
  const dropFirstPut = async (entity) => {
    const lost = {};
    await context.route(`**/api/v1/${entity}/*`, async (r) => {
      if (r.request().method() !== "PUT" || lost.status) return r.fallback();
      const answer = await r.fetch();
      lost.status = answer.status();
      lost.etag = answer.headers()["etag"];
      console.log(`   · servidor respondeu ${lost.status} (ETag ${lost.etag}); a resposta não chega à página`);
      return r.abort("connectionreset");
    });
    return lost;
  };
  const lostCreate = await dropFirstPut("clients");
  const fromDrop = puts.length;
  const gama = await create(page, "Gama Imóveis");
  await settled(page, user, puts, fromDrop, 201, "reenvio confirmado");
  await context.unroute("**/api/v1/clients/*");
  const attempts = puts.slice(fromDrop);
  assert.ok(attempts.length >= 2, `esperava reenvio, houve ${attempts.length} envio(s)`);
  assert.equal(new Set(attempts.map((put) => put.key)).size, 1, "a mesma chave em todo envio");
  assert.equal(new Set(attempts.map((put) => put.body)).size, 1, "o mesmo corpo em todo envio");
  ok(`${attempts.length} envios com a mesma chave ${attempts[0].key} e o mesmo corpo`);
  const after = await serverClient(user, gama);
  assert.equal(after.body.name, "Gama Imóveis");
  assert.equal(attempts.at(-1).etag, lostCreate.etag, "o reenvio recebe a resposta gravada");
  assert.equal(after.body.version, versionOf(lostCreate.etag), "a versão não sobe no reenvio");
  ok(`um client só no servidor (id ${gama}); o reenvio recebeu o 201 gravado, e a version ficou em ${after.body.version}`);

  // A mesma coisa numa edição: o reenvio leva um If-Match que já venceu (o servidor aplicou o 1º), e mesmo assim
  // recebe o 200 gravado, não 412: a idempotência responde antes da checagem de versão.
  await goTo(page, "Imóveis");
  const casaAddress = "Rua do Roteiro, 10";
  const beforeEdit = await serverProperty(user, casa);
  const lostEdit = await dropFirstPut("properties");
  const fromEditDrop = puts.length;
  await editNotes(page, casaAddress, "Chave na portaria");
  await settled(page, user, puts, fromEditDrop, 200, "reenvio da edição confirmado");
  await context.unroute("**/api/v1/properties/*");
  const editAttempts = puts.slice(fromEditDrop);
  assert.ok(editAttempts.length >= 2, `esperava reenvio, houve ${editAttempts.length} envio(s)`);
  assert.equal(new Set(editAttempts.map((put) => put.key)).size, 1);
  assert.ok(editAttempts.every((put) => put.ifMatch === `"${beforeEdit.body.version}"`), "o mesmo If-Match em todo envio");
  assert.ok(editAttempts.every((put) => put.status !== 412), "o reenvio não pode virar conflito");
  assert.equal(editAttempts.at(-1).etag, lostEdit.etag);
  const afterEdit = await serverProperty(user, casa);
  assert.equal(afterEdit.body.notes, "Chave na portaria");
  assert.equal(afterEdit.body.version, versionOf(lostEdit.etag), "a versão sobe uma vez só");
  ok(`edição: ${editAttempts.length} envios com If-Match ${editAttempts[0].ifMatch}; o reenvio recebeu o 200 gravado, version ${afterEdit.body.version}`);

  step(9, "Duas edições seguidas do mesmo imóvel: offline saem numa só; com a 1ª no ar, a 2ª sai depois, com a version dela");
  // Offline nada é tentado (ADR 0070): as duas edições nunca saíram, e a compactação leva só a mais nova, que tem o
  // registro inteiro.
  await context.setOffline(true);
  await editNotes(page, casaAddress, "Nota A");
  await editNotes(page, casaAddress, "Nota B");
  await until(async () => (await outboxCount(page, user)) === 2, "duas edições na outbox");
  const offlineKeys = await outboxKeys(page, user);
  const fromCompacted = puts.length;
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "as duas edições saem", 90_000);
  const compacted = puts.slice(fromCompacted).filter((put) => offlineKeys.includes(put.key));
  assert.deepEqual(compacted.map((put) => [put.key, put.status]), [[offlineKeys[1], 200]], "só a 2ª sai");
  assert.equal(compacted[0].ifMatch, `"${afterEdit.body.version}"`);
  const compactedOnServer = await serverProperty(user, casa);
  assert.equal(compactedOnServer.body.notes, "Nota B");
  ok(`offline: as duas nunca tentadas saem numa só, a 2ª (If-Match ${compacted[0].ifMatch} → 200), e o servidor fica com "Nota B"`);

  // Com a 1ª no ar, ela já foi tentada e não é compactada: a 2ª espera atrás dela e sai com a version que ela devolveu.
  let releaseFirst;
  const firstHeld = new Promise((done) => (releaseFirst = done));
  let holding = false;
  await context.route("**/api/v1/properties/*", async (r) => {
    if (r.request().method() !== "PUT" || holding) return r.fallback();
    holding = true;
    await firstHeld;
    return r.fallback();
  });
  const fromChain = puts.length;
  await editNotes(page, casaAddress, "Nota C");
  await until(async () => holding, "a 1ª está no ar", 10_000);
  await editNotes(page, casaAddress, "Nota D");
  await until(async () => (await outboxCount(page, user)) === 2, "a 2ª na fila atrás da 1ª");
  const chainKeys = await outboxKeys(page, user);
  releaseFirst();
  await until(async () => (await outboxCount(page, user)) === 0, "as duas edições saem", 90_000);
  await context.unroute("**/api/v1/properties/*");
  const chain = chainKeys.map((key) => puts.slice(fromChain).find((put) => put.key === key && put.status === 200));
  assert.ok(chain.every(Boolean), "cada edição aceita com 200");
  assert.ok(chain[0].at < chain[1].at, "a 1ª sai antes da 2ª");
  assert.equal(chain[0].ifMatch, `"${compactedOnServer.body.version}"`);
  assert.equal(chain[1].ifMatch, chain[0].etag, "a 2ª leva a version que a 1ª devolveu");
  const chained = await serverProperty(user, casa);
  assert.equal(chained.body.notes, "Nota D");
  assert.equal(chained.body.version, versionOf(chain[1].etag));
  ok(`If-Match ${chain[0].ifMatch} → 200 ${chain[0].etag}; If-Match ${chain[1].ifMatch} → 200 ${chain[1].etag}; servidor com "Nota D"`);

  step(10, "412 version-conflict: outro aparelho mudou o client; marca o conflito e não entra em laço");
  await goTo(page, "Clientes");
  // Este aparelho não vê o que o outro gravou até o 412: sem o pull, o envio sai com a version de antes.
  let releasePull = await holdPull(context);
  const known = await serverClient(user, alfa);
  const elsewhere = await callApi(`/api/v1/clients/${alfa}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${user.token}`,
      "if-match": `"${known.body.version}"`,
      "idempotency-key": uuidv7(),
    },
    body: JSON.stringify({ name: "Imobiliária Alfa", document: null, email: "outro@aparelho.com", phone: null }),
  });
  assert.equal(elsewhere.status, 200, `o PUT do outro aparelho respondeu ${elsewhere.status}`);
  ok(`outro aparelho gravou a version ${elsewhere.body.version}; este ainda tem a ${known.body.version}`);
  await rowOf(page, "Imobiliária Alfa").getByRole("link").click();
  await page.getByRole("heading", { level: 1, name: "Imobiliária Alfa" }).waitFor();
  await page.getByLabel("Telefone").fill("(71) 4444-0000");
  const fromConflict = puts.length;
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  await settled(page, user, puts, fromConflict, 412, "o 412 tira a transação da fila");
  await releasePull();
  await wait(5000);
  const conflictPuts = puts.slice(fromConflict);
  assert.equal(conflictPuts.length, 1, "version-conflict não pode ser reenviado");
  assert.equal(conflictPuts[0].ifMatch, `"${known.body.version}"`);
  await rowOf(page, "Imobiliária Alfa").getByText("Conflito").waitFor();
  const kept = await serverClient(user, alfa);
  assert.equal(kept.body.version, elsewhere.body.version);
  assert.equal(kept.body.email, "outro@aparelho.com");
  assert.notEqual(kept.body.phone, "7144440000", "a edição em conflito não chega ao servidor");
  ok("PUT com If-Match antigo → 412; 1 envio em 5 s, a outbox vazia e a linha com \"Conflito\"; o servidor fica com a do outro aparelho");
  await rowOf(page, "Imobiliária Alfa").getByRole("link").click();
  await page.getByText("Este cliente foi alterado em outro aparelho").waitFor();
  await shoot(page, "clients-conflito");
  await page.getByRole("link", { name: "Resolver conflito" }).click();
  await page.getByRole("heading", { level: 2, name: "Resolver conflito" }).waitFor();
  assert.equal(await page.getByRole("radiogroup").count(), 1, "só o telefone colide; o e-mail entra sozinho");
  const phoneField = page.getByRole("radiogroup", { name: "Telefone" });
  await phoneField.getByText("(71) 4444-0000").click();
  await shoot(page, "clients-conflito-resolver");
  const fromClientResolution = puts.length;
  await page.getByRole("button", { name: "Enviar resolução" }).click();
  await page.getByRole("heading", { level: 1, name: "Imobiliária Alfa" }).waitFor();
  await settled(page, user, puts, fromClientResolution, 200, "a resolução do cliente sincroniza");
  const clientResolution = puts.slice(fromClientResolution);
  assert.equal(clientResolution.length, 1);
  assert.equal(clientResolution[0].ifMatch, `"${elsewhere.body.version}"`);
  assert.notEqual(clientResolution[0].key, conflictPuts[0].key, "a resolução sai com chave nova");
  const resolvedClient = await serverClient(user, alfa);
  assert.equal(resolvedClient.body.phone, "7144440000", "a escolha chega ao servidor");
  assert.equal(resolvedClient.body.email, "outro@aparelho.com", "o que só o outro aparelho mudou fica");
  await goTo(page, "Clientes");
  assert.equal(await rowOf(page, "Imobiliária Alfa").getByText("Conflito").count(), 0);
  ok(`"Resolver conflito" → só Telefone; "Neste aparelho" → PUT com If-Match ${clientResolution[0].ifMatch} e chave nova → 200; servidor com o telefone daqui e o e-mail de lá`);

  step("10b", "412 em campos diferentes do client: converge sem perguntar, num reenvio com chave nova");
  releasePull = await holdPull(context);
  const lastClient = (await serverClient(user, alfa)).body;
  const otherClient = await callApi(`/api/v1/clients/${alfa}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${user.token}`,
      "if-match": `"${lastClient.version}"`,
      "idempotency-key": uuidv7(),
    },
    body: JSON.stringify({ name: lastClient.name, document: null, email: "vendas@alfa.com", phone: lastClient.phone }),
  });
  assert.equal(otherClient.status, 200, `o PUT do outro aparelho respondeu ${otherClient.status}`);
  await rowOf(page, "Imobiliária Alfa").getByRole("link").click();
  await page.getByRole("heading", { level: 1, name: "Imobiliária Alfa" }).waitFor();
  await page.getByLabel("Telefone").fill("(71) 5555-0000");
  const fromMerge = puts.length;
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  await settled(page, user, puts, fromMerge, 200, "o merge sincroniza");
  await releasePull();
  const mergePuts = puts.slice(fromMerge);
  assert.deepEqual(mergePuts.map((put) => put.status), [412, 200], "um 412 e um reenvio");
  assert.equal(mergePuts[1].ifMatch, `"${otherClient.body.version}"`);
  assert.notEqual(mergePuts[1].key, mergePuts[0].key, "o reenvio sai com chave nova");
  const merged = await serverClient(user, alfa);
  assert.equal(merged.body.phone, "7155550000");
  assert.equal(merged.body.email, "vendas@alfa.com");
  assert.equal(await rowOf(page, "Imobiliária Alfa").getByText("Conflito").count(), 0);
  ok(`412 → reenvio com If-Match ${mergePuts[1].ifMatch} e chave nova → 200; servidor com o telefone daqui e o e-mail de lá, sem perguntar`);

  step("10c", "O pull chega com o formulário aberto: a tela mostra o e-mail de lá, e salvar leva o telefone daqui, sem 412");
  const seenClient = (await serverClient(user, alfa)).body;
  const pulledFirst = await callApi(`/api/v1/clients/${alfa}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${user.token}`,
      "if-match": `"${seenClient.version}"`,
      "idempotency-key": uuidv7(),
    },
    body: JSON.stringify({ name: seenClient.name, document: null, email: "compras@alfa.com", phone: seenClient.phone }),
  });
  assert.equal(pulledFirst.status, 200, `o PUT do outro aparelho respondeu ${pulledFirst.status}`);
  await rowOf(page, "Imobiliária Alfa").getByRole("link").click();
  await page.getByRole("heading", { level: 1, name: "Imobiliária Alfa" }).waitFor();
  await page.getByLabel("Telefone").fill("(71) 2222-0000");
  await pullNow(context, page);
  await until(
    async () => (await page.getByLabel("E-mail").inputValue()) === "compras@alfa.com",
    "o pull traz o e-mail de lá para a tela aberta",
  );
  assert.equal(await page.getByLabel("Telefone").inputValue(), "(71) 2222-0000", "o que foi digitado fica");
  const fromPulled = puts.length;
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  await settled(page, user, puts, fromPulled, 200, "o telefone daqui sincroniza");
  const pulledPuts = puts.slice(fromPulled);
  assert.deepEqual(pulledPuts.map((put) => put.status), [200], "um envio só, sem 412");
  assert.equal(pulledPuts[0].ifMatch, `"${pulledFirst.body.version}"`);
  const both = await serverClient(user, alfa);
  assert.equal(both.body.phone, "7122220000");
  assert.equal(both.body.email, "compras@alfa.com");
  ok(`PUT com If-Match ${pulledPuts[0].ifMatch} (a version que o pull trouxe) → 200; servidor com o telefone daqui e o e-mail de lá`);

  step(11, "409 idempotency-in-progress: a nova tentativa espera o Retry-After, com a mesma chave");
  let inProgress = 0;
  await context.route("**/api/v1/clients/*", (r) => {
    if (r.request().method() !== "PUT" || inProgress++ > 0) return r.fallback();
    return r.fulfill({
      status: 409,
      contentType: "application/problem+json",
      headers: { "retry-after": "2" },
      body: problem("idempotency-in-progress", 409, "Em processamento"),
    });
  });
  const fromInProgress = puts.length;
  await create(page, "Épsilon Imóveis");
  await settled(page, user, puts, fromInProgress, 201, "aceito depois do Retry-After");
  await context.unroute("**/api/v1/clients/*");
  const waited = puts.slice(fromInProgress);
  assert.equal(waited.length, 2);
  assert.equal(waited[0].status, 409);
  assert.equal(waited[0].key, waited[1].key);
  const gap = waited[1].at - waited[0].at;
  assert.ok(gap >= 2000, `a nova tentativa saiu ${gap} ms depois, antes do Retry-After de 2 s`);
  ok(`409 com Retry-After: 2 → nova tentativa ${gap} ms depois, com a mesma chave → 201`);

  step(12, "Grupos de falha: retry tenta de novo; validation volta ao formulário, no campo");
  let internal = 0;
  await context.route("**/api/v1/clients/*", (r) => {
    if (r.request().method() !== "PUT" || internal++ > 0) return r.fallback();
    return r.fulfill({ status: 500, contentType: "application/problem+json", body: problem("internal", 500, "Erro") });
  });
  const fromInternal = puts.length;
  await create(page, "Delta Imóveis");
  await settled(page, user, puts, fromInternal, 201, "retry depois do 500");
  await context.unroute("**/api/v1/clients/*");
  const retried = puts.slice(fromInternal);
  assert.equal(retried.length, 2);
  assert.equal(retried[0].key, retried[1].key);
  ok(`500 internal → nova tentativa ${retried[1].at - retried[0].at} ms depois, com a mesma chave`);

  const refused = "Nome recusado pelo roteiro.";
  await context.route("**/api/v1/clients/*", (r) =>
    r.request().method() === "PUT"
      ? r.fulfill({
          status: 400,
          contentType: "application/problem+json",
          body: problem("validation", 400, "Inválido", { errors: { name: [refused] } }),
        })
      : r.fallback(),
  );
  const fromValidation = puts.length;
  await create(page, "Nome recusado");
  await settled(page, user, puts, fromValidation, 400, "transação recusada sai da fila");
  await wait(5000);
  await context.unroute("**/api/v1/clients/*");
  assert.equal(puts.length - fromValidation, 1, "validation não pode ser reenviado");
  await rowOf(page, "Nome recusado").getByText("Correção necessária").waitFor();
  ok("400 validation → 1 envio em 5 s; a linha fica, com \"Correção necessária\"");
  await rowOf(page, "Nome recusado").getByRole("link").click();
  await page.getByText(refused).waitFor();
  assert.equal(await page.getByLabel("Nome").getAttribute("aria-invalid"), "true");
  ok(`o formulário reabre com "${refused}" no campo Nome`);
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();

  step("12b", "Tela de campo no desktop: sincronizada, enviando, recusada e offline; o 400 num item volta ao chip");
  const roteiro = "Rua do Roteiro, 10";
  const campo = await createInspection(page, `${roteiro} · Imobiliária Beta`);
  await mark(page, "Piso", "Bom");
  await mark(page, "Paredes", "Bom");
  await page.getByRole("button", { name: "Próximo" }).click();
  await currentRoomIs(page, "Cozinha");
  await mark(page, "Piso", "Bom");
  await mark(page, "Paredes", "Regular");
  await page.getByRole("button", { name: "Adicionar observação: Paredes" }).click();
  await page.getByLabel("Observação: Paredes").fill("Mancha de umidade atrás da geladeira.");
  await mark(page, "Teto", "Bom");
  await inspectionSettled(page, user, "a vistoria sincroniza");
  assert.equal((await serverInspection(user, campo)).status, 200);
  await until(async () => (await page.getByText("Não enviado").count()) === 0, "o 'Não enviado' some");
  ok("criada e editada online: sincroniza, e nenhum item fica \"Não enviado\"");
  await shoot(page, "campo-0-entrada");

  // Estado 4: o PUT fica no ar por 8 s, e a tela fica só leitura enquanto isso (ADR 0021).
  await context.route("**/api/v1/inspections/*", async (r) => {
    if (r.request().method() === "PUT") await wait(8000);
    return r.fallback();
  });
  await mark(page, "Armários", "Bom");
  await until(
    async () => chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled(),
    "a tela fica só leitura com o envio no ar",
    10_000,
  );
  ok("com o envio no ar, os chips ficam só leitura");
  await shoot(page, "campo-4-enviando");
  await context.unroute("**/api/v1/inspections/*");
  await inspectionSettled(page, user, "o envio segurado termina");
  await until(
    async () => !(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled()),
    "a tela volta a ser editável",
  );
  ok("o envio confirma e a tela volta a ser editável");

  // Estado 6: o servidor recusa dois itens da Cozinha; a recusa volta ao chip certo, no ambiente certo.
  const refusal = { "rooms[1].items[3].condition": ["Escolha a condição."], "rooms[1].items[5].condition": ["Escolha a condição."] };
  await context.route("**/api/v1/inspections/*", (r) =>
    r.request().method() === "PUT"
      ? r.fulfill({
          status: 400,
          contentType: "application/problem+json",
          body: problem("validation", 400, "Inválido", { errors: refusal }),
        })
      : r.fallback(),
  );
  const fromRefusal = puts.length;
  await openRoom(page, "Sala");
  await mark(page, "Teto", "Bom");
  await wait(1800);
  await settled(page, user, puts, fromRefusal, 400, "a vistoria recusada sai da fila");
  await context.unroute("**/api/v1/inspections/*");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await rowOf(page, roteiro).getByText("Correção necessária").waitFor();
  ok("400 validation → a linha da vistoria fica com \"Correção necessária\"");
  await linkOf(page, roteiro).click();
  await currentRoomIs(page, "Cozinha");
  await page.getByText("Cozinha: 2 itens precisam de correção. Corrija e ela é enviada de novo.").waitFor();
  assert.equal(await chipsOf(page, "Pia e torneira").getAttribute("aria-invalid"), "true");
  assert.equal(await chipsOf(page, "Tomadas e interruptores").getAttribute("aria-invalid"), "true");
  assert.equal(await chipsOf(page, "Piso").getAttribute("aria-invalid"), "false");
  assert.equal(await page.getByText("Escolha a condição.").count(), 2);
  ok("a tela reabre na Cozinha, com os dois chips recusados marcados e \"Escolha a condição.\" embaixo deles");
  await wait(1800);
  assert.equal(puts.length, fromRefusal + 1, "a recusa não volta sozinha para a fila");
  await shoot(page, "campo-6-rejeitado");
  await mark(page, "Pia e torneira", "Bom");
  await mark(page, "Tomadas e interruptores", "Regular");
  await inspectionSettled(page, user, "a correção sincroniza");
  const corrected = await serverInspection(user, campo);
  const cozinha = corrected.body.rooms.find((room) => room.name === "Cozinha");
  assert.deepEqual(
    cozinha.items.map((item) => item.condition),
    ["good", "fair", "good", "good", "good", "fair"],
  );
  assert.equal(corrected.body.rooms.find((room) => room.name === "Sala").items[2].condition, "good");
  ok("corrigido, o reenvio leva a Cozinha e o Teto da Sala que a recusa tinha desfeito");

  // Estado 3: offline, a tela segue editável e o que muda fica "Não enviado".
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await mark(page, "Armários", "Regular");
  await mark(page, "Teto", "Ruim");
  await until(async () => (await page.getByText("Não enviado").count()) === 2, "dois itens não enviados");
  await wait(1800);
  assert.ok((await outboxCount(page, user)) >= 1, "offline, a mudança fica na fila");
  ok("offline: segue editável, e os dois itens mudados ficam \"Não enviado\"");
  await shoot(page, "campo-3-offline");
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a fila sai quando a rede volta", 90_000);
  await until(async () => (await page.getByText("Não enviado").count()) === 0, "o 'Não enviado' some");
  ok("a rede volta, a fila sai e o \"Não enviado\" some");

  step("12g", "A página do pull lida antes do envio daqui confirmar e entregue depois não volta a tela nem a versão (#144)");
  let deliverPage;
  const pageDelivered = new Promise((done) => (deliverPage = done));
  let pageRead;
  const read = new Promise((done) => (pageRead = done));
  const SYNC_INSPECTIONS = /\/api\/v1\/sync\/inspections/;
  const late = async (r) => {
    const response = await r.fetch();
    pageRead();
    await pageDelivered;
    await r.fulfill({ response });
  };
  await context.route(SYNC_INSPECTIONS, late);
  await context.setOffline(true);
  await wait(200);
  await context.setOffline(false);
  await read;
  const fromLate = puts.length;
  await mark(page, "Teto", "Regular");
  await inspectionSettled(page, user, "o Teto sincroniza com a página em voo");
  deliverPage();
  await wait(2000);
  await context.unroute(SYNC_INSPECTIONS, late);
  assert.ok(await checked(page, "Teto", "Regular"), "a página atrasada não desfaz o Teto na tela");
  await mark(page, "Armários", "Novo");
  await inspectionSettled(page, user, "os Armários sincronizam");
  assert.deepEqual(
    puts.slice(fromLate).map((put) => put.status),
    [200, 200],
    "sem 412: a store não voltou à versão da página",
  );
  const lateCozinha = (await serverInspection(user, campo)).body.rooms.find((room) => room.name === "Cozinha");
  const conditionOf = (name) => lateCozinha.items.find((item) => item.name === name).condition;
  assert.equal(conditionOf("Teto"), "fair");
  assert.equal(conditionOf("Armários"), "new");
  ok("a página lida antes do 200 chega depois: o Teto fica na tela, e o envio seguinte sai com a version certa, sem 412");

  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await shoot(page, "inspections");
  await page.getByRole("link", { name: "Nova vistoria" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Nova vistoria" }).waitFor();
  await shoot(page, "inspections-new");
  await page.getByRole("link", { name: "Cancelar" }).click();
  await goTo(page, "Clientes");

  step("12c", "Conflito na vistoria: outro aparelho muda os mesmos itens; estado 5, ConflictResolver e resolução mista");
  await goTo(page, "Vistorias");
  await linkOf(page, roteiro).click();
  await page.waitForURL(/\/inspections\/edit\?id=/);
  await openRoom(page, "Cozinha");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await mark(page, "Piso", "Ruim");
  await page.getByLabel("Observação: Paredes").fill("Mancha de umidade e rodapé solto.");
  await wait(1800);
  assert.ok((await outboxCount(page, user)) >= 1, "offline, a edição fica na fila");
  // O outro aparelho: o mesmo Piso e a mesma observação de Paredes, e uma observação na Sala que só ele muda.
  releasePull = await holdPull(context);
  const lastSeen = (await serverInspection(user, campo)).body;
  const otherDevice = {
    propertyId: lastSeen.propertyId,
    kind: lastSeen.kind,
    status: lastSeen.status,
    startedAt: lastSeen.startedAt,
    generalNotes: lastSeen.generalNotes,
    rooms: lastSeen.rooms.map((room) => ({
      id: room.id,
      name: room.name,
      position: room.position,
      notes: room.notes,
      items: room.items.map(({ id, name, position, condition, notes }) => {
        if (room.name === "Cozinha" && name === "Piso") return { id, name, position, condition: "absent", notes };
        if (room.name === "Cozinha" && name === "Paredes")
          return { id, name, position, condition, notes: "Mancha seca, sem infiltração." };
        if (room.name === "Sala" && name === "Piso") return { id, name, position, condition, notes: "Riscos perto da porta." };
        return { id, name, position, condition, notes };
      }),
    })),
  };
  const otherDeviceSaved = await callApi(`/api/v1/inspections/${campo}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${user.token}`,
      "if-match": `"${lastSeen.version}"`,
      "idempotency-key": uuidv7(),
    },
    body: JSON.stringify(otherDevice),
  });
  assert.equal(otherDeviceSaved.status, 200, `o PUT do outro aparelho respondeu ${otherDeviceSaved.status}`);
  ok(`outro aparelho gravou a version ${otherDeviceSaved.body.version}; este ainda tem a ${lastSeen.version}`);
  const fromFieldConflict = puts.length;
  await context.setOffline(false);
  await settled(page, user, puts, fromFieldConflict, 412, "o 412 tira a vistoria da fila");
  await releasePull();
  await page.getByText("Esta vistoria foi alterada em outro aparelho").waitFor();
  assert.equal(await page.getByText("Em conflito").count(), 2, "Piso e Paredes ficam \"Em conflito\"");
  await wait(1800);
  assert.equal(puts.length - fromFieldConflict, 1, "o conflito não volta sozinho para a fila");
  ok("412 com colisão → estado 5: o aviso, \"Resolver conflito\", Piso e Paredes \"Em conflito\", sem laço");
  await shoot(page, "campo-5-conflito");

  await page.getByRole("link", { name: "Resolver conflito" }).click();
  await page.getByRole("heading", { level: 2, name: "Resolver conflito" }).waitFor();
  const piso = page.getByRole("radiogroup", { name: "Piso · Condição" });
  const paredes = page.getByRole("radiogroup", { name: "Paredes · Observação" });
  assert.equal(await page.getByRole("radiogroup").count(), 2, "só o que colidiu");
  await piso.getByText("Ruim").click();
  await page.getByText("1 de 2 campos resolvidos").waitFor();
  ok("o resolver mostra só Piso e Paredes da Cozinha; Piso fica com o deste aparelho");
  await shoot(page, "conflito-edicao");
  await paredes.getByText("Mancha seca, sem infiltração.").click();
  const fromResolution = puts.length;
  await page.getByRole("button", { name: "Enviar resolução" }).click();
  await currentRoomIs(page, "Cozinha");
  await settled(page, user, puts, fromResolution, 200, "a resolução sincroniza");
  const resolution = puts.slice(fromResolution);
  assert.equal(resolution.length, 1);
  assert.equal(resolution[0].ifMatch, `"${otherDeviceSaved.body.version}"`);
  assert.notEqual(resolution[0].key, puts[fromFieldConflict].key, "a resolução sai com chave nova");
  const resolved = (await serverInspection(user, campo)).body;
  const itemIn = (roomName, itemName) =>
    resolved.rooms.find((room) => room.name === roomName).items.find((item) => item.name === itemName);
  assert.equal(itemIn("Cozinha", "Piso").condition, "poor");
  assert.equal(itemIn("Cozinha", "Paredes").notes, "Mancha seca, sem infiltração.");
  assert.equal(itemIn("Sala", "Piso").notes, "Riscos perto da porta.");
  assert.equal(await page.getByText("Esta vistoria foi alterada em outro aparelho").count(), 0);
  ok("misto: um PUT com If-Match do current e chave nova; o servidor fica com Piso daqui, Paredes de lá e a Sala de lá");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await goTo(page, "Clientes");

  step("12d", "Excluir vistoria: online pela lista, offline pela tela de campo e a criada offline, sem DELETE");
  const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const roteiroOption = `${roteiro} · Imobiliária Beta`;

  // Online, pela lista: o menu e a confirmação na tela de campo (prints), e a exclusão na linha da Table.
  const online = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria a excluir sincroniza");
  const onlineVersion = (await serverInspection(user, online)).body.version;
  // O aviso do Dialog vem do estado de sync da vistoria (o badge do banner) ou do formulário sujo. Lido antes, o banner
  // diz qual dos dois foi, se o aviso falso visto no #145 (e nunca mais reproduzido) voltar.
  const bannerBefore = (await page.getByRole("banner").textContent()).replace(/\s+/g, " ").trim();
  await page.getByRole("banner").getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Excluir vistoria" }).waitFor();
  await shoot(page, "excluir-1-menu");
  await page.getByRole("menuitem", { name: "Excluir vistoria" }).click();
  const synced = page.getByRole("dialog", { name: "Excluir esta vistoria?" });
  assert.ok(
    !(await synced.textContent()).includes("não enviadas"),
    `sincronizada, o Dialog não fala de alteração pendente (banner antes do menu: "${bannerBefore}"; com badge de sync, ` +
      "o aviso veio da fila; sem, do formulário sujo)",
  );
  await shoot(page, "excluir-2-confirmacao");
  await synced.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  // O DELETE fica 8 s no ar, para a linha "Excluindo" aparecer (e o print dela).
  await context.route("**/api/v1/inspections/*", async (r) => {
    if (r.request().method() === "DELETE") await wait(8000);
    return r.fallback();
  });
  const fromOnline = deletes.length;
  const onlineRow = inspectionRow(page, online);
  await (await askToDelete(page, onlineRow)).getByRole("button", { name: "Excluir vistoria" }).click();
  await onlineRow.getByText("Excluindo").waitFor();
  assert.equal(await onlineRow.getByRole("button", { name: "Mais ações" }).count(), 0, "a linha saindo não tem o ···");
  ok("online, pela lista: a linha fica \"Excluindo\", apagada e sem o ···, com o DELETE no ar");
  await shoot(page, "excluir-5-lista-pendente");
  await context.unroute("**/api/v1/inspections/*");
  await until(async () => (await onlineRow.count()) === 0 && (await outboxCount(page, user)) === 0, "a linha some no 204", 90_000);
  const onlineDelete = deletes.slice(fromOnline);
  assert.equal(onlineDelete.length, 1);
  assert.equal(onlineDelete[0].status, 204);
  assert.equal(onlineDelete[0].ifMatch, `"${onlineVersion}"`);
  assert.match(onlineDelete[0].key, UUID_V7);
  assert.equal((await serverInspection(user, online)).status, 404);
  ok(`DELETE com If-Match "${onlineVersion}" e chave v7 → 204; a linha some e o GET responde 404`);

  // Offline, pela tela de campo: uma edição na fila antes da exclusão nunca chega ao servidor depois dela. Com
  // `navigator.onLine` falso, a outbox não envia (ADR 0070): a edição nunca é tentada, e a exclusão a compacta
  // (frontend.md, "Escrita (push)"). O servidor só vê o DELETE, com a versão confirmada.
  const offline = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria a excluir offline sincroniza");
  const offlineVersion = (await serverInspection(user, offline)).body.version;
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  const fromPendingEdit = puts.length;
  await mark(page, "Paredes", "Ruim");
  await wait(1800);
  assert.ok((await outboxCount(page, user)) >= 1, "offline, a edição fica na fila");
  assert.equal(puts.length, fromPendingEdit, "offline, a edição nem é tentada");
  const fromOffline = { puts: puts.length, deletes: deletes.length };
  const pendingDialog = await askToDelete(page, page.getByRole("banner"));
  await pendingDialog.getByText("As alterações ainda não enviadas também são descartadas.", { exact: false }).waitFor();
  ok("offline com a edição na fila: o Dialog avisa que ela é descartada");
  await shoot(page, "excluir-3-confirmacao-offline");
  await pendingDialog.getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const offlineRow = inspectionRow(page, offline);
  await offlineRow.getByText("Excluindo").waitFor();
  await offlineRow.getByRole("link").click();
  await page.getByText("Exclusão aguardando envio").waitFor();
  assert.ok(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled(), "a tela fica só leitura");
  assert.equal(await page.getByRole("banner").getByRole("button", { name: "Mais ações" }).count(), 0);
  ok("a linha fica \"Excluindo\"; a tela de campo abre só leitura, com o aviso e sem o ···");
  await shoot(page, "excluir-6-campo-pendente");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await context.setOffline(false);
  await until(async () => (await offlineRow.count()) === 0 && (await outboxCount(page, user)) === 0, "a exclusão sai quando a rede volta", 90_000);
  await wait(2000);
  const offlineDelete = deletes.slice(fromOffline.deletes);
  assert.equal(offlineDelete.length, 1);
  assert.equal(offlineDelete[0].status, 204);
  assert.equal(puts.slice(fromPendingEdit).filter((put) => put.id === offline).length, 0, "a edição é compactada");
  assert.equal(offlineDelete[0].ifMatch, `"${offlineVersion}"`);
  assert.equal((await serverInspection(user, offline)).status, 404);
  ok("a rede volta: a edição nunca tentada é compactada, e só sai o DELETE, com a versão confirmada → 204, e o GET responde 404");

  // Cancelar (#117, ADR 0070): offline, a exclusão nunca tentada sai da fila pelo "Cancelar" de Pendências. A linha
  // sai do "Excluindo", a tela de campo volta editável, e com a rede de volta nenhum DELETE sai.
  const spared = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria a manter sincroniza");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  const fromCancelled = { puts: puts.length, deletes: deletes.length };
  await (await askToDelete(page, page.getByRole("banner"))).getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const cancelledRow = inspectionRow(page, spared);
  await cancelledRow.getByText("Excluindo").waitFor();
  await cancelledRow.getByRole("link").click();
  await page.getByText("Para mantê-la, cancele a exclusão em Pendências", { exact: false }).waitFor();
  await page.getByRole("button", { name: /^Pendências/ }).locator("visible=true").first().click();
  const pendingPanel = page.getByRole("dialog", { name: "Pendências" });
  const cancel = pendingPanel.getByRole("button", { name: "Cancelar" });
  await cancel.waitFor();
  assert.equal(await cancel.count(), 1, "só a exclusão nunca tentada tem o Cancelar");
  await shoot(page, "excluir-9-cancelar");
  await cancel.click();
  await pendingPanel.getByText("Tudo sincronizado.", { exact: false }).waitFor();
  await page.keyboard.press("Escape");
  await until(async () => (await page.getByText("Exclusão aguardando envio").count()) === 0, "o aviso da exclusão some", 5_000);
  assert.equal(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled(), false, "a tela volta editável");
  await mark(page, "Paredes", "Bom");
  ok("offline, \"Cancelar\" em Pendências: a exclusão sai da fila, o aviso some e a tela de campo volta editável");
  await shoot(page, "excluir-10-cancelada");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  assert.equal(await cancelledRow.getByText("Excluindo").count(), 0, "a linha sai do Excluindo");
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a edição depois do cancelamento sai", 90_000);
  await wait(2000);
  assert.equal(deletes.length, fromCancelled.deletes, "nenhum DELETE");
  assert.ok(puts.slice(fromCancelled.puts).some((put) => put.id === spared && put.status === 200), "a edição sai");
  assert.equal((await serverInspection(user, spared)).status, 200);
  ok("a rede volta: nenhum DELETE, a edição feita depois do cancelamento sai (200), e a vistoria segue no servidor");
  // Ela sai agora, online: os passos seguintes acham o imóvel com as vistorias de antes deste passo.
  await (await askToDelete(page, cancelledRow)).getByRole("button", { name: "Excluir vistoria" }).click();
  await until(
    async () => (await cancelledRow.count()) === 0 && (await outboxCount(page, user)) === 0,
    "a vistoria mantida sai depois",
    90_000,
  );

  // Criada offline e excluída antes de ser tentada: some na hora, e a volta da rede não manda nada dela. Para ela nunca
  // ser tentada, um cliente criado antes segura a fila (a primeira transação, tentada e em backoff, ADR 0034).
  await goTo(page, "Clientes");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  const holder = await create(page, "Cliente da fila");
  const local = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  const fromLocal = { puts: puts.length, deletes: deletes.length };
  await (await askToDelete(page, page.getByRole("banner"))).getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  // Sem resumo (nunca foi confirmada), a linha dela vem só da fila, que a lista relê a cada 1 s (ADR 0048): ela some
  // na próxima leitura, não no mesmo render. 2 s é uma leitura com folga (#145).
  await until(async () => (await inspectionRow(page, local).count()) === 0, "a criada offline some da lista", 2_000);
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a fila esvazia", 90_000);
  await wait(2000);
  assert.equal(puts.slice(fromLocal.puts).filter((put) => put.id === local).length, 0, "a criação não sai");
  assert.equal(deletes.length, fromLocal.deletes, "nenhum DELETE");
  assert.equal((await serverInspection(user, local)).status, 404);
  assert.equal((await serverClient(user, holder)).status, 200, "o cliente que segurava a fila sai");
  ok("criada offline e excluída: some na hora; com a rede, sai o cliente da frente e, da vistoria, nem PUT nem DELETE (GET 404)");
  await goTo(page, "Clientes");

  step("12e", "Conflitos da exclusão: excluída em outro aparelho (recriar e descartar) e alterada antes da exclusão");
  const ids = (inspection) => [
    inspection.id,
    ...inspection.rooms.flatMap((room) => [room.id, ...room.items.map((item) => item.id)]),
  ];
  const conditionsOf = (inspection) =>
    inspection.rooms.map((room) => [room.name, room.items.map((item) => [item.name, item.condition])]);

  // Excluída em outro aparelho e editada aqui: o PUT volta 410, e recriar a põe de volta com id novo.
  const gone = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria que o outro aparelho exclui sincroniza");
  // Até o 410, este aparelho não sabe da exclusão: com o pull, ela sairia daqui antes da edição.
  releasePull = await holdPull(context);
  await deleteOnServer(user, gone);
  const fromGone = puts.length;
  await mark(page, "Paredes", "Ruim");
  await settled(page, user, puts, fromGone, 410, "o 410 tira a edição da fila");
  await releasePull();
  await page.getByText("Esta vistoria foi excluída em outro aparelho").waitFor();
  await wait(1800);
  assert.equal(puts.length - fromGone, 1, "o 410 não volta sozinho para a fila");
  ok("PUT na vistoria excluída em outro aparelho → 410: o aviso na tela de campo, sem laço");
  await page.getByRole("link", { name: "Resolver conflito" }).click();
  await page.getByRole("heading", { name: "Vistoria excluída em outro aparelho" }).waitFor();
  await page.getByText("Neste aparelho: 1 item alterado em 1 ambiente.", { exact: false }).waitFor();
  await shoot(page, "excluir-7-excluida-em-outro-aparelho");
  const fromRecreate = puts.length;
  await page.getByRole("button", { name: "Recriar vistoria" }).click();
  await page.waitForURL((url) => url.pathname === "/inspections/edit" && url.searchParams.get("id") !== gone);
  const recreated = new URL(page.url()).searchParams.get("id");
  await currentRoomIs(page, "Sala");
  assert.ok(await checked(page, "Paredes", "Ruim"), "a recriada abre com o que estava aqui");
  await settled(page, user, puts, fromRecreate, 201, "a recriada sincroniza");
  const recreation = puts.slice(fromRecreate).filter((put) => put.id === recreated);
  assert.equal(recreation[0].ifMatch, undefined, "a recriada sai sem If-Match");
  const goneBody = { ...JSON.parse(puts[fromGone].body), id: gone };
  const recreatedBody = (await serverInspection(user, recreated)).body;
  assert.deepEqual(conditionsOf(recreatedBody), conditionsOf(goneBody));
  assert.ok(!ids(recreatedBody).some((id) => ids(goneBody).includes(id)), "ids novos na raiz, nos ambientes e nos itens");
  assert.equal((await serverInspection(user, gone)).status, 404);
  ok(`recriar: PUT sem If-Match → 201 com id novo (${recreated}), os mesmos itens e ids novos; a excluída segue 404`);

  // Excluída em outro aparelho, e descartada aqui: sai da lista, sem requisição.
  const dropped = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria a descartar sincroniza");
  releasePull = await holdPull(context);
  await deleteOnServer(user, dropped);
  const fromDropped = puts.length;
  await mark(page, "Paredes", "Ruim");
  await settled(page, user, puts, fromDropped, 410, "o 410 da vistoria a descartar");
  await releasePull();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const droppedRow = inspectionRow(page, dropped);
  await droppedRow.getByText("Conflito").waitFor();
  await droppedRow.getByRole("link").click();
  const fromDiscard = { puts: puts.length, deletes: deletes.length };
  await page.getByRole("button", { name: "Descartar alterações" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await until(async () => (await droppedRow.count()) === 0, "a descartada sai da lista");
  await wait(2000);
  assert.equal(puts.length, fromDiscard.puts, "descartar não manda PUT");
  assert.equal(deletes.length, fromDiscard.deletes, "nem DELETE");
  ok("descartar: a linha \"Conflito\" leva ao resolver, e a vistoria sai do aparelho sem requisição");

  // Alterada em outro aparelho e excluída aqui: o DELETE volta 412, e "Excluir mesmo assim" sai com a versão nova.
  const changed = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria que o outro aparelho muda sincroniza");
  releasePull = await holdPull(context);
  const changedVersion = await changeOnServer(user, changed, (room, item) =>
    room === "Sala" && item.name === "Piso" ? { ...item, condition: "absent" } : item,
  );
  const fromChanged = deletes.length;
  await (await askToDelete(page, page.getByRole("banner"))).getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const changedRow = inspectionRow(page, changed);
  await changedRow.getByText("Conflito").waitFor();
  assert.equal(deletes.slice(fromChanged)[0].status, 412);
  await releasePull();
  ok("DELETE com a versão de antes → 412: a linha volta, com \"Conflito\"");
  await changedRow.getByRole("link").click();
  const removal = page.getByRole("dialog", { name: "Excluir mesmo assim?" });
  await removal.waitFor();
  // Atrás do Dialog modal, a tela fica aria-hidden: os chips só aparecem com includeHidden.
  const behind = (condition) =>
    page
      .getByRole("radiogroup", { name: "Condição: Piso", includeHidden: true })
      .getByRole("radio", { name: condition, includeHidden: true });
  // O formulário recebe os valores no efeito depois do primeiro render com o Dialog: espera o chip, não só o Dialog.
  await until(
    async () => (await behind("Ausente").getAttribute("aria-checked")) === "true",
    "atrás do Dialog, o que o servidor tem",
    5000,
  );
  assert.ok(await behind("Novo").isDisabled(), "só leitura");
  await shoot(page, "excluir-8-exclusao-alterada");
  await removal.getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  await until(async () => (await changedRow.count()) === 0 && (await outboxCount(page, user)) === 0, "a exclusão confirmada sai", 90_000);
  const [refusedDelete, confirmedDelete] = deletes.slice(fromChanged);
  assert.equal(confirmedDelete.status, 204);
  assert.equal(confirmedDelete.ifMatch, `"${changedVersion}"`);
  assert.notEqual(confirmedDelete.key, refusedDelete.key, "o DELETE confirmado sai com chave nova");
  assert.equal((await serverInspection(user, changed)).status, 404);
  ok(`"Excluir mesmo assim": DELETE com If-Match "${changedVersion}" e chave nova → 204, e o GET responde 404`);

  // Alterada em outro aparelho e excluída aqui, e "Cancelar": fica com o servidor, editável.
  const keptInspection = await createInspection(page, roteiroOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria mantida sincroniza");
  releasePull = await holdPull(context);
  const keptVersion = await changeOnServer(user, keptInspection, (room, item) =>
    room === "Sala" && item.name === "Piso" ? { ...item, condition: "absent" } : item,
  );
  const fromKept = deletes.length;
  await (await askToDelete(page, page.getByRole("banner"))).getByRole("button", { name: "Excluir vistoria" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const keptRow = inspectionRow(page, keptInspection);
  await keptRow.getByText("Conflito").waitFor();
  await releasePull();
  await keptRow.getByRole("link").click();
  await page.getByRole("dialog", { name: "Excluir mesmo assim?" }).getByRole("button", { name: "Cancelar" }).click();
  await page.waitForURL((url) => url.pathname === "/inspections/edit");
  await until(async () => !(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled()), "a tela de campo volta a ser editável");
  assert.ok(await checked(page, "Piso", "Ausente"), "com o que o servidor tem");
  const fromKeptEdit = puts.length;
  await mark(page, "Paredes", "Bom");
  await settled(page, user, puts, fromKeptEdit, 200, "a edição depois de cancelar sincroniza");
  assert.equal(puts[fromKeptEdit].ifMatch, `"${keptVersion}"`);
  assert.equal(deletes.length - fromKept, 1, "nenhum DELETE depois de cancelar");
  assert.equal((await serverInspection(user, keptInspection)).status, 200);
  ok(`"Cancelar": a vistoria fica, editável, com o Piso do servidor; a edição seguinte sai com If-Match "${keptVersion}"`);
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  // O passo 14 abre a vistoria do imóvel pelo endereço: a recriada e a mantida saem, pela lista.
  for (const leftover of [recreated, keptInspection]) {
    await (await askToDelete(page, inspectionRow(page, leftover))).getByRole("button", { name: "Excluir vistoria" }).click();
    await until(async () => (await inspectionRow(page, leftover).count()) === 0, "a vistoria do 12e sai da lista", 90_000);
  }
  await goTo(page, "Clientes");

  step("12f", "Contexto novo do navegador: abrir pelo id o que só está no servidor (leitura por id, #101)");
  // Sem service worker, para o modo avião e o `route` do Playwright alcançarem o fetch da página (ver o passo 13).
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  // Sem o delta, o aparelho novo só tem o que abre pelo id: são os três GET. Liberado, o pull converge sem fila.
  const releaseFreshPull = await holdPull(fresh, { byId: false });
  const freshPage = await fresh.newPage();
  const freshPuts = watchPuts(freshPage);
  const gets = [];
  freshPage.on("response", (res) => {
    const path = new URL(res.url()).pathname;
    if (res.request().method() === "GET" && /^\/api\/v1\/(clients|properties|inspections)\//.test(path)) {
      gets.push(`${path.split("/")[3]} ${res.status()}`);
    }
  });
  const onServer = (await serverInspection(user, campo)).body;
  const place = (await serverProperty(user, onServer.propertyId)).body;
  const owner = (await serverClient(user, place.clientId)).body;
  await signIn(freshPage, user, { next: `/inspections/edit?id=${campo}` });
  await freshPage.getByRole("heading", { level: 1, name: roteiro }).waitFor();
  await freshPage.getByText(owner.name).first().waitFor();
  assert.deepEqual(gets, ["inspections 200", "properties 200", "clients 200"]);
  ok(`a vistoria abre com o imóvel e o cliente (${owner.name}): três GET, da vistoria ao cliente`);
  await shoot(freshPage, "id-1-aberta");
  const shownPiso = await chipsOf(freshPage, "Piso").getByRole("radio", { checked: true }).textContent();
  await wait(3000);
  assert.equal(freshPuts.length, 0, "abrir pelo id não põe nada na fila");
  assert.equal(await outboxCount(freshPage, user), 0);
  ok(`a tela de campo mostra o que o servidor tem (Piso "${shownPiso}"), e nada vai para a fila`);
  const freshPulled = freshPage.waitForResponse((res) => new URL(res.url()).pathname === "/api/v1/sync/inspections");
  await releaseFreshPull();
  await freshPulled;
  await wait(1500);
  assert.equal(freshPuts.length, 0, "o pull não põe nada na fila");
  assert.ok(await checked(freshPage, "Piso", shownPiso.trim()), "e a tela segue com o que o servidor tem");
  ok("liberado o pull, ele termina sem fila e sem mudar a tela");
  await freshPage.getByRole("link", { name: "Voltar", exact: true }).click();
  await inspectionRow(freshPage, campo).waitFor();
  ok("de volta na lista, a vistoria está neste aparelho");

  // 404: um id que o servidor não tem. Uma aba nova do mesmo navegador já entra pelo cookie (#132), sem /login.
  const missingPage = await fresh.newPage();
  await missingPage.goto(new URL(`/clients/edit?id=${uuidv7()}`, freshPage.url()).href);
  await missingPage.getByText("Este cliente não existe ou foi excluído.").waitFor();
  ok("id que o servidor não tem: \"Este cliente não existe ou foi excluído.\"");
  await shoot(missingPage, "id-2-nao-encontrado");
  await missingPage.close();

  // Sem rede, num contexto que nunca viu o cliente: o aviso, e a busca de novo quando a rede volta.
  const offlineContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  const releaseOfflinePull = await holdPull(offlineContext);
  const offlinePage = await offlineContext.newPage();
  await offlinePage.route("**/api/v1/clients/**", (r) => r.abort("internetdisconnected"));
  await signIn(offlinePage, user, { next: `/clients/edit?id=${owner.id}` });
  await offlinePage.getByText("Este cliente ainda não está neste aparelho.", { exact: false }).waitFor();
  ok("sem rede: o aviso de abrir uma vez com internet");
  await shoot(offlinePage, "id-3-sem-rede");
  await offlinePage.unroute("**/api/v1/clients/**");
  await releaseOfflinePull();
  await offlineContext.setOffline(true);
  await offlineContext.setOffline(false);
  await until(async () => (await offlinePage.getByLabel("Nome").inputValue().catch(() => "")) === owner.name, "o cliente chega quando a rede volta");
  ok(`a rede volta: a busca sai sozinha, e o formulário abre com "${owner.name}"`);
  await offlineContext.close();
  await fresh.close();

  step("12h", "Concluir (#179): o que falta abre o ambiente do erro; offline, a conclusão sai uma vez só; o locked adota o servidor");
  // Num imóvel só dele: uma concluída não sai mais da lista, e o passo 14 abre a vistoria do Rua do Roteiro pelo endereço.
  await createProperty(page, "Imobiliária Beta", "Rua da Conclusão", { pending: false });
  const conclusaoOption = "Rua da Conclusão, 10 · Imobiliária Beta";
  const ROOMS = ["Sala", "Cozinha", "Banheiro", "Quarto", "Área de serviço"];
  const completions = (id) =>
    puts.filter((put) => put.id === id && JSON.parse(put.body ?? "{}").status === "completed");

  const concluir = await createInspection(page, conclusaoOption);
  for (const room of ROOMS) {
    if (room !== "Sala") await openRoom(page, room);
    await markRoom(page, room === "Cozinha" ? ["Armários"] : []);
  }
  await inspectionSettled(page, user, "a vistoria a concluir sincroniza");
  await page.getByRole("button", { name: "Concluir vistoria" }).waitFor();
  await shoot(page, "concluir-1-ultimo-ambiente");
  await page.getByRole("button", { name: "Concluir vistoria" }).click();
  await currentRoomIs(page, "Cozinha");
  await page.getByText("Faltam itens para concluir").waitFor();
  assert.equal(await chipsOf(page, "Armários").getAttribute("aria-invalid"), "true", "o chip do item sem condição");
  assert.equal(await page.getByRole("dialog").count(), 0, "com algo faltando, o Dialog não abre");
  await shoot(page, "concluir-3-faltam-itens");
  await wait(1800);
  assert.equal(completions(concluir).length, 0, "nada da conclusão vai para a fila");
  ok("\"Concluir vistoria\" com um item sem condição: abre a Cozinha, marca o chip e não enfileira nada");

  await mark(page, "Armários", "Bom");
  await inspectionSettled(page, user, "o item que faltava sincroniza");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await openRoom(page, "Área de serviço");
  await page.getByRole("button", { name: "Concluir vistoria" }).click();
  const confirmar = page.getByRole("dialog", { name: "Concluir esta vistoria?" });
  await confirmar.waitFor();
  await shoot(page, "concluir-2-confirmacao");
  await confirmar.getByRole("button", { name: "Concluir vistoria" }).click();
  await page.getByText("Conclusão aguardando envio").waitFor();
  assert.ok(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled(), "concluída, só leitura");
  assert.equal(await page.getByRole("banner").getByRole("button", { name: "Mais ações" }).count(), 0, "sem o ···");
  await shoot(page, "concluir-4-aguardando-envio");
  await page.reload();
  await page.getByText("Conclusão aguardando envio").waitFor();
  assert.ok(await chipsOf(page, "Piso").getByRole("radio", { name: "Novo" }).isDisabled(), "recarregada, segue só leitura");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  const concluirRow = inspectionRow(page, concluir);
  await concluirRow.getByText("Concluída").first().waitFor();
  await concluirRow.getByText("Salvo no aparelho").first().waitFor();
  await shoot(page, "concluir-7-lista");
  ok("offline: a tela fica só leitura com \"Conclusão aguardando envio\", também recarregada; a lista já diz \"Concluída\"");

  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a conclusão sai quando a rede volta", 90_000);
  await wait(2000);
  const sentCompletions = completions(concluir);
  assert.ok(sentCompletions.length > 0, "a conclusão foi enviada");
  assert.equal(new Set(sentCompletions.map((put) => put.key)).size, 1, "uma conclusão só, sempre com a mesma chave");
  assert.equal(sentCompletions.filter(succeeded).length, 1, "aceita uma vez só");
  const concluded = (await serverInspection(user, concluir)).body;
  assert.equal(concluded.status, "completed");
  assert.ok(concluded.completedAt, "o servidor gravou o completedAt");
  assert.deepEqual(concluded.completedBy, { id: user.id, name: user.name }, "o servidor gravou quem concluiu (#183)");
  // O endereço abre a tela de campo; a concluída também tem o link do laudo (#168).
  await concluirRow.getByRole("link").first().click();
  await page.getByText(`Vistoria concluída por ${user.name} em`, { exact: false }).waitFor();
  await shoot(page, "concluir-5-concluida");
  ok(`a rede volta: a conclusão chega uma vez só (${sentCompletions.map((put) => put.status).join(", ")}, mesma chave); a tela mostra quem concluiu e a data`);

  // O laudo (#168): pelo "Ver laudo", recarregado em modo avião, e o PDF sem o shell, um ambiente por página.
  await page.getByRole("link", { name: "Ver laudo" }).click();
  await page.waitForURL(/\/inspections\/report\?id=/);
  const laudo = page.getByRole("article", { name: "Laudo de vistoria de entrada" });
  await laudo.getByText(`Concluída por ${user.name} em`, { exact: false }).waitFor();
  const rooms = await laudo.getByRole("region").count();
  assert.ok(rooms > 1, "o laudo tem os ambientes da vistoria");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await page.reload();
  await laudo.getByText(`Concluída por ${user.name} em`, { exact: false }).waitFor();
  await shootReport(page, "laudo");
  await page.emulateMedia({ media: "print" });
  for (const [what, locator] of [
    ["a sidebar", page.getByRole("navigation").first()],
    ["o header", page.getByRole("banner")],
    ["o botão de imprimir", page.getByRole("button", { name: "Imprimir ou salvar PDF" })],
    ["o aviso offline", page.getByText("Você está offline")],
  ]) {
    assert.equal(await locator.isVisible(), false, `na impressão, ${what} some`);
  }
  assert.ok(await laudo.isVisible(), "na impressão, a folha fica");
  const pdf = await page.pdf({ format: "A4" });
  await page.emulateMedia({ media: null });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-", "o laudo vira PDF");
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0;
  assert.ok(pages >= rooms, `um ambiente por página (${rooms} ambientes, ${pages} páginas)`);
  if (reportDir) {
    mkdirSync(reportDir, { recursive: true });
    writeFileSync(join(reportDir, "laudo.pdf"), pdf);
  }
  await context.setOffline(false);
  ok(`o laudo abre em modo avião e vira PDF sem o shell: ${pages} páginas A4 para ${rooms} ambientes`);
  await page.goBack();
  await page.getByText(`Vistoria concluída por ${user.name} em`, { exact: false }).waitFor();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();

  // Concluída em outro aparelho enquanto este a edita offline: o PUT daqui volta 409 locked.
  const travada = await createInspection(page, conclusaoOption);
  await mark(page, "Piso", "Bom");
  await inspectionSettled(page, user, "a vistoria a travar sincroniza");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await mark(page, "Paredes", "Ruim");
  await wait(1800);
  const remote = await completeOnServer(user, travada);
  await context.setOffline(false);
  await page.getByText("Esta vistoria foi concluída em outro aparelho").waitFor({ timeout: 90_000 });
  await page.getByText(`Vistoria concluída por ${user.name} em`, { exact: false }).waitFor();
  await shoot(page, "concluir-6-outro-aparelho");
  await until(async () => await checked(page, "Paredes", "Bom"), "a tela mostra o que o servidor tem", 10_000);
  assert.ok(await chipsOf(page, "Paredes").getByRole("radio", { name: "Novo" }).isDisabled(), "só leitura");
  await until(async () => (await outboxCount(page, user)) === 0, "a edição sai da fila", 90_000);
  const lockedPut = puts.filter((put) => put.id === travada).at(-1);
  assert.equal(lockedPut?.status, 409, "o PUT daqui volta locked");
  assert.equal((await serverInspection(user, travada)).body.version, remote.version, "o servidor fica como o outro deixou");
  ok("concluída em outro aparelho: o PUT daqui volta 409 locked, a tela adota o servidor, fica só leitura e avisa no toast");
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  step("12i", "Saída (#170): offline, da entrada concluída mais recente do imóvel; recarregada, segue; com a rede, chega com a referência e as cópias; depois, a entrada usada diz que já tem saída (#184)");
  // No imóvel do 12h há duas entradas concluídas: a `concluir` e a `travada`, a mais recente, que vem escolhida.
  const entrada = (await serverInspection(user, travada)).body;
  if (shotsDir) {
    // O aviso do locked do 12h ainda pode estar na tela: os prints da saída saem sem ele, se ele sair a tempo.
    await page
      .getByText("Esta vistoria foi concluída em outro aparelho")
      .waitFor({ state: "hidden", timeout: 15_000 })
      .catch(() => {});
  }
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await goTo(page, "Vistorias");
  await page.getByRole("link", { name: "Nova vistoria" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Nova vistoria" }).waitFor();
  await page.getByLabel("Imóvel").click();
  await page.getByRole("option", { name: "Rua do Roteiro, 10 · Imobiliária Beta" }).click();
  // Antes do 12j a conta não tem roteiro: a entrada parte do roteiro padrão (#174).
  assert.equal(
    await page.getByLabel("Roteiro", { exact: true }).textContent(),
    "Roteiro padrão · 5 ambientes, 29 itens",
    "sem roteiro no aparelho, o padrão",
  );
  await shootNew(page, "roteiro-padrao");
  await page.getByRole("radio", { name: "Saída" }).click();
  await page.getByText("Este imóvel não tem vistoria de entrada concluída").waitFor();
  assert.ok(await page.getByRole("button", { name: "Começar vistoria" }).isDisabled(), "sem entrada, não começa");
  await shoot(page, "saida-3-sem-entrada");
  ok("imóvel sem entrada concluída: o aviso, e \"Começar vistoria\" desabilitado");

  await page.getByLabel("Imóvel").click();
  await page.getByRole("option", { name: conclusaoOption }).click();
  const moveInSelect = page.getByLabel("Vistoria de entrada");
  await moveInSelect.waitFor();
  await moveInSelect.click();
  const moveInOptions = await page.getByRole("option").allTextContents();
  await page.keyboard.press("Escape");
  assert.equal(moveInOptions.length, 2, `as duas entradas concluídas do imóvel: ${moveInOptions.join(" | ")}`);
  assert.equal(await moveInSelect.textContent(), moveInOptions[0], "a mais recente vem escolhida");
  await shoot(page, "saida-1-nova");
  await page.getByRole("button", { name: "Começar vistoria" }).click();
  await page.waitForURL(/\/inspections\/edit\?id=/);
  await currentRoomIs(page, "Sala");
  const saida = new URL(page.url()).searchParams.get("id");
  await page.getByText("Na entrada").first().waitFor();
  assert.equal(await checked(page, "Piso", "Bom"), false, "a saída nasce sem condição");
  await mark(page, "Piso", "Bom");
  await mark(page, "Paredes", "Ruim");
  await shoot(page, "saida-2-campo");
  await wait(1800);
  await page.reload();
  await currentRoomIs(page, "Sala");
  await until(async () => await checked(page, "Paredes", "Ruim"), "recarregada, a marcação segue", 10_000);
  await page.getByText("Na entrada").first().waitFor();
  ok("offline: a saída nasce da entrada mais recente, com o que ela tinha ao lado de cada item, e volta ao recarregar");

  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a saída sai quando a rede volta", 90_000);
  const moveOut = (await serverInspection(user, saida)).body;
  assert.equal(moveOut.kind, "moveOut");
  assert.equal(moveOut.referenceInspectionId, travada, "a referência é a entrada escolhida");
  const itemsOf = (inspection) => inspection.rooms.flatMap((room) => room.items.map((item) => ({ room: room.name, ...item })));
  const [copies, originals] = [itemsOf(moveOut), itemsOf(entrada)];
  assert.deepEqual(
    copies.map(({ room, name, referenceCondition, referenceNotes }) => ({ room, name, referenceCondition, referenceNotes })),
    originals.map(({ room, name, condition, notes }) => ({ room, name, referenceCondition: condition, referenceNotes: notes })),
    "cada item da saída tem a condição e a observação da entrada",
  );
  assert.ok(copies.every((item) => !originals.some((original) => original.id === item.id)), "ids novos");
  assert.deepEqual(
    copies.filter((item) => item.condition !== null).map(({ room, name, condition }) => `${room}/${name}=${condition}`),
    ["Sala/Piso=good", "Sala/Paredes=poor"],
    "só o que foi marcado aqui",
  );
  ok(`a rede volta: a saída chega com a referência e as ${copies.length} cópias, e só as duas condições marcadas`);
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();

  // #184: de volta à Nova vistoria, a `travada` já tem a saída acima; a outra entrada vem escolhida, e começar outra
  // saída da `travada` pede confirmação.
  await page.getByRole("link", { name: "Nova vistoria" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Nova vistoria" }).waitFor();
  await page.getByLabel("Imóvel").click();
  await page.getByRole("option", { name: conclusaoOption }).click();
  await page.getByRole("radio", { name: "Saída" }).click();
  await moveInSelect.waitFor();
  const [usedLabel, otherLabel] = [`${moveInOptions[0]} · já tem saída`, moveInOptions[1]];
  await until(async () => (await moveInSelect.textContent()) === otherLabel, "a entrada sem saída vem escolhida", 10_000);
  await moveInSelect.click();
  assert.deepEqual(
    await page.getByRole("option").allTextContents(),
    [usedLabel, otherLabel],
    "a entrada usada diz que já tem saída",
  );
  await page.getByRole("option", { name: usedLabel }).click();
  // O rótulo corta no celular: a descrição diz que a escolhida já tem saída.
  await page.getByText("Esta entrada já tem uma saída neste aparelho; começar outra pede confirmação.").waitFor();
  await shoot(page, "saida-4-ja-tem-saida");
  await page.getByRole("button", { name: "Começar vistoria" }).click();
  const confirmDialog = page.getByRole("dialog", { name: "Esta entrada já tem saída" });
  await confirmDialog.waitFor();
  await shoot(page, "saida-5-confirmar");
  await confirmDialog.getByRole("button", { name: "Cancelar" }).click();
  await confirmDialog.waitFor({ state: "hidden" });
  assert.match(page.url(), /\/inspections\/new/, "cancelar fica na Nova vistoria");
  assert.equal(await outboxCount(page, user), 0, "cancelar não cria");
  ok("a entrada usada diz \"· já tem saída\", a outra vem escolhida, e começar outra saída dela pede confirmação; cancelar não cria");
  await page.getByRole("link", { name: "Cancelar" }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();

  step("12j", "Roteiro (#173): criar e reordenar offline, no desktop e no celular; recarregado, segue; com a rede, chega na ordem");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await goTo(page, "Roteiros");
  await page.getByText("Nenhum roteiro ainda").waitFor();
  await shootTemplates(page, "lista-vazia");
  await page.getByRole("link", { name: "Novo roteiro" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Novo roteiro" }).waitFor();
  await page.getByLabel("Nome do roteiro").fill("Roteiro do spike");
  const addItems = async (...names) => {
    for (const name of names) {
      await page.getByRole("button", { name: "Adicionar item" }).click();
      await page.getByRole("list", { name: "Itens" }).getByRole("textbox").last().fill(name);
    }
  };
  await page.getByLabel("Nome do ambiente").fill("Sala");
  await addItems("Piso", "Teto");
  for (const [room, ...things] of [["Cozinha", "Pia"], ["Banheiro", "Box", "Ralo"]]) {
    await page.getByRole("button", { name: "Adicionar ambiente" }).click();
    // Desde o #200, "Adicionar ambiente" abre o Sheet dos ambientes prontos; "Ambiente vazio" é o de antes.
    await page.getByRole("dialog", { name: "Adicionar ambientes" }).getByRole("button", { name: "Ambiente vazio" }).click();
    await page.getByLabel("Nome do ambiente").fill(room);
    await addItems(...things);
  }
  assert.deepEqual(await sortableOrder(page, "Ambientes"), ["Sala", "Cozinha", "Banheiro"]);
  await drag(page, page.getByRole("button", { name: "Mover Banheiro", exact: true }), page.getByRole("button", { name: "Mover Sala", exact: true }));
  await until(async () => (await sortableOrder(page, "Ambientes"))[0] === "Banheiro", "o Banheiro arrastado para o topo");
  await page.getByRole("list", { name: "Ambientes" }).getByRole("button", { name: /^Sala/ }).click();
  await until(async () => (await page.getByLabel("Nome do ambiente").inputValue()) === "Sala", "a Sala aberta");
  await drag(page, page.getByRole("button", { name: "Mover Teto", exact: true }), page.getByRole("button", { name: "Mover Piso", exact: true }), async () => {
    if (!templatesDir) return;
    mkdirSync(templatesDir, { recursive: true });
    await page.screenshot({ path: join(templatesDir, "editor-arrastando-desktop.png") });
    ok("print editor-arrastando (desktop)");
  });
  await until(async () => (await sortableOrder(page, "Itens"))[0] === "Teto", "o Teto arrastado acima do Piso");
  assert.deepEqual(await sortableOrder(page, "Ambientes"), ["Banheiro", "Sala", "Cozinha"]);
  await shootTemplates(page, "editor");
  await page.getByRole("button", { name: "Salvar roteiro" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  const templateRow = page.getByRole("row", { name: /Roteiro do spike/ });
  await templateRow.getByText("Salvo no aparelho").waitFor();
  const templateId = new URL(await templateRow.getByRole("link").getAttribute("href"), "http://x").searchParams.get("id");
  ok("desktop, offline: três ambientes com itens, o Banheiro e o Teto arrastados pela alça, e \"Salvo no aparelho\" na lista");

  await page.reload();
  await templateRow.getByText("Salvo no aparelho").waitFor();
  await shootTemplates(page, "lista");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: /Roteiro do spike/ }).locator("visible=true").first().click();
  await page.getByRole("heading", { level: 1, name: "Roteiro do spike" }).waitFor();
  await shootTemplates(page, "editor-ambientes");
  await page.getByRole("list", { name: "Ambientes" }).getByRole("button", { name: /^Cozinha/ }).click();
  await page.getByRole("heading", { level: 1, name: "Cozinha" }).waitFor();
  await addItems("Torneira");
  await drag(page, page.getByRole("button", { name: "Mover Torneira", exact: true }), page.getByRole("button", { name: "Mover Pia", exact: true }));
  await until(async () => (await sortableOrder(page, "Itens"))[0] === "Torneira", "a Torneira arrastada para o topo");
  await page.getByRole("banner").getByRole("button", { name: "Voltar" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiro do spike" }).waitFor();
  assert.equal(await page.getByLabel("Nome do roteiro").inputValue(), "Roteiro do spike");
  await page.getByRole("button", { name: "Salvar roteiro" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal((await serverTemplate(user, templateId)).status, 404, "o roteiro não pode estar no servidor ainda");
  ok("recarregado em modo avião, segue; no celular, a Torneira entra na Cozinha e vai para o topo, e o Voltar não perde nada");

  const templatesSentFrom = Date.now();
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "o roteiro sai quando a rede volta", 90_000);
  const sentTemplate = (await serverTemplate(user, templateId)).body;
  assert.equal(sentTemplate.name, "Roteiro do spike");
  assert.deepEqual(
    sentTemplate.rooms.map((room) => [room.name, room.position, room.items.map((thing) => thing.name)]),
    [
      ["Banheiro", 0, ["Box", "Ralo"]],
      ["Sala", 1, ["Teto", "Piso"]],
      ["Cozinha", 2, ["Torneira", "Pia"]],
    ],
    "o servidor tem os ambientes e os itens na ordem das telas",
  );
  const templatePuts = puts.filter((put) => put.entity === "templates" && put.at >= templatesSentFrom);
  const acceptedKeys = templatePuts.filter(succeeded).map((put) => put.key);
  assert.ok(acceptedKeys.length >= 1, "o roteiro chega por PUT");
  assert.equal(new Set(acceptedKeys).size, acceptedKeys.length, "cada transação chega uma vez só");
  await templateRow.getByText("Salvo no aparelho").waitFor({ state: "hidden" });
  ok(`a rede volta: o roteiro chega em ${acceptedKeys.length} PUT, cada chave uma vez, com os ambientes e os itens na ordem`);

  await goTo(page, "Clientes");

  step("12k", "Nova vistoria pelo roteiro (#174): offline, a entrada parte do \"Roteiro do spike\"; renomear o ambiente no roteiro não a muda; com a rede, chega com os ambientes dele e ids novos");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await goTo(page, "Vistorias");
  await page.getByRole("link", { name: "Nova vistoria" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Nova vistoria" }).waitFor();
  await page.getByLabel("Imóvel").click();
  // No imóvel do 12h: o passo 14 abre a vistoria do Rua do Roteiro pelo endereço, que precisa ser a única de lá.
  await page.getByRole("option", { name: conclusaoOption }).click();
  const templateSelect = page.getByLabel("Roteiro", { exact: true });
  const spikeTemplate = "Roteiro do spike · 3 ambientes, 6 itens";
  await until(async () => (await templateSelect.textContent()) === spikeTemplate, "o roteiro do aparelho vem escolhido");
  await templateSelect.click();
  assert.deepEqual(await page.getByRole("option").allTextContents(), [spikeTemplate], "só os roteiros do aparelho, sem o padrão");
  await page.getByRole("option", { name: spikeTemplate }).click();
  await shootTemplateOptions(page, "roteiro-escolhido");
  await page.getByRole("button", { name: "Começar vistoria" }).click();
  await page.waitForURL(/\/inspections\/edit\?id=/);
  await currentRoomIs(page, "Banheiro");
  const fromTemplate = new URL(page.url()).searchParams.get("id");
  await mark(page, "Box", "Bom");
  await openRoom(page, "Cozinha");
  await chipsOf(page, "Torneira").waitFor();
  await wait(1800);
  ok("offline: a entrada nasce do roteiro do aparelho, aberta no Banheiro, o primeiro dele, com a Torneira na Cozinha");

  await goTo(page, "Roteiros");
  await page.getByRole("link", { name: /Roteiro do spike/ }).locator("visible=true").first().click();
  await page.getByRole("heading", { level: 1, name: "Roteiro do spike" }).waitFor();
  await page.getByRole("list", { name: "Ambientes" }).getByRole("button", { name: /^Banheiro/ }).click();
  await until(async () => (await page.getByLabel("Nome do ambiente").inputValue()) === "Banheiro", "o Banheiro aberto");
  await page.getByLabel("Nome do ambiente").fill("Lavabo");
  await page.getByRole("button", { name: "Salvar roteiro" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  await page.goto(new URL(`/inspections/edit?id=${fromTemplate}`, page.url()).href);
  // O rascunho guarda o ambiente aberto (ADR 0036): ela volta na Cozinha.
  await currentRoomIs(page, "Cozinha");
  await openRoom(page, "Banheiro");
  assert.ok(await checked(page, "Box", "Bom"), "a marcação segue");
  const steps = page.getByRole("navigation", { name: "Ambientes" });
  assert.equal(await steps.getByRole("button", { name: /^Lavabo/ }).count(), 0, "o roteiro renomeado não muda a vistoria");
  await wait(1800);
  await page.reload();
  await currentRoomIs(page, "Banheiro");
  ok("ainda offline, o Banheiro vira Lavabo no roteiro; a vistoria, reaberta e recarregada, segue com o Banheiro e a marcação");

  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a entrada e o roteiro saem quando a rede volta", 90_000);
  const fromServer = (await serverInspection(user, fromTemplate)).body;
  assert.deepEqual(
    fromServer.rooms.map((room) => [room.name, room.position, room.items.map((thing) => thing.name)]),
    [
      ["Banheiro", 0, ["Box", "Ralo"]],
      ["Sala", 1, ["Teto", "Piso"]],
      ["Cozinha", 2, ["Torneira", "Pia"]],
    ],
    "a entrada tem os ambientes e os itens do roteiro, na ordem dele",
  );
  const renamed = (await serverTemplate(user, templateId)).body;
  assert.equal(renamed.rooms[0].name, "Lavabo", "o roteiro chega renomeado");
  const idsOf = (rooms) => rooms.flatMap((room) => [room.id, ...room.items.map((thing) => thing.id)]);
  const templateIds = new Set(idsOf(renamed.rooms));
  assert.ok(idsOf(fromServer.rooms).every((id) => !templateIds.has(id)), "ids novos, nenhum do roteiro");
  ok("a rede volta: a entrada chega com os 3 ambientes e os 6 itens do roteiro, ids novos, e o roteiro com o Lavabo");

  step("12l", "Ambientes e itens (#171): offline, incluir, nomear, avaliar, arrastar e remover itens e ambientes; recarregada, segue; com a rede, chega na ordem da tela");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await openRoom(page, "Banheiro");
  // A tela lê a outbox a cada segundo: o print espera ela saber que o 12k esvaziou a fila.
  await wait(1500);
  const visible = (name) => page.getByRole("button", { name, exact: true }).locator("visible=true").first();
  await shootStructure(page, "avaliando");
  await visible("Adicionar item").click();
  await page.getByText("Editando itens · 3 de 60").waitFor();
  await page.getByRole("textbox", { name: "Nome do item 3" }).fill("Espelho");
  await drag(page, page.getByRole("button", { name: "Mover Espelho", exact: true }), page.getByRole("button", { name: "Mover Box", exact: true }));
  await until(
    async () => (await sortableOrder(page, "Itens")).join() === "Espelho,Box,Ralo",
    "o Espelho arrastado para o topo",
  );
  await page.getByRole("button", { name: "Remover Ralo", exact: true }).click();
  await shootStructure(page, "editando-itens");
  await visible("Adicionar item").click();
  await visible("Pronto").click();
  await page.getByText("Informe o nome do item.").waitFor();
  await shootStructure(page, "nome-invalido");
  await page.getByRole("button", { name: "Remover Item 3", exact: true }).click();
  await visible("Pronto").click();
  await mark(page, "Espelho", "Bom");
  ok("itens: o Espelho entra, nomeado, no topo e avaliado; o Ralo sai; o nome vazio não deixa sair da edição");

  await page.getByRole("banner").getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Editar ambientes" }).click();
  const sheet = page.getByRole("dialog", { name: "Ambientes" });
  await sheet.getByText("3 de 40 · Arraste pela alça para mudar a ordem.").waitFor();
  await sheet.getByRole("button", { name: "Adicionar ambiente" }).click();
  await sheet.getByRole("textbox", { name: "Nome do ambiente 4" }).fill("Varanda");
  await drag(page, sheet.getByRole("button", { name: "Mover Cozinha", exact: true }), sheet.getByRole("button", { name: "Mover Banheiro", exact: true }));
  const roomNames = async () =>
    Promise.all((await sheet.getByRole("list", { name: "Ambientes" }).getByRole("textbox").all()).map((field) => field.inputValue()));
  await until(async () => (await roomNames()).join() === "Cozinha,Banheiro,Sala,Varanda", "a Cozinha arrastada para o topo");
  await shootStructure(page, "ambientes");
  await sheet.getByRole("button", { name: "Remover Sala", exact: true }).click();
  const confirmRemoval = page.getByRole("dialog", { name: "Remover ambiente?" });
  await confirmRemoval.getByText("Sala tem 2 itens. Eles saem da vistoria junto com o ambiente.").waitFor();
  await shootStructure(page, "remover-ambiente");
  await confirmRemoval.getByRole("button", { name: "Remover ambiente", exact: true }).click();
  await sheet.getByRole("button", { name: "Pronto" }).click();
  await sheet.waitFor({ state: "hidden" });
  await currentRoomIs(page, "Banheiro");
  await openRoom(page, "Varanda");
  await page.getByText("Nenhum item neste ambiente").waitFor();
  await shootStructure(page, "ambiente-vazio");
  await visible("Adicionar item").click();
  await page.getByRole("textbox", { name: "Nome do item 1" }).fill("Piso");
  await visible("Pronto").click();
  await chipsOf(page, "Piso").waitFor();
  ok("ambientes: a Varanda entra e ganha o Piso, a Cozinha vai para o topo e a Sala sai pelo Dialog");

  await wait(1800);
  await page.reload();
  await currentRoomIs(page, "Varanda");
  const stepNames = await page.getByRole("navigation", { name: "Ambientes" }).getByRole("button").allInnerTexts();
  assert.deepEqual(
    stepNames.map((text) => text.split("\n")[0].trim()).filter((text) => ["Cozinha", "Banheiro", "Varanda", "Sala"].includes(text)),
    ["Cozinha", "Banheiro", "Varanda"],
    "recarregada offline, a ordem nova segue",
  );
  ok("recarregada em modo avião, a vistoria segue com a estrutura nova");

  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "a estrutura nova sai quando a rede volta", 90_000);
  const reshaped = (await serverInspection(user, fromTemplate)).body;
  assert.deepEqual(
    reshaped.rooms.map((room) => [room.name, room.position, room.items.map((thing) => [thing.name, thing.position])]),
    [
      ["Cozinha", 0, [["Torneira", 0], ["Pia", 1]]],
      ["Banheiro", 1, [["Espelho", 0], ["Box", 1]]],
      ["Varanda", 2, [["Piso", 0]]],
    ],
    "o servidor tem a lista da tela, com as position na ordem dela",
  );
  assert.equal(reshaped.rooms[1].items[0].condition, "good", "o Espelho chega avaliado");
  ok("a rede volta: o servidor tem a Cozinha, o Banheiro (Espelho, Box) e a Varanda (Piso), sem a Sala e o Ralo");

  step("12m", "Histórico do imóvel (#176): a linha do tempo da Rua da Conclusão, o laudo que volta para ela e a Nova vistoria com o imóvel escolhido");
  await goTo(page, "Imóveis");
  await page.getByRole("link", { name: "Rua da Conclusão, 10", exact: true }).first().click();
  await page.getByRole("heading", { level: 1, name: "Rua da Conclusão, 10" }).waitFor();
  const conclusaoId = new URL(page.url()).searchParams.get("id");
  // A 1440 px, o Card ao lado do formulário, sem abas.
  await page.getByRole("heading", { name: "Histórico do imóvel" }).waitFor();
  assert.equal(await page.getByRole("tab").count(), 0, "a partir de 1280 px, sem abas");
  const history = page.getByRole("list", { name: "Histórico do imóvel" });
  const historyItems = history.getByRole("listitem");
  await until(async () => (await historyItems.count()) === 4, "as quatro vistorias do imóvel", 10_000);
  const titles = await historyItems.evaluateAll((items) =>
    items.map((item) => item.querySelector("a > span:nth-child(2) > span")?.textContent),
  );
  assert.deepEqual(
    titles,
    ["Entrada · Em andamento", "Saída · Em andamento", "Entrada · Concluída", "Entrada · Concluída"],
    "a entrada do 12k, a saída do 12i e as duas entradas do 12h, da mais nova para a mais antiga",
  );
  assert.deepEqual(
    await historyItems.evaluateAll((items) => items.map((item) => item.getAttribute("data-marker"))),
    ["hollow", "hollow", "filled", "filled"],
    "a em andamento vazada, as concluídas cheias",
  );
  ok("a 1440 px, o Card \"Histórico do imóvel\" ao lado do formulário, com a entrada do 12k, a saída do 12i e as duas entradas do 12h");
  // Os prints: no celular, a aba Vistorias pelo ?tab=.
  await page.goto(`${page.url().split("&tab=")[0]}&tab=vistorias`);
  await history.waitFor();
  await shootHistory(page, "historico");

  // A concluída mais nova (a `travada`), confirmada, abre o laudo, que volta para o histórico.
  await historyItems.nth(2).getByRole("link").click();
  await page.waitForURL(/\/inspections\/report\?id=/);
  assert.equal(new URL(page.url()).searchParams.get("id"), travada, "o laudo da entrada mais nova");
  await page.getByRole("heading", { level: 1, name: "Laudo" }).waitFor();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.waitForURL(/\/properties\/edit\?id=.*&tab=vistorias/);
  await history.waitFor();
  ok("a concluída abre o laudo, e o \"Voltar\" dele cai no histórico do imóvel");

  await page.getByRole("link", { name: "Nova vistoria" }).click();
  await page.waitForURL(/\/inspections\/new\?propertyId=/);
  assert.equal(new URL(page.url()).searchParams.get("propertyId"), conclusaoId);
  await until(async () => (await page.getByLabel("Imóvel").textContent()) === conclusaoOption, "o imóvel vem escolhido", 10_000);
  ok("\"Nova vistoria\" abre a Nova vistoria com a Rua da Conclusão escolhida");

  // #235: a Rua da Conclusão tem a entrada do 12k em andamento. O aviso diz quando ela começou e leva a ela; começar
  // pede confirmação, e "Cancelar" não cria nada (o 12m2 conta 2 em andamento).
  const openAlert = page.getByRole("alert").filter({ hasText: "Este imóvel já tem uma entrada em andamento" });
  await openAlert.waitFor();
  assert.match(await openAlert.textContent(), /Iniciada em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\./, "o aviso tem o início");
  const openLink = openAlert.getByRole("link", { name: "Abrir a entrada" });
  assert.equal(
    new URL(await openLink.getAttribute("href"), page.url()).searchParams.get("id"),
    fromTemplate,
    "o link leva à entrada do 12k",
  );
  await shootNew(page, "entrada-em-andamento");
  await shootOpenMoveInConfirm(page, "entrada-em-andamento-confirmar");
  await page.getByRole("button", { name: "Começar vistoria" }).click();
  const openConfirm = openMoveInDialog(page);
  await openConfirm.waitFor();
  assert.ok(
    (await openConfirm.textContent()).includes("Outra entrada do mesmo imóvel costuma ser engano"),
    "o Dialog diz por que pergunta",
  );
  await openConfirm.getByRole("button", { name: "Cancelar" }).click();
  await openConfirm.waitFor({ state: "hidden" });
  assert.equal(new URL(page.url()).pathname, "/inspections/new", "Cancelar fica na Nova vistoria, sem criar");
  await openLink.click();
  await page.waitForURL(/\/inspections\/edit\?id=/);
  assert.equal(new URL(page.url()).searchParams.get("id"), fromTemplate, "o link abre a entrada do 12k");
  ok("entrada em andamento (#235): o aviso com o início e o link, que abre a do 12k; começar pede confirmação, e Cancelar não cria");
  await goTo(page, "Vistorias");

  // Sem vistorias: um imóvel novo, só para o EmptyState no Card e na aba.
  const vazio = await createProperty(page, "Imobiliária Beta", "Rua Sem Vistoria", { pending: false });
  await page.goto(new URL(`/properties/edit?id=${vazio}&tab=vistorias`, page.url()).href);
  await page.getByRole("heading", { name: "Nenhuma vistoria deste imóvel" }).waitFor();
  await shootHistory(page, "historico-vazio");
  ok("imóvel sem vistoria: o EmptyState no lugar da linha do tempo");
  await goTo(page, "Clientes");

  step("12m2", "Laudo com a cópia da conclusão (#234): mudar o endereço da Rua da Conclusão avisa o que muda; o laudo da concluída segue com o endereço da conclusão, também num aparelho novo");
  const conclusaoEdit = new URL(`/properties/edit?id=${conclusaoId}`, page.url()).href;
  /** Salva a Rua da Conclusão com o complemento `complement`, pelo aviso, e espera o envio. */
  const saveComplement = async (complement, shot) => {
    await page.goto(conclusaoEdit);
    await page.getByRole("heading", { name: "Histórico do imóvel" }).waitFor();
    await page.getByLabel("Complemento").fill(complement);
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    const aviso = page.getByRole("dialog", { name: "Salvar as alterações do imóvel?" });
    await aviso.waitFor();
    assert.equal(
      await aviso.getByText(/vistorias em andamento/).textContent(),
      "As 2 vistorias em andamento deste imóvel passam a usar o endereço novo. As 2 concluídas mantêm o endereço da conclusão no laudo.",
      "o aviso conta as duas em andamento e as duas concluídas do imóvel",
    );
    if (shot) await shootHistory(page, shot);
    return aviso;
  };
  // "Voltar" fecha sem salvar e deixa o que foi digitado.
  const voltar = await saveComplement("Bloco B", "salvar-com-vistorias");
  const beforeNotice = puts.length;
  await voltar.getByRole("button", { name: "Voltar" }).click();
  await voltar.waitFor({ state: "hidden" });
  assert.equal(await page.getByLabel("Complemento").inputValue(), "Bloco B", "Voltar deixa o formulário como estava");
  await wait(1500);
  assert.equal(puts.length, beforeNotice, "Voltar não enfileira nada");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.getByRole("dialog", { name: "Salvar as alterações do imóvel?" }).getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("heading", { level: 1, name: "Imóveis" }).waitFor();
  await until(async () => (await outboxCount(page, user)) === 0, "a edição do imóvel sai", 60_000);
  assert.equal((await serverProperty(user, conclusaoId)).body.complement, "Bloco B", "o servidor tem o complemento novo");
  ok("o aviso diz o que muda nas 2 em andamento e nas 2 concluídas; Voltar não salva, Salvar grava o complemento novo");

  // O laudo da concluída lê a cópia: o endereço sem o "Bloco B", aqui e no servidor.
  const copied = (await serverInspection(user, concluir)).body.completedSnapshot;
  assert.equal(copied?.property.street, "Rua da Conclusão", "a concluída tem a cópia do servidor");
  assert.equal(copied.property.complement, null, "a cópia é a da conclusão, sem o complemento novo");
  const reportOf = async (target) => {
    const sheet = target.getByRole("article", { name: "Laudo de vistoria de entrada" });
    const address = sheet.locator("dt:text-is('Imóvel') + dd");
    await address.waitFor({ timeout: 30_000 });
    return address.textContent();
  };
  await page.goto(new URL(`/inspections/report?id=${concluir}`, page.url()).href);
  const here = await reportOf(page);
  assert.ok(here.startsWith("Rua da Conclusão, 10 · ") && !here.includes("Bloco B"), `o laudo daqui segue com o endereço da conclusão: ${here}`);
  // Um aparelho novo baixa tudo pelo pull: tem só o imóvel com o "Bloco B", e o laudo mostra a cópia.
  const another = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  const anotherPage = await another.newPage();
  await signIn(anotherPage, user, { next: `/inspections/report?id=${concluir}` });
  const there = await reportOf(anotherPage);
  assert.equal(there, here, "o aparelho novo mostra o mesmo endereço da conclusão");
  await another.close();
  ok(`o laudo da concluída segue com "${here}", aqui e num aparelho novo, com o imóvel já no "Bloco B"`);

  // Volta o complemento: os passos seguintes procuram a Rua da Conclusão pelo endereço de antes.
  const desfazer = await saveComplement("", null);
  await desfazer.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("heading", { level: 1, name: "Imóveis" }).waitFor();
  await until(async () => (await outboxCount(page, user)) === 0, "a volta do complemento sai", 60_000);
  assert.equal((await serverProperty(user, conclusaoId)).body.complement, null);
  await goTo(page, "Clientes");

  step("12n", "Busca e filtros (#175): buscar a Rua da Conclusão, filtrar as concluídas, abrir uma e voltar para a lista filtrada; nada combina e Limpar filtros");
  await goTo(page, "Vistorias");
  const search = page.getByRole("searchbox", { name: "Buscar vistorias" });
  /** Os endereços e os status das linhas da Table, na ordem da lista. */
  const listed = () =>
    page.locator("tbody tr").evaluateAll((rows) => rows.map((row) => `${row.cells[0].textContent} · ${row.cells[3].textContent}`));
  /** Escolhe `option` no Select `name` da barra do desktop. */
  const pick = async (name, option) => {
    await page.getByRole("combobox", { name }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  await search.fill("rua da conclusao");
  await until(async () => (await listed()).length === 4, "as quatro vistorias da Rua da Conclusão", 10_000);
  assert.ok(
    (await listed()).every((row) => row.startsWith("Rua da Conclusão, 10")),
    "a busca sem acento acha só a Rua da Conclusão",
  );
  await pick("Filtrar por status", "Concluída");
  await until(async () => (await listed()).length === 2, "as duas concluídas", 10_000);
  assert.ok((await listed()).every((row) => row.endsWith("Concluída")), "só as concluídas");
  assert.equal(new URL(page.url()).search, "?q=rua+da+conclusao&status=completed", "os filtros ficam na URL");
  ok("a busca acha as quatro da Rua da Conclusão, e o Status deixa as duas concluídas; os filtros vão para a URL");
  await shootList(page, "filtros-aplicados");
  await shootOpenFilters(page);

  // A linha leva o ?voltar= com a lista filtrada: o "Voltar" do laudo volta para ela, com a busca e o Status.
  await page.locator("tbody tr").first().getByRole("link", { name: /^Laudo de / }).click();
  await page.waitForURL(/\/inspections\/report\?id=.*&voltar=/);
  await page.getByRole("heading", { level: 1, name: "Laudo" }).waitFor();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Vistorias" }).waitFor();
  assert.equal(new URL(page.url()).search, "?q=rua+da+conclusao&status=completed", "voltou para a lista filtrada");
  assert.equal(await search.inputValue(), "rua da conclusao", "com a busca");
  await until(async () => (await listed()).length === 2, "as duas concluídas de novo", 10_000);
  ok("o laudo de uma delas volta para a lista filtrada, com a busca e o Status");

  await pick("Filtrar por tipo", "Saída");
  await page.getByText("Nenhuma vistoria encontrada").waitFor();
  assert.equal(await page.locator("tbody tr").count(), 0, "sem tabela");
  await shootList(page, "sem-resultado");
  await page.getByRole("button", { name: "Limpar filtros" }).last().click();
  await until(async () => (await listed()).length > 4, "a lista inteira de volta", 10_000);
  assert.equal(await search.inputValue(), "", "a busca limpa");
  assert.equal(new URL(page.url()).search, "", "a URL sem filtros");
  ok("Saída não deixa nenhuma: \"Nenhuma vistoria encontrada\", e \"Limpar filtros\" volta a lista inteira");
  await goTo(page, "Clientes");

  step("12o", "Ambientes prontos (#200): offline, um roteiro só com prontos, no desktop e no celular; recarregado, segue; com a rede, chega com os itens do catálogo e ids novos");
  await context.setOffline(true);
  await page.getByText("Você está offline").waitFor();
  await goTo(page, "Roteiros");
  await page.getByRole("link", { name: "Novo roteiro" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Novo roteiro" }).waitFor();
  await page.getByLabel("Nome do roteiro").fill("Roteiro pronto");
  // O roteiro novo começa com um ambiente vazio; sem itens, ele sai direto.
  await page.getByRole("button", { name: "Remover ambiente" }).click();
  await page.getByText("Adicione um ambiente para incluir itens.").waitFor();
  const picker = page.getByRole("dialog", { name: "Adicionar ambientes" });
  const plusRoom = (name) => picker.getByRole("button", { name: `Somar ${name}`, exact: true });
  await page.getByRole("button", { name: "Adicionar ambiente" }).click();
  await picker.getByText("Escolha quantos de cada. Cabem mais 40 neste roteiro.").waitFor();
  assert.equal(await picker.getByRole("button", { name: "Adicionar ambientes" }).isDisabled(), true, "sem escolha, o botão desabilita");
  await shootPicker(page, "vazio");
  for (const name of ["Quarto", "Sala", "Quarto", "Banheiro"]) await plusRoom(name).click();
  await picker.getByText("4 escolhidos").waitFor();
  await shootPicker(page, "escolhidos");
  await picker.getByRole("button", { name: "Adicionar 4 ambientes" }).click();
  await picker.waitFor({ state: "hidden" });
  assert.deepEqual(await sortableOrder(page, "Ambientes"), ["Sala", "Quarto 1", "Quarto 2", "Banheiro"], "na ordem do catálogo, numerados");
  assert.equal(await page.getByLabel("Nome do ambiente").inputValue(), "Sala", "o primeiro novo aberto");
  await shootTemplates(page, "prontos-editor");
  await page.getByRole("button", { name: "Salvar roteiro" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  const readyRow = page.getByRole("row", { name: /Roteiro pronto/ });
  await readyRow.getByText("Salvo no aparelho").waitFor();
  const readyId = new URL(await readyRow.getByRole("link").getAttribute("href"), "http://x").searchParams.get("id");
  ok("desktop, offline: Sala, \"Quarto 1\", \"Quarto 2\" e Banheiro pelo Sheet, sem digitar nenhum item");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: /Roteiro pronto/ }).locator("visible=true").first().click();
  await page.getByRole("heading", { level: 1, name: "Roteiro pronto" }).waitFor();
  await page.getByRole("button", { name: "Adicionar ambiente" }).click();
  await picker.getByText("Escolha quantos de cada. Cabem mais 36 neste roteiro.").waitFor();
  await plusRoom("Varanda").click();
  await shootPicker(page, "escolhidos");
  await picker.getByRole("button", { name: "Adicionar 1 ambiente" }).click();
  await picker.waitFor({ state: "hidden" });
  // No celular, a tela segue nos ambientes.
  await page.getByRole("heading", { level: 1, name: "Roteiro pronto" }).waitFor();
  assert.deepEqual(await sortableOrder(page, "Ambientes"), ["Sala", "Quarto 1", "Quarto 2", "Banheiro", "Varanda"]);
  await shootTemplates(page, "prontos-editor-ambientes");
  await page.getByRole("button", { name: "Salvar roteiro" }).click();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Roteiros" }).waitFor();
  await page.getByRole("link", { name: /Roteiro pronto/ }).locator("visible=true").first().waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await readyRow.getByText("Salvo no aparelho").waitFor();
  assert.equal((await serverTemplate(user, readyId)).status, 404, "o roteiro pronto não pode estar no servidor ainda");
  ok("no celular, a Varanda entra no fim e a tela segue nos ambientes; recarregado em modo avião, segue \"Salvo no aparelho\"");

  const readySentFrom = Date.now();
  await context.setOffline(false);
  await until(async () => (await outboxCount(page, user)) === 0, "o roteiro pronto sai quando a rede volta", 90_000);
  const sentReady = (await serverTemplate(user, readyId)).body;
  const quarto = ["Piso", "Paredes", "Teto", "Porta", "Janela", "Armário"];
  assert.deepEqual(
    sentReady.rooms.map((room) => [room.name, room.position, room.items.map((thing) => thing.name)]),
    [
      ["Sala", 0, ["Piso", "Paredes", "Teto", "Portas", "Janelas", "Iluminação", "Tomadas e interruptores"]],
      ["Quarto 1", 1, quarto],
      ["Quarto 2", 2, quarto],
      ["Banheiro", 3, ["Piso", "Paredes", "Teto", "Vaso sanitário", "Pia e torneira", "Box e chuveiro"]],
      ["Varanda", 4, ["Piso", "Paredes", "Teto", "Guarda-corpo", "Porta"]],
    ],
    "o servidor tem os prontos na ordem, com os itens do catálogo",
  );
  const readyIds = sentReady.rooms.flatMap((room) => [room.id, ...room.items.map((thing) => thing.id)]);
  assert.equal(new Set(readyIds).size, readyIds.length, "ids todos diferentes, inclusive entre os dois Quartos");
  const readyKeys = puts
    .filter((put) => put.entity === "templates" && put.at >= readySentFrom)
    .filter(succeeded)
    .map((put) => put.key);
  assert.ok(readyKeys.length >= 1, "o roteiro pronto chega por PUT");
  assert.equal(new Set(readyKeys).size, readyKeys.length, "cada transação chega uma vez só");
  await readyRow.getByText("Salvo no aparelho").waitFor({ state: "hidden" });
  ok(`a rede volta: o roteiro pronto chega em ${readyKeys.length} PUT, cada chave uma vez, com ${readyIds.length} ids diferentes`);
  await goTo(page, "Clientes");

  step("12p", "Endereço pelo CEP (#185): a falha e o não encontrado só dão a dica; o encontrado preenche os vazios e põe o foco no Número; corrigir o CEP troca o que a consulta pôs; salvar segue pela outbox; na edição, trocar o CEP troca o endereço do registro");
  // A consulta responde pela rota da página, por cima da do `launch()`: nenhum provedor de verdade.
  const zipLookups = [];
  let releaseFound = () => {};
  const foundHeld = new Promise((done) => {
    releaseFound = done;
  });
  const zipAnswers = {
    "11111111": { status: 503, body: problem("upstream-unavailable", 503, "Serviço externo indisponível") },
    "99999999": { status: 404, body: problem("not-found", 404, "Não encontrado") },
    "01310100": {
      status: 200,
      held: foundHeld,
      body: JSON.stringify({ zipCode: "01310100", street: "Avenida Paulista", district: "Bela Vista", city: "São Paulo", state: "SP" }),
    },
    "35460000": {
      status: 200,
      body: JSON.stringify({ zipCode: "35460000", street: null, district: null, city: "Brumadinho", state: "MG" }),
    },
  };
  await page.route(ZIP_CODE_ROUTE, async (zipRoute) => {
    const zipCode = new URL(zipRoute.request().url()).pathname.split("/").pop();
    zipLookups.push(zipCode);
    const answer = zipAnswers[zipCode];
    await answer.held;
    await zipRoute.fulfill({
      status: answer.status,
      contentType: answer.status === 200 ? "application/json" : "application/problem+json",
      body: answer.body,
    });
  });
  const zipField = page.getByLabel("CEP");
  const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute("name"));
  await goTo(page, "Imóveis");
  await page.getByRole("link", { name: "Novo imóvel" }).first().click();
  await page.getByRole("heading", { level: 1, name: "Novo imóvel" }).waitFor();
  await page.getByLabel("Cliente").click();
  await page.getByRole("option", { name: "Imobiliária Beta" }).click();
  await page.getByLabel("Tipo").click();
  await page.getByRole("option", { name: "Casa" }).click();

  await zipField.fill("11111111");
  await page.getByText("Busca indisponível. Preencha à mão.").waitFor();
  assert.equal(await page.getByLabel("Rua").inputValue(), "", "a falha não preenche nada");
  await shootZipCode(page, "falhou");
  await zipField.fill("99999999");
  await page.getByText("CEP não encontrado. Preencha o endereço.").waitFor();
  await shootZipCode(page, "nao-encontrado");
  ok("503 e 404: só a dica sob o CEP, sem preencher nada");

  await zipField.fill("01310100");
  await page.getByText("Buscando endereço…").waitFor();
  await shootZipCode(page, "buscando");
  await zipField.focus();
  releaseFound();
  await until(async () => (await page.getByLabel("Rua").inputValue()) === "Avenida Paulista", "a rua do CEP");
  assert.equal(await page.getByLabel("Bairro").inputValue(), "Bela Vista");
  assert.equal(await page.getByLabel("Cidade").inputValue(), "São Paulo");
  assert.equal(await page.getByLabel("UF").inputValue(), "SP");
  assert.equal(await focusedName(), "number", "o foco vai para o Número");
  assert.equal(await page.getByText("Buscando endereço…").count(), 0, "a dica some");
  await shootZipCode(page, "encontrado");
  ok("01310-100: \"Buscando endereço…\", depois Rua, Bairro, Cidade e UF preenchidos e o foco no Número");

  await zipField.fill("35460000");
  await until(async () => (await page.getByLabel("Cidade").inputValue()) === "Brumadinho", "a cidade do CEP geral");
  assert.equal(await page.getByLabel("UF").inputValue(), "MG");
  assert.equal(await page.getByLabel("Rua").inputValue(), "", "a rua da consulta anterior sai");
  assert.equal(await page.getByLabel("Bairro").inputValue(), "", "o bairro da consulta anterior sai");
  assert.equal(await focusedName(), "street", "sem rua, o foco vai para a Rua");
  await shootZipCode(page, "cidade");
  assert.deepEqual(zipLookups, ["11111111", "99999999", "01310100", "35460000"], "uma consulta por CEP completo");
  ok("corrigido para o CEP geral 35460-000: Cidade e UF trocadas, Rua e Bairro da consulta anterior limpos, o foco na Rua");

  await page.getByLabel("Rua").fill("Rua do CEP");
  await page.getByLabel("Número").fill("7");
  await page.getByLabel("Bairro").fill("Centro");
  await page.getByRole("button", { name: "Salvar" }).click();
  const zipLink = linkOf(page, "Rua do CEP, 7");
  await zipLink.waitFor();
  const zipPropertyId = new URL(await zipLink.getAttribute("href"), "http://x").searchParams.get("id");
  await until(async () => (await outboxCount(page, user)) === 0, "o imóvel do CEP sai pela outbox");
  const zipProperty = (await serverProperty(user, zipPropertyId)).body;
  assert.deepEqual(
    [zipProperty.zipCode, zipProperty.street, zipProperty.district, zipProperty.city, zipProperty.state],
    ["35460000", "Rua do CEP", "Centro", "Brumadinho", "MG"],
  );
  ok("salvo: o imóvel chega ao servidor pela outbox, com a cidade e a UF da consulta");

  // Na edição, trocar o CEP troca o endereço do registro; o Número, que não vem do CEP, fica.
  await zipLink.click();
  await page.getByRole("heading", { level: 1, name: "Rua do CEP, 7" }).waitFor();
  await zipField.fill("01310100");
  await until(async () => (await page.getByLabel("Rua").inputValue()) === "Avenida Paulista", "a rua do CEP novo");
  assert.deepEqual(
    await Promise.all(["Bairro", "Cidade", "UF", "Número"].map((label) => page.getByLabel(label).inputValue())),
    ["Bela Vista", "São Paulo", "SP", "7"],
  );
  await page.getByRole("link", { name: "Cancelar" }).click();
  await page.getByRole("heading", { level: 1, name: "Imóveis" }).waitFor();
  await page.unroute(ZIP_CODE_ROUTE);
  ok("edição: o CEP trocado troca Rua, Bairro, Cidade e UF do registro, e o Número fica; Cancelar não salva");
  await goTo(page, "Clientes");

  step(13, "Outro usuário entra: a fila do anterior não sai com a conta dele");
  // Com a página controlada pelo service worker, o modo avião do Playwright não barra o fetch que passa por ele;
  // a pendência nasce offline com a sessão expirada (recarregou), e a fila espera pelo token.
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  const fromPending = puts.length;
  const pending = await create(page, "Pendência da Ana");
  await until(async () => (await outboxCount(page, user)) === 1, "uma pendência da Ana");
  // Sem o cookie da Ana, a volta da rede não renova: a sessão expira, como o passo quer.
  await context.clearCookies();
  await context.setOffline(false);
  await page.waitForURL(/\/login\?next=%2Fclients$/);
  await wait(2000);
  assert.equal(puts.length, fromPending, "sem token, a pendência não sai");
  ok("sessão expirada: a pendência fica na fila");
  // Desde o #133, a Bia entrando com a pendência da Ana vê o aviso de outro usuário; Cancelar faz o signOut da Bia,
  // e nada da Ana muda nem sai com a conta dela.
  const fromOther = puts.length;
  await signIn(page, other, { expired: true, stays: true });
  const warning = otherUserWarning(page);
  await warning.waitFor();
  // A pendência nova e os rascunhos da Ana recusados ou em conflito nos passos de antes contam (ADR 0046).
  const warned = await shownPending(warning, `de ${user.name}`);
  assert.equal(warned, 1 + (await heldDrafts(page, user)), "a fila e os rascunhos recusados ou em conflito");
  assert.equal(await page.getByLabel("E-mail").isDisabled(), true, "o formulário espera a decisão");
  ok(`o aviso de outro usuário: ${warned} alterações de ${user.name} (a fila e os rascunhos parados), com o formulário parado`);
  const signedOut = page.waitForResponse((res) => res.url().endsWith("/api/v1/auth/signout"));
  await warning.getByRole("button", { name: "Cancelar" }).click();
  assert.equal((await signedOut).status(), 204);
  await warning.waitFor({ state: "detached" });
  await wait(5000);
  assert.equal(puts.length - fromOther, 0, "nenhum PUT da fila da Ana com a sessão da Bia");
  assert.equal(await outboxCount(page, user), 1, "a pendência da Ana continua na fila");
  assert.equal((await serverClient(user, pending)).status, 404);
  ok("Cancelar: signOut da Bia, a pendência da Ana fica na fila, e em 5 s nenhum PUT");
  // O signOut apagou o cookie da Bia: o /login segue pedindo a entrada da Ana.
  await signIn(page, user, { expired: true });
  await until(async () => (await outboxCount(page, user)) === 0, "a fila da Ana sai", 90_000);
  assert.equal((await serverClient(user, pending)).body.name, "Pendência da Ana");
  assert.equal((await serverClient(other, pending)).status, 404, "a pendência é da Ana, não da Bia");
  ok("a Ana entra de novo, sem aviso, e a pendência dela chega ao servidor, na conta dela");

  if (shotsDir) {
    step(14, "Print do estado 2: um ambiente sem itens (o roteiro fixo não tem; entra pelo rascunho, só para o print)");
    // Com a lista aberta (a tela de campo, ao sair, grava o rascunho por cima), o rascunho ganha uma Varanda vazia.
    await goTo(page, "Vistorias");
    await page.evaluate(
      async ({ database, id }) => {
        const request = (r) =>
          new Promise((done, fail) => {
            r.onsuccess = () => done(r.result);
            r.onerror = () => fail(r.error);
          });
        const db = await request(indexedDB.open(database));
        const tx = db.transaction(["drafts", "_versions"], "readwrite");
        const draft = await request(tx.objectStore("drafts").get(id));
        draft.data.rooms.push({ id: crypto.randomUUID(), name: "Varanda", position: draft.data.rooms.length, notes: null, items: [] });
        tx.objectStore("drafts").put(draft, id);
        tx.objectStore("_versions").put({ versionKey: crypto.randomUUID() }, ["drafts", id]);
        await new Promise((done) => (tx.oncomplete = done));
        db.close();
        // Como outra aba avisaria: a collection relê o rascunho.
        const channel = new BroadcastChannel(`tanstack-db:${database}`);
        channel.postMessage({ type: "data-changed", database, name: "drafts", changedKeys: [id], tabId: "roteiro" });
        channel.close();
      },
      { database: `vistoria-${user.id}`, id: campo },
    );
    await wait(500);
    await linkOf(page, "Rua do Roteiro, 10").click();
    await openRoom(page, "Varanda");
    await page.getByText("Nenhum item neste ambiente").waitFor();
    await shoot(page, "campo-2-vazio");
    // O passo 15 recarrega esperando /clients.
    await goTo(page, "Clientes");
  }

  step(15, "Sair com pendência: o Dialog avisa, e confirmar apaga o banco e a outbox; Apagar e entrar apaga os do anterior");
  // Offline e recarregada, a sessão expira e a pendência fica na fila: é o que se perde ao sair (#133).
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  const doomed = await create(page, "Pendência que sai junto");
  await until(async () => (await outboxCount(page, user)) === 1, "uma pendência da Ana");
  await chooseSignOut(page);
  const leaving = page.getByRole("dialog", { name: "Sair e apagar as alterações deste aparelho?" });
  await leaving.waitFor();
  const leavingText = await leaving.textContent();
  const toLose = await shownPending(leaving, "que");
  assert.equal(toLose, 1 + (await heldDrafts(page, user)), "a fila e os rascunhos recusados ou em conflito");
  assert.match(leavingText, /Sem rede, elas? não têm? como ser enviadas? agora/);
  await leaving.getByRole("button", { name: "Cancelar" }).click();
  await leaving.waitFor({ state: "detached" });
  assert.equal(await outboxCount(page, user), 1, "Cancelar não apaga nada");
  ok(`o Dialog diz ${toLose} alterações e a frase sem rede; Cancelar mantém a fila`);
  await chooseSignOut(page);
  await leaving.getByRole("button", { name: "Sair e apagar" }).click();
  await page.waitForURL(/\/login$/);
  await page.getByRole("heading", { level: 1, name: "Entrar" }).waitFor();
  await wiped(page, user);
  assert.equal(await page.evaluate(() => localStorage.getItem("vistoria.owner")), null);
  await context.setOffline(false);
  await wait(2000);
  assert.equal((await serverClient(user, doomed)).status, 404, "a pendência apagada nunca sai");
  ok("Sair e apagar: /login, os bancos vistoria-<id> e vistoria-outbox-<id> sumiram e a pendência nunca chegou");

  // A Ana entra de novo (o aparelho está vazio: sem aviso), deixa uma pendência e a sessão expira; a Bia confirma.
  await signIn(page, user);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Clientes" }).waitFor();
  const replaced = await create(page, "Pendência apagada pela Bia");
  await until(async () => (await outboxCount(page, user)) === 1, "uma pendência da Ana");
  await context.clearCookies();
  await context.setOffline(false);
  await page.waitForURL(/\/login\?next=%2Fclients$/);
  await signIn(page, other, { expired: true, stays: true });
  await otherUserWarning(page).getByRole("button", { name: "Apagar e entrar" }).click();
  await page.getByRole("heading", { name: "Nenhum cliente ainda" }).waitFor();
  ok("Apagar e entrar: a Bia entra no banco dela, vazio");
  // A conexão da outbox da Ana segura o delete até a página recarregar; a sessão da Bia volta pelo cookie.
  await page.reload();
  await page.getByRole("heading", { name: "Nenhum cliente ainda" }).waitFor();
  await wiped(page, user);
  assert.equal((await serverClient(user, replaced)).status, 404, "a pendência da Ana foi apagada, não enviada");
  ok("os bancos da Ana sumiram do aparelho, e a pendência dela nunca chegou ao servidor");

  console.log("\nRoteiro concluído.");
} catch (error) {
  printTrace();
  await savePages("outbox", browser);
  throw error;
} finally {
  await browser.close();
  server.close();
}
