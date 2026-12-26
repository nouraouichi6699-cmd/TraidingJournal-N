# Writes demo.json: sample news (marked "MIZAN demo") and calendar events for the page shots.
import json, datetime as dt
now=dt.datetime(2026,12,26,21,0,tzinfo=dt.timezone.utc)
def ago(m): return (now-dt.timedelta(minutes=m)).strftime('%Y-%m-%dT%H:%M:%SZ')
N=[("Gold climbs to a two-week high as rate-cut bets grow","economy","high",[("XAU","up"),("USD","down")],25),
("Dollar steadies ahead of next week's jobs data","forex","medium",[("USD","flat"),("EUR/USD","flat")],48),
("Oil jumps on fresh supply worries","economy","high",[("OIL","up")],70),
("Euro slips as eurozone growth outlook softens","forex","medium",[("EUR","down")],95),
("Bitcoin holds above key level after volatile week","crypto","medium",[("BTC","up")],120),
("Yen strengthens on safe-haven demand","forex","medium",[("JPY","up"),("USD/JPY","down")],150),
("Central bank signals patience on further rate moves","economy","high",[("USD","down"),("XAU","up")],190),
("Pound edges higher on better retail sales","forex","low",[("GBP","up")],230),
("Tech stocks mixed in thin holiday trade","economy","low",[("NAS100","flat")],260),
("Silver follows gold higher on weaker dollar","economy","medium",[("XAG","up")],300),
("Geopolitical tensions lift demand for havens","geopolitics","high",[("XAU","up"),("OIL","up")],340),
("Ether gains as crypto funds see inflows","crypto","low",[("ETH","up")],400)]
items=[{"id":f"n{i}","title":t,"summary":"Sample story for the MIZAN demo: what happened, why it matters for traders, and which markets moved.","url":"https://example.com","sources":["MIZAN demo"],"category":c,"date":ago(m),"impact":{"level":l,"assets":[{"sym":s,"dir":d} for s,d in a]}} for i,(t,c,l,a,m) in enumerate(N)]
news={"items":items,"failed":[],"updated":ago(5),"sources":["MIZAN demo"]}
E=[("2026-12-22T13:30:00Z","USD","Unemployment Claims","medium","228K","229K","219K"),("2026-12-23T15:00:00Z","USD","CB Consumer Confidence","high","100.5","99.8","101.2"),
("2026-12-24T13:30:00Z","USD","Durable Goods Orders m/m","medium","-1.1%","0.4%","0.9%"),
("2026-12-29T15:00:00Z","USD","Pending Home Sales m/m","low","2.0%","0.7%",""),("2026-12-30T19:00:00Z","USD","FOMC Meeting Minutes","high","","",""),
("2026-12-31T13:30:00Z","USD","Unemployment Claims","medium","219K","225K",""),("2027-01-02T15:00:00Z","USD","ISM Manufacturing PMI","high","48.4","48.8",""),
("2027-01-02T09:00:00Z","EUR","Manufacturing PMI","medium","45.2","45.0",""),("2027-01-01T00:00:00Z","CNY","Caixin Manufacturing PMI","medium","51.5","51.2",""),
("2026-12-30T09:30:00Z","GBP","Nationwide HPI m/m","low","1.2%","0.5%","")]
events=[{"id":f"c{i}","time":t,"currency":c,"title":n,"impact":im,"previous":p,"forecast":f,"actual":a} for i,(t,c,n,im,p,f,a) in enumerate(E)]
json.dump({"news":news,"events":events},open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'demo.json'),'w'))
