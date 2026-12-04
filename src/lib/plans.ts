// Forfaits VALTIQ (business plan 2027-2029) : modules affichés et nombre d'utilisateurs.
// Le forfait d'une organisation est stocké dans organizations.plan et ne peut être changé que par VALTIQ.
// La limite d'utilisateurs est aussi appliquée par la base (migration v0.11) ; ici elle sert à l'affichage.
import type { Plan } from "../types";
import type { Page } from "../components/Pages";

type PlanInfo = { label: string; maxUsers: number; aiPerDay: number; pages: readonly Page[] };

/** Modules du forfait Basic : tout le CRM actuel, sauf l'assistant IA. */
const BASIC: readonly Page[] = ["dashboard", "inbox", "leads", "pipeline", "tasks", "agenda", "invoices", "automation", "settings"];

export const PLANS: Record<Plan, PlanInfo> = {
  basic: { label: "Basic", maxUsers: 3, aiPerDay: 0, pages: BASIC },
  business: { label: "Business", maxUsers: 8, aiPerDay: 30, pages: [...BASIC, "reports", "assistant"] },
  premium: { label: "Premium", maxUsers: 20, aiPerDay: 100, pages: [...BASIC, "reports", "assistant"] }
};

const ORDER: Plan[] = ["basic", "business", "premium"];

export const isPlan = (v: unknown): v is Plan => v === "basic" || v === "business" || v === "premium";

/** Le module est-il inclus dans le forfait ? */
export const hasPage = (plan: Plan, page: Page) => PLANS[plan].pages.includes(page);

/** Premier forfait qui inclut le module (pour l'inviter à monter en gamme). */
export const planFor = (page: Page): Plan => ORDER.find(p => hasPage(p, page)) ?? "premium";
