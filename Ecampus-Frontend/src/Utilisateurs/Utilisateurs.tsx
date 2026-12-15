import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { changerRole, changerStatut, fetchUsers, type UserPage, type UserSummary } from "../api/users.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { FilterTabs } from "../components/FilterTabs.tsx";
import { Input } from "../components/Input.tsx";
import { Body, Label, Small, Subtitle, Title } from "../components/Typography.tsx";
import type { CurrentUser, UserRole } from "../types/user.ts";
import { formatDate } from "../utils/date.ts";

/** Onglets de filtre : "all" = tous les rôles. */
type RoleFilter = "all" | UserRole;

const ROLE_TABS: { value: RoleFilter; label: string }[] = [
    { value: "all", label: "Tous" },
    { value: "USER", label: "Utilisateurs" },
    { value: "ADMIN", label: "Admins" },
    { value: "SUPERADMIN", label: "Superadmins" },
];

/** Nom lisible de chaque rôle (en-tête des cartes). */
const ROLE_NAMES: Record<UserRole, string> = {
    USER: "Utilisateur",
    ADMIN: "Admin",
    SUPERADMIN: "Superadmin",
};

/** Ce que l'admin connecté a le droit de faire sur ce compte (miroir des règles du back). */
function allowedActions(me: CurrentUser, target: UserSummary) {
    const self = me.id === target.id;
    const superadmin = me.role === "SUPERADMIN";
    return {
        promote: !self && target.role === "USER",
        demote: !self && superadmin && target.role === "ADMIN",
        block: !self && (superadmin || target.role === "USER"),
    };
}

const EMPTY_PAGE: UserPage = { content: [], page: 0, totalPages: 0, totalElements: 0 };

