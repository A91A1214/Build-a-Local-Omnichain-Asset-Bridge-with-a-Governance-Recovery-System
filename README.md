# Omnichain Asset Bridge with Governance Recovery

This project implements a secure, two-chain asset bridge with a Node.js relayer and cross-chain governance.

## Architecture

The system consists of:
- **Chain A (Settlement Chain)**: Houses the original assets (`VaultToken`) in a `BridgeLock` contract.
- **Chain B (Execution Chain)**: Mints representative `WrappedVaultToken` via the `BridgeMint` contract.
- **Relayer**: A robust Node.js service that listens for events on both chains and executes cross-chain transactions.
- **Cross-Chain Governance**: A mechanism where token holders on Chain B can vote to trigger emergency actions (like pausing the bridge) on Chain A.

## Features
- **Replay Protection**: Nonce-based idempotency in smart contracts and relayer persistence.
- **Fault Tolerance**: Relayer recovers from crashes by persisting processed nonces in a SQLite database.
- **Finality Proof**: Relayer waits for a configurable number of confirmations before processing events.
- **Security**: OpenZeppelin RBAC and Pausable patterns.

## Getting Started

### Prerequisites
- Docker and Docker Compose
- Node.js (for local testing/scripts)

### Run with Docker
1. Clone the repository.
2. Create a `.env` file from `.env.example`.
3. Run `docker-compose up`.

### Deployment & Testing
- Deploy scripts are located in `scripts/`.
- Unit and integration tests are in `tests/`.

## Core Requirements Checklist Implementation
1. **Local Blockchain Environment**: Configured in `docker-compose.yml` with two independent Hardhat nodes.
2. **Docker Orchestration**: Full system starts with `docker-compose up`.
3. **Chain A Contracts**: `VaultToken.sol`, `BridgeLock.sol`, `GovernanceEmergency.sol` implemented.
4. **Chain B Contracts**: `WrappedVaultToken.sol`, `BridgeMint.sol`, `GovernanceVoting.sol` implemented.
5. **Relayer Persistence**: SQLite database in a Docker volume for state recovery.
6. **End-to-End Flow (Lock-Mint)**: Relayer handles `Locked` -> `mintWrapped` after 3 confirmations.
7. **End-to-End Flow (Burn-Unlock)**: Relayer handles `Burned` -> `unlock` after 3 confirmations.
8. **Invariant Verification**: Supply of wrapped tokens strictly follows locked tokens.
9. **Replay Protection**: Nonce checking on-chain and off-chain.
10. **Cross-Chain Governance**: `ProposalPassed` event triggers `pauseBridge()` on Chain A.
11. **Relayer Recovery**: Persistence allows processing missed events after restart.
12. **Documentation**: Comprehensive README and `.env.example`.
