import { hashPassword, comparePassword } from "../utils/password.js";
import { hashToken } from "../utils/token.js";
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from "../utils/jwt.js";
import { createUser, findUserByEmail } from "../repositories/userRepository.js";
import { createRefreshToken, rotateRefreshToken } from "../repositories/refreshTokenRepository.js";

export const registerUser = async (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        return res.status(400).json({
            success: false,
            message: "Username, email and password are required.",
        });
    }

    try {
        const hashedPassword = await hashPassword(password);

        const user = await createUser(
            username,
            email,
            hashedPassword
        );

        return res.status(201).json({
            success: true,
            message: "User registered successfully.",
            data: {
                id: user.id,
                username: user.username,
                email: user.email,
                createdAt: user.created_at,
            },
        });
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "Username or email already exists.",
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "An unexpected error occurred.",
        });
    }
};


export const loginUser = async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: "Email and password are required."
        });
    }

    try {
        const user = await findUserByEmail(email);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const isPasswordValid = await comparePassword(
            password,
            user.password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const payload = {
            id: user.id,
            email: user.email
        };

        const accessToken = generateAccessToken(payload);
        const refreshToken = generateRefreshToken(payload);
        const tokenHash = hashToken(refreshToken);

        const decodedToken = verifyRefreshToken(refreshToken);
        const expiresAt = new Date(decodedToken.exp * 1000);

        await createRefreshToken(
            user.id,
            tokenHash,
            expiresAt
        );

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            data: {
                accessToken,
                refreshToken
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "An unexpected error occurred."
        });
    }
};


export const refreshAccessToken = async (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
        return res.status(400).json({
            success: false,
            message: "Refresh token is required."
        });
    }

    try {
        // 1. Verify the incoming refresh token
        const decodedToken = verifyRefreshToken(refreshToken);

        if (!decodedToken.id || !decodedToken.email) {
            return res.status(401).json({
                success: false,
                message: "Invalid refresh token."
            });
        }

        // 2. Hash the old refresh token
        const oldTokenHash = hashToken(refreshToken);

        // 3. Generate a new pair of tokens
        const payload = {
            id: decodedToken.id,
            email: decodedToken.email
        };

        const accessToken = generateAccessToken(payload);
        const newRefreshToken = generateRefreshToken(payload);

        // 4. Get the new refresh token's expiry
        const newDecodedToken = verifyRefreshToken(newRefreshToken);
        const expiresAt = new Date(newDecodedToken.exp * 1000);

        // 5. Hash the new refresh token
        const newTokenHash = hashToken(newRefreshToken);

        // 6. Atomically revoke the old token and save the new one
        const rotatedToken = await rotateRefreshToken(
            decodedToken.id,
            oldTokenHash,
            newTokenHash,
            expiresAt
        );

        if (!rotatedToken) {
            return res.status(401).json({
                success: false,
                message: "Refresh token is invalid or has been revoked."
            });
        }

        // 7. Return the new tokens
        return res.status(200).json({
            success: true,
            message: "Token refreshed successfully.",
            data: {
                accessToken,
                refreshToken: newRefreshToken
            }
        });

    } catch (error) {
        if (
            error.name === "TokenExpiredError" ||
            error.name === "JsonWebTokenError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired refresh token."
            });
        }

        console.error("Refresh token error:", error);

        return res.status(500).json({
            success: false,
            message: "An unexpected error occurred."
        });
    }
};
