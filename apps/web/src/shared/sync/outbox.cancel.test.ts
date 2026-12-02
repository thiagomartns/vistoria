import { createCollection, localOnlyCollectionOptions } from "@tanstack/db";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type Outbox,
  cancelTransaction,
  compacting,
  enqueue,
  isCancelable,
  markAttempted,
  startOutbox,
  wasAttempted,
  wasCancelled,
} from "./outbox";
import { cancelQueued, resetSyncStatus, syncStatusStore, trackOutbox } from "./sync-status";

// "Cancelar" no OutboxPanel (ADR 0070): só a exclusão nunca tentada sai da fila. O executor não tira uma transação da
// fila, então a marca a transforma em no-op quando ela chega à frente; o otimista sai na hora, offline também, e um
// reload não a traz de volta.

let canSend = true;

vi.mock("../auth/session", () => ({
  canSendAs: () => canSend,
  sessionStore: { subscribe: () => () => {} },
  expireSession: () => {},
}));

// Web Locks mínimo, como em outbox.order.test.ts: sem líder, a outbox não guarda a fila.
function fakeLocks() {
  const held = new Map<string, Promise<unknown>>();
  return {
    async request(
      name: string,
      options: { ifAvailable?: boolean },
      callback: (lock: { name: string } | null) => unknown,
    ) {
      if (options.ifAvailable) return callback(held.has(name) ? null : { name });
      while (held.has(name)) await held.get(name)!.catch(() => {});
      const holding = Promise.resolve().then(() => callback({ name }));
      held.set(name, holding);
      try {
        return await holding;
      } finally {
        held.delete(name);
      }
    },
  };
}

Object.defineProperty(navigator, "locks", { value: fakeLocks(), configurable: true });

interface Row {
  id: string;
  n: number;
  deleting?: boolean;
}

const UPSERT = "upsertRow";
const REMOVE = "removeRow";

/** Um tique entre duas escritas: o createdAt é em ms, e a compactação só vale com um estritamente maior. */
const tick = () => new Promise((done) => setTimeout(done, 5));

let open: Outbox[] = [];
let collections = 0;

afterEach(() => {
  resetSyncStatus();
  for (const outbox of open) outbox.dispose();
  open = [];
  canSend = true;
  localStorage.clear();
  vi.restoreAllMocks();
});

/**
 * Uma outbox de verdade sobre uma collection local com a linha `r1` confirmada. Anota cada envio (`sent`, pelo nome da
 * mutationFn e o `n`). A exclusão marca `deleting` (registro confirmado) ou apaga (criado aqui), como o `enqueueRemoval`.
 */
async function start() {
  const rows = createCollection(
    localOnlyCollectionOptions<Row, string>({
      id: `rows-${++collections}`,
      getKey: (row) => row.id,
      initialData: [{ id: "r1", n: 0 }],
    }),
  );
  const sent: [string, number][] = [];
  const record =
    (name: string) =>
    async ({ transaction }: { transaction: { mutations: { modified: unknown }[] } }) => {
      sent.push([name, (transaction.mutations[0]!.modified as Row).n]);
    };
  const outbox = startOutbox({
    ownerId: "ana",
    collections: { rows },
    mutationFns: { [UPSERT]: record(UPSERT), [REMOVE]: record(REMOVE) },
    removals: new Set([REMOVE]),
  });
  open.push(outbox);
  await outbox.waitForInit();
  await vi.waitFor(() => expect(outbox.isOfflineEnabled).toBe(true));
  const edit = (id: string, n: number) =>
    enqueue(outbox, UPSERT, () => {
      if (rows.has(id)) rows.update(id, (row) => void (row.n = n));
      else rows.insert({ id, n });
    });
  const remove = (id: string, confirmed = true) =>
    enqueue(outbox, REMOVE, () => {
      if (confirmed) rows.update(id, (row) => void (row.deleting = true));
      else rows.delete(id);
    });
  const queued = async (name: string) => {
    let found: Awaited<ReturnType<Outbox["peekOutbox"]>>[number] | undefined;
    await vi.waitFor(async () => {
      found = (await outbox.peekOutbox()).find((t) => t.mutationFnName === name);
      expect(found).toBeDefined();
    });
    return found!;
  };
  const reconnect = () => {
    canSend = true;
    outbox.getOnlineDetector().notifyOnline();
  };
  const drained = () =>
    vi.waitFor(async () => expect(await outbox.peekOutbox()).toHaveLength(0), { timeout: 5_000 });
  return { rows, outbox, sent, edit, remove, queued, reconnect, drained };
}

