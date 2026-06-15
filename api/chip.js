module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'missing code' });

  // 往前找最近 3 個交易日
  const tryDates = [];
  const today = new Date();
  for (let i = 0; i <= 7; i++) {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - i);
    const day = dt.getDay();
    if (day === 0 || day === 6) continue;
    tryDates.push(
      dt.getFullYear().toString() +
      String(dt.getMonth()+1).padStart(2,'0') +
      String(dt.getDate()).padStart(2,'0')
    );
    if (tryDates.length >= 3) break;
  }

  const p = x => parseInt((x||'0').toString().replace(/,/g,''), 10) || 0;

  // ① 上市 TWSE T86
  for (const ds of tryDates) {
    try {
      const r = await fetch(
        `https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${ds}&selectType=ALLBUT0999`,
        { headers: { 'Referer':'https://www.twse.com.tw', 'User-Agent':'Mozilla/5.0' } }
      );
      const d = await r.json();
      if (!d?.data?.length) continue;
      const row = d.data.find(r => r[0] === code);
      if (!row) continue;
      const dateLabel = ds===tryDates[0]?'今日':'前一日('+ds.slice(4,6)+'/'+ds.slice(6,8)+')';
      return res.json({
        code, date: ds, note: dateLabel,
        foreign: Math.round(p(row[4])  / 1000) / 10,  // 張 → 千張
        trust:   Math.round(p(row[10]) / 1000) / 10,
        dealer:  Math.round((p(row[14])+p(row[16])) / 1000) / 10,
        unit: '千張',
      });
    } catch(e) {}
    await new Promise(r => setTimeout(r, 100));
  }

  // ② 上櫃 TPEX
  for (const ds of tryDates) {
    try {
      const yr = parseInt(ds.slice(0,4)) - 1911;
      const mo = ds.slice(4,6);
      const dy = ds.slice(6,8);
      const r = await fetch(
        `https://www.tpex.org.tw/web/stock/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&se=EW&t=D&d=${yr}/${mo}/${dy}&o=json`,
        { headers: { 'Referer':'https://www.tpex.org.tw', 'User-Agent':'Mozilla/5.0' } }
      );
      const d = await r.json();
      const rows = d?.aaData || [];
      const row = rows.find(r => r[0] === code);
      if (!row) continue;
      const dateLabel = ds===tryDates[0]?'今日':'前一日('+ds.slice(4,6)+'/'+ds.slice(6,8)+')';
      return res.json({
        code, date: ds, note: dateLabel,
        foreign: Math.round(p(row[3])  / 1000) / 10,
        trust:   Math.round(p(row[9])  / 1000) / 10,
        dealer:  Math.round(p(row[15]) / 1000) / 10,
        unit: '千張',
      });
    } catch(e) {}
    await new Promise(r => setTimeout(r, 100));
  }

  // ③ 備援：Yahoo Finance 台股三大法人（上市上櫃皆可）
  const symbols = [`${code}.TW`, `${code}.TWO`];
  for (const sym of symbols) {
    try {
      // Yahoo Finance 個股法人資料
      const r = await fetch(
        `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(sym)}?modules=institutionOwnership,fundOwnership`,
        { headers: { 'User-Agent':'Mozilla/5.0', 'Accept':'application/json' } }
      );
      const d = await r.json();
      const inst = d?.quoteSummary?.result?.[0]?.institutionOwnership;
      if (inst) {
        // Yahoo 只有法人持股比例，無買賣超，標記說明
        return res.json({ code, date: null, note: 'Yahoo備援（無買賣超）', foreign: null, trust: null, dealer: null, unit: '千張' });
      }
    } catch(e) {}
  }

  return res.json({ code, foreign: null, trust: null, dealer: null, note: '今日尚無資料', unit: '千張' });
};
