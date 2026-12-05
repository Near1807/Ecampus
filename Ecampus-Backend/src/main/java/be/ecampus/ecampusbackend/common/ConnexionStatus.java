package be.ecampus.ecampusbackend.common;

/** Outcome of a login event. The names must match the CHECK constraint in the database. */
public enum ConnexionStatus {
    REUSSIE,
    ECHOUEE,
    DECONNECTE
}