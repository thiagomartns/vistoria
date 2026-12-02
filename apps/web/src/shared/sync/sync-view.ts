import type { DraftRecord } from "./drafts";
import type { OutboxEntry, SyncSnapshot } from "./sync-status";

// Do estado do sync para o que o shell mostra: SyncStatus, OfflineBanner e OutboxPanel (frame "Shell (#7)").
// Função pura, para cada estado caber num teste. Os componentes recebem só o resultado.

export type SyncStatusState = "sincronizado" | "enviando" | "offline" | "requer-acao";
export type OutboxItemState = "pendente" | "enviando" | "travada" | "conflito" | "rejeitada";

export interface OutboxItemView {
  id: string;
  state: OutboxItemState;
  title: string;
  detail: string;
  /** Conflito: a tela que o resolve. */
  href?: string;
  /** Pendente e cancelável: uma exclusão que nunca foi tentada (ADR 0070). */
  cancelable?: boolean;
}

export interface SyncView {
  status: {
    state: SyncStatusState;
    /** Rótulo e detalhe do tamanho completo (desktop). */
    label: string;
    detail: string | null;
    /** Rótulo do tamanho compacto (celular), sem detalhe. */
    compactLabel: string;
  };
  offline: boolean;
  panel: {
    description: string;
    actionNeeded: OutboxItemView[];
    failing: OutboxItemView[];
    waiting: OutboxItemView[];
  };
}

/** Pendência "travada": 24 h falhando sem sucesso (backend.md, "Parâmetros compartilhados"). */
export const STUCK_AFTER_MS = 24 * 60 * 60 * 1000;

type RecordLabel = (record: Record<string, unknown>) => string;

const recordLabels = new Map<string, RecordLabel>();

/** Como a feature nomeia um registro da sua mutationFn no painel ("Cliente · Maria Locadora"). */
export function registerRecordLabel(mutationFnName: string, label: RecordLabel): void {
  recordLabels.set(mutationFnName, label);
}

/** Como a feature mostra um rascunho em conflito no painel: o nome do registro e a tela que resolve o conflito. */
interface ConflictView {
  title: RecordLabel;
  href: (id: string) => string;
}

const conflictViews = new Map<string, ConflictView>();

/** Liga os rascunhos em conflito de uma entidade (`DraftRecord.entity`) à tela que os resolve. */
export function registerConflictView(entity: string, view: ConflictView): void {
  conflictViews.set(entity, view);
}

export const CONFLICT_DETAIL = "Alterada também em outro aparelho";
export const DELETED_DETAIL = "Excluída em outro aparelho";
export const REMOVAL_DETAIL = "Alterada antes da exclusão";

/** O detalhe do item pelo tipo do conflito (ADR 0040): edição, excluído ou exclusão alterada. */
const conflictDetail = (draft: DraftRecord) =>
  draft.conflict?.type === "deleted"
    ? DELETED_DETAIL
    : draft.conflict?.type === "removal"
      ? REMOVAL_DETAIL
      : CONFLICT_DETAIL;

/**
 * Os rascunhos em conflito, como itens de "Ação necessária" (Figma OutboxPanel/Item 13:932): a transação já saiu da
 * fila, e o que pede a pessoa fica no rascunho. Só os de entidade com tela de conflito registrada.
 */
export function conflictItems(drafts: readonly DraftRecord[]): OutboxItemView[] {
  return drafts.flatMap((draft) => {
    const view = draft.status === "conflict" ? conflictViews.get(draft.entity) : undefined;
    if (!view) return [];
    return [
      {
        id: `conflict:${draft.id}`,
        state: "conflito" as const,
        title: view.title(draft.data),
        detail: conflictDetail(draft),
        href: view.href(draft.id),
      },
    ];
  });
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const time = (date: Date) =>
  date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "agora", "há 5 min", "há 2 h", "em 20/10". */
export function relativeTime(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 24 * 60) return `há ${Math.floor(minutes / 60)} h`;
  return `em ${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}

/** "hoje, 14:30", "ontem, 14:30" ou "20/10, 14:30". */
export function calendarTime(date: Date, now: Date): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = sameDay(date, now)
    ? "hoje"
    : sameDay(date, yesterday)
      ? "ontem"
      : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${day}, ${time(date)}`;
}

function titleOf(entry: OutboxEntry): string {
  const label = recordLabels.get(entry.mutationFnName);
  return label && entry.record ? label(entry.record) : "Alteração";
}

function itemOf(entry: OutboxEntry, sending: boolean, now: Date): OutboxItemView {
  const base = { id: entry.id, title: titleOf(entry) };
  const failing = entry.retryCount > 0;
  if (failing && now.getTime() - entry.createdAt.getTime() > STUCK_AFTER_MS) {
    return {
      ...base,
      state: "travada",
      detail: `Nova tentativa automática. Na fila desde ${calendarTime(entry.createdAt, now)}.`,
    };
  }
  if (sending) return { ...base, state: "enviando", detail: "Enviando…" };
  if (failing) {
    return {
      ...base,
      state: "pendente",
      detail: `Nova tentativa às ${time(new Date(entry.nextAttemptAt))} · ${plural(entry.retryCount, "tentativa", "tentativas")}`,
    };
  }
  return {
    ...base,
    state: "pendente",
    detail: `Na fila · nunca enviada · ${time(entry.createdAt)}`,
    ...(entry.cancelable && { cancelable: true }),
  };
}

