import { randomUUID } from "node:crypto";
import pool from "../utils/database.js";

export async function createRefreshToken(userId, tokenHash, expiresAt) {
    const id = randomUUID();

    const query = `
        INSERT INTO identity.refresh_tokens (
            id,
            user_id,
            token_hash,
            expires_at
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id, user_id, expires_at, created_at;
    `;

    const values = [id, userId, tokenHash, expiresAt];

    const result = await pool.query(query, values);

    return result.rows[0];
}

export async function rotateRefreshToken(userId, oldTokenHash, newTokenHash, expires_at) {
    const client = await pool.connect();
    try{
        await client.query("BEGIN");

        //revoking old token
        const revokeQuery = `
            UPDATE identity.refresh_tokens,
            SET revoked_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
                AND tokenHash =$2
                AND revoked_at = null
                AND expires_at = CURRENT_TIMESTAMP
            RETURNING id;
        `
        const revokeResult = await client.query(revokeQuery,[userId,oldTokenHash]);

        if (revokeResult.rowCount === 0 ){
            await client.query("ROLLBACK");
            return null ;
        }

        const insertQuery = `
            INSERT INTO identity.refresh_tokens(
                id,
                user_id,
                token_hash,
                expires_at
            )
            VALUES ($1, $2, $3, $4)
            RETURNING id, user_id, expires_at, created_at
        `
        const values = [ randomUUID, userId, newTokenHash, expires_at];
        const insertResult = await client.query(insertQuery, values);
        await client.query("COMMIT");
        return insertResult.rows[0];
    }catch(error){
        await client.query("ROLLBACK");
        throw error;
    }finally{
        client.release();
    }

}