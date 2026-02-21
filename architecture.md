# Architecture Diagram

```mermaid
graph LR
    subgraph "Chain A (Settlement)"
        VT[VaultToken] --> BL[BridgeLock]
        GE[GovernanceEmergency] --> BL
    end
    
    subgraph "Relayer Service (Node.js)"
        R[Relayer]
        DB[(SQLite Persistence)]
        R --- DB
    end
    
    subgraph "Chain B (Execution)"
        WVT[WrappedVaultToken] --- BM[BridgeMint]
        BM --> GV[GovernanceVoting]
        GV --- WVT
    end
    
    BL -- "Locked(amount, nonce)" --> R
    R -- "mintWrapped(user, amount, nonce)" --> BM
    
    BM -- "Burned(amount, nonce)" --> R
    R -- "unlock(user, amount, nonce)" --> BL
    
    GV -- "ProposalPassed(id)" --> R
    R -- "pauseBridge()" --> GE
```

## Relayer Flow
1. Listen for events with 3-block confirmation delay.
2. Check SQLite if nonce already processed.
3. Submit transaction to target chain.
4. If successful, mark nonce as processed in SQLite.
5. Update last processed block.
