// Status badge tone and label, shared by the product list and the product detail.
import type { Tone } from "@/components/ui/badge";
import { REASON_LABEL, type ProductStatus } from "@/lib/inventory/explain";

export const STATUS_TONE: Record<ProductStatus, Tone> = { stockout: "stockout", late_po: "late", excess: "excess", healthy: "ok", inactive: "neutral" };
export const STATUS_LABEL: Record<ProductStatus, string> = { ...REASON_LABEL, healthy: "Healthy", inactive: "Inactive" };
