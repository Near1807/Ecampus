import { useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate, type Location } from "react-router-dom";
import { login, verify2fa } from "../api/auth.ts";
import { fetchMe } from "../api/users.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { ErrorMessage } from "../components/ErrorMessage.tsx";
import { Input } from "../components/Input.tsx";
import { Logo } from "../components/Logo.tsx";
import { TextLink } from "../components/TextLink.tsx";
import { Label, Small, Title } from "../components/Typography.tsx";

/**
 * Login page: logo and a card with the e-mail and password fields.
 * Submitting calls POST /api/auth/login. If the account requires a second verification (2FA),
 * a code field replaces the password step and is sent to POST /api/auth/2fa/verify.
 * Once logged in, the user is sent to the home page.
 *
 * @returns The full-screen login page (no navbar).
 */
export function Login() {
    const navigate = useNavigate();
    const { setUser } = useAuth();
    // Page protégée d'où l'on vient (envoyée par RequireAuth), sinon undefined.
    const from = (useLocation().state as { from?: Location } | null)?.from;
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [challengeToken, setChallengeToken] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);

    /**
     * Handles the submission of the form: password step, then code step if a 2FA is required.
     *
     * @param event - Submit event of the form.
     */
    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setErrorMessage("");
        setSubmitting(true);
        try {
            const response = challengeToken
                ? await verify2fa(challengeToken, code.trim())
                : await login(email.trim(), password);
            if (response.mfaRequired && response.challengeToken) {
                setChallengeToken(response.challengeToken);
                setPassword("");
            } else {
                // Prévient le reste de l'app (TopBar, routes protégées) de qui vient de se connecter.
                setUser(await fetchMe());
                // Retour à la page demandée (avec son state, ex. { nouvelle: true } du bouton Publier), sinon au tableau.
                if (from) navigate(from.pathname + from.search, { replace: true, state: from.state });
                else navigate("/", { replace: true });
            }
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : "Erreur inconnue");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-40 mix-blend-soft-light bg-[radial-gradient(var(--color-foreground)_1px,transparent_1px)] [background-size:24px_24px]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-mustard/5 blur-3xl"
            />

            <main className="relative z-10 flex w-full max-w-[520px] flex-col items-center gap-8">
                <div className="flex flex-col items-center gap-3">
                    <div
                        aria-hidden="true"
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-hover shadow-lg ring-4 ring-background/60"
                    >
                        <div className="h-1.5 w-1.5 rounded-full bg-foreground/80" />
                    </div>
                    <Logo size="lg" />
                </div>

                <div className="w-full">
                    <Card variant="dark" taped>
                        <form className="flex flex-col gap-5 p-2 sm:p-4" onSubmit={handleSubmit}>
                            <div className="flex flex-col gap-0.5">
                                <Title>Connexion</Title>
                                <Label color="muted">Accès réservé communauté ECAM Brussels</Label>
                            </div>

                            {challengeToken ? (
                                <div className="flex flex-col gap-1.5">
                                    <Label color="muted">Code de vérification</Label>
                                    <Input
                                        label="Code de vérification"
                                        icon="pin"
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        required
                                        maxLength={16}
                                        placeholder="123456"
                                        value={code}
                                        onChange={setCode}
                                    />
                                </div>
                            ) : (
                                <>
                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label color="muted">Adresse e-mail</Label>
                                            <Label color="muted">@ecam.be</Label>
                                        </div>
                                        <Input
                                            label="Adresse e-mail"
                                            type="email"
                                            icon="alternate_email"
                                            autoComplete="email"
                                            required
                                            placeholder="prenom.nom@ecam.be"
                                            value={email}
                                            onChange={setEmail}
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label color="muted">Mot de passe</Label>
                                            <TextLink href="/forgotten-password">Mot de passe oublié ?</TextLink>
                                        </div>
                                        <Input
                                            label="Mot de passe"
                                            type="password"
                                            icon="lock"
                                            autoComplete="current-password"
                                            required
                                            maxLength={72}
                                            placeholder="••••••••••••"
                                            value={password}
                                            onChange={setPassword}
                                        />
                                    </div>
                                </>
                            )}

                            {errorMessage ? <ErrorMessage>{errorMessage}</ErrorMessage> : null}

                            <Button type="submit" size="lg" fullWidth disabled={submitting}>
                                {challengeToken ? "Valider le code" : "Se connecter"}
                            </Button>

                            <div className="flex items-center gap-3">
                                <div className="h-px flex-1 bg-foreground/15" />
                                <Label color="muted">ou</Label>
                                <div className="h-px flex-1 bg-foreground/15" />
                            </div>

                            <div className="text-center">
                                <Small color="muted">
                                    Pas encore de compte ? <TextLink href="/register">Créer un compte</TextLink>
                                </Small>
                            </div>
                        </form>
                    </Card>
                </div>
            </main>
        </div>
    );
}