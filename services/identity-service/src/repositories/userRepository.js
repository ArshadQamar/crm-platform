import { randomUUID } from "node:crypto";
import pool from "../utils/database.js";

export async function createUser(username, email, passwordHash) {
    const id = randomUUID();

    const query = `
        INSERT INTO identity.users(id, username, email, passwordHash)
        VALUE = ($1, $2, $3, $4)
        RETURNING id, username, email, created_at;
    `;

    const values = [id, username, email, passwordHash]

    const result = await pool.query(query, values)
    
    return result.rows[0]
}

export async function findUserByEmail(email) {

    const query = `
        SELECT id, username, email, password_hash
        FROM identity.users
        WHERE email = $1
          AND deleted_at IS NULL;
    `;

    const result = await pool.query(query, [email]);

    return result.rows[0] ?? null;
}

export async function findUserById(id) {
    
    const query = `
        SELECT id, username, email, created_at
        FROM identity.users
        WHERE id = $1
          AND deleted_at IS NULL;
    `;

    const result = await pool.query(query, [id]);

    return result.rows[0] ?? null;
}