/** `actions`: o que pede a pessoa e não está na fila (os rascunhos em conflito, `conflictItems`). */
export function describeSync(
  snapshot: SyncSnapshot,
  now: Date,
  actions: readonly OutboxItemView[] = [],
): SyncView {
  const { online, entries, running, lastSyncedAt } = snapshot;
  const pending = entries.length;

  // A execução vai da mais antiga para a mais nova: as `running` primeiras ainda não travadas estão no ar.
  let sendingLeft = online ? running : 0;
  const items = entries.map((entry) => {
    const item = itemOf(entry, sendingLeft > 0, now);
    if (item.state === "enviando") sendingLeft--;
    return item;
  });

  // Conflito e recusa tiram a transação da fila: o que pede a pessoa vem dos rascunhos (`actions`).
  const actionNeeded = [
    ...actions,
    ...items.filter((i) => i.state === "conflito" || i.state === "rejeitada"),
  ];
  const failing = items.filter((i) => i.state === "travada");
  const waiting = items.filter((i) => i.state === "pendente" || i.state === "enviando");

  const lastSync = lastSyncedAt
    ? `Último sync: ${calendarTime(lastSyncedAt, now)}.`
    : "Último sync: nenhum ainda.";
  const description =
    pending === 0
      ? `Tudo sincronizado. ${lastSync}`
      : `${plural(pending, "alteração ainda não chegou", "alterações ainda não chegaram")} ao servidor. ${lastSync}`;

  return {
    status: statusOf({ online, pending, needsAction: actionNeeded.length, lastSyncedAt, now }),
    offline: !online,
    panel: { description, actionNeeded, failing, waiting },
  };
}

function statusOf({
  online,
  pending,
  needsAction,
  lastSyncedAt,
  now,
}: {
  online: boolean;
  pending: number;
  needsAction: number;
  lastSyncedAt: Date | null;
  now: Date;
}): SyncView["status"] {
  if (needsAction > 0) {
    return {
      state: "requer-acao",
      label: "Requer ação",
      detail: `${needsAction} ${needsAction === 1 ? "precisa" : "precisam"} de você`,
      compactLabel: `Requer ação · ${needsAction}`,
    };
  }
  if (!online) {
    return {
      state: "offline",
      label: "Offline",
      detail: pending > 0 ? plural(pending, "pendente", "pendentes") : null,
      compactLabel: pending > 0 ? `Offline · ${pending}` : "Offline",
    };
  }
  if (pending > 0) {
    return {
      state: "enviando",
      label: "Enviando",
      detail: plural(pending, "alteração", "alterações"),
      compactLabel: `Enviando ${pending}`,
    };
  }
  return {
    state: "sincronizado",
    label: "Sincronizado",
    detail: lastSyncedAt ? relativeTime(lastSyncedAt, now) : null,
    compactLabel: "Sincronizado",
  };
}

/** Estado de sync de um registro com transação na outbox (SyncBadge da linha e do cabeçalho). */
export type RecordSyncState = "local" | "enviando";

/**
 * O estado de cada registro que tem transação na outbox, pelo `id` do registro enviado. Sem transação, o registro
 * está sincronizado (não entra no mapa). Mesma regra do painel: as `running` mais antigas estão no ar, só online.
 */
export function recordSyncStates(snapshot: SyncSnapshot): Map<string, RecordSyncState> {
  const states = new Map<string, RecordSyncState>();
  let sendingLeft = snapshot.online ? snapshot.running : 0;
  for (const entry of snapshot.entries) {
    const sending = sendingLeft > 0;
    sendingLeft--;
    const id = entry.record?.id;
    if (typeof id !== "string") continue;
    if (sending) states.set(id, "enviando");
    else if (!states.has(id)) states.set(id, "local");
  }
  return states;
}

/** O registro como a fila o deixa: o da transação mais nova dele; `removed` se ela o tira da camada otimista. */
export interface PendingRecord {
  mutationFnName: string;
  record: Record<string, unknown>;
  removed: boolean;
}

/**
 * O que a fila põe por cima da store confirmada, por id: o registro da transação mais nova de cada um. A lista de
 * vistorias soma isso aos resumos confirmados, sem abrir as vistorias completas (ADR 0048).
 */
export function pendingRecords(snapshot: SyncSnapshot): Map<string, PendingRecord> {
  const pending = new Map<string, PendingRecord>();
  for (const entry of snapshot.entries) {
    const id = entry.record?.id;
    if (typeof id !== "string" || !entry.record) continue;
    pending.set(id, {
      mutationFnName: entry.mutationFnName,
      record: entry.record,
      removed: entry.type === "delete",
    });
  }
  return pending;
}

/**
 * A base de cada registro com transação na outbox: o `original` da transação mais antiga dele, que é o que o servidor
 * confirmou por último (vazio numa criação). Serve ao "Não enviado" por campo.
 */
export function confirmedBases(
  snapshot: SyncSnapshot,
): Map<string, Record<string, unknown> | undefined> {
  const bases = new Map<string, Record<string, unknown> | undefined>();
  for (const entry of snapshot.entries) {
    const id = entry.record?.id;
    if (typeof id === "string" && !bases.has(id)) bases.set(id, entry.original);
  }
  return bases;
}