/** Gestion des comptes (admins) : voir les rôles, promouvoir / rétrograder, bloquer / débloquer. */
export function Utilisateurs() {
    const { user: me } = useAuth();
    const navigate = useNavigate();

    const [search, setSearch] = useState("");
    /** Recherche envoyée au back : suit `search` 300 ms après la dernière frappe. */
    const [query, setQuery] = useState("");
    const [role, setRole] = useState<RoleFilter>("all");
    const [pageIndex, setPageIndex] = useState(0);

    const [page, setPage] = useState<UserPage>(EMPTY_PAGE);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    /** Compte en cours de modification : ses boutons sont désactivés. */
    const [busyId, setBusyId] = useState<string | null>(null);
    const [actionError, setActionError] = useState("");

    // Attend une courte pause dans la frappe avant de lancer la recherche.
    useEffect(() => {
        const timer = setTimeout(() => {
            setQuery(search.trim());
            setPageIndex(0);
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    // Recharge la liste à chaque changement de recherche, d'onglet ou de page.
    useEffect(() => {
        const ctrl = new AbortController();
        setLoading(true);
        setLoadError("");
        fetchUsers({ q: query || undefined, role: role === "all" ? undefined : role, page: pageIndex }, ctrl.signal)
            .then((data) => {
                if (!ctrl.signal.aborted) setPage(data);
            })
            .catch(() => {
                if (!ctrl.signal.aborted) setLoadError("La liste des utilisateurs n'a pas pu être chargée.");
            })
            .finally(() => {
                if (!ctrl.signal.aborted) setLoading(false);
            });
        return () => ctrl.abort();
    }, [query, role, pageIndex]);

    function changeRoleFilter(value: RoleFilter) {
        setRole(value);
        setPageIndex(0);
    }

    /** Demande confirmation, envoie l'action au back, puis remplace le compte par la version renvoyée. */
    async function act(target: UserSummary, question: string, action: () => Promise<UserSummary>) {
        if (!window.confirm(question)) return;
        setBusyId(target.id);
        setActionError("");
        try {
            const updated = await action();
            setPage((current) => ({
                ...current,
                content: current.content.map((u) => (u.id === updated.id ? updated : u)),
            }));
        } catch {
            setActionError("L'action n'a pas pu être enregistrée. Réessaie plus tard.");
        } finally {
            setBusyId(null);
        }
    }

    if (!me) return null; // la route est protégée : ne devrait pas arriver

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Title>Utilisateurs</Title>
                {/* Passage d'une page de gestion à l'autre (seul accès sur mobile : la barre du bas est pleine). */}
                <Button variant="secondary" icon="shield" onClick={() => navigate("/administration")}>
                    Administration
                </Button>
            </div>

            <Input
                label="Rechercher un utilisateur"
                type="search"
                icon="search"
                placeholder="Nom ou adresse mail…"
                value={search}
                onChange={setSearch}
            />

            <FilterTabs label="Filtrer par rôle" options={ROLE_TABS} value={role} onChange={changeRoleFilter} />

            {actionError !== "" && <ErrorMessage>{actionError}</ErrorMessage>}

            {loadError !== "" ? (
                <ErrorMessage>{loadError}</ErrorMessage>
            ) : loading ? (
                <Body color="muted">Chargement des utilisateurs…</Body>
            ) : page.content.length === 0 ? (
                <Body color="muted">Aucun utilisateur ne correspond.</Body>
            ) : (
                <div className="flex flex-col gap-4">
                    <Small color="muted">
                        {page.totalElements} utilisateur{page.totalElements > 1 ? "s" : ""}
                    </Small>
                    {page.content.map((u) => {
                        const can = allowedActions(me, u);
                        const name = `${u.firstname} ${u.lastname}`;
                        const busy = busyId === u.id;
                        const self = u.id === me.id;
                        return (
                            <Card key={u.id} variant="dark">
                                {/* En-tête : rôle à gauche, état du compte à droite (comme les cartes de modération). */}
                                <div className="flex items-center justify-between gap-3">
                                    <Label color="primary">{ROLE_NAMES[u.role]}</Label>
                                    <span
                                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                            u.status === "BLOQUE"
                                                ? "border-red-400 text-red-300"
                                                : "border-foreground/20 text-foreground/70"
                                        }`}
                                    >
                                        {u.status === "BLOQUE" ? "Bloqué" : "Actif"}
                                    </span>
                                </div>
                                <Subtitle>
                                    {name}
                                    {self && " (toi)"}
                                </Subtitle>
                                <Small color="muted">
                                    {u.mail} · Inscrit le {formatDate(u.createdAt)}
                                </Small>

                                {/* Barre d'actions : toujours présente, pour que toutes les cartes aient la même structure. */}
                                <div className="mt-1 flex flex-wrap items-center justify-end gap-2 border-t border-foreground/10 pt-4">
                                    {!can.promote && !can.demote && !can.block && (
                                        <Small color="muted">
                                            {self ? "C'est ton compte." : "Seul un superadmin peut gérer ce compte."}
                                        </Small>
                                    )}
                                    {can.block &&
                                        (u.status === "ACTIF" ? (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                icon="block"
                                                disabled={busy}
                                                onClick={() =>
                                                    act(
                                                        u,
                                                        `Bloquer ${name} ? Ce compte ne pourra plus se connecter.`,
                                                        () => changerStatut(u.id, "BLOQUE"),
                                                    )
                                                }
                                            >
                                                Bloquer
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                icon="lock_open"
                                                disabled={busy}
                                                onClick={() => act(u, `Débloquer ${name} ?`, () => changerStatut(u.id, "ACTIF"))}
                                            >
                                                Débloquer
                                            </Button>
                                        ))}
                                    {can.demote && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            icon="remove_moderator"
                                            disabled={busy}
                                            onClick={() =>
                                                act(u, `Retirer le rôle admin à ${name} ?`, () => changerRole(u.id, "USER"))
                                            }
                                        >
                                            Retirer admin
                                        </Button>
                                    )}
                                    {can.promote && (
                                        <Button
                                            size="sm"
                                            icon="shield_person"
                                            disabled={busy}
                                            onClick={() => act(u, `Promouvoir ${name} en admin ?`, () => changerRole(u.id, "ADMIN"))}
                                        >
                                            Promouvoir admin
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}

                    {page.totalPages > 1 && (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            <Button
                                size="sm"
                                variant="ghost"
                                icon="chevron_left"
                                disabled={pageIndex === 0}
                                onClick={() => setPageIndex(pageIndex - 1)}
                            >
                                Page précédente
                            </Button>
                            <Small color="muted">
                                Page {pageIndex + 1} / {page.totalPages}
                            </Small>
                            <Button
                                size="sm"
                                variant="ghost"
                                icon="chevron_right"
                                disabled={pageIndex + 1 >= page.totalPages}
                                onClick={() => setPageIndex(pageIndex + 1)}
                            >
                                Page suivante
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
