-- Lien facultatif d'une annonce (inscription, site, formulaire…).
-- Seuls http:// et https:// sont acceptés : un lien « javascript:… » pourrait
-- exécuter du code chez la personne qui clique.
ALTER TABLE annonces
    ADD COLUMN lien VARCHAR(2048),
    ADD CONSTRAINT chk_annonces_lien CHECK (lien IS NULL OR lien ~* '^https?://');
