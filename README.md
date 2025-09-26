# 🩺 Decentralized EHR Guardian

Welcome to Decentralized EHR Guardian, a Web3 platform empowering patients to own and control their electronic health records (EHR) on the Stacks blockchain! This project solves the real-world problem of centralized EHR systems, which suffer from massive data breaches (e.g., over 100 million records exposed in 2023 alone), poor interoperability across borders, and lack of patient sovereignty. By using smart contracts in Clarity, patients can securely store hashed records off-chain, grant granular access via on-chain permissions, and share data seamlessly with verified providers worldwide—preventing unauthorized access and fostering global health equity.

## ✨ Features

🔒 **Patient-Centric Ownership**: Patients register and manage their EHR hashes, controlling who accesses what data.
🌍 **Cross-Border Sharing**: Smart contracts enable instant, permissioned data sharing without intermediaries, compliant with GDPR/HIPAA-like standards.
🛡️ **Breach-Proof Security**: Immutable on-chain audits and zero-knowledge proofs ensure data integrity without revealing sensitive info.
📊 **Access Logging**: Transparent, tamper-proof logs of all data views for accountability.
👨‍⚕️ **Provider Verification**: Healthcare pros verify credentials on-chain before accessing records.
💰 **Incentive Tokens**: Optional STX-based rewards for data sharing in research (future-proofed).
⚖️ **Dispute Resolution**: Automated escalation for access denials via governance.
📱 **Wallet Integration**: Seamless connection via Hiro Wallet for patient/provider interactions.
🔍 **Queryable History**: Patients retrieve access history and revoke permissions anytime.
🌐 **Global Scalability**: Built on Stacks for low-cost, Bitcoin-secured transactions.

## 🛠 Smart Contracts (8 Core Contracts in Clarity)

This project leverages 8 interconnected Clarity smart contracts deployed on the Stacks mainnet/testnet for robust, auditable functionality:

1. **PatientRegistry**: Handles patient onboarding, profile creation, and wallet-based identity verification using principal mappings.
2. **RecordVault**: Stores SHA-256 hashes of EHR files (IPFS-linked off-chain), with functions to upload and timestamp records immutably.
3. **ConsentManager**: Defines granular consents (e.g., read-only for specific conditions) via smart contract policies, using maps for permission scopes.
4. **AccessGateway**: Processes sharing requests from providers, enforcing consents with time-bound approvals and multi-sig like guards.
5. **ProviderRegistry**: Verifies and registers healthcare providers with credential hashes, preventing untrusted access.
6. **AuditTrail**: Logs every access attempt/event on-chain as an immutable list, queryable for compliance reports.
7. **RevokeHandler**: Allows patients to instantly revoke or update permissions, triggering notifications via contract events.
8. **DisputeArbiter**: A simple DAO-like contract for escalating access disputes, with STX staking for resolutions.

These contracts interact via cross-contract calls, ensuring atomic transactions (e.g., approve access → log audit → notify patient).

## 🚀 How It Works

**For Patients**

1. Connect your Hiro Wallet and call `register-patient` in PatientRegistry with your public key.
2. Upload EHR files to IPFS, generate a hash, and store it via `add-record` in RecordVault—timestamped forever!
3. Define consents in ConsentManager (e.g., "Share allergy data with EU doctors for 30 days").
4. Share access: Approve provider requests in AccessGateway; data remains off-chain but verifiable.
5. Monitor via `get-access-history` in AuditTrail and revoke anytime with RevokeHandler.

Boom! Your health data is yours—secure, portable, and breach-resistant.

**For Providers**

1. Register in ProviderRegistry with verified credentials (e.g., license hash).
2. Request access via AccessGateway, specifying needed data scopes.
3. Upon approval, retrieve IPFS links/hashes from RecordVault without storing patient data.
4. All interactions logged in AuditTrail for audits.
5. Resolve issues via DisputeArbiter if access is wrongly denied.

Instant, compliant collaboration across borders!

**Tech Stack**

- **Blockchain**: Stacks (Clarity smart contracts)
- **Storage**: IPFS for off-chain EHR data
- **Wallet**: Hiro Wallet for user interactions
- **Frontend**: React + Stacks.js for dApp interface
- **Testing**: Clarinet for local dev and unit tests
- **Deployment**: Via Stacks CLI to testnet/mainnet

## 📋 Getting Started

1. Clone the repo: `git clone <your-repo>`
2. Install Clarinet: `cargo install clarinet`
3. Run locally: `clarinet integrate`
4. Deploy contracts: `clarinet deploy`
5. Build dApp: `npm install && npm start`

Contribute via PRs—let's make healthcare decentralized! 🚀