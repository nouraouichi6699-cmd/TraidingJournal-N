# News topic photos

Real photos shown on news stories whose publisher gives no picture. The page picks one by the story's
first asset (gold, oil, dollar...) and spreads the variants. Until a file is there, the drawn cover shows.

Put each photo in `public/news-covers/` with exactly this name, JPG, about 1200 px wide (landscape), under 300 KB.
Use free-licence photos only (Unsplash or Pexels: free for commercial use, no attribution needed).
Avoid photos of recognisable people and brand logos.

| File | Subject | Search |
|---|---|---|
| gold-1.jpg, gold-2.jpg, gold-3.jpg | gold bars / coins | https://unsplash.com/s/photos/gold-bars |
| oil-1.jpg, oil-2.jpg | oil rig, pump jack, barrels | https://unsplash.com/s/photos/oil-pump-jack |
| dollar-1.jpg, dollar-2.jpg | US dollar bills | https://unsplash.com/s/photos/dollar-bills |
| fed-1.jpg | Federal Reserve building (Eccles) | https://unsplash.com/s/photos/federal-reserve |
| euro-1.jpg | euro notes / coins | https://unsplash.com/s/photos/euro-money |
| ecb-1.jpg | ECB tower, Frankfurt | https://unsplash.com/s/photos/european-central-bank |
| yen-1.jpg | Tokyo skyline / yen notes | https://unsplash.com/s/photos/tokyo-skyline |
| pound-1.jpg | London City skyline / pound notes | https://unsplash.com/s/photos/london-city-skyline |
| bitcoin-1.jpg, bitcoin-2.jpg | bitcoin coin | https://unsplash.com/s/photos/bitcoin |
| crypto-1.jpg | blockchain / crypto abstract | https://unsplash.com/s/photos/cryptocurrency |
| world-1.jpg, world-2.jpg | world map / globe | https://unsplash.com/s/photos/world-map |
| bank-1.jpg | classic bank building columns | https://unsplash.com/s/photos/bank-building |
| market-1.jpg, market-2.jpg | trading screens / charts | https://unsplash.com/s/photos/stock-market-screen |

To add more variants of a topic, add the next number and raise its count in `TOPIC_PHOTOS`
(src/components/NewsView.tsx).
