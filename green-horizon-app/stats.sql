-- 直近30日の流入元ごとの集計（npm run stats）
SELECT src AS 流入元,
  SUM(CASE WHEN ev = 'visit' THEN n ELSE 0 END) AS 訪問,
  SUM(CASE WHEN ev = 'play' THEN n ELSE 0 END) AS プレー開始,
  SUM(CASE WHEN ev = 'finish' THEN n ELSE 0 END) AS 完走,
  SUM(CASE WHEN ev = 'share' THEN n ELSE 0 END) AS シェア,
  SUM(CASE WHEN ev LIKE 'ad-%' THEN n ELSE 0 END) AS 広告クリック,
  SUM(CASE WHEN ev = 'buy' THEN n ELSE 0 END) AS コース購入
FROM stats WHERE day >= date('now', '+9 hours', '-30 days') GROUP BY src ORDER BY 訪問 DESC;
