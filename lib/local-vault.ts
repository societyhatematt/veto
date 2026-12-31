import type { Hex } from "viem";

export type LocalVault = {
  address: string;
  createdBlock: number;
  creator: string;
  ownerPublicKey: string;
  backupPublicKey: string;
  ownerKeyHash: string;
  backupKeyHash: string;
};

export type PhoneSession = {
  privateKey: Hex;
  address: string;
  expiry: number;
};

const VAULT_KEY = "veto.vault";
const PHONE_KEY = "veto.phoneSession";
const OWNER_SEED = "veto.ownerSeed";
const BACKUP_SEED = "veto.backupSeed";

export function loadVault(): LocalVault | null {
  const raw = localStorage.getItem(VAULT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LocalVault;
  } catch {
    return null;
  }
}

export function saveVault(vault: LocalVault) {
  localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
}

export function loadPhoneSession(): PhoneSession | null {
  const raw = localStorage.getItem(PHONE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PhoneSession;
  } catch {
    return null;
  }
}

export function savePhoneSession(session: PhoneSession) {
  localStorage.setItem(PHONE_KEY, JSON.stringify(session));
}

export function saveOwnerSeeds(ownerSeed: string, backupSeed: string) {
  sessionStorage.setItem(OWNER_SEED, ownerSeed);
  sessionStorage.setItem(BACKUP_SEED, backupSeed);
}

export function loadOwnerSeed(): string | null {
  return sessionStorage.getItem(OWNER_SEED);
}

export function loadBackupSeed(): string | null {
  return sessionStorage.getItem(BACKUP_SEED);
}

export function clearOwnerSeeds() {
  sessionStorage.removeItem(OWNER_SEED);
  sessionStorage.removeItem(BACKUP_SEED);
}
