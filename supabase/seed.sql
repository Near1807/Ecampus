
-- ============================================================
-- ECAMPUS DEVELOPMENT SEED
-- 5 users + 12 announcements
-- 8 VALIDE, 2 EN_ATTENTE, 2 DECLINE
-- ============================================================

-- ------------------------------------------------------------
-- 1. USERS
-- Mot de passe des 5 comptes : EcampusDev2026 (développement uniquement).
-- Le hash garde son préfixe {bcrypt} : l'encodeur « délégant » du backend
-- (SecurityConfig.passwordEncoder) refuse un hash sans préfixe.
-- Pour changer de mot de passe : PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(...)
-- puis mettre à jour SeedAccountsTest et le README (section « Comptes de test »).
-- 2FA désactivée pour se connecter vite : avec Resend (ReSend_API défini), les adresses
-- @ecampus.local n'existent pas et ne recevraient jamais le code.
-- ------------------------------------------------------------

INSERT INTO public.users (
    id,
    firstname,
    lastname,
    mail,
    password_hash,
    two_factor_enabled,
    two_factor_secret,
    status,
    role,
    created_by_id,
    created_at
)
VALUES
    (
        '00000000-0000-0000-0000-000000000001',
        'Maxime',
        'Developer',
        'maxime.seed@ecampus.local',
        '{bcrypt}$2a$10$d0zr.9lv7cFhvjfZ9YKD8u8S/GkC8MYk663B/fAcbR5HDbJKtqVgS',
        false, NULL, 'ACTIF', 'USER', NULL, NOW()
    ),
    (
        '00000000-0000-0000-0000-000000000002',
        'Alice',
        'Martin',
        'alice.seed@ecampus.local',
        '{bcrypt}$2a$10$d0zr.9lv7cFhvjfZ9YKD8u8S/GkC8MYk663B/fAcbR5HDbJKtqVgS',
        false, NULL, 'ACTIF', 'USER', NULL, NOW()
    ),
    (
        '00000000-0000-0000-0000-000000000003',
        'Thomas',
        'Dupont',
        'thomas.seed@ecampus.local',
        '{bcrypt}$2a$10$d0zr.9lv7cFhvjfZ9YKD8u8S/GkC8MYk663B/fAcbR5HDbJKtqVgS',
        false, NULL, 'ACTIF', 'USER', NULL, NOW()
    ),
    (
        '00000000-0000-0000-0000-000000000004',
        'Admin',
        'ECampus',
        'admin.seed@ecampus.local',
        '{bcrypt}$2a$10$d0zr.9lv7cFhvjfZ9YKD8u8S/GkC8MYk663B/fAcbR5HDbJKtqVgS',
        false, NULL, 'ACTIF', 'ADMIN', NULL, NOW()
    ),
    (
        '00000000-0000-0000-0000-000000000005',
        'Superadmin',
        'ECampus',
        'superadmin.seed@ecampus.local',
        '{bcrypt}$2a$10$d0zr.9lv7cFhvjfZ9YKD8u8S/GkC8MYk663B/fAcbR5HDbJKtqVgS',
        false, NULL, 'ACTIF', 'SUPERADMIN', NULL, NOW()
    );

-- ------------------------------------------------------------
-- 2. ANNOUNCEMENTS
-- ------------------------------------------------------------