describe("cancelTransaction", () => {
  it("exclusão nunca tentada, offline: o 'Excluindo' sai na hora e, com a rede de volta, nada é enviado", async () => {
    canSend = false;
    const { rows, outbox, sent, remove, queued, reconnect, drained } = await start();

    remove("r1");
    const removal = await queued(REMOVE);
    expect(rows.get("r1")?.deleting).toBe(true);
    expect(isCancelable(outbox, removal)).toBe(true);

    expect(await cancelTransaction(outbox, removal.id)).toBe(true);

    expect(rows.get("r1")).toMatchObject({ id: "r1", n: 0 });
    expect(rows.get("r1")?.deleting).toBeUndefined();
    expect(wasCancelled(removal.idempotencyKey)).toBe(true);
    expect(isCancelable(outbox, removal)).toBe(false);
    reconnect();
    await drained();
    expect(sent).toEqual([]);
    expect(wasCancelled(removal.idempotencyKey)).toBe(false);
    expect(wasAttempted(removal.idempotencyKey)).toBe(false);
  });

  it("criada aqui e excluída: cancelada, ela volta, e só a criação sai (a exclusão cancelada não a compacta)", async () => {
    canSend = false;
    const { rows, outbox, sent, edit, remove, queued, reconnect, drained } = await start();

    edit("r2", 7);
    await queued(UPSERT);
    await tick();
    remove("r2", false);
    const removal = await queued(REMOVE);
    expect(rows.has("r2")).toBe(false);

    expect(await cancelTransaction(outbox, removal.id)).toBe(true);

    expect(rows.get("r2")).toMatchObject({ id: "r2", n: 7 });
    reconnect();
    await drained();
    expect(sent).toEqual([[UPSERT, 7]]);
  });

  it("já tentada (a marca gravada antes do envio): não cancela, e o 'Excluindo' fica", async () => {
    canSend = false;
    const { rows, outbox, remove, queued } = await start();
    remove("r1");
    const removal = await queued(REMOVE);

    markAttempted(removal.idempotencyKey);

    expect(isCancelable(outbox, removal)).toBe(false);
    expect(await cancelTransaction(outbox, removal.id)).toBe(false);
    expect(rows.get("r1")?.deleting).toBe(true);
    expect(wasCancelled(removal.idempotencyKey)).toBe(false);
  });

  it("uma escrita (PUT) nunca tentada não é cancelável: só a exclusão", async () => {
    canSend = false;
    const { rows, outbox, edit, queued } = await start();
    edit("r1", 3);
    const write = await queued(UPSERT);

    expect(isCancelable(outbox, write)).toBe(false);
    expect(await cancelTransaction(outbox, write.id)).toBe(false);
    expect(rows.get("r1")?.n).toBe(3);
  });

  it("depois de um reload, a cancelada não volta: nem 'Excluindo', nem envio; a escrita de antes, sim", async () => {
    canSend = false;
    const first = await start();
    first.edit("r1", 4);
    await first.queued(UPSERT);
    await tick();
    first.remove("r1");
    const removal = await first.queued(REMOVE);
    expect(await cancelTransaction(first.outbox, removal.id)).toBe(true);

    // O reload: a página some sem o executor passar pela fila, e outra outbox do mesmo dono a carrega.
    first.outbox.dispose();
    open = open.filter((outbox) => outbox !== first.outbox);
    // A página antiga solta o lock de líder antes de a nova pedir.
    await new Promise((done) => setTimeout(done, 0));
    const reloaded = await start();

    await vi.waitFor(async () =>
      expect((await reloaded.outbox.peekOutbox()).map((t) => t.mutationFnName)).toEqual([UPSERT]),
    );
    expect(reloaded.rows.get("r1")).toMatchObject({ id: "r1", n: 4 });
    expect(reloaded.rows.get("r1")?.deleting).toBeUndefined();
    reloaded.reconnect();
    await reloaded.drained();
    expect(reloaded.sent).toEqual([[UPSERT, 4]]);
  });
});

