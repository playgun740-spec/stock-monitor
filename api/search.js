// 台股代號自動完成 API
const COMMON_STOCKS = [
  {code:'2330',name:'台積電',type:'上市'},
  {code:'2317',name:'鴻海',type:'上市'},
  {code:'2454',name:'聯發科',type:'上市'},
  {code:'2382',name:'廣達',type:'上市'},
  {code:'2308',name:'台達電',type:'上市'},
  {code:'2881',name:'富邦金',type:'上市'},
  {code:'2882',name:'國泰金',type:'上市'},
  {code:'2412',name:'中華電',type:'上市'},
  {code:'2303',name:'聯電',type:'上市'},
  {code:'2002',name:'中鋼',type:'上市'},
  {code:'1301',name:'台塑',type:'上市'},
  {code:'1303',name:'南亞',type:'上市'},
  {code:'2886',name:'兆豐金',type:'上市'},
  {code:'2891',name:'中信金',type:'上市'},
  {code:'3711',name:'日月光投控',type:'上市'},
  {code:'2379',name:'瑞昱',type:'上市'},
  {code:'2395',name:'研華',type:'上市'},
  {code:'2408',name:'南亞科',type:'上市'},
  {code:'3008',name:'大立光',type:'上市'},
  {code:'2357',name:'華碩',type:'上市'},
  {code:'2376',name:'技嘉',type:'上市'},
  {code:'2377',name:'微星',type:'上市'},
  {code:'4938',name:'和碩',type:'上市'},
  {code:'2327',name:'國巨',type:'上市'},
  {code:'2337',name:'旺宏',type:'上市'},
  {code:'6505',name:'台塑化',type:'上市'},
  {code:'5880',name:'合庫金',type:'上市'},
  {code:'2884',name:'玉山金',type:'上市'},
  {code:'2885',name:'元大金',type:'上市'},
  {code:'2890',name:'永豐金',type:'上市'},
  {code:'2892',name:'第一金',type:'上市'},
  {code:'2883',name:'開發金',type:'上市'},
  {code:'2888',name:'新光金',type:'上市'},
  {code:'2609',name:'陽明',type:'上市'},
  {code:'2615',name:'萬海',type:'上市'},
  {code:'2603',name:'長榮',type:'上市'},
  {code:'2610',name:'華航',type:'上市'},
  {code:'2618',name:'長榮航',type:'上市'},
  {code:'9910',name:'豐泰',type:'上市'},
  {code:'6669',name:'緯穎',type:'上市'},
  {code:'3034',name:'聯詠',type:'上市'},
  {code:'3231',name:'緯創',type:'上市'},
  {code:'2356',name:'英業達',type:'上市'},
  {code:'2353',name:'宏碁',type:'上市'},
  {code:'2352',name:'佳世達',type:'上市'},
  {code:'6488',name:'環球晶',type:'上市'},
  {code:'3037',name:'欣興',type:'上市'},
  {code:'6271',name:'同欣電',type:'上市'},
  // ETF
  {code:'0050',name:'元大台灣50',type:'ETF'},
  {code:'0056',name:'元大高股息',type:'ETF'},
  {code:'00878',name:'國泰永續高股息',type:'ETF'},
  {code:'00929',name:'復華台灣科技優息',type:'ETF'},
  {code:'00919',name:'群益台灣精選高息',type:'ETF'},
  {code:'00713',name:'元大台灣高息低波',type:'ETF'},
  {code:'006208',name:'富邦台50',type:'ETF'},
  {code:'00670L',name:'富邦NASDAQ正2',type:'ETF'},
  {code:'00631L',name:'元大台灣50正2',type:'ETF'},
  {code:'00632R',name:'元大台灣50反1',type:'ETF'},
  // 上櫃
  {code:'4979',name:'華星光',type:'上櫃'},
  {code:'6510',name:'精測',type:'上櫃'},
  {code:'3529',name:'力旺',type:'上櫃'},
];

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { q } = req.query;
  if (!q || q.length < 1) return res.json([]);

  const keyword = q.trim().toLowerCase();
  const qTrim = q.trim();

  // 從內建清單搜尋（支援代號和中文名稱）
  let results = COMMON_STOCKS.filter(s =>
    s.code.startsWith(keyword) ||
    s.code === keyword ||
    s.name.includes(qTrim) ||
    s.name.replace(/[股份有限公司控股]/g, '').includes(qTrim)
  ).slice(0, 8);

  // 若內建找不到，嘗試從 TWSE OpenAPI 補充
  if (results.length === 0) {
    try {
      const r = await fetch(
        'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_AVG_ALL',
        { headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' } }
      );
      const data = await r.json();
      if (Array.isArray(data)) {
        results = data
          .filter(s => s.Code?.startsWith(keyword) || s.Name?.includes(qTrim))
          .slice(0, 8)
          .map(s => ({ code: s.Code, name: s.Name, type: '上市' }));
      }
    } catch(e) {}
  }

  return res.json(results);
};
