import { pool } from "../../config/db";
import { UserRole } from "../../types/express";
import { SafeUser, UserRecord } from "./auth.types";

export const findUserByEmail = async (
  email: string
): Promise<UserRecord | null> => {
  const result = await pool.query<UserRecord>(
    `SELECT id, name, email, password, role, created_at, updated_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  return result.rows[0] ?? null;
};

export const createUser = async (data: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}): Promise<SafeUser> => {
  const result = await pool.query<SafeUser>(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [data.name, data.email, data.passwordHash, data.role]
  );

  return result.rows[0];
};
