const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
    constructor(dbPath) {
        this.db = new sqlite3.Database(dbPath);
        this.init();
    }

    init() {
        this.db.serialize(() => {
            this.db.run(`CREATE TABLE IF NOT EXISTS processed_events (
                chain_id INTEGER,
                event_type TEXT,
                nonce INTEGER,
                tx_hash TEXT,
                PRIMARY KEY (chain_id, event_type, nonce)
            )`);
            this.db.run(`CREATE TABLE IF NOT EXISTS last_blocks (
                chain_id INTEGER PRIMARY KEY,
                last_block INTEGER
            )`);
        });
    }

    isEventProcessed(chainId, eventType, nonce) {
        return new Promise((resolve, reject) => {
            this.db.get(
                "SELECT tx_hash FROM processed_events WHERE chain_id = ? AND event_type = ? AND nonce = ?",
                [chainId, eventType, nonce],
                (err, row) => {
                    if (err) reject(err);
                    resolve(!!row);
                }
            );
        });
    }

    markEventProcessed(chainId, eventType, nonce, txHash) {
        return new Promise((resolve, reject) => {
            this.db.run(
                "INSERT INTO processed_events (chain_id, event_type, nonce, tx_hash) VALUES (?, ?, ?, ?)",
                [chainId, eventType, nonce, txHash],
                (err) => {
                    if (err) reject(err);
                    resolve();
                }
            );
        });
    }

    getLastBlock(chainId) {
        return new Promise((resolve, reject) => {
            this.db.get("SELECT last_block FROM last_blocks WHERE chain_id = ?", [chainId], (err, row) => {
                if (err) reject(err);
                resolve(row ? row.last_block : 0);
            });
        });
    }

    setLastBlock(chainId, blockNumber) {
        return new Promise((resolve, reject) => {
            this.db.run(
                "INSERT OR REPLACE INTO last_blocks (chain_id, last_block) VALUES (?, ?)",
                [chainId, blockNumber],
                (err) => {
                    if (err) reject(err);
                    resolve();
                }
            );
        });
    }
}

module.exports = Database;
