const FUGLE_KEY = 'NWE1N2MyNWEtMjFmNS00NTY1LTlkYmUtMThiNmI3MjVlOGExIGY0YjEzN2M0LTlhOTEtNGU5ZC1hZWNjLTdmYTQ5NTgwYTQzMg==';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'missing code' });

  const twNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const h = twNow.getHours(), m = twNow.getMinutes(), day = twNow.getDay();
  const mins = h * 60 + m;
  const isWeekend = day === 0 || day === 6;
  const isMarketOpen = !isWeekend && mins >= 540 && mins <= 810;

  // ── ① 盤中：Fugle 即時 ──
  if (isMarketOpen) {
    try {
      const r = await fetch(
        `https://api.fugle.tw/marketdata/v1.0/stock/intraday/quote/${code}`,
        { headers: { 'X-API-KEY': FUGLE_KEY, 'Accept': 'application/json' } }
      );
      if (r.ok) {
        const d = await r.json();
        if (d?.lastPrice) {
          const price = d.lastPrice, prev = d.previousClose;
          return res.json({
            code, name: d.name || code,
            market: d.market === 'OTC' ? '上櫃' : '上市',
            price: Math.round(price*100)/100, prev,
            open: d.openPrice||null, high: d.highPrice||null,
            low: d.lowPrice||null, vol: d.totalVolume||null,
            change: prev ? Math.round((price-prev)*100)/100 : 0,
            changeP: prev ? Math.round((price-prev)/prev*10000)/100 : 0,
            isPremarket: false, src: 'Fugle盤中',
          });
        }
      }
    } catch(e) {}
  }

  // ── ② 盤後/盤前：Fugle 收盤資料（最準確）──
  try {
    const r = await fetch(
      `https://api.fugle.tw/marketdata/v1.0/stock/historical/candles/${code}?timeframe=D&limit=2`,
      { headers: { 'X-API-KEY': FUGLE_KEY, 'Accept': 'application/json' } }
    );
    if (r.ok) {
      const d = await r.json();
      const candles = d?.data?.candles || d?.candles || [];
      if (candles.length > 0) {
        // 最新一根K棒
        const latest = candles[0];
        const prev = candles[1];
        const price = latest.close;
        const prevClose = prev?.close || null;
        return res.json({
          code, name: d.data?.name || d.name || code,
          market: '上市/上櫃',
          price: Math.round(price*100)/100,
          prev: prevClose ? Math.round(prevClose*100)/100 : null,
          open: latest.open||null, high: latest.high||null,
          low: latest.low||null, vol: latest.volume||null,
          change: prevClose ? Math.round((price-prevClose)*100)/100 : 0,
          changeP: prevClose ? Math.round((price-prevClose)/prevClose*10000)/100 : 0,
          isPremarket: !isMarketOpen, src: 'Fugle收盤',
        });
      }
    }
  } catch(e) {}

  // ── ③ 備援：TWSE MIS 即時（上市）──
  try {
    const r = await fetch(
      `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_${code}.tw&json=1&delay=0`,
      { headers: { 'Referer': 'https://mis.twse.com.tw', 'User-Agent': 'Mozilla/5.0' } }
    );
    const d = await r.json();
    const item = d?.msgArray?.[0];
    if (item?.n) {
      const z = item.z && item.z !== '-' ? parseFloat(item.z) : null;
      const y = item.y ? parseFloat(item.y) : null;
      const price = z || y;
      if (price) {
        return res.json({
          code, name: item.n, market: '上市',
          price: Math.round(price*100)/100, prev: y,
          open: parseFloat(item.o)||null, high: parseFloat(item.h)||null,
          low: parseFloat(item.l)||null, vol: parseFloat(item.v)||null,
          change: (z&&y) ? Math.round((z-y)*100)/100 : 0,
          changeP: (z&&y) ? Math.round((z-y)/y*10000)/100 : 0,
          isPremarket: !z, src: 'TWSE上市',
        });
      }
    }
  } catch(e) {}

  // ── ④ 備援：TWSE MIS 上櫃 ──
  try {
    const r = await fetch(
      `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=otc_${code}.tw&json=1&delay=0`,
      { headers: { 'Referer': 'https://mis.twse.com.tw', 'User-Agent': 'Mozilla/5.0' } }
    );
    const d = await r.json();
    const item = d?.msgArray?.[0];
    if (item?.n) {
      const z = item.z && item.z !== '-' ? parseFloat(item.z) : null;
      const y = item.y ? parseFloat(item.y) : null;
      const price = z || y;
      if (price) {
        return res.json({
          code, name: item.n, market: '上櫃',
          price: Math.round(price*100)/100, prev: y,
          open: parseFloat(item.o)||null, high: parseFloat(item.h)||null,
          low: parseFloat(item.l)||null, vol: parseFloat(item.v)||null,
          change: (z&&y) ? Math.round((z-y)*100)/100 : 0,
          changeP: (z&&y) ? Math.round((z-y)/y*10000)/100 : 0,
          isPremarket: !z, src: 'TWSE上櫃',
        });
      }
    }
  } catch(e) {}

  // ── ⑤ 最後備援：Yahoo Finance ──
  const symbols = /^\d/.test(code) ? [`${code}.TW`, `${code}.TWO`] : [code];
  for (const sym of symbols) {
    try {
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=5d`,
        { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' } }
      );
      const d = await r.json();
      const meta = d?.chart?.result?.[0]?.meta;
      if (!meta?.regularMarketPrice) continue;
      const price = meta.regularMarketPrice, prev = meta.chartPreviousClose;
      return res.json({
        code,
        name: (meta.longName||meta.shortName||code).replace(/[\(\（].*[\)\）]/g,'').trim().slice(0,10),
        market: sym.endsWith('.TWO') ? '上櫃' : '上市',
        price: Math.round(price*100)/100,
        prev: prev ? Math.round(prev*100)/100 : null,
        open: meta.regularMarketOpen||null,
        high: meta.regularMarketDayHigh||null,
        low: meta.regularMarketDayLow||null,
        vol: meta.regularMarketVolume||null,
        change: prev ? Math.round((price-prev)*100)/100 : 0,
        changeP: prev ? Math.round((price-prev)/prev*10000)/100 : 0,
        isPremarket: meta.marketState !== 'REGULAR',
        src: 'Yahoo',
      });
    } catch(e) {}
  }

  return res.status(404).json({ error: `找不到 ${code}，請確認是台股代號` });
};
