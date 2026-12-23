import tempfile
import time
import unittest
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from app.main import make_app
from app.games import now

SETTINGS={"size":9,"color":"black","minutes":None,"handicap":None}


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.url="sqlite:///"+self.temp.name+"/test.sqlite3"
        self.app=make_app(self.url)
        self.client=TestClient(self.app)
        self.client.__enter__()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.client.__exit__,None,None,None)

    def guest(self):
        return {"Authorization":"Bearer "+self.client.post("/api/session/guest").json()["token"]}

    def post(self,path,h,data=None):
        response=self.client.post("/api"+path,headers=h,json=data)
        self.assertEqual(response.status_code,200,response.text)
        return response.json()

    def get(self,path,h):
        r=self.client.get("/api"+path,headers=h)
        self.assertEqual(r.status_code,200,r.text)
        return r.json()

    def pair(self,settings=None):
        a,b=self.guest(),self.guest()
        iid=self.post("/invites",a,{"settings":settings or SETTINGS})["inviteId"]
        gid=self.post(f"/invites/{iid}/join",b)["gameId"]
        return a,b,gid,iid

    def action(self,gid,h,kind,**extra):
        return self.post(f"/games/{gid}/actions",h,{"kind":kind,**extra})

    def test_invite_and_two_players(self):
        a,b,gid,iid=self.pair()
        c=self.guest()
        self.assertEqual(self.get(f"/invites/{iid}",a)["status"],"accepted")
        self.assertEqual(self.get(f"/invites/{iid}",c)["status"],"taken")
        self.assertEqual(self.post(f"/invites/{iid}/join",c)["error"],"taken")
        self.assertIsNone(self.get(f"/games/{gid}",c))
        self.assertEqual(self.client.post(f"/api/games/{gid}/actions",headers=c,json={"kind":"resign"}).status_code,404)
        self.assertEqual(self.get(f"/games/{gid}",a)["myColor"],"black")
        self.assertEqual(self.get(f"/games/{gid}",b)["myColor"],"white")
        self.assertEqual(self.action(gid,b,"move",point={"x":1,"y":1})["error"],"not-your-turn")
        self.assertTrue(self.action(gid,a,"move",point={"x":3,"y":4},actionId="one")["ok"])
        self.assertTrue(self.action(gid,a,"move",point={"x":3,"y":4},actionId="one")["ok"])
        st=self.get(f"/games/{gid}",b)
        self.assertEqual(st["stones"][4*9+3],"black")
        self.assertEqual(st["moveNumber"],2)
        self.assertEqual(self.action(gid,b,"move",point={"x":3,"y":4})["error"],"occupied")
        self.assertTrue(self.action(gid,b,"move",point={"x":2,"y":3})["ok"])
        self.assertTrue(self.action(gid,a,"pass")["ok"])
        self.assertTrue(self.action(gid,b,"pass")["ok"])
        st=self.get(f"/games/{gid}",a)
        self.assertEqual(st["phase"],"scoring")
        revision=st["scoring"]["revision"]
        self.assertTrue(self.action(gid,a,"confirm-score",revision=revision)["ok"])
        self.assertEqual(self.get(f"/games/{gid}",a)["phase"],"scoring")
        self.assertTrue(self.action(gid,b,"toggle-dead",revision=revision,point={"x":3,"y":4})["ok"])
        st=self.get(f"/games/{gid}",a)
        self.assertFalse(st["scoring"]["myConfirmed"])
        self.assertEqual(self.action(gid,a,"confirm-score",revision=revision)["error"],"score_changed")
        revision=st["scoring"]["revision"]
        self.assertTrue(self.action(gid,a,"confirm-score",revision=revision)["ok"])
        self.assertTrue(self.action(gid,b,"confirm-score",revision=revision)["ok"])
        self.assertEqual(self.get(f"/games/{gid}",a)["phase"],"finished")
        self.assertEqual(len(self.get(f"/games/{gid}/record",b)["frames"]),5)
        self.assertEqual(len(self.get("/games",a)["finished"]),1)

    def test_pause_undo_rematch(self):
        a,b,gid,_=self.pair()
        self.action(gid,a,"move",point={"x":0,"y":0})
        self.action(gid,b,"move",point={"x":1,"y":0})
        r=self.action(gid,a,"undo")
        self.assertEqual(self.get(f"/games/{gid}",b)["incoming"],"undo")
        self.action(gid,b,"answer",accept=True)
        self.assertEqual(self.get(f"/games/{gid}/requests/{r['requestId']}",a)["answer"],"accepted")
        self.assertEqual(self.get(f"/games/{gid}",a)["moveNumber"],1)
        self.action(gid,a,"pause")
        self.action(gid,b,"answer",accept=True)
        self.assertEqual(self.get(f"/games/{gid}",a)["phase"],"paused")
        self.action(gid,b,"resume")
        self.action(gid,a,"resign")
        r=self.action(gid,a,"rematch")
        self.assertTrue(self.get(f"/games/{gid}",b)["result"]["rematchOffered"])
        nextid=self.action(gid,b,"answer-rematch",accept=True)["gameId"]
        self.assertEqual(self.get(f"/games/{gid}/requests/{r['requestId']}",a)["gameId"],nextid)
        self.assertEqual(self.get(f"/games/{nextid}",a)["myColor"],"white")

    def test_invite_race_and_expiry(self):
        a,b,c=self.guest(),self.guest(),self.guest()
        iid=self.post("/invites",a,{"settings":SETTINGS})["inviteId"]
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes=list(pool.map(lambda h:self.post(f"/invites/{iid}/join",h),[b,c]))
        self.assertEqual(sum(r["ok"] for r in outcomes),1)
        iid=self.post("/invites",a,{"settings":SETTINGS})["inviteId"]
        with self.app.state.db.tx() as tx:
            inv=tx.get("invites",iid)
            inv["expiresAt"]=now()-1
            tx.put("invites",iid,inv)
        self.assertEqual(self.post(f"/invites/{iid}/join",b)["error"],"unavailable")

    def register(self,email,name):
        h=self.guest()
        with patch.dict("os.environ", {"GO_OTP_SECRET":"test-only-otp-secret-not-for-deployments"}), patch("app.auth.send_code") as send:
            self.assertTrue(self.post("/session/code",h,{"email":email,"password":"password123"})["ok"])
            code=send.call_args.args[1]
            bad="000000" if code!="000000" else "000001"
            self.assertEqual(self.post("/session/confirm",h,{"email":email,"code":bad})["error"],"wrong-code")
            self.assertTrue(self.post("/session/confirm",h,{"email":email,"code":code})["ok"])
        r=self.post("/session/nickname",h,{"name":name})
        self.assertTrue(r["ok"],r)
        self.assertEqual(len(str(r["user"]["id"])),5)
        return {"Authorization":"Bearer "+r["token"]},r["user"]

    def test_accounts_friends_notifications(self):
        a,u=self.register("a@example.com","Алиса")
        b,v=self.register("b@example.com","Борис")
        self.assertTrue(self.post(f"/players/{v['id']}/request",a)["ok"])
        self.assertEqual(self.get("/players/friends",b)["requests"],[u])
        notifications=self.get("/notifications",b)
        self.assertEqual(notifications[0]["kind"],"friend-request")
        self.assertTrue(self.post(f"/players/{u['id']}/answer",b,{"accept":True})["ok"])
        self.assertEqual(self.get("/players/friends",a)["friends"],[v])
        iid=self.post("/invites",a,{"settings":SETTINGS,"friendId":v["id"]})["inviteId"]
        self.assertEqual(self.get("/invites/incoming",b)["id"],iid)
        self.assertIsNone(self.get(f"/invites/{iid}",self.guest()))
        gid=self.post(f"/invites/{iid}/join",b)["gameId"]
        self.assertTrue(self.action(gid,b,"resign")["ok"])
        self.assertEqual(self.get(f"/players/{u['id']}",a)["wins"],1)
        self.assertEqual(self.get(f"/players/{v['id']}",b)["losses"],1)
        self.assertTrue(self.get(f"/players/{v['id']}",a)["isFriend"])
        guest=self.guest()
        self.assertEqual(self.post("/session/login",guest,{"email":"a@example.com","password":"badpassword"})["error"],"wrong-credentials")
        logged=self.post("/session/login",guest,{"email":"a@example.com","password":"password123"})
        self.assertEqual(logged["user"]["id"],u["id"])
        self.assertEqual(self.client.get("/api/session",headers=guest).status_code,401)

    def test_websocket_two_users(self):
        a,b,gid,_=self.pair()
        url=f"/ws/games/{gid}"
        with self.client.websocket_connect(url,headers={"origin":"http://localhost:5173"}) as ws:
            ws.send_json({"token":b["Authorization"][7:]})
            self.assertEqual(ws.receive_json()["myColor"],"white")
            self.action(gid,a,"move",point={"x":4,"y":4})
            self.assertEqual(ws.receive_json()["stones"][40],"black")

    def test_move_response_is_authoritative_actor_view(self):
        a,b,gid,_=self.pair()
        start=self.get(f"/games/{gid}",a)["version"]
        response=self.client.post(f"/api/games/{gid}/actions",headers=a,json={
            "kind":"move","point":{"x":4,"y":4},"version":start,"actionId":"first"})
        self.assertEqual(response.status_code,200)
        self.assertRegex(response.headers["Server-Timing"],r"^game;dur=\d+(\.\d+)?$")
        result=response.json()
        self.assertTrue(result["ok"])
        self.assertEqual(result["game"]["myColor"],"black")
        self.assertEqual(result["game"]["version"],start+1)
        self.assertEqual(result["game"]["stones"][40],"black")
        self.assertEqual(result["game"]["toMove"],"white")
        self.assertEqual(self.action(gid,b,"move",point={"x":4,"y":4})["error"],"occupied")
        second=self.action(gid,b,"move",point={"x":3,"y":3},version=start+1)
        self.assertEqual(second["game"]["myColor"],"white")
        self.assertEqual(second["game"]["version"],start+2)
        # Idempotent retries must not return an obsolete board or mutate it again.
        retry=self.action(gid,a,"move",point={"x":4,"y":4},version=start,actionId="first")
        self.assertTrue(retry["ok"])
        self.assertEqual(retry["game"]["version"],start+2)
        self.assertEqual(retry["game"]["moveNumber"],3)
        self.assertEqual(retry["game"]["stones"],second["game"]["stones"])

    def test_socket_waits_for_its_game_commit_not_idle_polling(self):
        a,b,gid,_=self.pair()
        x,y,other,_=self.pair()
        db=self.app.state.db
        def reads(mock):
            return sum(c.kwargs.get("write") is False for c in mock.call_args_list)
        with patch.object(db,"tx",wraps=db.tx) as tx:
            with self.client.websocket_connect(f"/ws/games/{gid}",headers={"origin":"http://localhost:5173"}) as ws:
                ws.send_json({"token":b["Authorization"][7:]})
                initial=ws.receive_json()
                count=reads(tx)
                time.sleep(.9)  # former implementation would read at least twice
                self.assertEqual(reads(tx),count)
                self.action(other,x,"move",point={"x":0,"y":0})
                time.sleep(.5)
                self.assertEqual(reads(tx),count, "Unrelated game woke this socket")
                result=self.action(gid,a,"move",point={"x":4,"y":4})
                received=ws.receive_json()
                self.assertEqual(received["version"],initial["version"]+1)
                self.assertEqual(received["version"],result["game"]["version"])
                self.assertEqual(received["stones"],result["game"]["stones"])
                self.assertEqual(received["myColor"],"white")

    def test_game_socket_presence_disconnect_and_reconnect(self):
        a,b,gid,_=self.pair()
        url=f"/ws/games/{gid}"
        headers={"origin":"http://localhost:5173"}
        with self.client.websocket_connect(url,headers=headers) as wa:
            wa.send_json({"token":a["Authorization"][7:]})
            self.assertEqual(wa.receive_json()["connection"],"online")
            with self.client.websocket_connect(url,headers=headers) as wb:
                wb.send_json({"token":b["Authorization"][7:]})
                self.assertEqual(wb.receive_json()["connection"],"online")
            self.assertEqual(wa.receive_json()["connection"],"opponent-lost")
            with self.client.websocket_connect(url,headers=headers) as wb:
                wb.send_json({"token":b["Authorization"][7:]})
                self.assertEqual(wb.receive_json()["connection"],"online")
                self.assertEqual(wa.receive_json()["connection"],"online")

    def test_rolled_back_game_does_not_notify(self):
        a,b,gid,_=self.pair()
        db=self.app.state.db
        with patch.object(db,"after_game_commit") as notify:
            with self.assertRaises(RuntimeError):
                with db.tx() as tx:
                    g=tx.get("games",gid)
                    tx.save_game(g,"test_rollback","system")
                    raise RuntimeError("rollback")
            notify.assert_not_called()
        self.assertEqual(self.get(f"/games/{gid}",a)["version"],1)

    def test_clock_timeout(self):
        a,b,gid,_=self.pair({**SETTINGS,"minutes":5})
        with self.app.state.db.tx() as tx:
            g=tx.get("games",gid)
            g["clockAt"]=now()-301000
            tx.put("games",gid,g)
        self.assertEqual(self.action(gid,a,"move",point={"x":1,"y":1})["error"],"not-your-turn")
        self.assertEqual(self.get(f"/games/{gid}",b)["result"]["reason"],"timeout")

    def test_persistence_restart(self):
        a,b,gid,_=self.pair()
        self.action(gid,a,"move",point={"x":3,"y":1})
        with TestClient(make_app(self.url)) as other:
            st=other.get(f"/api/games/{gid}",headers=b).json()
            self.assertEqual(st["stones"][12],"black")
            self.assertEqual(st["toMove"],"white")

    def test_bot_moves_and_handicap(self):
        import time
        a=self.guest()
        gid=self.post("/games/bot",a,{"settings":{**SETTINGS,"color":"white"},"level":"8 кю"})["gameId"]
        until=time.monotonic()+35
        while time.monotonic()<until:
            s=self.get(f"/games/{gid}",a)
            if s["moveNumber"]>1:
                break
            time.sleep(.15)
        self.assertEqual(s["stones"].count("black"),1)
        self.assertEqual(s["toMove"],"white")
        self.assertEqual(s["players"]["black"]["name"],self.app.state.bot.label("8 кю"))
        gid=self.post("/games/bot",a,{"settings":{**SETTINGS,"handicap":{"stones":4,"to":"me"}},"level":"20 кю"})["gameId"]
        s=self.get(f"/games/{gid}",a)
        self.assertEqual(s["stones"].count("black"),4)

    def test_bot_replays_multiple_sizes_and_handicap(self):
        import time
        a=self.guest()
        def await_bot(gid, minimum, bot_color, level):
            stop=time.monotonic()+35
            while time.monotonic()<stop:
                st=self.get(f"/games/{gid}",a)
                if st["moveNumber"]>=minimum or st["phase"]!="active":
                    break
                time.sleep(.15)
            self.assertEqual(st["phase"],"active",st)
            self.assertGreaterEqual(st["moveNumber"],minimum)
            self.assertEqual(st["players"][bot_color]["name"],self.app.state.bot.label(level))
            return st
        for size in (9,13,19):
            with self.subTest(size=size):
                level="20 кю"
                gid=self.post("/games/bot",a,{"settings":{**SETTINGS,"size":size,"color":"black","handicap":{"stones":4,"to":"me"}},"level":level})["gameId"]
                s=await_bot(gid,2,"white",level)
                self.assertEqual(s["stones"].count("black"),4)
                self.assertEqual(s["stones"].count("white"),1)
                # Select a free point far from the other stones.
                i=next(i for i,v in enumerate(s["stones"]) if v is None)
                self.assertTrue(self.action(gid,a,"move",point={"x":i%size,"y":i//size})["ok"])
                s=await_bot(gid,4,"white",level)
                self.assertEqual(s["toMove"],"black")
                self.assertEqual(s["stones"].count("white"),2)
                self.assertTrue(self.action(gid,a,"resign")["ok"])