describe("cancelQueued: o 'Cancelar' do shell", () => {
  it("a fila do SyncStatus marca a exclusão nunca tentada como cancelável e, cancelada, não a mostra mais", async () => {
    canSend = false;
    const { rows, outbox, edit, remove, queued } = await start();
    const stop = syncStatusStore.subscribe(() => {});
    trackOutbox(outbox);
    edit("r1", 2);
    await queued(UPSERT);
    await tick();
    remove("r1");
    const removal = await queued(REMOVE);
    await vi.waitFor(() =>
      expect(
        syncStatusStore.getSnapshot().entries.map((e) => [e.mutationFnName, e.cancelable]),
      ).toEqual([
        [UPSERT, false],
        [REMOVE, true],
      ]),
    );

    expect(await cancelQueued(removal.id)).toBe(true);

    // Relida na hora, sem esperar o intervalo: a lista sai do "Excluindo" junto com o registro.
    expect(syncStatusStore.getSnapshot().entries.map((e) => e.mutationFnName)).toEqual([UPSERT]);
    expect(rows.get("r1")?.deleting).toBeUndefined();
    expect(await cancelQueued(removal.id)).toBe(false);
    stop();
  });
});

describe("compacting com cancelamento", () => {
  const queued = (entries: { id: string; key: string; createdAt: number; name: string }[]) =>
    ({
      peekOutbox: async () =>
        entries.map((entry) => ({
          id: entry.id,
          idempotencyKey: entry.key,
          mutationFnName: entry.name,
          keys: ["rows:r1"],
          retryCount: 0,
          createdAt: new Date(entry.createdAt),
        })),
    }) as unknown as Outbox;

  const params = (id: string, idempotencyKey: string) =>
    ({ transaction: { id, mutations: [] }, idempotencyKey }) as never;

  const fila = queued([
    { id: "put", key: "k-put", createdAt: 1, name: UPSERT },
    { id: "del", key: "k-del", createdAt: 2, name: REMOVE },
  ]);

  afterEach(() => localStorage.clear());

  it("a exclusão que compacta uma escrita fica tentada: cancelá-la depois perderia a escrita", async () => {
    const send = vi.fn<() => Promise<void>>(async () => {});

    await compacting(send, () => fila, new Set([REMOVE]))(params("put", "k-put"));

    expect(send).not.toHaveBeenCalled();
    expect(wasAttempted("k-del")).toBe(true);
  });

  it("com a exclusão cancelada, a escrita de antes não é compactada: sai", async () => {
    localStorage.setItem("vistoria-cancelled:k-del", "1");
    const send = vi.fn<() => Promise<void>>(async () => {});

    await compacting(send, () => fila, new Set([REMOVE]))(params("put", "k-put"));

    expect(send).toHaveBeenCalledOnce();
  });

  it("a cancelada, ao chegar à frente, termina sem envio e apaga as marcas", async () => {
    localStorage.setItem("vistoria-cancelled:k-del", "1");
    const send = vi.fn<() => Promise<void>>(async () => {});

    await compacting(send, () => fila, new Set([REMOVE]))(params("del", "k-del"));

    expect(send).not.toHaveBeenCalled();
    expect(wasCancelled("k-del")).toBe(false);
    expect(wasAttempted("k-del")).toBe(false);
  });
});
