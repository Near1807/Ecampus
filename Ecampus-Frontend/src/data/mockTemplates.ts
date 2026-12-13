import type { TemplateDto } from "../api/templates";

/** Copie de la table `templates` (migrations initial_schema + seed_templates), pour le mode démo. */
export const MOCK_TEMPLATES: TemplateDto[] = [
  { id: 0, code: "STANDARD", nom: "Template standard" },
  { id: 1, code: "AFFICHE_UNE", nom: "Affiche « À la une »" },
  { id: 2, code: "APPEL_PROJET", nom: "Appel à projets (papier millimétré)" },
  { id: 3, code: "JOURNAL_UNE", nom: "Journal — article de une" },
  { id: 4, code: "BREVE", nom: "Journal — brève" },
  { id: 5, code: "ETIQUETTE", nom: "Étiquette à œillet" },
  { id: 6, code: "POST_IT", nom: "Papier jaune avec scotch" },
  { id: 7, code: "POLAROID", nom: "Photo type polaroïd" },
  { id: 8, code: "AFFICHE_CREME", nom: "Affiche crème" },
  { id: 9, code: "AFFICHE_ACCENT", nom: "Affiche couleur d'accent" },
  { id: 10, code: "AFFICHE_SOMBRE", nom: "Affiche sombre" },
  { id: 11, code: "FEUILLE_QUADRILLEE", nom: "Feuille à lignes" },
  { id: 12, code: "NOTE_JOURNAL", nom: "Journal — mot de la rédaction" },
];
