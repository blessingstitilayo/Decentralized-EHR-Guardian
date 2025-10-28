import { describe, it, expect, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 300;
const ERR_PROVIDER_EXISTS = 301;
const ERR_PROVIDER_NOT_FOUND = 302;
const ERR_INVALID_LICENSE = 303;
const ERR_LICENSE_EXPIRED = 304;
const ERR_INVALID_SPECIALTY = 305;
const ERR_INVALID_COUNTRY = 306;
const ERR_INVALID_STATUS = 307;

interface Provider {
  wallet: string;
  name: string;
  licenseHash: Uint8Array;
  specialty: string;
  country: string;
  verifiedAt: number;
  expiresAt: number;
  active: boolean;
  reputation: number;
}

interface ProviderRegistryState {
  providerCounter: number;
  registryAuthority: string;
  providers: Map<number, Provider>;
  providerByWallet: Map<string, number>;
  providerByLicense: Map<string, number>;
}

class ProviderRegistryMock {
  state: ProviderRegistryState = {
    providerCounter: 0,
    registryAuthority: "ST1AUTH",
    providers: new Map(),
    providerByWallet: new Map(),
    providerByLicense: new Map(),
  };
  blockHeight: number = 100;
  caller: string = "ST1AUTH";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      providerCounter: 0,
      registryAuthority: "ST1AUTH",
      providers: new Map(),
      providerByWallet: new Map(),
      providerByLicense: new Map(),
    };
    this.blockHeight = 100;
    this.caller = "ST1AUTH";
  }

  registerProvider(
    name: string,
    licenseHash: Uint8Array,
    specialty: string,
    country: string,
    validityPeriod: number
  ): { ok: boolean; value: number } {
    if (this.caller !== this.state.registryAuthority)
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (licenseHash.length !== 32)
      return { ok: false, value: ERR_INVALID_LICENSE };
    if (specialty.length === 0 || specialty.length > 50)
      return { ok: false, value: ERR_INVALID_SPECIALTY };
    if (country.length !== 3 || !/^[A-Z]{3}$/.test(country))
      return { ok: false, value: ERR_INVALID_COUNTRY };
    const expiresAt = this.blockHeight + validityPeriod;
    if (expiresAt <= this.blockHeight)
      return { ok: false, value: ERR_LICENSE_EXPIRED };
    const wallet = this.caller;
    if (this.state.providerByWallet.has(wallet))
      return { ok: false, value: ERR_PROVIDER_EXISTS };
    const licenseKey = Array.from(licenseHash).join(",");
    if (this.state.providerByLicense.has(licenseKey))
      return { ok: false, value: ERR_PROVIDER_EXISTS };
    const providerId = this.state.providerCounter + 1;
    const provider: Provider = {
      wallet,
      name,
      licenseHash,
      specialty,
      country,
      verifiedAt: this.blockHeight,
      expiresAt,
      active: true,
      reputation: 0,
    };
    this.state.providers.set(providerId, provider);
    this.state.providerByWallet.set(wallet, providerId);
    this.state.providerByLicense.set(licenseKey, providerId);
    this.state.providerCounter = providerId;
    return { ok: true, value: providerId };
  }

  updateProviderStatus(
    providerId: number,
    active: boolean
  ): { ok: boolean; value: boolean } {
    if (this.caller !== this.state.registryAuthority)
      return { ok: false, value: false };
    const provider = this.state.providers.get(providerId);
    if (!provider) return { ok: false, value: ERR_PROVIDER_NOT_FOUND };
    this.state.providers.set(providerId, { ...provider, active });
    return { ok: true, value: true };
  }

  renewProviderLicense(
    providerId: number,
    newValidityPeriod: number
  ): { ok: boolean; value: boolean } {
    const provider = this.state.providers.get(providerId);
    if (!provider) return { ok: false, value: ERR_PROVIDER_NOT_FOUND };
    if (this.caller !== provider.wallet)
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    const newExpiry = this.blockHeight + newValidityPeriod;
    if (newExpiry <= this.blockHeight)
      return { ok: false, value: ERR_LICENSE_EXPIRED };
    this.state.providers.set(providerId, { ...provider, expiresAt: newExpiry });
    return { ok: true, value: true };
  }

  incrementReputation(providerId: number): { ok: boolean; value: boolean } {
    const provider = this.state.providers.get(providerId);
    if (!provider) return { ok: false, value: ERR_PROVIDER_NOT_FOUND };
    if (this.caller === provider.wallet)
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.providers.set(providerId, {
      ...provider,
      reputation: provider.reputation + 1,
    });
    return { ok: true, value: true };
  }

  getProvider(providerId: number): Provider | null {
    return this.state.providers.get(providerId) || null;
  }

  isProviderActive(providerId: number): boolean {
    const provider = this.state.providers.get(providerId);
    return provider
      ? provider.active && this.blockHeight < provider.expiresAt
      : false;
  }
}

describe("ProviderRegistry", () => {
  let registry: ProviderRegistryMock;

  beforeEach(() => {
    registry = new ProviderRegistryMock();
    registry.reset();
  });

  it("registers provider successfully", () => {
    const license = new Uint8Array(32).fill(1);
    const result = registry.registerProvider(
      "Dr. Smith",
      license,
      "Cardiology",
      "USA",
      365
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
    const provider = registry.getProvider(1);
    expect(provider?.name).toBe("Dr. Smith");
    expect(provider?.specialty).toBe("Cardiology");
    expect(provider?.country).toBe("USA");
    expect(provider?.active).toBe(true);
    expect(provider?.reputation).toBe(0);
  });

  it("rejects duplicate wallet registration", () => {
    const license1 = new Uint8Array(32).fill(1);
    const license2 = new Uint8Array(32).fill(2);
    registry.registerProvider("Dr. A", license1, "Neurology", "GBR", 180);
    const result = registry.registerProvider(
      "Dr. B",
      license2,
      "Oncology",
      "CAN",
      180
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROVIDER_EXISTS);
  });

  it("rejects invalid country code", () => {
    const license = new Uint8Array(32).fill(1);
    const result = registry.registerProvider(
      "Dr. Z",
      license,
      "Surgery",
      "US",
      365
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_COUNTRY);
  });

  it("updates provider status", () => {
    const license = new Uint8Array(32).fill(1);
    registry.registerProvider("Dr. Active", license, "Radiology", "AUS", 180);
    const result = registry.updateProviderStatus(1, false);
    expect(result.ok).toBe(true);
    expect(registry.isProviderActive(1)).toBe(false);
  });

  it("renews license successfully", () => {
    const license = new Uint8Array(32).fill(1);
    registry.registerProvider("Dr. Renew", license, "Psychiatry", "NZL", 30);
    registry.caller = "ST1AUTH";
    registry.blockHeight = 120;
    const result = registry.renewProviderLicense(1, 365);
    expect(result.ok).toBe(true);
    const provider = registry.getProvider(1);
    expect(provider?.expiresAt).toBe(485);
  });

  it("increments reputation", () => {
    const license = new Uint8Array(32).fill(1);
    registry.registerProvider("Dr. Rep", license, "Orthopedics", "IND", 180);
    registry.caller = "ST2PATIENT";
    const result = registry.incrementReputation(1);
    expect(result.ok).toBe(true);
    const provider = registry.getProvider(1);
    expect(provider?.reputation).toBe(1);
  });

  it("rejects self-reputation increment", () => {
    const license = new Uint8Array(32).fill(1);
    registry.registerProvider("Dr. Self", license, "General", "USA", 180);
    const result = registry.incrementReputation(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });
});
