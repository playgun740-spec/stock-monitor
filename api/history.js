module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'missing code' });

  try {
    const today = new Date();
    let closes = [];

    // ① 先試 TWSE 上市
    for (let i = 0; i < 7; i++) {
      const dt = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const dateStr = dt.getFullYear().toString() + String(dt.getMonth()+1).padStart(2,'0') + '01';
      try {
        const r = await fetch(
          `https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?stockNo=${code}&date=${dateStr}&response=json`,
          { headers: { 'Referer':'https://www.twse.com.tw','User-Agent':'Mozilla/5.0' } }
        );
        const d = await r.json();
        if (d?.data?.length > 0) {
          const c = d.data.map(row => parseFloat((row[6]||'').replace(/,/g,''))).filter(v=>!isNaN(v)&&v>0);
          if (c.length > 0) closes = [...c, ...closes];
        }
      } catch(e) {}
      await new Promise(r => setTimeout(r, 80));
    }

    // ② 若 TWSE 沒資料，用 Yahoo Finance 試 .TW 再試 .TWO（上櫃）
    if (closes.length < 10) {
      const isTaiwanCode = /^\d{4,6}$/.test(code);
      const symbols = isTaiwanCode ? [`${code}.TW`, `${code}.TWO`] : [code];
      const from = Math.floor(new Date(today.getFullYear(), today.getMonth()-8, 1).getTime()/1000);
      const to   = Math.floor(today.getTime()/1000);

      for (const sym of symbols) {
        try {
          const r = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&period1=${from}&period2=${to}`,
            { headers: { 'User-Agent':'Mozilla/5.0','Accept':'application/json' } }
          );
          const d = await r.json();
          const raw = d?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || [];
          const valid = raw.filter(v => v != null && !isNaN(v) && v > 0).map(v => Math.round(v*100)/100);
          if (valid.length >= 10) { closes = valid; break; } // 找到就停
        } catch(e) {}
      }
    }

    if (closes.length < 5) return res.json({ ma20:null,ma60:null,ma120:null,ma5:null,rsi14:null,macd:null,k:null,d_val:null,bb:null,hist:[] });

    // 過濾股票分割異常值
    const sorted = [...closes.slice(-30)].sort((a,b)=>a-b);
    const median = sorted[Math.floor(sorted.length/2)];
    const arr = closes.filter(v => v > median*0.2 && v < median*6);
    const final = arr.length >= 10 ? arr : closes;

    const ma = (a,n) => { const s=a.slice(-n).filter(v=>v!=null); return s.length<Math.min(n,5)?null:Math.round(s.reduce((x,y)=>x+y,0)/s.length*10)/10; };
    const rsiCalc = (a,p=14) => { if(a.length<p+1)return null; const d=[]; for(let i=a.length-p;i<a.length;i++)d.push(a[i]-a[i-1]); const g=d.filter(x=>x>0).reduce((x,y)=>x+y,0)/p; const l=d.filter(x=>x<0).map(x=>-x).reduce((x,y)=>x+y,0)/p; return l===0?100:Math.round(100-100/(1+g/l)); };
    const emaCalc = (a,p) => { if(a.length<p)return null; const k=2/(p+1); let e=a.slice(0,p).reduce((x,y)=>x+y,0)/p; for(let i=p;i<a.length;i++)e=a[i]*k+e*(1-k); return Math.round(e*100)/100; };
    const kdCalc = (a,p=9) => { if(a.length<p)return null; const s=a.slice(-p),lo=Math.min(...s),hi=Math.max(...s); if(hi===lo)return{k:50,d:50}; const rsv=(a[a.length-1]-lo)/(hi-lo)*100; const k=Math.round(rsv*10)/10; return{k,d:Math.round((k/3+50*2/3)*10)/10}; };
    const bbCalc = (a,p=20) => { if(a.length<p)return null; const s=a.slice(-p),mid=s.reduce((x,y)=>x+y,0)/p,std=Math.sqrt(s.reduce((x,v)=>x+(v-mid)**2,0)/p); return{upper:Math.round((mid+2*std)*10)/10,mid:Math.round(mid*10)/10,lower:Math.round((mid-2*std)*10)/10,bw:Math.round(std*4/mid*1000)/10}; };

    const e12=emaCalc(final,12), e26=emaCalc(final,26), kd=kdCalc(final), bb=bbCalc(final);
    return res.json({
      ma5:ma(final,5), ma20:ma(final,20), ma60:ma(final,60), ma120:ma(final,120),
      rsi14:rsiCalc(final),
      ema12:e12, ema26:e26,
      macd:(e12&&e26)?Math.round((e12-e26)*100)/100:null,
      k:kd?.k??null, d_val:kd?.d??null, bb,
      hist:final.slice(-60).map(v=>Math.round(v*10)/10),
    });
  } catch(e) { return res.status(500).json({ error: e.message }); }
};
