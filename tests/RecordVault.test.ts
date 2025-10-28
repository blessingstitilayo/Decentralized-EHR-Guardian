import { describe, it, expect, beforeEach } from "vitest";
import { Cl, buffCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_RECORD = 101;
const ERR_RECORD_NOT_FOUND = 102;
const ERR_INVALID_HASH = 103;
const ERR_INVALID_TYPE = 104;
const ERR_INVALID_METADATA = 105;
const ERR_RECORD_EXISTS = 107;
const ERR_NOT_OWNER = 109;

interface Record {
  owner: string;
  dataHash: Uint8Array;
  recordType: string;
  metadata: string;
  timestamp: number;
  version: number;
  active: boolean;
}

interface RecordVaultState {
  recordCounter: number;
  records: Map<number, Record>;
  recordByHash: Map<string, number>;
  ownerRecords: Map<string, boolean>;
}

class RecordVaultMock {
  state: RecordVaultState = {
    recordCounter: 0,
    records: new Map(),
    recordByHash: new Map(),
    ownerRecords: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1PATIENT";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      recordCounter: 0,
      records: new Map(),
      recordByHash: new Map(),
      ownerRecords: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1PATIENT";
  }

  addRecord(dataHash: Uint8Array, recordType: string, metadata: string): { ok: boolean; value: number } {
    if (dataHash.length === 0) return { ok: false, value: ERR_INVALID_HASH };
    if (recordType.length === 0 || recordType.length > 30) return { ok: false, value: ERR_INVALID_TYPE };
    if (metadata.length > 200) return { ok: false, value: ERR_INVALID_METADATA };
    const hashKey = Array.from(dataHash).join(",");
    if (this.state.recordByHash.has(hashKey)) return { ok: false, value: ERR_RECORD_EXISTS };
    const recordId = this.state.recordCounter + 1;
    const record: Record = {
      owner: this.caller,
      dataHash,
      recordType,
      metadata,
      timestamp: this.blockHeight,
      version: 1,
      active: true,
    };
    this.state.records.set(recordId, record);
    this.state.recordByHash.set(hashKey, recordId);
    this.state.ownerRecords.set(`${this.caller}-${recordId}`, true);
    this.state.recordCounter = recordId;
    return { ok: true, value: recordId };
  }

  updateRecord(recordId: number, dataHash: Uint8Array, metadata: string): { ok: boolean; value: boolean } {
    const record = this.state.records.get(recordId);
    if (!record) return { ok: false, value: ERR_RECORD_NOT_FOUND };
    if (record.owner !== this.caller) return { ok: false, value: ERR_NOT_OWNER };
    if (!record.active) return { ok: false, value: ERR_INVALID_RECORD };
    if (dataHash.length === 0) return { ok: false, value: ERR_INVALID_HASH };
    if (metadata.length > 200) return { ok: false, value: ERR_INVALID_METADATA };
    const oldHashKey = Array.from(record.dataHash).join(",");
    const newHashKey = Array.from(dataHash).join(",");
    this.state.recordByHash.delete(oldHashKey);
    const updated: Record = {
      ...record,
      dataHash,
      metadata,
      timestamp: this.blockHeight,
      version: record.version + 1,
    };
    this.state.records.set(recordId, updated);
    this.state.recordByHash.set(newHashKey, recordId);
    return { ok: true, value: true };
  }

  deactivateRecord(recordId: number): { ok: boolean; value: boolean } {
    const record = this.state.records.get(recordId);
    if (!record) return { ok: false, value: ERR_RECORD_NOT_FOUND };
    if (record.owner !== this.caller) return { ok: false, value: ERR_NOT_OWNER };
    if (!record.active) return { ok: false, value: ERR_INVALID_RECORD };
    this.state.records.set(recordId, { ...record, active: false });
    this.state.ownerRecords.delete(`${this.caller}-${recordId}`);
    return { ok: true, value: true };
  }

  getRecord(recordId: number): Record | null {
    return this.state.records.get(recordId) || null;
  }

  isRecordActive(recordId: number): boolean {
    const record = this.state.records.get(recordId);
    return record ? record.active && record.owner === this.caller : false;
  }
}

describe("RecordVault", () => {
  let contract: RecordVaultMock;

  beforeEach(() => {
    contract = new RecordVaultMock();
    contract.reset();
  });

  it("adds record successfully", () => {
    const hash = new Uint8Array(32).fill(1);
    const result = contract.addRecord(hash, "lab-result", "Blood test 2025");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
    const record = contract.getRecord(1);
    expect(record?.owner).toBe("ST1PATIENT");
    expect(record?.recordType).toBe("lab-result");
    expect(record?.metadata).toBe("Blood test 2025");
    expect(record?.version).toBe(1);
    expect(record?.active).toBe(true);
  });

  it("rejects duplicate record hash", () => {
    const hash = new Uint8Array(32).fill(1);
    contract.addRecord(hash, "lab-result", "Test");
    const result = contract.addRecord(hash, "xray", "Chest scan");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_RECORD_EXISTS);
  });

  it("rejects invalid hash", () => {
    const hash = new Uint8Array(0);
    const result = contract.addRecord(hash, "lab-result", "Test");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid record type", () => {
    const hash = new Uint8Array(32).fill(1);
    const result = contract.addRecord(hash, "".padEnd(31, "x"), "Test");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TYPE);
  });

  it("updates record successfully", () => {
    const hash1 = new Uint8Array(32).fill(1);
    const hash2 = new Uint8Array(32).fill(2);
    contract.addRecord(hash1, "lab-result", "Old");
    const result = contract.updateRecord(1, hash2, "Updated blood test");
    expect(result.ok).toBe(true);
    const record = contract.getRecord(1);
    expect(record?.dataHash).toEqual(hash2);
    expect(record?.metadata).toBe("Updated blood test");
    expect(record?.version).toBe(2);
  });

  it("rejects update by non-owner", () => {
    const hash = new Uint8Array(32).fill(1);
    contract.addRecord(hash, "lab-result", "Test");
    contract.caller = "ST2OTHER";
    const result = contract.updateRecord(1, hash, "Malicious");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_OWNER);
  });

  it("deactivates record successfully", () => {
    const hash = new Uint8Array(32).fill(1);
    contract.addRecord(hash, "lab-result", "Test");
    const result = contract.deactivateRecord(1);
    expect(result.ok).toBe(true);
    expect(contract.isRecordActive(1)).toBe(false);
  });

  it("rejects deactivate by non-owner", () => {
    const hash = new Uint8Array(32).fill(1);
    contract.addRecord(hash, "lab-result", "Test");
    contract.caller = "ST2OTHER";
    const result = contract.deactivateRecord(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_OWNER);
  });
});