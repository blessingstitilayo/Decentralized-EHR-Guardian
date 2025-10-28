import { describe, it, expect, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_PATIENT = 101;
const ERR_INVALID_PROVIDER = 102;
const ERR_INVALID_SCOPE = 103;
const ERR_INVALID_EXPIRY = 104;
const ERR_CONSENT_NOT_FOUND = 105;
const ERR_CONSENT_EXPIRED = 106;
const ERR_INVALID_TOKEN = 107;
const ERR_INVALID_DURATION = 108;
const ERR_ALREADY_ACTIVE = 109;
const ERR_INVALID_AUTHORITY = 110;

interface Consent {
  patient: string;
  provider: string;
  scope: string;
  expiry: number;
  active: boolean;
  token: Uint8Array;
  createdAt: number;
}

interface ConsentManagerState {
  consentCounter: number;
  authorityContract: string | null;
  consents: Map<number, Consent>;
  consentByToken: Map<string, number>;
  patientConsents: Map<string, boolean>;
}

class ConsentManagerMock {
  state: ConsentManagerState = {
    consentCounter: 0,
    authorityContract: null,
    consents: new Map(),
    consentByToken: new Map(),
    patientConsents: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1PATIENT";
  authorities: Set<string> = new Set(["ST1PATIENT", "ST2PROVIDER"]);

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      consentCounter: 0,
      authorityContract: null,
      consents: new Map(),
      consentByToken: new Map(),
      patientConsents: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1PATIENT";
    this.authorities = new Set(["ST1PATIENT", "ST2PROVIDER"]);
  }

  setAuthorityContract(contractPrincipal: string): { ok: boolean; value: boolean } {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") return { ok: false, value: false };
    if (this.state.authorityContract !== null) return { ok: false, value: false };
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  createConsent(provider: string, scope: string, duration: number): { ok: boolean; value: number } {
    if (!this.authorities.has(provider)) return { ok: false, value: ERR_INVALID_PROVIDER };
    if (scope.length === 0 || scope.length > 50) return { ok: false, value: ERR_INVALID_SCOPE };
    if (duration <= 0) return { ok: false, value: ERR_INVALID_DURATION };
    if (this.state.authorityContract === null) return { ok: false, value: ERR_INVALID_AUTHORITY };
    const expiry = this.blockHeight + duration;
    if (expiry <= this.blockHeight) return { ok: false, value: ERR_INVALID_EXPIRY };
    const consentId = this.state.consentCounter + 1;
    const token = new Uint8Array(32).fill(0); // Mock hash for testing
    const consent: Consent = {
      patient: this.caller,
      provider,
      scope,
      expiry,
      active: true,
      token,
      createdAt: this.blockHeight,
    };
    this.state.consents.set(consentId, consent);
    this.state.consentByToken.set(token.toString(), consentId);
    this.state.patientConsents.set(`${this.caller}-${consentId}`, true);
    this.state.consentCounter = consentId;
    return { ok: true, value: consentId };
  }

  revokeConsent(consentId: number): { ok: boolean; value: boolean } {
    const consent = this.state.consents.get(consentId);
    if (!consent) return { ok: false, value: false };
    if (consent.patient !== this.caller) return { ok: false, value: false };
    if (!consent.active) return { ok: false, value: false };
    this.state.consents.set(consentId, { ...consent, active: false });
    this.state.patientConsents.delete(`${this.caller}-${consentId}`);
    this.state.consentByToken.delete(consent.token.toString());
    return { ok: true, value: true };
  }

  verifyConsent(token: Uint8Array): { ok: boolean; value: number } {
    const consentId = this.state.consentByToken.get(token.toString());
    if (!consentId) return { ok: false, value: ERR_INVALID_TOKEN };
    const consent = this.state.consents.get(consentId);
    if (!consent) return { ok: false, value: ERR_CONSENT_NOT_FOUND };
    if (!consent.active || this.blockHeight >= consent.expiry) return { ok: false, value: ERR_CONSENT_EXPIRED };
    if (consent.provider !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    return { ok: true, value: consentId };
  }

  getConsent(consentId: number): Consent | null {
    return this.state.consents.get(consentId) || null;
  }

  isConsentActive(consentId: number): boolean {
    const consent = this.state.consents.get(consentId);
    return consent ? consent.active && this.blockHeight < consent.expiry : false;
  }
}

describe("ConsentManager", () => {
  let contract: ConsentManagerMock;

  beforeEach(() => {
    contract = new ConsentManagerMock();
    contract.reset();
  });

  it("creates consent successfully", () => {
    contract.setAuthorityContract("ST3AUTH");
    const result = contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
    const consent = contract.getConsent(1);
    expect(consent?.patient).toBe("ST1PATIENT");
    expect(consent?.provider).toBe("ST2PROVIDER");
    expect(consent?.scope).toBe("read-allergies");
    expect(consent?.expiry).toBe(100);
    expect(consent?.active).toBe(true);
  });

  it("rejects consent with invalid provider", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.authorities = new Set(["ST1PATIENT"]);
    const result = contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROVIDER);
  });

  it("rejects consent with invalid scope", () => {
    contract.setAuthorityContract("ST3AUTH");
    const result = contract.createConsent("ST2PROVIDER", "", 100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SCOPE);
  });

  it("rejects consent with invalid duration", () => {
    contract.setAuthorityContract("ST3AUTH");
    const result = contract.createConsent("ST2PROVIDER", "read-allergies", 0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DURATION);
  });

  it("revokes consent successfully", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    const result = contract.revokeConsent(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.isConsentActive(1)).toBe(false);
  });

  it("rejects revoke by non-patient", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    contract.caller = "ST2PROVIDER";
    const result = contract.revokeConsent(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("verifies consent successfully", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    contract.caller = "ST2PROVIDER";
    const token = new Uint8Array(32).fill(0);
    const result = contract.verifyConsent(token);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
  });

  it("rejects verification with invalid token", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    contract.caller = "ST2PROVIDER";
    const token = new Uint8Array(32).fill(1);
    const result = contract.verifyConsent(token);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TOKEN);
  });

  it("rejects verification for expired consent", () => {
    contract.setAuthorityContract("ST3AUTH");
    contract.createConsent("ST2PROVIDER", "read-allergies", 100);
    contract.blockHeight = 101;
    contract.caller = "ST2PROVIDER";
    const token = new Uint8Array(32).fill(0);
    const result = contract.verifyConsent(token);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_CONSENT_EXPIRED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST3AUTH");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST3AUTH");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});