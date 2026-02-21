const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying contracts with account: ${deployer.address}`);

    const networkName = network.name;
    let addresses = {};

    if (networkName === "chainA") {
        const VaultToken = await ethers.getContractFactory("VaultToken");
        const vaultToken = await VaultToken.deploy(deployer.address);
        await vaultToken.waitForDeployment();
        const vaultTokenAddr = await vaultToken.getAddress();
        console.log(`VaultToken deployed to: ${vaultTokenAddr}`);

        const BridgeLock = await ethers.getContractFactory("BridgeLock");
        const bridgeLock = await BridgeLock.deploy(vaultTokenAddr, deployer.address, deployer.address);
        await bridgeLock.waitForDeployment();
        const bridgeLockAddr = await bridgeLock.getAddress();
        console.log(`BridgeLock deployed to: ${bridgeLockAddr}`);

        const GovernanceEmergency = await ethers.getContractFactory("GovernanceEmergency");
        const govEmergency = await GovernanceEmergency.deploy(bridgeLockAddr, deployer.address, deployer.address);
        await govEmergency.waitForDeployment();
        const govEmergencyAddr = await govEmergency.getAddress();
        console.log(`GovernanceEmergency deployed to: ${govEmergencyAddr}`);

        // Grant emergency role to GovernanceEmergency
        await bridgeLock.grantRole(await bridgeLock.EMERGENCY_ROLE(), govEmergencyAddr);

        addresses = {
            BRIDGE_LOCK_ADDRESS: bridgeLockAddr,
            GOV_EMERGENCY_ADDRESS: govEmergencyAddr,
            VAULT_TOKEN_ADDRESS: vaultTokenAddr
        };
    } else if (networkName === "chainB") {
        const WrappedVaultToken = await ethers.getContractFactory("WrappedVaultToken");
        const wrappedToken = await WrappedVaultToken.deploy(deployer.address);
        await wrappedToken.waitForDeployment();
        const wrappedTokenAddr = await wrappedToken.getAddress();
        console.log(`WrappedVaultToken deployed to: ${wrappedTokenAddr}`);

        const BridgeMint = await ethers.getContractFactory("BridgeMint");
        const bridgeMint = await BridgeMint.deploy(wrappedTokenAddr, deployer.address, deployer.address);
        await bridgeMint.waitForDeployment();
        const bridgeMintAddr = await bridgeMint.getAddress();
        console.log(`BridgeMint deployed to: ${bridgeMintAddr}`);

        const GovernanceVoting = await ethers.getContractFactory("GovernanceVoting");
        const govVoting = await GovernanceVoting.deploy(wrappedTokenAddr);
        await govVoting.waitForDeployment();
        const govVotingAddr = await govVoting.getAddress();
        console.log(`GovernanceVoting deployed to: ${govVotingAddr}`);

        // Grant roles on Chain B
        await wrappedToken.grantRole(await wrappedToken.MINTER_ROLE(), bridgeMintAddr);
        await wrappedToken.grantRole(await wrappedToken.BURNER_ROLE(), bridgeMintAddr);

        addresses = {
            BRIDGE_MINT_ADDRESS: bridgeMintAddr,
            GOV_VOTING_ADDRESS: govVotingAddr,
            WRAPPED_VAULT_TOKEN_ADDRESS: wrappedTokenAddr
        };
    }

    // Save addresses to a file in /app/relayer_data for the relayer to read
    const addressesPath = path.join("/app", "relayer_data", `addresses_${networkName}.json`);
    fs.writeFileSync(addressesPath, JSON.stringify(addresses, null, 2));
    console.log(`Addresses saved to ${addressesPath}`);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
