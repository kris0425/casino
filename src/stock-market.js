const indexUrl='https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_t00.tw&json=1&delay=0';
const cacheMs=15_000;
const maxQuoteAgeMs=90_000;
const feeBps=50;
const taipei=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',
  weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});

export const gameStocks=[
  {id:'VC01',name:'潮稜航運',sector:'航運物流',issuePrice:1000,sensitivity:0.55},
  {id:'VC02',name:'砌雲能源',sector:'能源基建',issuePrice:1600,sensitivity:1},
  {id:'VC03',name:'璃脈運算',sector:'運算科技',issuePrice:2400,sensitivity:1.7}
];

function marketClock(ms) {
  const {year,month,day,weekday,hour,minute}=Object.fromEntries(taipei.formatToParts(ms).map(({type,value})=>[type,value]));
  const minutes=Number(hour)*60+Number(minute);
  return {date:year+month+day,open:!['Sat','Sun'].includes(weekday)&&minutes>=540&&minutes<810};
}

function readIndex(body,now) {
  const row=body?.msgArray?.find(entry=>entry.ch==='t00.tw'&&entry.ex==='tse');
  const index=Number(row?.z),time=Number(row?.tlong),date=row?.d;
  if(body?.rtcode!=='0000'||!(index>0&&Number.isFinite(index))||!Number.isSafeInteger(time)||time<=0||time>now+5000||marketClock(time).date!==date) {
    throw new Error('證交所行情暫時無法使用');
  }
  return {index,time,date};
}

