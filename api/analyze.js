module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code, name } = req.query;
  if (!code) return res.status(400).json({ error: 'missing code' });

  try {
    const today = new Date();
    let allRows = [];
    const isTaiwanCode = /^\d{4,6}$/.test(code);

    // 先試 TWSE 上市
    let fromTWSE = false;
    for (let i = 0; i < 2; i++) {
      const dt = new Date(today.getFullYear(), today.getMonth()-i, 1);
      const dateStr = dt.getFullYear().toString()+String(dt.getMonth()+1).padStart(2,'0')+'01';
      try {
        const r = await fetch(`https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?stockNo=${code}&date=${dateStr}&response=json`,
          { headers:{'Referer':'https://www.twse.com.tw','User-Agent':'Mozilla/5.0'} });
        const d = await r.json();
        if (d?.data?.length > 0) { allRows = [...d.data, ...allRows]; fromTWSE = true; }
      } catch(e) {}
      await new Promise(r=>setTimeout(r,100));
    }

    // 若上市沒資料，用 Yahoo Finance 試 .TW 再試 .TWO
    let closes = [];
    if (!fromTWSE || allRows.length < 5) {
      const symbols = isTaiwanCode ? [`${code}.TW`,`${code}.TWO`] : [code];
      const from = Math.floor(new Date(today.getFullYear(),today.getMonth()-2,1).getTime()/1000);
      const to   = Math.floor(today.getTime()/1000);
      for (const sym of symbols) {
        try {
          const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&period1=${from}&period2=${to}`,
            { headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json'} });
          const d = await r.json();
          const raw = d?.chart?.result?.[0]?.indicators?.quote?.[0]?.close||[];
          const valid = raw.filter(v=>v!=null&&v>0).map(v=>Math.round(v*100)/100);
          if (valid.length >= 5) { closes = valid; break; }
        } catch(e) {}
      }
    } else {
      closes = allRows.map(r=>parseFloat((r[6]||'').replace(/,/g,''))).filter(v=>!isNaN(v)&&v>0);
    }

    const recent = closes.slice(-30);
    if (recent.length < 5) return res.json({ error: '資料不足' });

    const n = recent.length;
    let upDays=0, dnDays=0, flatDays=0;
    const dailyChanges = [];
    for (let i=1; i<n; i++) {
      const chgP = (recent[i]-recent[i-1])/recent[i-1]*100;
      dailyChanges.push(chgP);
      if (chgP > 0.5) upDays++;
      else if (chgP < -0.5) dnDays++;
      else flatDays++;
    }
    const tradingDays = n-1;
    const upPct   = Math.round(upDays/tradingDays*100);
    const dnPct   = Math.round(dnDays/tradingDays*100);
    const flatPct = 100-upPct-dnPct;
    const totalChg = (recent[n-1]-recent[0])/recent[0]*100;
    const maxUp = Math.max(...dailyChanges);
    const maxDn = Math.min(...dailyChanges);
    const mean = dailyChanges.reduce((a,b)=>a+b,0)/dailyChanges.length;
    const stddev = Math.sqrt(dailyChanges.reduce((s,v)=>s+(v-mean)**2,0)/dailyChanges.length);
    const half = Math.floor(n/2);
    const firstHalfAvg = recent.slice(0,half).reduce((a,b)=>a+b,0)/half;
    const secondHalfAvg = recent.slice(half).reduce((a,b)=>a+b,0)/(n-half);
    const trendDir = secondHalfAvg > firstHalfAvg*1.02 ? '上升趨勢' : secondHalfAvg < firstHalfAvg*0.98 ? '下降趨勢' : '橫盤整理';
    const support = Math.round(Math.min(...recent)*10)/10;
    const resist  = Math.round(Math.max(...recent)*10)/10;

    let sentiment='', advice='';
    if (totalChg>10&&upPct>60){ sentiment='強勢多頭'; advice=`近期大漲 ${totalChg.toFixed(1)}%，上漲天佔 ${upPct}%，動能強勁。短線注意乖離過大後的回調，可設停利保護獲利。`; }
    else if (totalChg>3&&upPct>50){ sentiment='溫和偏多'; advice=`近期緩步上漲 ${totalChg.toFixed(1)}%，走勢穩健。波動率 ${stddev.toFixed(1)}%，可持續觀察籌碼動向。`; }
    else if (totalChg<-10&&dnPct>60){ sentiment='弱勢空頭'; advice=`近期明顯下跌 ${Math.abs(totalChg).toFixed(1)}%，下跌天佔 ${dnPct}%，賣壓沉重。建議觀望等待止跌訊號，支撐在 ${support}。`; }
    else if (totalChg<-3&&dnPct>50){ sentiment='溫和偏空'; advice=`近期走弱下跌 ${Math.abs(totalChg).toFixed(1)}%，壓力在 ${resist}，留意是否跌破支撐 ${support}。`; }
    else { sentiment='盤整蓄勢'; advice=`近期股價在 ${support}～${resist} 之間整理，波動率 ${stddev.toFixed(1)}%，等待方向突破。突破 ${resist} 轉強，跌破 ${support} 轉弱。`; }

    return res.json({
      code, name: name||code, tradingDays, upDays, dnDays, flatDays,
      upPct, dnPct, flatPct,
      totalChg: Math.round(totalChg*100)/100,
      maxUp: Math.round(maxUp*100)/100, maxDn: Math.round(maxDn*100)/100,
      stddev: Math.round(stddev*100)/100,
      support, resist, trendDir, sentiment, advice,
    });
  } catch(e) { return res.status(500).json({ error: e.message }); }
};
