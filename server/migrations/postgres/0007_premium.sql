-- Whether an account has Premium (1) or is Free (0). The owner of the server sets it: `server premium <email> on`.
ALTER TABLE users ADD COLUMN premium INTEGER NOT NULL DEFAULT 0;
