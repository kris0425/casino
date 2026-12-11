import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createStockMarket } from '../src/stock-market.js';
import { createGameFutures } from '../src/game-futures.js';

function fixture() {
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE wallet(balance INTEGER NOT NULL); INSERT INTO wallet VALUES(5000000000)');
  let now=Date.parse('2026-12-11T09:30:00+08:00'), failWallet=false, response;
  const cash=({index=20000,time=now,date='20261211'}={})=>{
    response={rtcode:'0000',msgArray:[{ch:'t00.tw',ex:'tse',z:index,tlong:time,d:date}]};
  };
  const futures=({price=20500,open=20000,time='150000',date='20261211'}={})=>{
    response={RtCode:'0',RtData:{QuoteList:[
      {SymbolID:'TXF-P',CDate:date,CRefPrice:'20000'},
      {SymbolID:'TXFL6-M',CDate:date,CTime:time,CLastPrice:price,COpenPrice:open,CTotalVolume:'30'}
    ]}};
  };
  const request=async(url,options)=>{
    if(options.method==='POST') assert.match(url,/taifex/);
    else assert.match(url,/twse/);
    return {ok:true,json:async()=>response};
  };
  const changeBalance=(g,u,delta)=>{
    const balance=db.prepare('SELECT balance FROM wallet').get().balance+delta;
    if(balance<0) throw Error('金幣不足');
    db.prepare('UPDATE wallet SET balance=?').run(balance);
    if(failWallet) throw Error('test rollback');
    return balance;
  };
  cash();
  return {db,cash,futures,setTime:value=>{now=Date.parse(value);},
    fail:()=>{failWallet=true;},market:createStockMarket(db,changeBalance,{request,now:()=>now})};
}

const order={guildId:'g',userId:'u',stockId:'VC01',side:'buy',quantity:1_000_001};

test('buy and sell large orders atomically without a position cap',async()=>{
  const {db,market,fail}=fixture();
  const buy=await market.trade({...order,interactionId:'buy'});
  assert.ok(buy.amount>1_000_000_000);
  assert.equal((await market.trade({...order,interactionId:'buy'})).amount,buy.amount);
  assert.equal(market.holdings('g','u')[0].quantity,order.quantity);
  await assert.rejects(market.trade({...order,side:'sell',quantity:order.quantity+1,interactionId:'oversell'}),/持有股數不足/);
  const sale=await market.trade({...order,side:'sell',quantity:1,interactionId:'sale'});
  assert.equal(sale.realized,-10);
  const previous=db.prepare('SELECT balance FROM wallet').get().balance;
  fail();
  await assert.rejects(market.trade({...order,side:'sell',quantity:1,interactionId:'rollback'}),/test rollback/);
  assert.equal(db.prepare('SELECT balance FROM wallet').get().balance,previous);
  assert.equal(market.holdings('g','u')[0].quantity,order.quantity-1);
});

test('night uses the near-month futures move from the same-day cash close',async()=>{
  const {market,setTime,futures}=fixture();
  assert.equal((await market.market()).prices.VC02,1600);
  setTime('2026-12-11T15:00:05+08:00');
  futures();
  const night=await market.market();
  assert.equal(night.session,'night');
  assert.equal(night.tradable,true);
  assert.equal(night.prices.VC02,1640);
  assert.equal(night.quote.source_value,20500);
  await market.trade({...order,quantity:1,interactionId:'night'});
  setTime('2026-12-12T00:00:15+08:00');
  futures({price:20600,time:'000010'});
  const midnight=await market.market();
  assert.equal(midnight.tradable,true);
  assert.equal(midnight.prices.VC02,1648);
  setTime('2026-12-12T05:00:00+08:00');
  await assert.rejects(market.trade({...order,quantity:1,interactionId:'end'}),/休市/);
});

test('a previous session quote cannot fill an order',async()=>{
  const {market,setTime,futures}=fixture();
  await market.market();
  setTime('2026-12-11T15:03:00+08:00');
  futures();
  await assert.rejects(market.trade({...order,quantity:1,interactionId:'stale'}),/行情/);
  setTime('2026-12-14T09:30:00+08:00');
  await assert.rejects(market.trade({...order,quantity:1,interactionId:'missing'}),/行情/);
});

test('FIFO separates carryover sales and recognizes night trades across midnight',async()=>{
  const {market,setTime,futures}=fixture();
  await market.trade({...order,quantity:2,interactionId:'carry'});
  setTime('2026-12-11T15:00:05+08:00');
  futures();
  await market.trade({...order,quantity:3,interactionId:'night-open'});
  setTime('2026-12-12T00:00:15+08:00');
  futures({time:'000010'});
  const sale=await market.trade({...order,side:'sell',quantity:4,interactionId:'night-close'});
  assert.equal(sale.dayQuantity,2);
  const snapshot=await market.market();
  assert.equal(snapshot.sessionKey,'20261211-night');
  assert.equal(market.daySummary('g','u',snapshot.sessionKey)[0].quantity,2);
});

test('futures settle long, short, expiry and exhausted margin atomically',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE accounts(user_id TEXT PRIMARY KEY,balance INTEGER NOT NULL); INSERT INTO accounts VALUES(\'u\',100000),(\'s\',100000)');
  let now=10,price=1000,tradable=true,fail=false;
  const move=(g,u,delta)=>{
    const current=db.prepare('SELECT balance FROM accounts WHERE user_id=?').get(u).balance;
    if(current+delta<0) throw Error('insufficient funds');
    db.prepare('UPDATE accounts SET balance=? WHERE user_id=?').run(current+delta,u);
    if(fail) throw Error('forced');
  };
  const stocks={market:async()=>({prices:{VC02:price},tradable})};
  const futures=createGameFutures(db,stocks,move,{now:()=>now});
  const order={id:'long',guildId:'g',userId:'u',side:'long',contracts:2};
  assert.equal((await futures.open(order)).margin,20000);
  assert.equal((await futures.open(order)).margin,20000);
  await assert.rejects(futures.open({...order,id:'second'}),/未平倉/);
  await futures.open({...order,id:'short',userId:'s',side:'short',contracts:1});
  price=1100;
  fail=true;
  await assert.rejects(futures.close('g','u'),/forced/);
  assert.ok(futures.position('g','u'));
  fail=false;
  assert.equal((await futures.close('g','u')).pnl,2000);
  assert.equal((await futures.close('g','s')).pnl,-1000);
  await futures.open({...order,id:'short-stop',userId:'s',side:'short',contracts:1});
  price=2300;
  await futures.sweep();
  assert.equal(futures.position('g','s'),undefined);
  assert.equal(db.prepare("SELECT pnl FROM game_futures_positions WHERE id='short-stop'").get().pnl,-11000);
  await futures.open({...order,id:'expiry',contracts:1});
  now+=7*24*60*60*1000;
  tradable=false;
  await futures.sweep();
  assert.ok(futures.position('g','u'));
  tradable=true;
  await futures.sweep();
  assert.equal(db.prepare("SELECT close_reason FROM game_futures_positions WHERE id='expiry'").get().close_reason,'到期結算');
});
