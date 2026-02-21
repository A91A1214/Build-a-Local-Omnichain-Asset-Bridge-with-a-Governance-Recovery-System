const { expect } = require("chai");
const { ethers } = require("ethers");
const Database = require("../relayer/database");
const fs = require('fs');
const path = require('path');

// This test simulates the relayer behavior without actually running the full docker-compose
// It verifies the relayer's logic for processing events and persistence.

describe("Relayer Integration Simulation", function () {
    let db;
    const dbPath = "./relayer_data/test_processed_nonces.db";

    before(function () {
        if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
        db = new Database(dbPath);
    });

    it("Should mark an event as processed and prevent re-processing", async function () {
        const chainId = 1111;
        const nonce = 123;
        const eventType = "Locked";
        const txHash = "0xabc";

        let processed = await db.isEventProcessed(chainId, eventType, nonce);
        expect(processed).to.be.false;

        await db.markEventProcessed(chainId, eventType, nonce, txHash);

        processed = await db.isEventProcessed(chainId, eventType, nonce);
        expect(processed).to.be.true;
    });

    it("Should recover last processed block", async function () {
        const chainId = 1111;
        const block = 1000;

        await db.setLastBlock(chainId, block);
        const lastBlock = await db.getLastBlock(chainId);
        expect(lastBlock).to.equal(block);
    });
});
