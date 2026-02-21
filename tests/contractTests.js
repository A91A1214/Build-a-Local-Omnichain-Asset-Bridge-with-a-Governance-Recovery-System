const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Omnichain Bridge Contracts", function () {
    let vaultToken, bridgeLock, wrappedToken, bridgeMint, govEmergency, govVoting;
    let owner, relayer, user;

    beforeEach(async function () {
        [owner, relayer, user] = await ethers.getSigners();

        // Chain A setup
        const VaultToken = await ethers.getContractFactory("VaultToken");
        vaultToken = await VaultToken.deploy(owner.address);

        const BridgeLock = await ethers.getContractFactory("BridgeLock");
        bridgeLock = await BridgeLock.deploy(await vaultToken.getAddress(), owner.address, relayer.address);

        const GovEmergency = await ethers.getContractFactory("GovernanceEmergency");
        govEmergency = await GovEmergency.deploy(await bridgeLock.getAddress(), owner.address, relayer.address);

        // Grant emergency role
        await bridgeLock.grantRole(await bridgeLock.EMERGENCY_ROLE(), await govEmergency.getAddress());

        // Chain B setup
        const WrappedVaultToken = await ethers.getContractFactory("WrappedVaultToken");
        wrappedToken = await WrappedVaultToken.deploy(owner.address);

        const BridgeMint = await ethers.getContractFactory("BridgeMint");
        bridgeMint = await BridgeMint.deploy(await wrappedToken.getAddress(), owner.address, relayer.address);

        const GovVoting = await ethers.getContractFactory("GovernanceVoting");
        govVoting = await GovVoting.deploy(await wrappedToken.getAddress());

        // Grant roles on Chain B
        await wrappedToken.grantRole(await wrappedToken.MINTER_ROLE(), await bridgeMint.getAddress());
        await wrappedToken.grantRole(await wrappedToken.BURNER_ROLE(), await bridgeMint.getAddress());
    });

    describe("Lock & Mint Flow", function () {
        it("Should lock tokens on Chain A", async function () {
            const amount = ethers.parseEther("100");
            await vaultToken.transfer(user.address, amount);
            await vaultToken.connect(user).approve(await bridgeLock.getAddress(), amount);

            await expect(bridgeLock.connect(user).lock(amount))
                .to.emit(bridgeLock, "Locked")
                .withArgs(user.address, amount, 0);

            expect(await vaultToken.balanceOf(await bridgeLock.getAddress())).to.equal(amount);
        });

        it("Should mint wrapped tokens on Chain B (relayer only)", async function () {
            const amount = ethers.parseEther("100");
            const nonce = 0;

            await expect(bridgeMint.connect(relayer).mintWrapped(user.address, amount, nonce))
                .to.emit(bridgeMint, "Minted")
                .withArgs(user.address, amount, nonce);

            expect(await wrappedToken.balanceOf(user.address)).to.equal(amount);
        });

        it("Should prevent relaying the same nonce twice (replay protection)", async function () {
            const amount = ethers.parseEther("100");
            const nonce = 0;

            await bridgeMint.connect(relayer).mintWrapped(user.address, amount, nonce);
            await expect(bridgeMint.connect(relayer).mintWrapped(user.address, amount, nonce))
                .to.be.revertedWith("Nonce already processed");
        });
    });

    describe("Burn & Unlock Flow", function () {
        it("Should burn wrapped tokens on Chain B", async function () {
            const amount = ethers.parseEther("100");
            await bridgeMint.connect(relayer).mintWrapped(user.address, amount, 0);

            await expect(bridgeMint.connect(user).burn(amount))
                .to.emit(bridgeMint, "Burned")
                .withArgs(user.address, amount, 0);

            expect(await wrappedToken.balanceOf(user.address)).to.equal(0);
        });

        it("Should unlock tokens on Chain A (relayer only)", async function () {
            const amount = ethers.parseEther("100");
            const nonce = 0;
            await vaultToken.transfer(await bridgeLock.getAddress(), amount);

            await expect(bridgeLock.connect(relayer).unlock(user.address, amount, nonce))
                .to.emit(bridgeLock, "Unlocked")
                .withArgs(user.address, amount, nonce);

            expect(await vaultToken.balanceOf(user.address)).to.equal(amount);
        });
    });

    describe("Governance and Emergency", function () {
        it("Should pause the bridge via governance emergency", async function () {
            await govEmergency.connect(relayer).pauseBridge();
            expect(await bridgeLock.paused()).to.be.true;

            const amount = ethers.parseEther("100");
            await expect(bridgeLock.connect(user).lock(amount))
                .to.be.revertedWithCustomError(bridgeLock, "EnforcedPause");
        });

        it("Should pass a governance proposal and trigger relay", async function () {
            const amount = ethers.parseEther("2000"); // Threshold is 1000
            await bridgeMint.connect(relayer).mintWrapped(user.address, amount, 0);

            await govVoting.connect(user).createProposal("0x");
            await expect(govVoting.connect(user).vote(0))
                .to.emit(govVoting, "ProposalPassed");
        });
    });
});
