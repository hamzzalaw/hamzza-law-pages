'use client';

// The slot seam from the four-contracts document: a module adds a panel file and the case
// page picks it up. Nothing edits this file to add a panel — registration happens when the
// panel module is imported, and the imports come from generated.ts, which scripts/slots.mjs
// writes from the contents of components/slots/panels/.

import { Component, type ComponentType, type ReactNode } from 'react';

export type SlotProps = Record<string, unknown>;

type Panel = {
  id: string;
  order: number;
  Component: ComponentType<any>;
};

const registry = new Map<string, Panel[]>();

/** Panels register themselves at import time. Re-registering the same id replaces it. */
export function registerPanel(slot: string, panel: { id: string; order?: number; Component: ComponentType<any> }): void {
  const list = registry.get(slot) ?? [];
  const next = list.filter((entry) => entry.id !== panel.id);
  next.push({ id: panel.id, order: panel.order ?? 100, Component: panel.Component });
  next.sort((a, b) => (a.order === b.order ? a.id.localeCompare(b.id) : a.order - b.order));
  registry.set(slot, next);
}

export function panelsFor(slot: string): Panel[] {
  return registry.get(slot) ?? [];
}

class PanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    // A panel that throws renders nothing rather than taking the case page down with it.
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Renders every panel registered for a slot, in contract order. An empty folder, a slot with
 * no panels, or a panel that renders nothing all produce no output — never an empty frame.
 */
export function Slot({ slot, props }: { slot: string; props: SlotProps }) {
  const panels = panelsFor(slot);
  if (panels.length === 0) return null;
  return (
    <>
      {panels.map(({ id, Component: PanelComponent }) => (
        <PanelBoundary key={id}>
          <PanelComponent {...props} />
        </PanelBoundary>
      ))}
    </>
  );
}
