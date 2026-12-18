import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { D1OAuthTransactionStore } from "./auth-d1-transaction-store.mjs";
const key = Buffer.from(Array.from({length:32}, (_,i)=>i+1)).toString("base64");
const key2 = Buffer.from(Array.from({length:32}, (_,i)=>i+33)).toString("base64");
const config = (keys = {v1:key}, activeKeyId = "v1") => ({keys, activeKeyId});
const hash = "a".repeat(64);
const record = { nonce:"n".repeat(43), codeVerifier:"v".repeat(64), redirectUri:"https://api.example.test/auth/callback", createdAt:1800000000000, expiresAt:1800000300000 };
class FakeD1 {
  rows = new Map();
  prepare(sql) {
    const db=this; let values=[];
    return { bind(...args){values=args;return this;},
      async all(){
        if(sql.startsWith("DELETE FROM oauth_transactions")){
          const [now,limit]=values; const expired=[...db.rows.entries()].filter(([,r])=>r.expiresAt<=now).sort((a,b)=>a[1].expiresAt-b[1].expiresAt).slice(0,limit);
          for(const [h] of expired) db.rows.delete(h);
          return {results:expired.map(([h])=>({state_hash:h}))};
        } throw new Error("unexpected_sql");
      },
      async first(){
        if(sql.startsWith("INSERT INTO oauth_transactions")){
          const [h,keyId,iv,ciphertext,createdAt,expiresAt]=values;
          if(db.rows.has(h)) return null;
          db.rows.set(h,{key_id:keyId,iv,ciphertext,createdAt,expiresAt}); return {state_hash:h};
        }
        if(sql.startsWith("DELETE FROM oauth_transactions")){
          const [h]=values; const row=db.rows.get(h); if(!row)return null; db.rows.delete(h);
          return {key_id:row.key_id,iv:row.iv,ciphertext:row.ciphertext};
        } throw new Error("unexpected_sql");
      }
    };
  }
}
function store(db, cfg=config()){return new D1OAuthTransactionStore(db,cfg,{cryptoImpl:webcrypto});}
test("stores encrypted payload and consumes/decrypts it once",async()=>{const db=new FakeD1(),s=store(db);assert.equal(await s.putIfAbsent(hash,record),true);assert.equal(db.rows.get(hash).ciphertext.includes(record.codeVerifier),false);assert.deepEqual(await s.consumeOnce(hash),record);assert.equal(await s.consumeOnce(hash),null);});
test("insert-if-absent never overwrites a transaction",async()=>{const db=new FakeD1(),s=store(db);assert.equal(await s.putIfAbsent(hash,record),true);assert.equal(await s.putIfAbsent(hash,{...record,codeVerifier:"x".repeat(64)}),false);assert.deepEqual(await s.consumeOnce(hash),record);});
test("concurrent consumers can retrieve the record only once",async()=>{const db=new FakeD1(),s=store(db);await s.putIfAbsent(hash,record);const results=await Promise.all([s.consumeOnce(hash),s.consumeOnce(hash)]);assert.equal(results.filter(Boolean).length,1);assert.equal(results.filter(v=>v===null).length,1);});
test("rejects malformed key and state hash",async()=>{assert.throws(()=>store(new FakeD1(),config({v1:"bad"})),/encryption_key/);const s=store(new FakeD1());await assert.rejects(s.putIfAbsent("not-a-hash",record),/state_hash/);await assert.rejects(s.consumeOnce("not-a-hash"),/state_hash/);});
test("ciphertext tampering fails closed",async()=>{const db=new FakeD1(),s=store(db);await s.putIfAbsent(hash,record);db.rows.get(hash).ciphertext=Buffer.from("tampered").toString("base64");await assert.rejects(s.consumeOnce(hash));assert.equal(db.rows.has(hash),false);});
test("expired transaction cleanup is bounded and validates limits",async()=>{const db=new FakeD1(),s=store(db),now=1800000500000;await s.putIfAbsent("b".repeat(64),{...record,createdAt:now-5000,expiresAt:now-3000});await s.putIfAbsent("c".repeat(64),{...record,createdAt:now-4000,expiresAt:now-2000});await s.putIfAbsent("d".repeat(64),{...record,createdAt:now,expiresAt:now+300000});assert.equal(await s.deleteExpired(now,1),1);assert.equal(db.rows.size,2);assert.equal(await s.deleteExpired(now,100),1);assert.equal(db.rows.has("d".repeat(64)),true);await assert.rejects(s.deleteExpired(now,0),/cleanup_bounds/);await assert.rejects(s.deleteExpired(now,1001),/cleanup_bounds/);});
test("dual-key rotation decrypts old rows and writes with the active key",async()=>{const db=new FakeD1(),old=store(db);await old.putIfAbsent(hash,record);assert.equal(db.rows.get(hash).key_id,"v1");const rotated=store(db,config({v1:key,v2:key2},"v2"));assert.deepEqual(await rotated.consumeOnce(hash),record);const h="e".repeat(64);await rotated.putIfAbsent(h,record);assert.equal(db.rows.get(h).key_id,"v2");assert.deepEqual(await rotated.consumeOnce(h),record);});
test("unknown key IDs fail closed after atomic consumption",async()=>{const db=new FakeD1(),writer=store(db);await writer.putIfAbsent(hash,record);db.rows.get(hash).key_id="retired";const reader=store(db,config({v2:key2},"v2"));await assert.rejects(reader.consumeOnce(hash),/key_unavailable/);assert.equal(db.rows.has(hash),false);});
test("rejects invalid key rings and active key configuration",()=>{assert.throws(()=>store(new FakeD1(),config({},"v1")),/active_encryption_key_id/);assert.throws(()=>store(new FakeD1(),config({v1:key},"missing")),/active_encryption_key_id/);assert.throws(()=>store(new FakeD1(),config({"bad/id":key},"bad/id")),/active_encryption_key_id/);assert.throws(()=>store(new FakeD1(),config({v1:key,v2:key,v3:key,v4:key,v5:key,v6:key},"v1")),/key_ring_size/);});

test("key ID is authenticated as AES-GCM additional data",async()=>{const db=new FakeD1(),s=store(db);await s.putIfAbsent(hash,record);db.rows.get(hash).key_id="v2";const reader=store(db,config({v1:key,v2:key2},"v2"));await assert.rejects(reader.consumeOnce(hash));assert.equal(db.rows.has(hash),false);});
