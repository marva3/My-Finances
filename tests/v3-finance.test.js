import test from 'node:test';
import assert from 'node:assert/strict';
import {summary} from '../src/finance.js';

test('custom category names are data even when they match JavaScript prototype keys',()=>{
 const accounts=[{id:'a',currency:'UZS',archived:true},{id:'usd',currency:'USD'}];
 const operations=[
 {account_id:'a',kind:'expense',amount_minor:1234,category:'__proto__',occurred_on:'2026-11-10'},
 {account_id:'a',kind:'expense',amount_minor:100,category:'constructor',occurred_on:'2026-11-10'},
 {account_id:'a',kind:'expense',amount_minor:200,category:'__proto__',occurred_on:'2026-11-11'},
 {account_id:'a',kind:'transfer',amount_minor:9999,category:'Перевод',occurred_on:'2026-11-10'},
 {account_id:'usd',kind:'expense',amount_minor:500,category:'__proto__',occurred_on:'2026-11-10'},
 {account_id:'a',kind:'expense',amount_minor:555,category:'Old',occurred_on:'2026-10-10'},
 ];
 const s=summary(accounts,operations,'2026-11','UZS');
 assert.equal(s.expense,1534);
 assert.equal(s.categories.__proto__,1434);
 assert.equal(s.categories.constructor,100);
 assert.deepEqual(Object.keys(s.categories).sort(),['__proto__','constructor']);
 assert.equal({}.polluted,undefined);
});

test('month comparison crosses year boundaries and handles zero baseline honestly',async()=>{
 const {previousMonth,expenseTrend}=await import('../src/finance.js');
 assert.equal(previousMonth('2026-01'),'2025-12');assert.equal(previousMonth('2026-11'),'2026-10');
 assert.deepEqual(expenseTrend(15000,10000),{delta:5000,percent:50});
 assert.deepEqual(expenseTrend(5000,10000),{delta:-5000,percent:-50});
 assert.equal(expenseTrend(100,0).percent,null,'No previous expenses is not an infinite percent increase');
});
test('budget status distinguishes missing budget and overspend without mixing currencies',async()=>{
 const {budgetStatus}=await import('../src/finance.js');
 assert.deepEqual(budgetStatus(2500,10000),{remaining:7500,percent:25,over:false});
 assert.deepEqual(budgetStatus(12500,10000),{remaining:-2500,percent:125,over:true});
 assert.equal(budgetStatus(2500,null).percent,null);assert.equal(budgetStatus(2500,0).percent,null);
});
