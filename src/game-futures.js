const multiplier=10;
const durationMs=7*24*60*60*1000;

export function createGameFutures(db,stockMarket,moveBalance,{now=Date.now}={}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_futures_positions (
      id TEXT PRIMARY KEY,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,side TEXT NOT NULL,
      contracts INTEGER NOT NULL,entry INTEGER NOT NULL,margin INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,closed_at INTEGER,exit_price INTEGER,pnl INTEGER,close_reason TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS game_futures_one_open
    ON game_futures_positions(guild_id,user_id) WHERE closed_at IS NULL;
  `);
  const active=db.prepare('SELECT * FROM game_futures_positions WHERE guild_id=? AND user_id=? AND closed_at IS NULL');
  const byId=db.prepare('SELECT * FROM game_futures_positions WHERE id=?');
  const allOpen=db.prepare('SELECT * FROM game_futures_positions WHERE closed_at IS NULL');
  const hasOpen=db.prepare('SELECT 1 FROM game_futures_positions WHERE closed_at IS NULL LIMIT 1');
  const insert=db.prepare('INSERT INTO game_futures_positions(id,guild_id,user_id,side,contracts,entry,margin,expires_at) VALUES(?,?,?,?,?,?,?,?)');
  const finish=db.prepare('UPDATE game_futures_positions SET closed_at=?,exit_price=?,pnl=?,close_reason=? WHERE id=? AND closed_at IS NULL');

  function mark(snapshot) {
    const price=snapshot.prices.VC02;
    if(!snapshot.tradable) throw Error('目前沒有可成交的日盤或夜盤行情');
    if(!Number.isSafeInteger(price)||price<1) throw Error('期貨價格無法結算');
    return price;
  }

  function profit(position,price) {
    const delta=BigInt(price-position.entry)*BigInt(position.contracts)*BigInt(multiplier);
    const signed=position.side==='long'?delta:-delta;
    return Math.max(-position.margin,Number(signed));
  }

  function atomic(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=operation();
      db.exec('COMMIT');
      return result;
    } catch(error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function settle(position,price,reason,at) {
    const pnl=profit(position,price),payout=position.margin+pnl;
    if(!Number.isSafeInteger(payout)) throw Error('期貨結算金額超出帳本範圍');
    const updated=finish.run(at,price,pnl,reason,position.id);
    if(updated.changes!==1) throw Error('此部位已結算');
    moveBalance(position.guild_id,position.user_id,payout,'futures_settle',position.user_id,
      `虛擬指數期貨｜${reason}｜${position.contracts} 口｜${position.entry} → ${price}｜損益 ${pnl}`);
    return {price,pnl,payout,reason};
  }

  async function open({id,guildId,userId,side,contracts}) {
    if(!['long','short'].includes(side)||!Number.isSafeInteger(contracts)||contracts<1) throw Error('期貨口數或方向無效');
    const snapshot=await stockMarket.market();
    return atomic(()=>{
      const previous=byId.get(id);
      if(previous) {
        if(previous.guild_id!==guildId||previous.user_id!==userId||previous.side!==side||previous.contracts!==contracts) throw Error('此委託已處理');
        return previous;
      }
      if(active.get(guildId,userId)) throw Error('本輪已有未平倉部位，請先平倉');
      const entry=mark(snapshot),margin=entry*multiplier*contracts;
      if(!Number.isSafeInteger(margin)) throw Error('保證金超出帳本範圍');
      moveBalance(guildId,userId,-margin,'futures_margin',userId,`虛擬指數期貨｜${side==='long'?'做多':'做空'} ${contracts} 口｜保證金`);
      insert.run(id,guildId,userId,side,contracts,entry,margin,now()+durationMs);
      return byId.get(id);
    });
  }

  async function close(guildId,userId) {
    const snapshot=await stockMarket.market();
    return atomic(()=>{
      const position=active.get(guildId,userId);
      if(!position) throw Error('目前沒有未平倉部位');
      return settle(position,mark(snapshot),'手動平倉',now());
    });
  }

  async function sweep() {
    if(!hasOpen.get()) return;
    const snapshot=await stockMarket.market();
    if(!snapshot.tradable) return;
    const price=mark(snapshot),at=now();
    for(const position of allOpen.all()) {
      const reason=at>=position.expires_at?'到期結算':profit(position,price)<=-position.margin?'保證金耗盡':null;
      if(!reason) continue;
      try {
        atomic(()=>{
          const current=byId.get(position.id);
          if(current?.closed_at===null) settle(current,price,reason,at);
        });
      } catch(error) {
        console.error(`虛擬指數期貨結算失敗 position=${position.id}: ${error.message}`);
      }
    }
  }

  return {open,close,sweep,profit,position:(g,u)=>active.get(g,u),multiplier};
}
