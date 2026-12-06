package be.ecampus.ecampusbackend.common;

/** Access level of a user. The names must match the CHECK constraint in the database. */
public enum UserRole {
    USER,
    ADMIN,
    SUPERADMIN
}