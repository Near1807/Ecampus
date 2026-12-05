--- Activation du 2FA par default 
ALTER TABLE users ALTER COLUMN two_factor_enabled SET DEFAULT TRUE;