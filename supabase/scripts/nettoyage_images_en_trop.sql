-- =============================================================================
-- Nettoyage : une seule image par annonce
-- =============================================================================
-- Depuis la correction du back (commit ee4613d), envoyer une image remplace
-- l'ancienne : une annonce n'a plus qu'une image. Les annonces créées avant
-- peuvent encore en avoir plusieurs. Ce script ne garde que la PLUS ANCIENNE,
-- c'est-à-dire celle que le tableau et le formulaire affichent déjà
-- (ils prennent la première image, triée par created_at).
--
-- Ce n'est PAS une migration : il ne se lance pas tout seul. À exécuter à la
-- main, une seule fois, dans le SQL Editor de Supabase (local ou production).
--
-- ⚠ Supabase interdit de supprimer les fichiers du bucket en SQL (trigger
-- storage.protect_delete). Ce script supprime donc seulement les lignes de la
-- table images. Les FICHIERS correspondants restent dans le bucket « annonces » :
-- l'étape 1 donne leur liste, à supprimer ensuite dans Supabase
-- (Storage > annonces > sélectionner les fichiers > Delete).
--
-- Marche à suivre :
--   1. Lancer l'ÉTAPE 1 seule et GARDER la liste des storage_path (copie ou export CSV).
--   2. Lancer l'ÉTAPE 2 (suppression des lignes, dans une transaction).
--   3. Supprimer ces fichiers dans le bucket « annonces ».
--   4. Lancer l'ÉTAPE 3 pour vérifier.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- ÉTAPE 1 : aperçu, ne modifie rien.
-- Les images en trop (toutes sauf la plus ancienne de chaque annonce).
-- storage_path = chemin du fichier à supprimer ensuite dans le bucket.
-- -----------------------------------------------------------------------------
SELECT i.annonce_id,
       a.titre,
       i.id          AS image_id,
       i.storage_path,
       i.created_at
FROM (
    SELECT images.*,
           ROW_NUMBER() OVER (PARTITION BY annonce_id ORDER BY created_at, id) AS rang
    FROM images
) i
JOIN annonces a ON a.id = i.annonce_id
WHERE i.rang > 1
ORDER BY i.annonce_id, i.created_at;


-- -----------------------------------------------------------------------------
-- ÉTAPE 2 : suppression des lignes en trop.
-- RETURNING affiche les chemins supprimés : même liste qu'à l'étape 1.
-- En cas de doute, remplacer COMMIT par ROLLBACK pour tout annuler.
-- -----------------------------------------------------------------------------
BEGIN;

DELETE FROM images
WHERE id IN (
    SELECT id
    FROM (
        SELECT id,
               ROW_NUMBER() OVER (PARTITION BY annonce_id ORDER BY created_at, id) AS rang
        FROM images
    ) classees
    WHERE rang > 1
)
RETURNING annonce_id, storage_path;

COMMIT;


-- -----------------------------------------------------------------------------
-- ÉTAPE 3 : vérification. Doit renvoyer 0.
-- -----------------------------------------------------------------------------
SELECT COUNT(*) AS annonces_avec_plusieurs_images
FROM (
    SELECT annonce_id
    FROM images
    GROUP BY annonce_id
    HAVING COUNT(*) > 1
) x;
