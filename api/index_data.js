module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const fetchUS = async (symbol, name) => {
    try {
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=2d`,
        { headers: { 'User-Agent':'Mozilla/5.0', 'Accept':'application/json' } }
      );
      const d = await r.json();
      const meta = d?.chart?.result?.[0]?.meta;
      if (!meta?.regularMarketPrice) return null;
      const price = meta.regularMarketPrice;
      const prev  = meta.chartPreviousClose;
      return {
        name,
        price:   Math.round(price*100)/100,
        change:  prev ? Math.round((price-prev)*100)/100 : 0,
        changeP: prev ? Math.round((price-prev)/prev*10000)/100 : 0,
      };
    } catch(e) { return null; }
  };

  // 台灣加權指數用 TWSE OpenAPI
  const fetchTWIndex = async () => {
    try {
      const r = await fetch(
        'https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_d',
        { headers: { 'Accept':'application/json','User-Agent':'Mozilla/5.0' } }
      );
      // 這個是本益比資料，改用 Yahoo
    } catch(e) {}
    // 直接用 Yahoo 抓大盤
    return fetchUS('^TWII', '加權指數');
  };

  try {
    const [taiex, otc, sp500, nasdaq, sox, vix] = await Promise.all([
      fetchUS('^TWII',  '加權指數'),
      fetchUS('^TWOII', '櫃買指數'),
      fetchUS('^GSPC',  '標普500'),
      fetchUS('^IXIC',  '那斯達克'),
      fetchUS('^SOX',   '費城半導體'),
      fetchUS('^VIX',   '恐慌指數VIX'),
    ]);
    res.json({ taiex, otc, sp500, nasdaq, sox, vix });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
};
