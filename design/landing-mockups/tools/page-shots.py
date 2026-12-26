# Screenshots of app pages with invented data (no real account). Usage: python3 page-shots.py <dark|light|black> <challenges,advisor,calendar,news>
# Needs the dev server on 127.0.0.1:5199 and Playwright with Chrome. Pictures go to /tmp/<page>-<theme>@2.png.
import json, sys, os
HERE=os.path.dirname(os.path.abspath(__file__))
THEME=sys.argv[1]; ONLY=sys.argv[2].split(",")
from playwright.sync_api import sync_playwright
d=json.load(open(os.path.join(HERE,'data.json')))
econ=json.load(open(os.path.join(HERE,'econ.json')))
demo=json.load(open(os.path.join(HERE,'demo.json')))
layout=[{"id":"sym","x":0,"y":0,"w":3,"h":4},{"id":"cal","x":3,"y":0,"w":6,"h":8},{"id":"score","x":9,"y":0,"w":3,"h":4},
 {"id":"best","x":0,"y":4,"w":3,"h":2},{"id":"win","x":9,"y":4,"w":3,"h":2},{"id":"count","x":0,"y":6,"w":3,"h":2},{"id":"net","x":9,"y":6,"w":3,"h":2},
 {"id":"avg","x":0,"y":8,"w":3,"h":4},{"id":"daily","x":3,"y":8,"w":5,"h":4},{"id":"cum","x":8,"y":8,"w":4,"h":4},{"id":"trades","x":0,"y":12,"w":7,"h":5}]
seed={
 "sb-lfdddmcktywktnrkthbx-auth-token": json.dumps(d['session']),
 "mizan-accounts": json.dumps(d['acc']),
 "mizan-journal": json.dumps(d['journal']),
 "mizan-profile": json.dumps({"name":"Trader","country":"","timezone":"Africa/Tunis","avatar":""}),
 "mizan-sync-uid": json.dumps(d['user']['id']),
 "mizan-theme": THEME,
 "mizan-sidebar": "0",
 "mizan-dashboard-v2": json.dumps(layout),
 "mizan-dash-filter": json.dumps({"acc":"all","range":"month"}),
 "mizan-challenges": json.dumps([{"id":"ch1","accountId":d['acc'][0]['id'],"name":"Phase 1","start":"2026-12-01","size":25000,"target":8,"daily":5,"dailyBase":"size","max":10,"trailing":False,"trailLock":False,"minDays":5,"limitDays":None,"consistency":None}]),
 "mizan-settings": json.dumps({"winLossPreset":"custom","winLossCustom":{"profit":"#16a34a","loss":"#a855f7"}}),
}
init = "if (!sessionStorage.getItem('seeded')) { localStorage.clear(); const s = " + json.dumps(seed) + "; for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded','1'); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx = b.new_context(viewport={"width":1920,"height":1042}, device_scale_factor=2)
    ctx.add_init_script(init)
    def route(r):
        u=r.request.url
        if "/auth/v1/user" in u: return r.fulfill(status=200, content_type="application/json", body=json.dumps(d['user']))
        if "/functions/v1/news" in u:
            body=r.request.post_data or ""
            if "calendar" in body: return r.fulfill(status=200, content_type="application/json", body=json.dumps({"events":demo["events"],"ok":True,"updated":"2026-12-26T20:55:00Z"}))
            if "accuracy" in body: return r.fulfill(status=200, content_type="application/json", body="{}")
            return r.fulfill(status=200, content_type="application/json", body=json.dumps(demo["news"]))
        if "supabase.co" in u:
            if r.request.method=="GET" and "/rest/v1/econ_events?" in u and "impact" in u and "select=time%2C" in u:
                return r.fulfill(status=200, content_type="application/json", body="[]")
            if r.request.method=="GET" and "/rest/v1/econ_events?" in u:
                return r.fulfill(status=200, content_type="application/json", body=json.dumps(econ))
            if r.request.method=="GET" and "/rest/v1/" in u and any(k in u for k in ("user_settings","gloria","econ","news","league","lean","feedback")):
                return r.fulfill(status=200, content_type="application/json", body="[]")
            return r.abort()
        return r.continue_()
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:5199/"); pg.wait_for_timeout(9000)
    pg.mouse.move(5,600); pg.wait_for_timeout(300)
    for v in [x for x in ("challenges","advisor") if x in ONLY]:
        pg.click(f'[data-id="{v}"]'); pg.wait_for_timeout(3500); pg.mouse.move(5,600); pg.wait_for_timeout(300)
        pg.screenshot(path=f"/tmp/{v}-{THEME}@2.png")
    for name in [x for x in ("Calendar","News") if x.lower() in ONLY]:
        pg.get_by_role("button", name=name).first.click(); pg.wait_for_timeout(3500); pg.mouse.move(5,600); pg.wait_for_timeout(300)
        pg.screenshot(path=f"/tmp/{name.lower()}-{THEME}@2.png")
    print("errors", errs[:3])
    b.close()
