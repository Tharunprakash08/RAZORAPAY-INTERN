import { getDb, initDb } from './index';
import fs from 'fs';
import path from 'path';

describe('Database Service', () => {
  const dbPath = path.join(__dirname, '../../../data/recoverai.db');

  beforeAll(async () => {
    // Delete database if it exists to start fresh
    if (fs.existsSync(dbPath)) {
      try {
        fs.unlinkSync(dbPath);
      } catch (err) {
        // file might be locked, ignore for test runs
      }
    }
    await initDb();
  });

  it('should initialize all required tables', async () => {
    const db = await getDb();
    
    // Check if tables exist
    const tables = ['customers', 'payments', 'payment_attempts', 'recovery_cases', 'recovery_actions', 'agent_decisions', 'audit_logs'];
    
    for (const table of tables) {
      const result = await db.get(
        `SELECT name FROM sqlite_master WHERE type='table' AND name=?`,
        table
      );
      expect(result).toBeDefined();
      expect(result.name).toBe(table);
    }
  });

  it('should support foreign key constraints', async () => {
    const db = await getDb();
    
    // Try to insert a payment for non-existent customer and expect error
    await expect(
      db.run(
        `INSERT INTO payments (id, customer_id, amount, status) VALUES (?, ?, ?, ?)`,
        ['pay_test_123', 'cust_non_existent', 1000, 'failed']
      )
    ).rejects.toThrow();
  });
});
