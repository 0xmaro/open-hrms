import bcrypt from 'bcryptjs';

const ROUNDS = 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, ROUNDS);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

/** Minimum policy: 8+ chars with a letter and a digit. */
export const passwordRule = {
  regex: /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/,
  message: 'Password must be 8-128 characters and contain a letter and a digit',
};
