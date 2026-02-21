require('dotenv').config();
const { ethers } = require('ethers');
const Database = require('./database');
const path = require('path');
const fs = require('fs');

// Contract ABIs (simplified for the relayer)
const BridgeLockABI = [
    "event Locked(address indexed user, uint256 amount, uint256 nonce)",
    "function unlock(address user, uint256 amount, uint256 nonce) external"
];
const BridgeMintABI = [
    "event Burned(address indexed user, uint256 amount, uint256 nonce)",
    "function mintWrapped(address user, uint256 amount, uint256 nonce) external"
];
const GovernanceVotingABI = [
    "event ProposalPassed(uint256 proposalId, bytes data)"
];
const GovernanceEmergencyABI = [
    "function pauseBridge() external"
];

async function main() {
    const deployerKey = process.env.DEPLOYER_PRIVATE_KEY;
    const chainARpc = process.env.CHAIN_A_RPC_URL;
    const chainBRpc = process.env.CHAIN_B_RPC_URL;
    const confirmationDepth = parseInt(process.env.CONFIRMATION_DEPTH || '3');
    const dbPath = process.env.DB_PATH || './relayer_data/processed_nonces.db';

    // Ensure data dir exists
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
    }

    const db = new Database(dbPath);

    const providerA = new ethers.JsonRpcProvider(chainARpc);
    const providerB = new ethers.JsonRpcProvider(chainBRpc);

    const walletA = new ethers.Wallet(deployerKey, providerA);
    const walletB = new ethers.Wallet(deployerKey, providerB);

    // Wait for address files to appear (if not in env)
    let bridgeLockAddr = process.env.BRIDGE_LOCK_ADDRESS;
    let bridgeMintAddr = process.env.BRIDGE_MINT_ADDRESS;
    let govVotingAddr = process.env.GOV_VOTING_ADDRESS;
    let govEmergencyAddr = process.env.GOV_EMERGENCY_ADDRESS;

    if (!bridgeLockAddr || !bridgeMintAddr) {
        console.log("Waiting for deployment address files...");
        while (true) {
            const pathA = "/app/relayer_data/addresses_chainA.json";
            const pathB = "/app/relayer_data/addresses_chainB.json";
            if (fs.existsSync(pathA) && fs.existsSync(pathB)) {
                const addrsA = JSON.parse(fs.readFileSync(pathA));
                const addrsB = JSON.parse(fs.readFileSync(pathB));
                bridgeLockAddr = addrsA.BRIDGE_LOCK_ADDRESS;
                govEmergencyAddr = addrsA.GOV_EMERGENCY_ADDRESS;
                bridgeMintAddr = addrsB.BRIDGE_MINT_ADDRESS;
                govVotingAddr = addrsB.GOV_VOTING_ADDRESS;
                console.log("Addresses loaded from files.");
                break;
            }
            await new Promise(r => setTimeout(r, 2000));
        }
    }

    const bridgeLock = new ethers.Contract(bridgeLockAddr, BridgeLockABI, walletA);
    const bridgeMint = new ethers.Contract(bridgeMintAddr, BridgeMintABI, walletB);
    const govVoting = new ethers.Contract(govVotingAddr, GovernanceVotingABI, providerB);
    const govEmergency = new ethers.Contract(govEmergencyAddr, GovernanceEmergencyABI, walletA);

    console.log("Relayer started...");

    async function processChainA() {
        const chainId = (await providerA.getNetwork()).chainId;
        let lastBlock = await db.getLastBlock(Number(chainId));
        const currentBlock = await providerA.getBlockNumber();
        const targetBlock = currentBlock - confirmationDepth;

        if (targetBlock <= lastBlock) return;

        console.log(`Checking Chain A from block ${lastBlock + 1} to ${targetBlock}`);

        const events = await bridgeLock.queryFilter(bridgeLock.filters.Locked(), lastBlock + 1, targetBlock);
        for (const event of events) {
            const { user, amount, nonce } = event.args;
            if (await db.isEventProcessed(Number(chainId), "Locked", Number(nonce))) continue;

            console.log(`Relaying Locked event: user=${user}, amount=${amount}, nonce=${nonce}`);
            try {
                const tx = await bridgeMint.mintWrapped(user, amount, nonce);
                await tx.wait();
                await db.markEventProcessed(Number(chainId), "Locked", Number(nonce), tx.hash);
                console.log(`Minted wrapped tokens on Chain B. Tx: ${tx.hash}`);
            } catch (err) {
                console.error(`Error relaying Locked event: ${err.message}`);
            }
        }
        await db.setLastBlock(Number(chainId), targetBlock);
    }

    async function processChainB() {
        const chainId = (await providerB.getNetwork()).chainId;
        let lastBlock = await db.getLastBlock(Number(chainId));
        const currentBlock = await providerB.getBlockNumber();
        const targetBlock = currentBlock - confirmationDepth;

        if (targetBlock <= lastBlock) return;

        console.log(`Checking Chain B from block ${lastBlock + 1} to ${targetBlock}`);

        // Handle Burned events
        const burnedEvents = await bridgeMint.queryFilter(bridgeMint.filters.Burned(), lastBlock + 1, targetBlock);
        for (const event of burnedEvents) {
            const { user, amount, nonce } = event.args;
            if (await db.isEventProcessed(Number(chainId), "Burned", Number(nonce))) continue;

            console.log(`Relaying Burned event: user=${user}, amount=${amount}, nonce=${nonce}`);
            try {
                const tx = await bridgeLock.unlock(user, amount, nonce);
                await tx.wait();
                await db.markEventProcessed(Number(chainId), "Burned", Number(nonce), tx.hash);
                console.log(`Unlocked tokens on Chain A. Tx: ${tx.hash}`);
            } catch (err) {
                console.error(`Error relaying Burned event: ${err.message}`);
            }
        }

        // Handle ProposalPassed events
        const passedEvents = await govVoting.queryFilter(govVoting.filters.ProposalPassed(), lastBlock + 1, targetBlock);
        for (const event of passedEvents) {
            const { proposalId, data } = event.args;
            if (await db.isEventProcessed(Number(chainId), "ProposalPassed", Number(proposalId))) continue;

            console.log(`Relaying ProposalPassed event: id=${proposalId}`);
            try {
                const tx = await govEmergency.pauseBridge();
                await tx.wait();
                await db.markEventProcessed(Number(chainId), "ProposalPassed", Number(proposalId), tx.hash);
                console.log(`Paused bridge on Chain A due to governance. Tx: ${tx.hash}`);
            } catch (err) {
                console.error(`Error relaying ProposalPassed event: ${err.message}`);
            }
        }
        await db.setLastBlock(Number(chainId), targetBlock);
    }

    setInterval(async () => {
        try {
            await processChainA();
            await processChainB();
        } catch (err) {
            console.error(`Relayer loop error: ${err.message}`);
        }
    }, 5000);
}

main().catch(console.error);
