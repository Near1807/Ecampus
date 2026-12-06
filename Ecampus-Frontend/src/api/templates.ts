import { apiFetch } from "./client";
import { USE_MOCK } from "../config/mock";
import { MOCK_TEMPLATES } from "../data/mockTemplates";

/** Ce que renvoie GET /api/templates (back : model/Template.java). */
export interface TemplateDto {
  id: number;
  /** Code stable, relié à un composant de carte dans components/cards/registry.ts. */
  code: string;
  /** Nom affiché dans le formulaire. */
  nom: string;
}

/** Les templates actifs (ceux qu'une annonce a le droit d'utiliser), dans l'ordre des ids. */
export async function fetchTemplates(signal?: AbortSignal): Promise<TemplateDto[]> {
  if (USE_MOCK) return MOCK_TEMPLATES;

  const res = await apiFetch("/api/templates", { signal });
  if (!res.ok) throw new Error(`GET /api/templates → ${res.status}`);
  return (await res.json()) as TemplateDto[];
}
