// Password hashing with bcrypt (pure JS implementation, no native build step).
// A throwaway hash is verified when the account does not exist so response time never reveals which emails are registered.
import bcrypt from 'bcryptjs';

const COST = 12;
let dummyHash: string | undefined;

// bcrypt hash with a cost of 12.
export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, COST);

// Constant-effort verification: unknown accounts are compared against a dummy hash so timing does not reveal them.
export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    dummyHash ??= await bcrypt.hash('vexora-timing-equaliser', COST);
    await bcrypt.compare(password, dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}
