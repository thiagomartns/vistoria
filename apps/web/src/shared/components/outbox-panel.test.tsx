import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OutboxItemView } from "@/shared/sync/sync-view";

import { OutboxPanel, OutboxPanelItem } from "./outbox-panel";

const item = (
  state: OutboxItemView["state"],
  title: string,
  detail = "detalhe",
): OutboxItemView => ({
  id: title,
  state,
  title,
  detail,
});

function renderPanel(over: Partial<Parameters<typeof OutboxPanel>[0]> = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn<(open: boolean) => void>(),
    description: "5 alterações ainda não chegaram ao servidor. Último sync: hoje, 14:30.",
    actionNeeded: [item("conflito", "Vistoria · Apto 51"), item("rejeitada", "Vistoria · Loja 3")],
    failing: [item("travada", "Imóvel · Sala 1104")],
    waiting: [item("enviando", "Vistoria · Casa 12"), item("pendente", "Vistoria · Apto 302")],
    onRetryNow: vi.fn<() => void>(),
    ...over,
  };
  render(<OutboxPanel {...props} />);
  return props;
}

describe("OutboxPanel", () => {
  it("abre como diálogo com título, descrição e os três grupos na ordem do frame", () => {
    renderPanel();

    const dialog = screen.getByRole("dialog", { name: "Pendências" });
    expect(within(dialog).getByText(/5 alterações ainda não chegaram/)).toBeDefined();
    const groups = within(dialog).getAllByRole("region");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "Ação necessária",
      "Falha no envio",
      "Aguardando envio",
    ]);
    expect(within(groups[2] as HTMLElement).getAllByRole("listitem")).toHaveLength(2);
  });

  it("grupo vazio não aparece", () => {
    renderPanel({ actionNeeded: [], failing: [] });

    expect(screen.getAllByRole("region").map((g) => g.getAttribute("aria-label"))).toEqual([
      "Aguardando envio",
    ]);
  });

  it("vazio: só a descrição, sem Tentar agora", () => {
    renderPanel({ description: "Tudo sincronizado.", actionNeeded: [], failing: [], waiting: [] });

    expect(screen.queryAllByRole("region")).toEqual([]);
    expect(screen.queryByRole("button", { name: "Tentar agora" })).toBeNull();
  });

  it("Tentar agora acorda a fila", async () => {
    const props = renderPanel();

    await userEvent.setup().click(screen.getByRole("button", { name: "Tentar agora" }));

    expect(props.onRetryNow).toHaveBeenCalledOnce();
  });

  it("fechar devolve o controle a quem abriu", async () => {
    const props = renderPanel();

    await userEvent.setup().click(screen.getByRole("button", { name: "Fechar" }));

    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("conflito com a tela dele: 'Resolver' entrega o item a quem abriu; sem tela, sem o botão", async () => {
    const onResolve = vi.fn<(item: OutboxItemView) => void>();
    const resolvable = {
      ...item("conflito", "Vistoria · Apto 51"),
      href: "/inspections/conflict?id=i1",
    };
    renderPanel({ actionNeeded: [resolvable, item("conflito", "Imóvel · Sala 1104")], onResolve });

    const actions = screen.getByRole("region", { name: "Ação necessária" });
    const buttons = within(actions).getAllByRole("button", { name: "Resolver" });
    expect(buttons).toHaveLength(1);
    await userEvent.setup().click(buttons[0] as HTMLElement);

    expect(onResolve).toHaveBeenCalledWith(resolvable);
  });

  it("'Cancelar' só na exclusão nunca tentada (cancelable), e entrega o item a quem abriu", async () => {
    const onCancel = vi.fn<(item: OutboxItemView) => void>();
    const removal = { ...item("pendente", "Excluir vistoria · 7 ambientes"), cancelable: true };
    renderPanel({
      failing: [{ ...item("travada", "Excluir vistoria · 2 ambientes"), cancelable: true }],
      waiting: [
        { ...item("enviando", "Excluir vistoria · 3 ambientes"), cancelable: true },
        item("pendente", "Vistoria · Apto 302"),
        removal,
      ],
      onCancel,
    });

    const buttons = screen.getAllByRole("button", { name: "Cancelar" });
    expect(buttons).toHaveLength(1);
    expect(
      within(screen.getByRole("region", { name: "Aguardando envio" }))
        .getByText("Excluir vistoria · 7 ambientes")
        .closest("li")
        ?.contains(buttons[0] as HTMLElement),
    ).toBe(true);
    await userEvent.setup().click(buttons[0] as HTMLElement);

    const { cancelable: _cancelable, ...shown } = removal;
    expect(onCancel).toHaveBeenCalledWith(shown);
  });

  it("sem onCancel, nenhum 'Cancelar', nem no item cancelable", () => {
    renderPanel({ waiting: [{ ...item("pendente", "Excluir vistoria"), cancelable: true }] });

    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
  });
});

describe("OutboxPanelItem", () => {
  const renderItem = (node: React.ReactNode) => render(<ul>{node}</ul>);

  it.each([
    ["pendente", "text-muted-foreground"],
    ["enviando", "text-brand-text"],
    ["travada", "text-warning-text"],
    ["conflito", "text-danger-text"],
    ["rejeitada", "text-danger-text"],
  ] as const)("%s: ícone com a cor do estado, título e detalhe", (state, iconColor) => {
    const { container } = renderItem(
      <OutboxPanelItem {...item(state, "Cliente · Maria", "Enviando…")} />,
    );

    const row = screen.getByRole("listitem");
    expect(row.dataset.state).toBe(state);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(iconColor);
    expect(within(row).getByText("Cliente · Maria")).toBeDefined();
    expect(within(row).getByText("Enviando…")).toBeDefined();
  });

  it("travada: destaque warning com o selo Falha no envio", () => {
    renderItem(<OutboxPanelItem {...item("travada", "Imóvel · Sala 1104")} />);

    expect(screen.getByRole("listitem").className).toContain("bg-warning-subtle");
    expect(screen.getByText("Falha no envio")).toBeDefined();
  });

  it.each([
    ["pendente", "onCancel", "Cancelar"],
    ["conflito", "onResolve", "Resolver"],
    ["rejeitada", "onOpen", "Abrir"],
  ] as const)("%s: o botão %s só aparece com a ação ligada", async (state, handler, label) => {
    const action = vi.fn<() => void>();
    const { rerender } = renderItem(<OutboxPanelItem {...item(state, "x")} />);
    expect(screen.queryByRole("button", { name: label })).toBeNull();

    rerender(
      <ul>
        <OutboxPanelItem {...item(state, "x")} {...{ [handler]: action }} />
      </ul>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: label }));

    expect(action).toHaveBeenCalledOnce();
  });
});
