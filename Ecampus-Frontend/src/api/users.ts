export interface RegisterRequest {
  firstname: string;
  lastname: string;
  mail: string;
  password: string;
}

export async function registerUser(data: RegisterRequest): Promise<void> {
  const res = await fetch("/api/users/register", {
    method: "POST", // par défaut fetch fait un GET
    headers: { "Content-Type": "application/json" }, // "je t'envoie du JSON"
    body: JSON.stringify(data), // objet JS → texte JSON
  });

  if (res.ok) return; // res.ok = vrai si le code est entre 200 et 299 (ici 201)
  if (res.status === 409)
    throw new Error("Un compte existe déjà avec ce mail.");
  if (res.status === 400)
    throw new Error("Certaines informations sont invalides.");
  else throw new Error("Erreur serveur, réessaie plus tard.");
}