export function createStockMarket(db,changeBalance,{request=fetch,now=Date.now}={}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_stock_index (
      id INTEGER PRIMARY KEY CHECK(id=1), base_index REAL NOT NULL,
      last_index REAL NOT NULL, quoted_at INTEGER NOT NULL, trade_date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_stock_holdings (
      guild_id TEXT NOT NULL, user_id TEXT NOT NULL, stock_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity>0), total_cost INTEGER NOT NULL CHECK(total_cost>=0),
      PRIMARY KEY(guild_id,user_id,stock_id)
    );
    CREATE TABLE IF NOT EXISTS game_stock_trades (
      interaction_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
      stock_id TEXT NOT NULL, side TEXT NOT NULL, quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL, fee INTEGER NOT NULL, amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL, realized INTEGER, quoted_at INTEGER NOT NULL
    );
  `);
  const state=db.prepare('SELECT * FROM game_stock_index WHERE id=1');
  const updateIndex=db.prepare(`
    INSERT INTO game_stock_index VALUES(1,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET last_index=excluded.last_index,
      quoted_at=excluded.quoted_at, trade_date=excluded.trade_date
    WHERE excluded.quoted_at>game_stock_index.quoted_at
  `);
  const holding=db.prepare('SELECT quantity,total_cost FROM game_stock_holdings WHERE guild_id=? AND user_id=? AND stock_id=?');
  const holdings=db.prepare('SELECT stock_id,quantity,total_cost FROM game_stock_holdings WHERE guild_id=? AND user_id=? ORDER BY stock_id');
  const updateHolding=db.prepare(`
    INSERT INTO game_stock_holdings VALUES(?,?,?,?,?)
    ON CONFLICT(guild_id,user_id,stock_id) DO UPDATE SET quantity=excluded.quantity,total_cost=excluded.total_cost
  `);
  const deleteHolding=db.prepare('DELETE FROM game_stock_holdings WHERE guild_id=? AND user_id=? AND stock_id=?');
  const tradeById=db.prepare('SELECT * FROM game_stock_trades WHERE interaction_id=?');
  const recordTrade=db.prepare('INSERT INTO game_stock_trades VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  let refreshAfter=0,pending=null;

  function refresh() {
    if(pending) return pending;
    if(now()<refreshAfter) return Promise.resolve();
    pending=Promise.resolve().then(async()=>{
      try {
        const response=await request(indexUrl,{signal:AbortSignal.timeout(4500)});
        if(!response.ok) throw new Error('行情 API 回應失敗');
        const quote=readIndex(await response.json(),now());
        updateIndex.run(quote.index,quote.index,quote.time,quote.date);
      } catch(error) {
        console.warn('虛擬股市行情更新失敗：'+error.message);
      } finally {
        refreshAfter=now()+cacheMs;
        pending=null;
      }
    });
    return pending;
  }

  function snapshot(ms) {
    const session=marketClock(ms),quote=state.get();
    const tradable=Boolean(session.open&&quote&&quote.trade_date===session.date&&ms-quote.quoted_at<=maxQuoteAgeMs);
    return {quote,tradable,sessionOpen:session.open,prices:Object.fromEntries(gameStocks.map(stock=>[
      stock.id,quote?Math.max(1,Math.round(stock.issuePrice*(quote.last_index/quote.base_index)**stock.sensitivity)):null
    ]))};
  }

  async function market() {
    await refresh();
    return snapshot(now());
  }

  async function trade({interactionId,guildId,userId,stockId,side,quantity}) {
    const stock=gameStocks.find(entry=>entry.id===stockId);
    if(!stock||!['buy','sell'].includes(side)||!Number.isSafeInteger(quantity)||quantity<1) {
      throw new Error('股票或交易股數無效');
    }
    await refresh();
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing=tradeById.get(interactionId);
      if(existing) {
        if(existing.guild_id!==guildId||existing.user_id!==userId||existing.stock_id!==stockId||existing.side!==side||existing.quantity!==quantity) {
          throw new Error('這筆交易已處理');
        }
        db.exec('COMMIT');
        return existing;
      }
      const {prices,quote,tradable,sessionOpen}=snapshot(now());
      if(!tradable) throw new Error(sessionOpen?'暫無足夠新的今日台股行情，交易暫停':'目前休市。一般交易時段為台北時間 09:00–13:30');
      const owned=holding.get(guildId,userId,stockId)??{quantity:0,total_cost:0};
      const nextQuantity=owned.quantity+(side==='buy'?quantity:-quantity);
      if(nextQuantity<0) throw new Error('持有股數不足');
      if(!Number.isSafeInteger(nextQuantity)) throw new Error('股數超出系統可精確記錄的範圍');
      const price=prices[stockId];
      if(!Number.isSafeInteger(price)||price<=0) throw new Error('目前股價無法精確結算');
      const gross=BigInt(price)*BigInt(quantity);
      const feeAmount=(gross*BigInt(feeBps)+9999n)/10000n;
      const fee=Number(feeAmount);
      const amount=Number(side==='buy'?gross+feeAmount:gross-feeAmount);
      const costSold=side==='sell'?Number(BigInt(owned.total_cost)*BigInt(quantity)/BigInt(owned.quantity)):0;
      const nextCost=side==='buy'?owned.total_cost+amount:owned.total_cost-costSold;
      if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(nextCost)) throw new Error('交易金額超出系統可精確記錄的範圍');
      const realized=side==='sell'?amount-costSold:null;
      const ledgerKind=side==='buy'?'stock_buy':'stock_sell';
      const balance=changeBalance(guildId,userId,side==='buy'?-amount:amount,ledgerKind,userId,
        `${stock.id} ${stock.name}｜${quantity} 股 × ${price}｜手續費 ${fee}`);
      if(nextQuantity) updateHolding.run(guildId,userId,stockId,nextQuantity,nextCost);
      else deleteHolding.run(guildId,userId,stockId);
      recordTrade.run(interactionId,guildId,userId,stockId,side,quantity,price,fee,amount,balance,realized,quote.quoted_at);
      const result=tradeById.get(interactionId);
      db.exec('COMMIT');
      return result;
    } catch(error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return {market,trade,holdings:(g,u)=>holdings.all(g,u)};
}
