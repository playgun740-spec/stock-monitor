// 除權息行事曆 API
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'missing code' });

  try {
    // TWSE 除權息資料
    const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');

    const r = await fetch(
      `https://www.twse.com.tw/rwd/zh/exRight/TWT48U?response=json&strDate=${yyyy}${mm}01&endDate=${yyyy}${mm}31`,
      { headers: { 'Referer': 'https://www.twse.com.tw', 'User-Agent': 'Mozilla/5.0' } }
    );
    const d = await r.json();
    if (!d?.data) return res.json({ code, events: [] });

    const events = d.data
      .filter(row => row[0] === code)
      .map(row => ({
        date: row[1],       // 除權息日
        type: row[2],       // 除息/除權
        cashDiv: row[3],    // 現金股利
        stockDiv: row[4],   // 股票股利
      }));

    // 判斷是否在未來兩週內
    const twoWeeksLater = new Date(today);
    twoWeeksLater.setDate(twoWeeksLater.getDate() + 14);

    const upcoming = events.filter(e => {
      if (!e.date) return false;
      // 日期格式：113/06/15 → 2024/06/15
      const parts = e.date.split('/');
      if (parts.length !== 3) return false;
      const year = parseInt(parts[0]) + 1911;
      const evDate = new Date(`${year}/${parts[1]}/${parts[2]}`);
      return evDate >= today && evDate <= twoWeeksLater;
    });

    return res.json({ code, events, upcoming, hasUpcoming: upcoming.length > 0 });
  } catch(e) {
    return res.json({ code, events: [], upcoming: [], hasUpcoming: false });
  }
};
