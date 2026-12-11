import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createStockMarket } from '../src/stock-market.js';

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
