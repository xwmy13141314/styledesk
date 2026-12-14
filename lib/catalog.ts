import catalogJson from "@/content/styles.json";
import type { StyleItem, WorkbenchId } from "./types";

const CATALOG = catalogJson as Record<WorkbenchId, StyleItem[]>;

export function getStyles(workbench: WorkbenchId): StyleItem[] {
  return CATALOG[workbench] ?? [];
}

export function getStyle(workbench: WorkbenchId, styleId: string): StyleItem | undefined {
  return getStyles(workbench).find((style) => style.id === styleId);
}