WITH annonces_data (
                    auteur_id,
                    categorie,
                    titre,
                    description_courte,
                    description_longue,
                    niveau_priorite,
                    validation_status,
                    event_date
    ) AS (
    VALUES
        (
            '00000000-0000-0000-0000-000000000001'::uuid,
            'ANNONCE_ADMINISTRATION',
            'Fermeture exceptionnelle de la bibliothèque',
            'La bibliothèque sera fermée vendredi.',
            'La bibliothèque du campus sera exceptionnellement fermée ce vendredi pour des travaux de maintenance. Merci de votre compréhension.',
            'STANDARD',
            'VALIDE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000002'::uuid,
            'EVENEMENT',
            'Hackathon étudiant 2026',
            'Participez à notre hackathon annuel !',
            'Rejoignez-nous pour 24 heures de programmation, de créativité et de collaboration. Tous les étudiants sont les bienvenus.',
            'A_LA_UNE',
            'VALIDE',
            NOW() + INTERVAL '14 days'
        ),
        (
            '00000000-0000-0000-0000-000000000003'::uuid,
            'APPEL_A_PROJET',
            'Recherche de partenaires pour un projet Java',
            'Je cherche deux étudiants pour un projet.',
            'Je travaille sur un projet Java Spring Boot et je recherche deux personnes motivées pour rejoindre mon équipe.',
            'STANDARD',
            'EN_ATTENTE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000001'::uuid,
            'EVENEMENT',
            'Tournoi de football inter-campus',
            'Un tournoi de football sera organisé.',
            'Nous organisons un tournoi de football entre les différentes sections du campus. Les inscriptions sont ouvertes.',
            'HAUTE_PRIORITE',
            'VALIDE',
            NOW() + INTERVAL '14 days'
        ),
        (
            '00000000-0000-0000-0000-000000000002'::uuid,
            'ANNONCE_ADMINISTRATION',
            'Modification de l horaire des examens',
            'Certains examens ont changé de date.',
            'Attention, plusieurs examens ont été déplacés. Consultez votre planning sur la plateforme officielle pour vérifier les nouvelles dates.',
            'HAUTE_PRIORITE',
            'EN_ATTENTE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000003'::uuid,
            'OBJET_A_DONNER',
            'Partage de notes de cours',
            'Je partage mes notes de programmation.',
            'Bonjour ! Je mets à disposition mes notes de programmation orientée objet pour aider les étudiants à préparer leurs examens.',
            'STANDARD',
            'VALIDE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000001'::uuid,
            'EVENEMENT',
            'Soirée étudiante de fin de semestre',
            'Une soirée pour célébrer la fin du semestre.',
            'Venez célébrer la fin du semestre avec les autres étudiants lors de notre soirée organisée sur le campus.',
            'STANDARD',
            'DECLINE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000002'::uuid,
            'OBJET_A_DONNER',
            'Don de matériel informatique',
            'Don de matériel informatique entre étudiants.',
            'Je souhaite donner du matériel informatique d occasion. Contactez-moi pour obtenir plus de renseignements.',
            'STANDARD',
            'DECLINE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000003'::uuid,
            'EVENEMENT',
            'Workshop sur le développement web',
            'Découvrez les dernières technologies web.',
            'Un workshop sera organisé pour découvrir React, Spring Boot et les bonnes pratiques du développement web.',
            'A_LA_UNE',
            'VALIDE',
            NOW() + INTERVAL '14 days'
        ),
        (
            '00000000-0000-0000-0000-000000000001'::uuid,
            'APPEL_A_PROJET',
            'Recherche de groupe pour le projet de base de données',
            'Je cherche des équipiers pour le projet SQL.',
            'Je recherche des étudiants motivés pour travailler ensemble sur le projet de base de données.',
            'STANDARD',
            'VALIDE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000002'::uuid,
            'ANNONCE_ADMINISTRATION',
            'Nouveaux distributeurs sur le campus',
            'Des distributeurs ont été installés.',
            'De nouveaux distributeurs de boissons et snacks sont désormais disponibles dans le bâtiment principal.',
            'STANDARD',
            'VALIDE',
            NULL
        ),
        (
            '00000000-0000-0000-0000-000000000003'::uuid,
            'EVENEMENT',
            'Conférence sur l intelligence artificielle',
            'Une conférence sur l IA arrive bientôt.',
            'Une conférence consacrée aux applications de l intelligence artificielle sera organisée prochainement sur le campus.',
            'HAUTE_PRIORITE',
            'VALIDE',
            NOW() + INTERVAL '14 days'
        )
)
INSERT INTO public.annonces (
    auteur_id,
    categorie,
    titre,
    description_courte,
    description_longue,
    template_id,
    niveau_priorite,
    validation_status,
    created_at,
    expires_at,
    event_date,
    moderateur_id,
    moderated_at
)
SELECT
    d.auteur_id,
    d.categorie,
    d.titre,
    d.description_courte,
    d.description_longue,
    0,
    d.niveau_priorite,
    d.validation_status,
    NOW() - (ROW_NUMBER() OVER () * INTERVAL '2 days'),
    NOW() + INTERVAL '30 days',
    d.event_date,
    CASE
    WHEN d.validation_status IN ('VALIDE', 'DECLINE')
    THEN '00000000-0000-0000-0000-000000000004'::uuid
    ELSE NULL
END,
    CASE
        WHEN d.validation_status IN ('VALIDE', 'DECLINE')
        THEN NOW() - INTERVAL '1 day'
        ELSE NULL
END
FROM annonces_data d;

-- ------------------------------------------------------------
-- 3. VERIFICATION
-- ------------------------------------------------------------

SELECT
    validation_status,
    COUNT(*) AS total
FROM public.annonces
GROUP BY validation_status
ORDER BY validation_status;
